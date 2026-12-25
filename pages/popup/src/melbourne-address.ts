import {
  AddressSearchError,
  directions,
  matchesNumber,
  streetLocations,
  streetTypes,
  titleCase,
} from './address-input';
import { queryFeatures, sqlString } from './arcgis';
import { polygonRecords, spatialQuery } from './boundary';
import type { LotInput, StreetAddress } from './address-input';
import type { Rings } from './boundary';

const vicmap = 'https://services-ap1.arcgis.com/P744lA0wf4LlBZ84/arcgis/rest/services/Vicmap_';

// Vicmap Admin codes for metropolitan Melbourne. A postcode can straddle the metro boundary.
const melbourneAreas = new Map(
  Object.entries({
    303: 'Banyule',
    306: 'Bayside',
    307: 'Boroondara',
    308: 'Brimbank',
    311: 'Cardinia',
    312: 'Casey',
    316: 'Darebin',
    320: 'Frankston',
    322: 'Glen Eira',
    326: 'Greater Dandenong',
    331: 'Hobsons Bay',
    333: 'Hume',
    335: 'Kingston',
    336: 'Knox',
    340: 'Manningham',
    341: 'Maribyrnong',
    342: 'Maroondah',
    343: 'Melbourne',
    344: 'Melton',
    351: 'Merri-bek',
    348: 'Monash',
    349: 'Moonee Valley',
    352: 'Mornington Peninsula',
    356: 'Nillumbik',
    358: 'Port Phillip',
    363: 'Stonnington',
    372: 'Whitehorse',
    373: 'Whittlesea',
    375: 'Wyndham',
    376: 'Yarra',
    377: 'Yarra Ranges',
  }),
);

type MelbourneParcel = {
  council: 'melbourne';
  propertyId: string;
  lga: string;
  label: string;
  lotPlan?: string;
  sharedSite?: boolean;
  registeredAddress?: string;
  rings?: Rings;
};

const validId = (id: unknown): id is string => typeof id === 'string' && /^\d+$/.test(id);

const parcelLookup = async ({ lot, plan }: LotInput, signal: AbortSignal) => {
  const spi = lot + '\\' + plan;
  const rows = await polygonRecords(
    vicmap + 'Parcel/FeatureServer/0',
    'parcel_spi=' + sqlString(spi),
    'parcel_pfi,parcel_spi,parcel_lga_code,parcel_status,parv_status',
    signal,
  );
  const parcels = new Map<string, MelbourneParcel>();
  for (const { attributes: row, rings } of rows) {
    if (row.parcel_spi !== spi || !validId(row.parcel_pfi) || !validId(row.parcel_lga_code))
      throw new Error('Unexpected Vicmap parcel.');
    const lga = melbourneAreas.get(row.parcel_lga_code);
    if (!lga || row.parcel_status !== 'A' || row.parv_status !== 'A') continue;
    const parcel = parcels.get(row.parcel_pfi);
    if (parcel) parcel.rings!.push(...rings);
    else
      parcels.set(row.parcel_pfi, {
        council: 'melbourne',
        propertyId: row.parcel_pfi,
        lga,
        label: 'Lot ' + lot + ' on ' + plan,
        lotPlan: spi,
        rings,
      });
  }
  return [...parcels.values()];
};

const propertyLayer = vicmap + 'Property_Address/FeatureServer/0';
const propertyFields = 'prop_pfi,propv_pfi,propv_graphic_type,prop_lga_code,prop_status';

// An apartment building can have many property IDs at one street address.
// Only use a common site when Vicmap explicitly links every record to that base.
const sharedProperty = async (matches: MelbourneParcel[], signal: AbortSignal) => {
  const ids = new Set(matches.map(m => m.propertyId));
  const { features } = await queryFeatures(
    propertyLayer,
    {
      where: 'prop_pfi IN (' + [...ids].map(sqlString).join(',') + ')',
      outFields: propertyFields + ',propv_base_pfi',
      returnGeometry: 'false',
    },
    signal,
  );
  const bases = new Set<string>();
  const linked = new Set<string>();
  let propertyId: string | undefined;
  for (const { attributes: row } of features) {
    if (
      !validId(row.prop_pfi) ||
      !ids.has(row.prop_pfi) ||
      row.prop_status !== 'A' ||
      melbourneAreas.get(String(row.prop_lga_code)) !== matches[0].lga
    )
      return;
    const base = row.propv_graphic_type === 'B' ? row.propv_pfi : row.propv_base_pfi;
    if (!validId(base) || (row.propv_graphic_type !== 'B' && row.propv_graphic_type !== 'P')) return;
    if (row.propv_graphic_type === 'B') propertyId = row.prop_pfi;
    linked.add(row.prop_pfi);
    bases.add(base);
  }
  if (bases.size !== 1 || linked.size !== ids.size) return;
  const site = matches.find(m => m.propertyId === propertyId);
  if (site) return { ...site, sharedSite: true };

  // Some towers have a base property on a different frontage. Confirm both
  // the registered base ID and its spatial relationship to a linked property.
  const [base] = bases;
  const first = matches[0];
  const rings = await melbourneBoundary(first, signal);
  const parent = await queryFeatures(
    propertyLayer,
    {
      ...spatialQuery(rings),
      where: 'propv_pfi=' + sqlString(base),
      outFields: propertyFields + ',add_ezi_address',
    },
    signal,
  );
  const row = parent.features[0]?.attributes;
  if (
    parent.features.length !== 1 ||
    row.propv_pfi !== base ||
    row.propv_graphic_type !== 'B' ||
    row.prop_status !== 'A' ||
    !validId(row.prop_pfi) ||
    melbourneAreas.get(String(row.prop_lga_code)) !== first.lga ||
    typeof row.add_ezi_address !== 'string' ||
    !row.add_ezi_address.trim()
  )
    return;
  return {
    ...first,
    label: first.label.slice(first.label.indexOf('/') + 1),
    sharedSite: true,
    propertyId: row.prop_pfi,
    registeredAddress: titleCase(row.add_ezi_address),
  };
};

const addressFields =
  'property_pfi,ezi_address,road_name,road_type,road_suffix,locality_name,postcode,lga_code,property_status';
const searchMelbourne = async (input: StreetAddress | LotInput, signal: AbortSignal): Promise<MelbourneParcel[]> => {
  if ('lotPlan' in input) return parcelLookup(input, signal);
  const { house, upperHouse, unit, words, postcode } = input;
  const number = parseInt(house, 10);
  if (!Number.isSafeInteger(number) || number > 2147483647) return [];
  const parts = streetLocations(words);
  const names = parts.map(p => sqlString(p.bare));
  const typeIndex = words.findIndex((word, i) => i > 0 && streetTypes.has(word));
  const withLocality = typeIndex > 0 && typeIndex < words.length - 1;
  const where = ["property_status='A'", 'road_name IN (' + names.join(',') + ')'];
  if (postcode) where.push('postcode=' + sqlString(postcode));
  if (withLocality)
    where.push(
      'locality_name IN (' +
        parts
          .filter(p => p.locality)
          .map(p => sqlString(p.locality))
          .join(',') +
        ')',
    );
  const find = async (numberFilter: string) => {
    const { features } = await queryFeatures(
      vicmap + 'Address/FeatureServer/0',
      { where: [...where, numberFilter].join(' AND '), outFields: addressFields, returnGeometry: 'false' },
      signal,
      true,
    );
    const matches = new Map<string, { parcel: MelbourneParcel; site: string }>();
    const wholeSites = new Set<string>();
    for (const { attributes: row } of features) {
      const {
        property_pfi: id,
        ezi_address: label,
        road_name: name,
        road_type: type,
        road_suffix: suffix,
        locality_name: locality,
      } = row;
      if (
        typeof label !== 'string' ||
        typeof name !== 'string' ||
        typeof locality !== 'string' ||
        typeof row.postcode !== 'string' ||
        !validId(row.lga_code)
      )
        throw new Error('Invalid Vicmap address.');
      const lga = melbourneAreas.get(row.lga_code);
      if (!lga || row.property_status !== 'A' || (postcode && row.postcode !== postcode)) continue;
      const street = [name, type, suffix && (directions[String(suffix)] || suffix)]
        .filter(Boolean)
        .join(' ')
        .toUpperCase();
      if (!parts.some(p => (p.full === street || p.bare === name) && (!p.locality || p.locality === locality)))
        continue;
      const published = /^(?:([A-Z0-9-]+)\/)?(\d+[A-Z]?(?:-\d+[A-Z]?)?) /.exec(label);
      if (!published || !matchesNumber(upperHouse ? house + '-' + upperHouse : house, published[2], 'house')) continue;
      if (unit && !matchesNumber(unit, published[1] || '', 'unit')) continue;
      if (!validId(id)) throw new AddressSearchError('No linked property boundary. Try the lot and plan.');
      const site = published[2] + ' ' + titleCase(street) + ', ' + titleCase(locality) + ' VIC ' + row.postcode;
      if (!published[1]) wholeSites.add(site);
      const display = published[1] ? published[1] + '/' + site : site;
      if (!matches.has(id) || !published[1])
        matches.set(id, { site, parcel: { council: 'melbourne', propertyId: id, lga, label: display } });
    }
    // Prefer the building address over potentially hundreds of individual units at that address.
    return [...matches.values()].flatMap(({ site, parcel }) =>
      parcel.label === site || !wholeSites.has(site) ? [parcel] : [],
    );
  };

  let matches = await find('house_number_1=' + number);
  // A number inside a registered range may be far from its first number.
  if (!matches.length && !upperHouse && number > 1 && (withLocality || postcode)) {
    matches = await find(`house_number_1 < ${number} AND house_number_2 >= ${number}`);
  }
  if (
    !unit &&
    matches.length > 1 &&
    matches.every(m => m.lga === matches[0].lga) &&
    (matches.length > 100 || matches.every(m => !m.label.includes('/')))
  ) {
    try {
      const site = await sharedProperty(matches, signal);
      if (site) return [site];
    } catch {
      // A missing link must not hide individual matches or combine unrelated sites.
      signal.throwIfAborted();
    }
  }
  if (matches.length > 100)
    throw new AddressSearchError('Many properties match. Include the unit, suburb and postcode.');
  return matches;
};

const melbourneBoundary = async (parcel: MelbourneParcel, signal: AbortSignal) => {
  if (parcel.rings) return parcel.rings;
  const rows = await polygonRecords(propertyLayer, 'prop_pfi=' + sqlString(parcel.propertyId), propertyFields, signal);
  const polygons = new Map<string, Rings>();
  for (const { attributes: row, rings } of rows) {
    if (
      row.prop_pfi !== parcel.propertyId ||
      !validId(row.propv_pfi) ||
      // Vicmap represents primary properties and shared base sites as polygons.
      (row.propv_graphic_type !== 'P' && row.propv_graphic_type !== 'B') ||
      row.prop_status !== 'A' ||
      melbourneAreas.get(String(row.prop_lga_code)) !== parcel.lga
    )
      throw new Error('Unconfirmed Vicmap property boundary.');
    // Alternate addresses and strata units can point to the same land.
    polygons.set(row.propv_pfi, rings);
  }
  if (!polygons.size) throw new Error('Missing Vicmap property boundary.');
  return [...polygons.values()].flat();
};

export { melbourneAreas, melbourneBoundary, searchMelbourne, vicmap };
export type { MelbourneParcel };

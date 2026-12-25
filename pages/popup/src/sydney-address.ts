import { AddressSearchError, matchesNumber, streetLocations, streetTypes, titleCase } from './address-input';
import { queryFeatures, sqlString } from './arcgis';
import { polygonRecords, spatialQuery } from './boundary';
import { sydneySources } from './sydney-sources';
import type { LotInput, StreetAddress } from './address-input';
import type { Rings } from './boundary';

const nswSpatial = 'https://portal.spatial.nsw.gov.au/server/rest/services/';
const land = nswSpatial + 'NSW_Land_Parcel_Property_Theme/MapServer/';
const admin = nswSpatial + 'NSW_Administrative_Boundaries_Theme/MapServer/';
type SydneyParcel = {
  council: 'sydney';
  propertyId: string;
  lga: string;
  label: string;
  lotPlan?: string;
  rings: Rings;
};

const addressRecords = async (input: StreetAddress, signal: AbortSignal) => {
  const { unit, house, upperHouse, words } = input;
  const number = (unit ? unit + '/' : '') + house + (upperHouse ? '-' + upperHouse : '');
  const parts = streetLocations(words);
  const names = new Set(parts.map(p => [p.full, p.locality].filter(Boolean).join(' ')));
  const typeIndex = words.findIndex((word, i) => i > 0 && streetTypes.has(word));
  const streetOnly = typeIndex === words.length - 1;
  const full = parts[typeIndex]?.full ?? words.join(' ');
  const read = (where: string) => polygonRecords(land + '12', where, 'address,propid', signal);
  if (streetOnly) return read('address LIKE ' + sqlString(number + ' ' + full + ' %'));
  if (typeIndex === -1 && words.length > 1) {
    // The address field is indexed as one string. Try omitted street types without a leading wildcard.
    for (const p of parts.filter(p => p.locality)) {
      for (const type of new Set(streetTypes.values())) names.add(p.bare + ' ' + type.toUpperCase() + ' ' + p.locality);
    }
  }
  const rows = await read('address IN (' + [...names].map(name => sqlString(number + ' ' + name)).join(',') + ')');
  if (rows.length || upperHouse || typeIndex < 0) return rows;
  const street = full + ' ' + parts[typeIndex].locality;
  // A registered address can start with a range, e.g. 1–7 King Street.
  const starts = await read('address LIKE ' + sqlString(number + '-% ' + street));
  if (starts.length || !/^[1-9]\d{0,4}$/.test(house) || house === '1') return starts;

  // NSW publishes only a combined address. A leading wildcard scans the whole state.
  // For numbers inside or at the end of a range, try exact indexed strings. A span
  // of 40 keeps this one query below 1,000 terms even before filtering by parity.
  const ranges: string[] = [];
  const n = Number(house);
  const span = 40;
  for (let first = Math.max(1, n - span); first < n; first++) {
    for (let last = n; last <= first + span; last++) {
      const range = first + '-' + last;
      if (matchesNumber(house, range, 'house')) ranges.push(sqlString((unit ? unit + '/' : '') + range + ' ' + street));
    }
  }
  return read('address IN (' + ranges.join(',') + ')');
};

const addressesOn = async (rings: Rings, signal: AbortSignal) => {
  const boundaries = async (layer: string, outFields: string) => {
    const params = { ...spatialQuery(rings), outFields };
    const { features } = await queryFeatures(admin + layer, params, signal);
    if (features.length < 2) return features.map(f => f.attributes);
    const edges = await queryFeatures(admin + layer, { ...params, spatialRel: 'esriSpatialRelTouches' }, signal);
    const keys = new Set(edges.features.map(f => JSON.stringify(f.attributes)));
    return features.map(f => f.attributes).filter(row => !keys.has(JSON.stringify(row)));
  };
  const [lgas, suburbs] = await Promise.all([boundaries('8', 'lganame'), boundaries('2', 'suburbname,postcode')]);
  if (
    !lgas.length ||
    lgas.some(row => typeof row.lganame !== 'string') ||
    !suburbs.length ||
    suburbs.some(row => typeof row.suburbname !== 'string' || !Number.isInteger(row.postcode))
  )
    throw new Error('Unconfirmed NSW administrative area.');
  const lga = lgas.map(row => String(row.lganame)).find(name => sydneySources.has(name));
  if (!lga) return null;
  return { lga, suburbs };
};

const searchSydney = async (input: StreetAddress | LotInput, signal: AbortSignal): Promise<SydneyParcel[]> => {
  const lot = 'lotPlan' in input ? [input.lot, input.section ?? '', input.plan].join('/') : undefined;
  const rows =
    'lotPlan' in input
      ? await polygonRecords(land + '8', 'lotidstring=' + sqlString(lot!), 'lotidstring', signal)
      : await addressRecords(input, signal);
  if (rows.length > 20)
    throw new AddressSearchError('Many properties match. Include the suburb and unit, or use the lot and plan.');
  const sites = new Map<string, { address: string; rings: Rings }>();
  for (const { attributes: row, rings } of rows) {
    if (lot ? row.lotidstring !== lot : !Number.isSafeInteger(row.propid) || typeof row.address !== 'string')
      throw new Error('Invalid NSW property.');
    const key = lot ?? String(row.propid);
    const previous = sites.get(key);
    if (previous) {
      if (JSON.stringify(previous.rings) !== JSON.stringify(rings)) previous.rings.push(...rings);
    } else sites.set(key, { address: String(row.address ?? ''), rings });
  }

  const matches: SydneyParcel[] = [];
  for (const [propertyId, { address, rings }] of sites) {
    const area = await addressesOn(rings, signal);
    if (!area) continue;
    const { lga, suburbs } = area;
    if ('lotPlan' in input) {
      const descriptor = input.lot
        ? 'Lot ' + input.lot + (input.section ? ', section ' + input.section : '') + ' on ' + input.plan
        : 'Strata plan ' + input.plan;
      matches.push({
        council: 'sydney',
        propertyId,
        lga,
        label: descriptor + ', ' + titleCase(String(suburbs[0].suburbname)),
        lotPlan: lot,
        rings,
      });
      continue;
    }
    const published = /^(?:([A-Z0-9-]+)\/)?(\d+[A-Z]?(?:-\d+[A-Z]?)?) (.+)$/.exec(address);
    if (
      !published ||
      input.unit !== published[1] ||
      !matchesNumber(input.upperHouse ? input.house + '-' + input.upperHouse : input.house, published[2], 'house')
    )
      continue;
    const parts = streetLocations(input.words);
    for (const suburb of suburbs) {
      const locality = String(suburb.suburbname);
      if ((input.postcode && input.postcode !== String(suburb.postcode)) || !published[3].endsWith(' ' + locality))
        continue;
      const street = published[3].slice(0, -locality.length - 1);
      const words = street.split(' ');
      const bare = streetTypes.has(words.at(-1)!) ? words.slice(0, -1).join(' ') : street;
      if (!parts.some(p => (p.full === street || p.bare === bare) && (!p.locality || p.locality === locality)))
        continue;
      const number = (input.unit ? input.unit + '/' : '') + published[2];
      const label = number + ' ' + titleCase(street) + ', ' + titleCase(locality) + ' NSW ' + String(suburb.postcode);
      matches.push({ council: 'sydney', propertyId, lga, label, rings });
      break;
    }
  }
  return matches;
};

export { searchSydney };
export type { SydneyParcel };

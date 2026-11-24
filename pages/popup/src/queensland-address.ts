import { AddressSearchError, matchesNumber, parseAddress, streetLocations } from './address-input';
import { queryFeatures, sqlString } from './arcgis';
import { ipswichAddressLots } from './ipswich-address';
import type { StreetAddress } from './address-input';
import type { Attributes } from './arcgis';
import type { RegisteredLot } from './ipswich-address';

const stateServices = 'https://spatial-gis.information.qld.gov.au/arcgis/rest/services';
const framework = stateServices + '/PlanningCadastre/QSCF_LandParcelPropertyFramework/MapServer';
const cadastre = framework + '/115';
const lgas = { ipswich: 'Ipswich City', 'gold-coast': 'Gold Coast City' } as const;
type StateCouncil = keyof typeof lgas;
type StateParcel = {
  council: StateCouncil;
  propertyId: string;
  label: string;
  lotPlan: string;
  commonProperty?: true;
  landNumber?: number;
};

const parcelWhere = (council: StateCouncil) =>
  `lga=${sqlString(lgas[council])} AND source IN ('Lot','Strata') AND parcel_state IN ('Created','Existing')`;

const records = async (layer: string, where: string, outFields: string, signal: AbortSignal) => {
  const { features } = await queryFeatures(
    layer,
    { where, outFields, returnGeometry: 'false', returnDistinctValues: 'true' },
    signal,
  );
  return features.map(feature => feature.attributes);
};

const currentLot = (value: unknown): value is string => typeof value === 'string' && /^[A-Z0-9]{1,15}$/.test(value);

const postcodeAt = async (row: Attributes, signal: AbortSignal) => {
  if (!Number.isFinite(row.longitude) || !Number.isFinite(row.latitude)) throw new Error('Missing address point.');
  const { features } = await queryFeatures(
    stateServices + '/Boundaries/AdministrativeBoundaries/MapServer/3',
    {
      geometry: `${row.longitude},${row.latitude}`,
      geometryType: 'esriGeometryPoint',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: 'pc_pid',
      returnGeometry: 'false',
    },
    signal,
  );
  if (!features.length) throw new Error('Postcode coverage unavailable.');
  return features.map(({ attributes }) => {
    const code = /^QLD(\d{4})\d*$/.exec(String(attributes.pc_pid));
    if (!code) throw new Error('Unrecognised postcode identifier.');
    return code[1];
  });
};

const addressLots = async (council: StateCouncil, input: StreetAddress, signal: AbortSignal) => {
  const parts = streetLocations(input.words);
  const place = parts.map(({ full, bare, locality }) => {
    const street = `(UPPER(street_full)=${sqlString(full)} OR UPPER(street_name)=${sqlString(bare)})`;
    return locality ? `(${street} AND UPPER(locality)=${sqlString(locality)})` : street;
  });
  const number = /^\d+/.exec(input.house)![0];
  const where = [
    `local_authority=${sqlString(lgas[council])}`,
    `(street_no_1=${sqlString(number)} OR street_no_2 IS NOT NULL)`,
    '(' + place.join(' OR ') + ')',
  ];
  if (input.unit) {
    const unitNumber = input.unit.replace(/[A-Z]+$/, '');
    where.push(`(unit_number IN (${sqlString(input.unit)},${sqlString(unitNumber)}) OR unit_number LIKE '%-%')`);
  }
  const house = input.upperHouse ? input.house + '-' + input.upperHouse : input.house;
  const rows = await records(
    framework + '/0',
    where.join(' AND '),
    'address,local_authority,street_number,street_full,street_name,locality,unit_number,unit_suffix,lotplan,lotplan_status,longitude,latitude',
    signal,
  );
  const groups = new Map<string, Attributes[]>();
  for (const row of rows) {
    if (
      row.local_authority !== lgas[council] ||
      typeof row.address !== 'string' ||
      !row.address.trim() ||
      typeof row.street_number !== 'string' ||
      typeof row.street_full !== 'string' ||
      typeof row.street_name !== 'string' ||
      typeof row.locality !== 'string'
    ) {
      throw new Error('Unexpected Queensland address.');
    }
    const street = row.street_full.toUpperCase();
    const bare = row.street_name.toUpperCase();
    const suburb = row.locality.toUpperCase();
    if (
      !parts.some(part => (part.full === street || part.bare === bare) && (!part.locality || part.locality === suburb))
    )
      continue;
    if (!matchesNumber(house, row.street_number, 'house')) continue;
    if (input.unit && !matchesNumber(input.unit, String(row.unit_number ?? '') + String(row.unit_suffix ?? ''), 'unit'))
      continue;
    const group = groups.get(row.address) ?? [];
    group.push(row);
    groups.set(row.address, group);
  }
  if (groups.size > 100)
    throw new AddressSearchError('Many properties match. Include a unit and suburb or search by lot and plan.');

  const lots: RegisteredLot[] = [];
  for (const [address, group] of groups) {
    // Postcodes aren't on the address layer. Check its registered location separately,
    // then retain every current lot attached to that exact address.
    if (input.postcode && !(await postcodeAt(group[0], signal)).includes(input.postcode)) continue;
    const label = input.postcode ? address + ' ' + input.postcode : address;
    for (const row of group) {
      if (row.lotplan_status !== 'C' || !currentLot(row.lotplan))
        throw new AddressSearchError(
          'Queensland matched this address but could not confirm every current lot. Check the official map or enter a lot and plan.',
        );
      lots.push({ lotPlan: row.lotplan, propertyId: label, label });
    }
  }
  return lots;
};

const searchStateAddresses = async (
  council: StateCouncil,
  input: string,
  signal?: AbortSignal,
): Promise<StateParcel[]> => {
  const parsed = parseAddress(input);
  const timeout = AbortSignal.timeout(25000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const direct = 'lotPlan' in parsed;
  const registered = direct
    ? []
    : council === 'ipswich'
      ? await ipswichAddressLots(parsed, requestSignal)
      : await addressLots(council, parsed, requestSignal);
  const requested = direct ? [parsed.lotPlan] : [...new Set(registered.map(record => record.lotPlan))];
  if (!requested.length) return [];
  if (requested.some(lot => !currentLot(lot))) {
    if (direct) return [];
    throw new AddressSearchError('The property register returned an unrecognised lot. Check Council’s map.');
  }
  // QALI uses 9999 for scheme common property, while the cadastre uses CP.
  // Prefer an exact cadastral lot if a plan really does contain a numbered lot.
  const commonAlias = (lot: string) => lot.replace(/^(?:9999|0)(?=(?:SP|GTP|BUP)\d+$)/, 'CP');
  const lookupIds = new Set([...requested, ...requested.map(commonAlias)]);
  const base = parcelWhere(council);
  const fields = 'lotplan,plan,locality,lga,is_cp,source';
  const rows = await records(
    cadastre,
    base + ' AND lotplan IN (' + [...lookupIds].map(sqlString).join(',') + ')',
    fields,
    requestSignal,
  );
  const confirmed = new Map<
    string,
    { lotPlan: string; plan: string; locality: string; strata: boolean; common: boolean }
  >();
  for (const row of rows) {
    if (
      !currentLot(row.lotplan) ||
      !lookupIds.has(row.lotplan) ||
      row.lga !== lgas[council] ||
      typeof row.locality !== 'string' ||
      !currentLot(row.plan) ||
      (row.source !== 'Lot' && row.source !== 'Strata')
    )
      throw new Error('Unexpected cadastral record.');
    confirmed.set(row.lotplan, {
      lotPlan: row.lotplan,
      plan: row.plan,
      locality: row.locality,
      strata: row.source === 'Strata',
      common: row.is_cp === 'Yes' || row.lotplan === 'CP' + row.plan,
    });
  }
  const options = new Map<string, StateParcel>();
  const schemes = new Map<string, Map<string, RegisteredLot>>();
  const add = (record: RegisteredLot, lotPlan: string, common: boolean) => {
    options.set(record.propertyId + '/' + lotPlan, {
      council,
      propertyId: record.propertyId,
      label: record.label,
      lotPlan,
      ...(common ? { commonProperty: true } : {}),
      ...(record.landNumber ? { landNumber: record.landNumber } : {}),
    });
  };
  for (const record of direct ? [{ lotPlan: parsed.lotPlan, label: '', propertyId: parsed.lotPlan }] : registered) {
    const exact = confirmed.get(record.lotPlan);
    const alias = confirmed.get(commonAlias(record.lotPlan));
    const lot = exact ?? (alias?.common ? alias : undefined);
    if (!lot) {
      if (direct) return [];
      throw new AddressSearchError(
        'The address register and cadastre do not confirm all lots. Check the official map or enter a lot and plan.',
      );
    }
    add(direct ? { ...record, label: `Lot ${lot.lotPlan}, ${lot.locality}` } : record, lot.lotPlan, lot.common);
    if (!direct && lot.strata && !lot.common) {
      const owners = schemes.get(lot.plan) ?? new Map<string, RegisteredLot>();
      owners.set(record.propertyId, record);
      schemes.set(lot.plan, owners);
    }
  }
  if (schemes.size) {
    const common = await records(
      cadastre,
      base + " AND (is_cp='Yes' OR lot='CP') AND plan IN (" + [...schemes.keys()].map(sqlString).join(',') + ')',
      fields,
      requestSignal,
    );
    for (const row of common) {
      const owners = schemes.get(String(row.plan));
      if (
        !owners ||
        row.lga !== lgas[council] ||
        !currentLot(row.lotplan) ||
        (row.is_cp !== 'Yes' && row.lotplan !== 'CP' + row.plan)
      )
        throw new Error('Unexpected common property.');
      for (const record of owners.values()) {
        if (!options.has(record.propertyId + '/' + row.lotplan))
          add({ ...record, landNumber: undefined }, row.lotplan, true);
      }
    }
  }
  return [...options.values()].sort(
    (a, b) => a.label.localeCompare(b.label, 'en-AU', { numeric: true }) || a.lotPlan.localeCompare(b.lotPlan),
  );
};

export { cadastre, parcelWhere, searchStateAddresses, stateServices };
export type { StateCouncil, StateParcel };

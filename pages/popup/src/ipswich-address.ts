import { AddressSearchError, matchesNumber, streetLocations, streetTypes } from './address-input';
import { sqlString } from './arcgis';
import type { StreetAddress } from './address-input';

type RegisteredLot = { lotPlan: string; propertyId: string; label: string; landNumber?: number };
type Land = Record<string, string | number | null>;

// The land_data layer powers Council's Development.i property pages. Retired
// versions and duplicate rows also exist in this service.
const landRecords = async (filter: string, fields: string, signal: AbortSignal): Promise<Land[]> => {
  const url = new URL('https://web-prod-geoserver-icc-e-01.azurewebsites.net/ows');
  url.search = new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: 'icc:land_data',
    outputFormat: 'application/json',
    propertyName: fields,
    count: '1000',
    CQL_FILTER: "land_status='C' AND (" + filter + ')',
  }).toString();
  const response = await fetch(url, { signal, credentials: 'omit' });
  if (!response.ok) throw new Error('Ipswich property register unavailable.');
  const page = await response.json();
  if (page.type !== 'FeatureCollection' || !Array.isArray(page.features) || !Number.isSafeInteger(page.numberMatched))
    throw new Error('Unexpected Ipswich property records.');
  if (page.numberMatched > 1000)
    throw new AddressSearchError('Many Ipswich records match. Include the unit and suburb or enter a lot and plan.');
  if (page.features.length !== page.numberMatched) throw new Error('Incomplete Ipswich property register response.');
  return page.features.map((feature: { properties?: Land }) => {
    const row = feature?.properties;
    if (
      !row ||
      !Number.isSafeInteger(row.property_no) ||
      !fields.split(',').every(key => row[key] === null || typeof row[key] === 'number' || typeof row[key] === 'string')
    )
      throw new Error('Unexpected Ipswich property record.');
    return row;
  });
};

const houseOrUnit = (row: Land, prefix: 'house' | 'unit') => {
  const first = String(row[prefix + '_no'] ?? '') + (row[prefix + '_no_suffix'] ?? '');
  const last = String(row[prefix + '_no_to'] ?? '') + (row[prefix + '_no_to_suffix'] ?? '');
  return last ? first + '-' + last : first;
};

const ipswichAddressLots = async (input: StreetAddress, signal: AbortSignal): Promise<RegisteredLot[]> => {
  const parts = streetLocations(input.words);
  const place = parts.map(({ full, bare, locality }) => {
    const names = `(street_name ILIKE ${sqlString(full)} OR street_name ILIKE ${sqlString(bare + ' %')})`;
    return locality ? '(' + names + ' AND locality_name=' + sqlString(locality) + ')' : names;
  });
  const number = Number(/^\d+/.exec(input.house)![0]);
  if (!Number.isSafeInteger(number) || number > 2147483647) return [];
  const where = [
    `(house_no=${number} OR (house_no<=${number} AND house_no_to IS NOT NULL))`,
    '(' + place.join(' OR ') + ')',
  ];
  if (input.postcode) where.push('postcode=' + Number(input.postcode));
  if (input.unit) where.push('unit_no IS NOT NULL');
  const rows = await landRecords(
    where.join(' AND '),
    'property_no,address_format,house_no,house_no_suffix,house_no_to,house_no_to_suffix,unit_no,unit_no_suffix,unit_no_to,unit_no_to_suffix,street_name,locality_name,postcode',
    signal,
  );
  const labels = new Map<number, string>();
  for (const row of rows) {
    if (
      typeof row.street_name !== 'string' ||
      typeof row.locality_name !== 'string' ||
      typeof row.address_format !== 'string' ||
      !row.address_format.trim()
    )
      throw new Error('Missing Ipswich address.');
    const street = row.street_name.toUpperCase();
    const words = street.split(' ');
    const bare = streetTypes.has(words.at(-1)!) ? words.slice(0, -1).join(' ') : street;
    if (
      !parts.some(
        part => (part.full === street || part.bare === bare) && (!part.locality || part.locality === row.locality_name),
      )
    )
      continue;
    if (input.postcode && Number(input.postcode) !== row.postcode) continue;
    if (
      !matchesNumber(
        input.upperHouse ? input.house + '-' + input.upperHouse : input.house,
        houseOrUnit(row, 'house'),
        'house',
      )
    )
      continue;
    if (input.unit && !matchesNumber(input.unit, houseOrUnit(row, 'unit'), 'unit')) continue;
    labels.set(Number(row.property_no), row.address_format);
  }
  if (!labels.size) return [];
  const parcels = await landRecords(
    'property_no IN (' + [...labels.keys()].join(',') + ')',
    'property_no,lot_plan,land_no',
    signal,
  );
  const lots: RegisteredLot[] = [];
  const seen = new Set<number>();
  for (const row of parcels) {
    const label = labels.get(Number(row.property_no));
    if (!label || typeof row.lot_plan !== 'string' || !row.lot_plan.trim() || !Number.isSafeInteger(row.land_no))
      throw new Error('Missing Ipswich parcel link.');
    lots.push({ propertyId: String(row.property_no), lotPlan: row.lot_plan, label, landNumber: Number(row.land_no) });
    seen.add(Number(row.property_no));
  }
  if (seen.size !== labels.size) throw new Error('Missing lots for an Ipswich property.');
  return lots;
};

export { ipswichAddressLots };
export type { RegisteredLot };

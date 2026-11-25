import { addressFromListing } from '../pages/popup/src/listing';
import { searchProperties } from '../pages/popup/src/property-search';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const register = (rows: Record<string, unknown>[]) =>
  Response.json({
    type: 'FeatureCollection',
    numberMatched: rows.length,
    features: rows.map(properties => ({ properties })),
  });
const statePage = (params: URLSearchParams, rows: Record<string, unknown>[]) =>
  Response.json({
    fields: params
      .get('outFields')!
      .split(',')
      .map(name => ({ name })),
    features: rows.map(attributes => ({ attributes })),
  });
const cadRow = (lotplan: string, lga: string, source = 'Lot', cp = false) => ({
  lotplan,
  lga,
  plan: 'SP123',
  source,
  locality: 'Southport',
  is_cp: cp ? 'Yes' : null,
});
const ipAddress = {
  property_no: 11,
  house_no: 11,
  house_no_suffix: null,
  house_no_to: null,
  house_no_to_suffix: null,
  unit_no: null,
  unit_no_suffix: null,
  unit_no_to: null,
  unit_no_to_suffix: null,
  street_name: 'Nicholas Street',
  locality_name: 'IPSWICH',
  postcode: 4305,
  address_format: '11 Nicholas Street IPSWICH 4305',
};

test('same-address Ipswich properties stay separate and each includes every confirmed current lot', async t => {
  let missing = false;
  t.mock.method(globalThis, 'fetch', async (input: URL | string, options: RequestInit) => {
    const url = new URL(input);
    if (url.pathname === '/ows') {
      const where = url.searchParams.get('CQL_FILTER')!;
      assert.match(where, /land_status='C'/);
      if (where.includes('property_no IN'))
        return register([
          { property_no: 11, land_no: 3, lot_plan: '1SP123' },
          { property_no: 12, land_no: 4, lot_plan: '2SP123' },
          { property_no: 11, land_no: 5, lot_plan: '3SP123' },
          { property_no: 11, land_no: 3, lot_plan: '1SP123' },
        ]);
      assert.match(where, /NICHOLAS STREET/);
      return register([ipAddress, { ...ipAddress, property_no: 12 }, { ...ipAddress, property_no: 13, house_no: 111 }]);
    }
    return statePage(
      options.body as URLSearchParams,
      (missing ? ['1SP123', '2SP123'] : ['1SP123', '2SP123', '3SP123']).map(l => cadRow(l, 'Ipswich City')),
    );
  });
  const q = '11 Nicholas St, Ipswich QLD 4305';
  const good = await searchProperties(q, 'ipswich');
  assert.deepEqual(
    good.candidates.map(p => [p.id, p.parcels.map(x => x.lotPlan)]),
    [
      ['ipswich/11', ['1SP123', '3SP123']],
      ['ipswich/12', ['2SP123']],
    ],
  );
  missing = true;
  const bad = await searchProperties(q, 'ipswich');
  assert.equal(bad.candidates.length, 0);
  assert.match(bad.issues.join(' '), /confirm all lots/);
});

test('Gold Coast matches a registered unit, checks its postcode, includes common property and scopes direct lots', async t => {
  const address = {
    address: 'U5/20 Beach Road Southport QLD',
    local_authority: 'Gold Coast City',
    street_number: '20',
    street_name: 'Beach',
    street_full: 'Beach Road',
    locality: 'Southport',
    unit_number: '5',
    unit_suffix: null,
    lotplan: '10SP123',
    lotplan_status: 'C',
    longitude: 153.4,
    latitude: -28,
  };
  const queries: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    const params = options.body as URLSearchParams;
    queries.push(String(url));
    const where = params.get('where') ?? '';
    if (url.includes('/MapServer/0/')) {
      assert.match(where, /local_authority='Gold Coast City'/);
      return statePage(params, [
        address,
        { ...address, address: 'U6/20 Beach Road Southport QLD', unit_number: '6', lotplan: '11SP123' },
      ]);
    }
    if (url.includes('AdministrativeBoundaries')) return statePage(params, [{ pc_pid: 'QLD421531' }]);
    return statePage(
      params,
      where.includes("is_cp='Yes'")
        ? [cadRow('CPSP123', 'Gold Coast City', 'Strata', true)]
        : [cadRow('10SP123', 'Gold Coast City', 'Strata')],
    );
  });
  const good = await searchProperties('5/20 Beach Rd, Southport QLD 4215', 'gold-coast');
  assert.deepEqual(
    good.candidates[0].parcels.map(p => p.lotPlan),
    ['10SP123', 'CPSP123'],
  );
  assert.equal((await searchProperties('5/20 Beach Rd Southport 4200', 'gold-coast')).candidates.length, 0);
  queries.length = 0;
  const lot = await searchProperties('Lot 10 on SP123', 'gold-coast');
  assert.deepEqual(
    lot.candidates[0].parcels.map(p => p.lotPlan),
    ['10SP123'],
  );
  assert.equal(queries.length, 1);
});

test('both supported listing sites retain the new cities’ addresses', () => {
  const ipswich = '11 Nicholas Street, Ipswich, QLD 4305';
  const beach = '5/20 Beach Road, Southport QLD 4215';
  assert.equal(
    addressFromListing(
      'https://www.realestate.com.au/property-house-qld-ipswich-123456789',
      ipswich + ' - House for Sale',
    ),
    ipswich,
  );
  assert.equal(
    addressFromListing('https://www.domain.com.au/5-20-beach-road-southport-qld-4215-2012345678', beach + ' | Domain'),
    beach,
  );
});

test('resolves the Queensland 9999 common-property address descriptor while preserving a real numbered lot', async t => {
  let exact = false;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    const params = options.body as URLSearchParams;
    assert.match(params.get('where')!, /9999BUP12372.*CPBUP12372/);
    assert.match(params.get('where')!, /parcel_state IN \('Created','Existing'\)/);
    const common = { ...cadRow('CPBUP12372', 'Gold Coast City', 'Strata', true), plan: 'BUP12372' };
    return statePage(params, exact ? [common, { ...common, lotplan: '9999BUP12372', is_cp: 'No' }] : [common]);
  });
  const check = () => searchProperties('9999BUP12372', 'gold-coast');
  assert.equal((await check()).candidates[0].parcels[0].lotPlan, 'CPBUP12372');
  exact = true;
  assert.equal((await check()).candidates[0].parcels[0].lotPlan, '9999BUP12372');
});

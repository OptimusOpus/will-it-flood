import { melbourneAreas } from '../pages/popup/src/melbourne-address';
import { searchProperties } from '../pages/popup/src/property-search';
import { sydneySources } from '../pages/popup/src/sydney-sources';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestContext } from 'node:test';

const vicAddress = {
  property_pfi: '1741286',
  ezi_address: '1 NAVIGATOR STREET MARIBYRNONG 3032',
  road_name: 'NAVIGATOR',
  road_type: 'STREET',
  road_suffix: null,
  locality_name: 'MARIBYRNONG',
  lga_code: '341',
  postcode: '3032',
  property_status: 'A',
};
const nswProperty = { address: '2/1 GEORGE STREET MARRICKVILLE', propid: 1951845 };
const rings = [
  [
    [16820000, -4010000],
    [16820000, -4009980],
    [16820015, -4009980],
    [16820015, -4010000],
    [16820000, -4010000],
  ],
];
const mockLayers = (t: TestContext, data: Record<string, object[]>, shape = rings) => {
  const requests: { url: string; params: URLSearchParams }[] = [];
  t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
    const url = String(input);
    const params = options.body as URLSearchParams;
    requests.push({ url, params });
    const layer = Object.keys(data).find(name => url.includes(name + '/query'));
    if (!layer) return new Response(null, { status: 503 });
    const geometry = params.get('returnGeometry') === 'true' ? { rings: shape } : undefined;
    return Response.json({
      fields: params
        .get('outFields')!
        .split(',')
        .map(name => ({ name })),
      geometryType: 'esriGeometryPolygon',
      spatialReference: { wkid: 102100, latestWkid: 3857 },
      features: data[layer].map(attributes => ({ attributes, geometry })),
    });
  });
  return requests;
};
const properties = 'NSW_Land_Parcel_Property_Theme/MapServer/12';
const lots = 'NSW_Land_Parcel_Property_Theme/MapServer/8';
const suburb = 'NSW_Administrative_Boundaries_Theme/MapServer/2';
const council = 'NSW_Administrative_Boundaries_Theme/MapServer/8';
const areas = { [suburb]: [{ suburbname: 'MARRICKVILLE', postcode: 2204 }], [council]: [{ lganame: 'INNER WEST' }] };
const addresses = 'Vicmap_Address/FeatureServer/0';

test('covers the two metropolitan council lists with links to the correct local flood resources', () => {
  assert.equal(sydneySources.size, 33);
  assert.equal(melbourneAreas.size, 31);
  for (const source of sydneySources.values()) {
    assert.match(source.ses, /^https:\/\/www\.ses\.nsw\.gov\.au\/local-information\/[a-z-]+$/);
    assert.ok(source.studies || source.council);
  }
  assert.match(sydneySources.get('HUNTERS HILL')!.studies!, /municipality-of-hunters-hill$/);
  assert.match(sydneySources.get('CITY OF PARRAMATTA')!.ses, /\/city-parramatta$/);
  assert.match(sydneySources.get('THE HILLS SHIRE')!.ses, /\/hills-shire$/);
});

test('routes a Victorian postcode to Vicmap only and checks the municipality, street type and current status', async t => {
  const requests = mockLayers(t, {
    [addresses]: [
      vicAddress,
      vicAddress,
      { ...vicAddress, property_pfi: '2', lga_code: '327' },
      { ...vicAddress, property_pfi: '3', road_type: 'ROAD' },
      { ...vicAddress, property_pfi: '4', property_status: 'P' },
      { ...vicAddress, property_pfi: '5', postcode: '3033' },
    ],
  });
  const r = await searchProperties('1 Navigator St, Maribyrnong 3032', 'all');
  assert.deepEqual(r.issues, []);
  assert.deepEqual(
    r.candidates.map(c => [c.id, c.label, c.parcels.length]),
    [['melbourne/1741286', '1 Navigator Street, Maribyrnong VIC 3032', 1]],
  );
  assert.equal(requests.length, 1);
  assert.match(requests[0].params.get('where')!, /NAVIGATOR/);
});

test('a Melbourne building record stays searchable even with hundreds of separately titled units', async t => {
  const units = Array.from({ length: 140 }, (_, i) => ({
    ...vicAddress,
    property_pfi: String(i + 1),
    ezi_address: String(i + 1) + '/' + vicAddress.ezi_address,
  }));
  mockLayers(t, { [addresses]: [...units, vicAddress] });
  const site = await searchProperties('1 Navigator St, Maribyrnong VIC', 'all');
  assert.deepEqual(
    site.candidates.map(c => c.id),
    ['melbourne/1741286'],
  );
  const unit = await searchProperties('42/1 Navigator St, Maribyrnong VIC', 'all');
  assert.deepEqual(
    unit.candidates.map(c => c.id),
    ['melbourne/42'],
  );
});

test('only combines Victorian properties when the register links every match to the same base site', async t => {
  const data = [
    {
      prop_pfi: '1741286',
      propv_pfi: '11',
      propv_graphic_type: 'P',
      propv_base_pfi: '12',
      prop_status: 'A',
      prop_lga_code: '341',
    },
    {
      prop_pfi: '23',
      propv_pfi: '12',
      propv_graphic_type: 'B',
      propv_base_pfi: null,
      prop_status: 'A',
      prop_lga_code: '341',
    },
  ];
  mockLayers(t, {
    [addresses]: [vicAddress, { ...vicAddress, property_pfi: '23' }],
    'Vicmap_Property_Address/FeatureServer/0': data,
  });
  const search = () => searchProperties('1 Navigator St, Maribyrnong VIC', 'all');
  const site = await search();
  assert.deepEqual(
    site.candidates.map(c => c.id),
    ['melbourne/23'],
  );
  data[0].propv_base_pfi = '15';
  assert.equal((await search()).candidates.length, 2);
  data.pop();
  assert.equal((await search()).candidates.length, 2);
});

test('an apartment tower can have a verified base registered on a different street', async t => {
  const properties = ['10', '11'].map((id, i) => ({
    prop_pfi: id,
    propv_pfi: String(30 + i),
    propv_graphic_type: 'P',
    propv_base_pfi: '90',
    prop_status: 'A',
    prop_lga_code: '341',
  }));
  const base = {
    ...properties[0],
    prop_pfi: '91',
    propv_pfi: '90',
    propv_graphic_type: 'B',
    propv_base_pfi: null,
    add_ezi_address: '10 OTHER STREET MARIBYRNONG 3032',
  };
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const body = init.body as URLSearchParams;
    const where = body.get('where')!;
    const rows = url.includes('/Vicmap_Address/')
      ? properties.map(p => ({ ...vicAddress, property_pfi: p.prop_pfi }))
      : where.includes('prop_pfi IN')
        ? properties
        : where.includes("prop_pfi='10'")
          ? [properties[0]]
          : where.includes("propv_pfi='90'") && body.get('geometry') === JSON.stringify({ rings })
            ? [base]
            : [];
    return Response.json({
      geometryType: 'esriGeometryPolygon',
      spatialReference: { wkid: 3857 },
      fields: body
        .get('outFields')!
        .split(',')
        .map(name => ({ name })),
      features: rows.map(attributes => ({ attributes, geometry: { rings } })),
    });
  });
  const search = () => searchProperties('1 Navigator St, Maribyrnong VIC', 'all');
  const site = await search();
  assert.deepEqual(
    site.candidates.map(c => c.id),
    ['melbourne/91'],
  );
  assert.match(site.candidates[0].label, /1 Navigator Street/);
  base.prop_status = 'P';
  assert.equal((await search()).candidates.length, 2);
});

test('looks up the complete registered range when no exact Victorian street number matches', async t => {
  const clauses: string[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    const params = options.body as URLSearchParams;
    const where = params.get('where')!;
    clauses.push(where);
    const range = { ...vicAddress, ezi_address: '1-101 NAVIGATOR STREET MARIBYRNONG 3032' };
    return Response.json({
      fields: Object.keys(range).map(name => ({ name })),
      features: where.includes('house_number_2') ? [{ attributes: range }] : [],
    });
  });
  const site = await searchProperties('93 Navigator St, Maribyrnong VIC', 'all');
  assert.deepEqual(
    site.candidates.map(c => c.id),
    ['melbourne/1741286'],
  );
  assert.equal(clauses.length, 2);
  assert.match(clauses[1], /house_number_2\s*>=\s*93/);
  assert.deepEqual((await searchProperties('94 Navigator Street, Maribyrnong VIC', 'all')).candidates, []);
});

test('accepts only the requested Vicmap unit within a parity-compatible street range', async t => {
  const row = {
    ...vicAddress,
    road_name: 'CHAPEL',
    road_type: 'MEWS',
    locality_name: 'SOUTH YARRA',
    lga_code: '363',
    postcode: '3141',
  };
  const rows = ['302/1-7', '102/1-7', '302/2-6', '302/31'].map((n, i) => ({
    ...row,
    ezi_address: n + ' CHAPEL MEWS SOUTH YARRA 3141',
    property_pfi: String(i + 10),
  }));
  mockLayers(t, { [addresses]: rows });
  const r = await searchProperties('Unit 302/5 Chapel Mews, South Yarra VIC 3141', 'melbourne');
  assert.deepEqual(
    r.candidates.map(c => c.label),
    ['302/1-7 Chapel Mews, South Yarra VIC 3141'],
  );
  assert.deepEqual((await searchProperties('302/5-7 Chapel Mews, South Yarra VIC 3141', 'melbourne')).candidates, []);
});

test('direct Victorian parcel search preserves the SPI, rejects a regional parcel and never queries QLD', async t => {
  const row = {
    parcel_spi: '1\\PS700001',
    parcel_pfi: '217878542',
    parcel_lga_code: '349',
    parcel_status: 'A',
    parv_status: 'A',
  };
  const requests = mockLayers(t, {
    'Vicmap_Parcel/FeatureServer/0': [row, { ...row, parcel_lga_code: '327', parcel_pfi: '7' }],
  });
  const r = await searchProperties('Lot 1 on PS700001', 'all');
  assert.deepEqual(r.issues, []);
  assert.deepEqual(
    r.candidates.map(c => c.parcels[0].lotPlan),
    ['1\\PS700001'],
  );
  assert.equal(requests.length, 1);
  assert.match(requests[0].params.get('where')!, /parcel_spi='1\\PS700001'/);
});

test('NSW units retain the registered property boundary and never substitute another unit', async t => {
  const requests = mockLayers(t, {
    [properties]: [
      nswProperty,
      nswProperty,
      { ...nswProperty, address: '11/1 GEORGE STREET MARRICKVILLE', propid: 11 },
    ],
    ...areas,
  });
  const r = await searchProperties('Unit 2/1 George St, Marrickville NSW 2204', 'all');
  assert.deepEqual(r.issues, []);
  assert.deepEqual(
    r.candidates.map(c => [c.id, c.label, c.parcels.length]),
    [['sydney/1951845', '2/1 George Street, Marrickville NSW 2204', 1]],
  );
  assert.ok(requests.every(({ url }) => new URL(url).hostname === 'portal.spatial.nsw.gov.au'));
  assert.match(requests[0].params.get('where')!, /2\/1 GEORGE STREET MARRICKVILLE/);
  assert.ok(requests.some(({ params }) => params.get('geometry') === JSON.stringify({ rings })));
});

test('Sydney searches inside a registered range using the exact unit and side of the street', async t => {
  const ranges = ['105/1-3', '104/1-3', '13-21', '237-271', '2-6', '3'].map((number, i) => ({
    address: number + ' BOTANY ROAD WATERLOO',
    propid: i + 1,
  }));
  const queries: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    const params = options.body as URLSearchParams;
    const where = params.get('where') ?? '';
    if (url.includes(properties)) queries.push(where);
    const records = url.includes(properties)
      ? ranges.filter(row => where.includes("'" + row.address + "'"))
      : url.includes(suburb)
        ? [{ suburbname: 'WATERLOO', postcode: 2017 }]
        : [{ lganame: 'SYDNEY' }];
    return Response.json({
      geometryType: 'esriGeometryPolygon',
      spatialReference: { wkid: 3857 },
      fields: params
        .get('outFields')!
        .split(',')
        .map(name => ({ name })),
      features: records.map(attributes => ({ attributes, geometry: { rings } })),
    });
  });
  const search = async (number: string) => {
    const result = await searchProperties(number + ' Botany Rd, Waterloo NSW 2017', 'all');
    assert.deepEqual(result.issues, []);
    return result.candidates.map(c => c.label);
  };
  assert.deepEqual(await search('3'), ['3 Botany Road, Waterloo NSW 2017']);
  assert.equal(queries.length, 1);
  assert.deepEqual(await search('105/3'), ['105/1-3 Botany Road, Waterloo NSW 2017']);
  assert.deepEqual(await search('19'), ['13-21 Botany Road, Waterloo NSW 2017']);
  assert.deepEqual(await search('257'), ['237-271 Botany Road, Waterloo NSW 2017']);
  assert.deepEqual(await search('5'), []);
  assert.deepEqual(await search('17-21'), []);
  assert.ok(queries.every(where => !where.includes("LIKE '%") && where.split(',').length <= 1000));
});

test('NSW filters the supplied postcode and excludes nearby councils outside Greater Sydney', async t => {
  const geography = { lganame: 'INNER WEST' };
  mockLayers(t, { [properties]: [nswProperty], ...areas, [council]: [geography] });
  assert.deepEqual((await searchProperties('2/1 George St, Marrickville NSW 2141', 'all')).candidates, []);
  geography.lganame = 'WOLLONGONG';
  assert.deepEqual((await searchProperties('2/1 George Street, Marrickville', 'sydney')).candidates, []);
});

test('direct NSW lot checks the exact lot, section and plan and confirms the local council', async t => {
  const requests = mockLayers(t, { [lots]: [{ lotidstring: '4/2/DP12345' }], ...areas });
  const r = await searchProperties('4/2/DP12345', 'all');
  assert.deepEqual(r.issues, []);
  assert.deepEqual(
    r.candidates.map(c => c.parcels[0].lotPlan),
    ['4/2/DP12345'],
  );
  assert.match(requests[0].params.get('where')!, /lotidstring='4\/2\/DP12345'/);
});

test('invalid, empty or collapsed NSW polygons stop before any spatial query', async t => {
  for (const invalid of [
    [],
    [
      [
        [1, 2],
        [2, 3],
        [1, 2],
        [1, 2],
      ],
    ],
    [
      [
        [1, 2],
        [2, 3],
        [1, 3],
        [3, 1],
      ],
    ],
  ]) {
    const requests = mockLayers(t, { [properties]: [nswProperty], ...areas }, invalid);
    const r = await searchProperties('2/1 George Street, Marrickville NSW 2204', 'all');
    assert.equal(r.unavailable, true);
    assert.deepEqual(r.candidates, []);
    assert.equal(requests.length, 1);
    t.mock.restoreAll();
  }
});

test('a Queensland postcode keeps the original four searches inside Queensland', async t => {
  const requests = mockLayers(t, {});
  await searchProperties('10 Main Street, Brisbane QLD 4000', 'all');
  assert.equal(requests.length, 4);
  assert.ok(requests.every(({ url }) => !url.includes('Vicmap') && !url.includes('nsw.gov.au')));
});

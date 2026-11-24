import { assessLots, lotIncomplete } from '../pages/popup/src/property-flood';
import { lookupRegionalFlood } from '../pages/popup/src/regional-flood';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StateParcel } from '../pages/popup/src/queensland-address';
import type { TestContext } from 'node:test';

const lot: StateParcel = { council: 'gold-coast', label: 'Civic Chamber', propertyId: 'chamber', lotPlan: '4SP148594' };
const ipswich: StateParcel = { ...lot, council: 'ipswich', lotPlan: '1SP349831' };
const ring = [
  [10, 10],
  [10, 20],
  [20, 10],
  [10, 10],
];
const hole = [
  [11, 11],
  [13, 11],
  [11, 13],
  [11, 11],
];
const parcelFeature = (lotPlan: string) => ({ attributes: { lotplan: lotPlan }, geometry: { rings: [ring, hole] } });
type Handler = (path: string, params: URLSearchParams) => Record<string, unknown>;
const mockLayers = (t: TestContext, handler: Handler) =>
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    const params = options.body as URLSearchParams;
    assert.equal(options.method, 'POST');
    const fields = params
      .get('outFields')!
      .split(',')
      .map(name => ({ name }));
    return Response.json({ fields, ...handler(new URL(url).pathname, params) });
  });
const geometryPage = (lotPlan: string) => ({
  features: [parcelFeature(lotPlan)],
  geometryType: 'esriGeometryPolygon',
  spatialReference: { wkid: 7856 },
});
const run = (p: StateParcel) => lookupRegionalFlood(p, new AbortController().signal);

test('Ipswich intersects every piece of the exact lot and preserves holes and confirmed partial results', async t => {
  mockLayers(t, (url, params) => {
    if (url.endsWith('/115/query')) {
      assert.match(params.get('where')!, /lga='Ipswich City'.*lotplan='1SP349831'/);
      return {
        ...geometryPage(ipswich.lotPlan),
        features: [
          parcelFeature(ipswich.lotPlan),
          { attributes: { lotplan: ipswich.lotPlan }, geometry: { rings: [ring] } },
        ],
      };
    }
    assert.equal(params.get('spatialRel'), 'esriSpatialRelIntersects');
    const rings = JSON.parse(params.get('geometry')!).rings;
    if (rings.length === 2) assert.deepEqual(rings[1], hole);
    if (url.endsWith('/12/query'))
      return rings.length === 2 ? { features: [] } : { features: [{ attributes: { featuretype: 'Floodline' } }] };
    return { error: { message: 'Timeout' } };
  });
  const [a] = await assessLots([ipswich], new AbortController().signal);
  assert.equal(a.kind, 'ipswich');
  if (a.kind !== 'ipswich') throw new Error();
  assert.equal(a.result.status, 'mapped');
  assert.match(a.result.findings[0].name, /1974/);
  assert.match(a.result.unavailableLayers[0], /2011/);
  assert.equal(lotIncomplete(a), true);
});

test('a missing, malformed or truncated cadastral boundary cannot give a clean historical result', async t => {
  let response: Record<string, unknown> = { features: [] };
  mockLayers(t, () => response);
  for (const bad of [
    { features: [] },
    { ...geometryPage('wrong') },
    { ...geometryPage(ipswich.lotPlan), exceededTransferLimit: true },
    { ...geometryPage(ipswich.lotPlan), spatialReference: { wkid: 4283 } },
    {
      ...geometryPage(ipswich.lotPlan),
      features: [{ attributes: { lotplan: ipswich.lotPlan }, geometry: { rings: [[[1, 2]]] } }],
    },
  ]) {
    response = bad;
    const result = await run(ipswich);
    assert.equal(result.status, 'unavailable');
    assert.deepEqual(result.unavailableLayers, ['Parcel boundary']);
  }
});

test('Gold Coast keeps depth bands, metres AHD and missing level records distinct', async t => {
  let levelRows: Record<string, unknown>[] = [{ LOTPLAN: lot.lotPlan, FLOODLVLDES: 3.10750008 }];
  let codes = [3, 1, 3];
  mockLayers(t, (url, params) => {
    if (url.endsWith('/115/query')) return geometryPage(lot.lotPlan);
    if (url.includes('Designated_Flood_Level')) {
      assert.equal(params.get('where'), "LOTPLAN='4SP148594'");
      return { objectIdFieldName: 'OBJECTID', features: levelRows.map(attributes => ({ attributes })) };
    }
    return { objectIdFieldName: 'OBJECTID', features: codes.map(gridcode => ({ attributes: { gridcode } })) };
  });
  const mapped = await run(lot);
  assert.deepEqual(mapped.findings.map(f => f.value).sort(), ['3.108 m AHD', '<30cm, 60cm to 1.2m'].sort());
  codes = [];
  levelRows = [];
  assert.equal((await run(lot)).status, 'unavailable');
  codes = [3, 88];
  const partial = await run(lot);
  assert.equal(partial.status, 'mapped');
  assert.equal(partial.unavailableLayers.length, 2);
  codes = [];
  levelRows = [{ LOTPLAN: lot.lotPlan, FLOODLVLDES: null }];
  assert.equal((await run(lot)).status, 'no-flags');
  levelRows = [{ LOTPLAN: 'OTHER', FLOODLVLDES: 2 }];
  assert.equal((await run(lot)).status, 'unavailable');
});

test('a successful empty search of both historical layers is different from an unavailable event', async t => {
  let truncate = false;
  mockLayers(t, url =>
    url.endsWith('/115/query')
      ? geometryPage(ipswich.lotPlan)
      : { features: [], exceededTransferLimit: truncate && url.endsWith('/14/query') },
  );
  assert.equal((await run(ipswich)).status, 'no-flags');
  truncate = true;
  assert.equal((await run(ipswich)).status, 'unavailable');
});

test('checks City of Gold Coast lot zero for the cadastral common property', async t => {
  const common = { ...lot, lotPlan: 'CPBUP12372', commonProperty: true as const };
  mockLayers(t, (url, params) => {
    if (url.endsWith('/115/query')) return geometryPage(common.lotPlan);
    if (url.includes('Designated_Flood_Level')) {
      assert.equal(params.get('where'), "LOTPLAN='0BUP12372'");
      return { features: [{ attributes: { LOTPLAN: '0BUP12372', FLOODLVLDES: 3.71199989 } }] };
    }
    return { features: [] };
  });
  const result = await run(common);
  assert.deepEqual(result.unavailableLayers, []);
  assert.equal(result.findings[0].value, '3.712 m AHD');
});

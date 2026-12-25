import { assessLots, lotIncomplete, lotStatus } from '../pages/popup/src/property-flood';
import { sesOverlap } from '../pages/popup/src/ses-tiles';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Parcel } from '../pages/popup/src/property-search';
import type { TestContext } from 'node:test';

const signal = new AbortController().signal;
const rings = [
  [
    [16820000, -4010000],
    [16820000, -4009980],
    [16820015, -4009980],
    [16820015, -4010000],
    [16820000, -4010000],
  ],
];
const sydney: Parcel = { council: 'sydney', label: 'Sydney', propertyId: '123', lga: 'SYDNEY', rings };
const melbourne: Parcel = { council: 'melbourne', label: 'Maribyrnong', propertyId: '1741286', lga: 'Maribyrnong' };
const vic = {
  prop_pfi: '1741286',
  propv_pfi: '2197571',
  propv_graphic_type: 'P',
  prop_lga_code: '341',
  prop_status: 'A',
};

const mapJson = (params: URLSearchParams, attributes: object[], geometry?: number[][][]) =>
  Response.json({
    objectIdFieldName: 'OBJECTID',
    geometryType: 'esriGeometryPolygon',
    spatialReference: { wkid: 102100, latestWkid: 3857 },
    fields: params
      .get('outFields')!
      .split(',')
      .map(name => ({ name })),
    features: attributes.map(attributes => ({ attributes, geometry: geometry ? { rings: geometry } : undefined })),
  });

const vicLayers = (
  t: TestContext,
  overlays: object[],
  touches: object[] = [],
  zones: object[] | null = [{ OBJECTID: 17, zone_code: 'GRZ1', zone_status: 'g' }],
  property = vic,
  extents: object[] | null = [],
  authorities: object[] = [{ OBJECTID: 5, CMA_NO: 7, CMANAME: 'Melbourne Water' }],
) => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, opts: RequestInit) => {
    const params = opts.body as URLSearchParams;
    calls.push(url);
    if (url.includes('Vicmap_Property_Address') && params.get('where')?.includes("prop_pfi='1741286'"))
      return mapJson(params, [property, property], rings);
    if (params.get('geometry') !== JSON.stringify({ rings }) || params.get('inSR') !== '3857')
      return new Response(null, { status: 400 });
    if (url.includes('/planning_flood_control/MapServer/')) {
      if (params.get('spatialRel') === 'esriSpatialRelTouches') return mapJson(params, []);
      if (url.endsWith('/0/query')) return mapJson(params, authorities);
      if (url.endsWith('/11/query') && extents) return mapJson(params, extents);
      if (url.endsWith('/8/query')) return mapJson(params, [{ OBJECTID_1: 301, AEP: 1 }]);
      return new Response(null, { status: 503 });
    }
    if (url.includes('Vicmap_Planning/FeatureServer/2/'))
      return mapJson(params, params.get('spatialRel') === 'esriSpatialRelTouches' ? touches : overlays);
    if (url.includes('Vicmap_Planning/FeatureServer/3/') && zones)
      return mapJson(params, params.get('spatialRel') === 'esriSpatialRelTouches' ? [] : zones);
    return new Response(null, { status: 503 });
  });
  return calls;
};
const code = (zone_code: string, OBJECTID: number) => ({ OBJECTID, zone_code, zone_status: 'g' });
const waterways = {
  OBJECTID: 1241,
  FLOOD_TYPE: 'Waterways',
  FLOOD_EVENT: '1PCT',
  MODELLING_SCENARIO: 'Existing Condition',
  MERGE_SRC: 'Flood_Extent_1PCT_Waterways',
};
const projectedCoast = {
  ...waterways,
  OBJECTID: 1,
  FLOOD_TYPE: 'Coastal_SLR_2100',
  MERGE_SRC: 'CC_Flood_Extent_1PCT_Coastal_SLR',
};

test('Melbourne separates current one-percent flood extents from planning controls and future projections', async t => {
  vicLayers(t, [code('LSIO', 2)], [], undefined, vic, [
    waterways,
    projectedCoast,
    { ...waterways, OBJECTID: 600, FLOOD_TYPE: 'Underground Drains', MERGE_SRC: 'Flood_Extent_1PCT_UGDrains' },
    { ...waterways, OBJECTID: 601, FLOOD_TYPE: '1PCT_Coastal', MERGE_SRC: 'Flood_Extent_1PCT_Coastal' },
    {
      ...waterways,
      OBJECTID: 602,
      MODELLING_SCENARIO: 'Yr 2100, RCP 8.5',
      MERGE_SRC: 'CC_Flood_Extent_1PCT_Waterways_2100',
    },
  ]);
  const [site] = await assessLots([melbourne], signal);
  assert.equal(site.kind, 'melbourne');
  assert.deepEqual(
    site.result.findings
      .filter(f => f.value === '1% annual chance')
      .map(f => f.name)
      .sort(),
    ['Coastal', 'Underground drains', 'Waterways'],
  );
  assert.ok(site.result.findings.some(f => f.value === 'LSIO'));
  assert.equal(lotIncomplete(site), false);
  t.mock.restoreAll();
  vicLayers(t, [], [], undefined, vic, [projectedCoast]);
  const [futureOnly] = await assessLots([melbourne], signal);
  assert.equal(lotStatus(futureOnly), 'no-flags');
});

test('modelled flooding without an overlay still counts and failures never erase a planning finding', async t => {
  vicLayers(t, [], [], undefined, vic, [waterways]);
  assert.equal(lotStatus((await assessLots([melbourne], signal))[0]), 'mapped');
  t.mock.restoreAll();
  vicLayers(t, [code('SBO', 4)], [], undefined, vic, null);
  const [partial] = await assessLots([melbourne], signal);
  assert.equal(lotStatus(partial), 'mapped');
  assert.equal(lotIncomplete(partial), true);
  t.mock.restoreAll();
  vicLayers(t, [], [], undefined, vic, [{ ...waterways, MERGE_SRC: 'unknown' }]);
  assert.equal(lotStatus((await assessLots([melbourne], signal))[0]), 'unavailable');
});

test('uses the catchment under the land and preserves a verified result on a two-authority boundary', async t => {
  const calls = vicLayers(t, [], [], undefined, vic, null, [
    { OBJECTID: 5, CMA_NO: 7, CMANAME: 'Melbourne Water' },
    { OBJECTID: 4, CMA_NO: 6, CMANAME: 'Goulburn Broken' },
  ]);
  const [site] = await assessLots([melbourne], signal);
  assert.equal(site.kind, 'melbourne');
  assert.equal(site.result.status, 'mapped');
  assert.equal(lotIncomplete(site), true);
  assert.ok(calls.some(url => url.includes('/planning_flood_control/MapServer/8/query')));
  assert.ok(site.result.findings.some(f => f.name.includes('Goulburn Broken')));
  t.mock.restoreAll();
  vicLayers(t, [], [], undefined, vic, [], []);
  assert.equal(lotStatus((await assessLots([melbourne], signal))[0]), 'unavailable');
});
test('Melbourne separates flood overlay schedules, an urban floodway zone and edge-only features', async t => {
  vicLayers(
    t,
    [code('LSIO1', 1), code('FO', 2), code('SBO2', 3), code('LSIO1', 4), code('RFO', 5)],
    [code('FO', 2)],
    [code('UFZ', 6)],
  );
  const [lot] = await assessLots([melbourne], signal);
  assert.equal(lot.kind, 'melbourne');
  assert.equal(lot.result.status, 'mapped');
  assert.deepEqual(lot.result.findings.map(f => f.value).sort(), ['LSIO1', 'RFO', 'SBO2', 'UFZ']);
  assert.deepEqual(lot.result.edgeOnly, ['FO']);
  assert.equal(lotIncomplete(lot), false);
});
test('a Vicmap base polygon is a site boundary, but unknown graphic types are not assessed', async t => {
  vicLayers(t, [code('SBO', 1)], [], undefined, { ...vic, propv_graphic_type: 'B' });
  const [site] = await assessLots([melbourne], signal);
  assert.equal(lotStatus(site), 'mapped');
  t.mock.restoreAll();
  const requests = vicLayers(t, [], [], undefined, { ...vic, propv_graphic_type: 'X' });
  const [unknown] = await assessLots([melbourne], signal);
  assert.equal(lotStatus(unknown), 'unavailable');
  assert.equal(requests.length, 1);
});
test('a neighbour’s zone touching only the boundary stays separate from a confirmed overlap', async t => {
  vicLayers(t, [code('SBO', 88)], [code('SBO', 88)]);
  const [lot] = await assessLots([melbourne], signal);
  assert.equal(lot.kind, 'melbourne');
  assert.equal(lot.result.status, 'no-flags');
  assert.deepEqual(lot.result.edgeOnly, ['SBO']);
});
test('a zone service failure preserves a verified overlay and marks the check incomplete', async t => {
  vicLayers(t, [code('LSIO', 2)], [], null);
  const [lot] = await assessLots([melbourne], signal);
  assert.equal(lotStatus(lot), 'mapped');
  assert.equal(lotIncomplete(lot), true);
});
test('missing zone coverage or an invalid boundary never gives a negative assessment', async t => {
  vicLayers(t, [], [], []);
  const [empty] = await assessLots([melbourne], signal);
  assert.equal(lotStatus(empty), 'unavailable');
  t.mock.restoreAll();
  const calls = vicLayers(t, [], [], [], { ...vic, prop_pfi: '7' });
  const [bad] = await assessLots([melbourne], signal);
  assert.equal(lotStatus(bad), 'unavailable');
  assert.equal(calls.length, 1);
});

// Synthetic MVT polygons, extent 4096. The site spans x 1238–1338 and y 2674–2808 in this tile.
const square = 'GiUKCFNGRF8xQUVQEhQYAyIQCeAS0CgakAMAANgEjwMADyiAIHgC';
const hole = 'GjQKCFNGRF8xQUVQEiMYAyIfCeAS0CgakAMAANgEjwMADwkomwQaAMIDwAIAAMEDDyiAIHgC';
const corner = 'GiIKCFNGRF8xQUVQEhEYAyINCZwThCoaKAAAMicADyiAIHgC';
const away = 'GiMKCFNGRF8xQUVQEhIYAyIOCQAAGvQDAAD0A/MDAA8ogCB4Ag==';
const nswLayers = (
  t: TestContext,
  tile: string | null,
  masked = false,
  planning: object[] = [],
  georges: 'mapped' | 'empty' | 'edge' | 'failed' = 'empty',
) => {
  const urls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string, opts: RequestInit) => {
    urls.push(url);
    if (url.includes('tiles.arcgis.com/')) {
      if (!url.endsWith('/tile/16/39325/60274.pbf')) return new Response(null, { status: 400 });
      if (url.includes('/SFD_1AEP/') && tile === null) return new Response(null, { status: 503 });
      const content = url.includes('/SFD_1AEP/') && tile ? Buffer.from(tile, 'base64') : null;
      return new Response(content, { headers: { 'content-type': 'application/octet-stream' } });
    }
    const params = opts.body as URLSearchParams;
    if (params.get('geometry') !== JSON.stringify({ rings })) return new Response(null, { status: 400 });
    if (url.includes('/Public_StudyMaskNSW/')) return mapJson(params, masked ? [{ State: 'NSW' }] : []);
    if (url.includes('/GRapp_FloodPotential/')) {
      if (georges === 'failed') return new Response(null, { status: 503 });
      if (georges === 'empty' || (georges === 'mapped' && params.get('spatialRel') === 'esriSpatialRelTouches'))
        return Response.json({ objectIdFieldName: 'FID', features: [] });
      return mapJson(params, [{ FID: 1, Catchment: 'GR', Name: 'Potential Flooding' }]);
    }
    if (url.includes('/Planning_Portal_Hazard/MapServer/230/'))
      return mapJson(params, params.get('spatialRel') === 'esriSpatialRelTouches' ? [] : planning);
    return new Response(null, { status: 404 });
  });
  return urls;
};
test('Sydney tests the land against SES vector polygons, including small overlaps away from the centre', async t => {
  for (const tile of [square, corner]) {
    nswLayers(t, tile);
    const [lot] = await assessLots([sydney], signal);
    assert.equal(lot.kind, 'sydney');
    assert.equal(lot.result.status, 'mapped');
    assert.match(lot.result.findings[0].name, /1%/);
    assert.equal(lotIncomplete(lot), false);
    t.mock.restoreAll();
  }
});
test('a hole or a nearby SES feature in the same tile does not mark the property', async t => {
  for (const tile of [hole, away, '']) {
    nswLayers(t, tile);
    const [lot] = await assessLots([sydney], signal);
    assert.equal(lotStatus(lot), 'no-flags');
    t.mock.restoreAll();
  }
});
test('the NSW SES no-information mask gives limited coverage and keeps planning evidence', async t => {
  nswLayers(t, '', true);
  const [missing] = await assessLots([sydney], signal);
  assert.equal(missing.kind, 'sydney');
  assert.equal(missing.result.coverageGap, true);
  assert.equal(lotStatus(missing), 'unavailable');
  t.mock.restoreAll();
  nswLayers(t, '', true, [{ OBJECTID: 12, LAY_CLASS: 'Flood Planning Area', EPI_NAME: 'Example Plan' }]);
  const [positive] = await assessLots([sydney], signal);
  assert.equal(positive.kind, 'sydney');
  assert.equal(positive.result.status, 'mapped');
  assert.ok(positive.result.findings.some(f => f.value.includes('Flood Planning Area')));
  assert.equal(lotIncomplete(positive), true);
});
test('the NSW SES Georges River map can show potential flooding inside a statewide data gap', async t => {
  const calls = nswLayers(t, '', true, [], 'mapped');
  const [local] = await assessLots([{ ...sydney, lga: 'LIVERPOOL' }], signal);
  assert.equal(local.kind, 'sydney');
  assert.equal(local.result.coverageGap, true);
  assert.equal(local.result.status, 'mapped');
  assert.ok(local.result.findings.some(f => f.name.includes('Georges River')));
  assert.equal(lotIncomplete(local), true);
  const before = calls.length;
  await assessLots([sydney], signal);
  assert.ok(!calls.slice(before).some(url => url.includes('GRapp_')));
});

test('a missing Georges River map, an empty response and boundary-only contact remain distinct', async t => {
  for (const state of ['empty', 'edge', 'failed'] as const) {
    nswLayers(t, '', false, [], state);
    const [local] = await assessLots([{ ...sydney, lga: 'BAYSIDE' }], signal);
    assert.equal(local.kind, 'sydney');
    assert.equal(local.result.status, state === 'failed' ? 'unavailable' : 'no-flags');
    assert.equal(local.result.edgeOnly.length, state === 'edge' ? 1 : 0);
    assert.equal(local.result.unavailableLayers.length, state === 'failed' ? 1 : 0);
    t.mock.restoreAll();
  }
});

test('an error or unreadable vector tile cannot be reported as a completed empty check', async t => {
  for (const data of [null, 'Z2FyYmFnZQ==']) {
    nswLayers(t, data);
    const [lot] = await assessLots([sydney], signal);
    assert.equal(lot.kind, 'sydney');
    assert.equal(lot.result.status, 'unavailable');
    assert.ok(lot.result.unavailableLayers.some(n => n.includes('1%')));
    t.mock.restoreAll();
  }
});
test('SES checks a second part of a site even when a different tile fails, and rejects an incomplete negative', async t => {
  const other = rings[0].map(([x, y]) => [x - 612, y]);
  const calls: string[] = [];
  let hit = true;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(url);
    if (url.endsWith('/60273.pbf')) return new Response(null, { status: 503 });
    return new Response(hit ? Buffer.from(square, 'base64') : null, {
      headers: { 'content-type': 'application/octet-stream' },
    });
  });
  assert.equal(await sesOverlap('SFD_1AEP', [other, ...rings], signal), true);
  assert.equal(calls.length, 2);
  hit = false;
  await assert.rejects(sesOverlap('SFD_1AEP', [other, ...rings], signal));
});

test('large sites use a published lower zoom within the tile budget, never a truncated outline', async t => {
  const calls: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(url);
    return new Response(null, { headers: { 'content-type': 'application/octet-stream' } });
  });
  const large = (size: number) => [
    [
      [0, 0],
      [0, size],
      [size, size],
      [size, 0],
      [0, 0],
    ],
  ];
  assert.equal(await sesOverlap('SFD_PMF', large(2800), signal), false);
  assert.ok(calls.length > 1 && calls.length <= 16 && calls.every(url => url.includes('/tile/15/')));
  calls.length = 0;
  await assert.rejects(sesOverlap('SFD_PMF', large(50000), signal));
  assert.equal(calls.length, 0);
});

test('an empty footprint blocks all map requests', async t => {
  const calls = nswLayers(t, '');
  const [lot] = await assessLots([{ ...sydney, rings: [] }], signal);
  assert.equal(lotStatus(lot), 'unavailable');
  assert.deepEqual(calls, []);
});

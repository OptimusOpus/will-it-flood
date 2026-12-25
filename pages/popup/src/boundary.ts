import { queryFeatures, validRings } from './arcgis';
import type { Attributes } from './arcgis';

type Rings = number[][][];

const signedArea = (ring: number[][]) => {
  const [x0, y0] = ring[0];
  let area = 0;
  for (let i = 1; i < ring.length; i++) {
    const [x, y] = ring[i - 1];
    const [nextX, nextY] = ring[i];
    area += (x - x0) * (nextY - y0) - (nextX - x0) * (y - y0);
  }
  return area / 2;
};

// Some services silently ignore an empty polygon and return the entire layer.
const checkedBoundary = (rings: Rings | undefined): Rings => {
  if (!rings || !validRings(rings)) throw new Error('Invalid property boundary.');
  for (const ring of rings) {
    const area = signedArea(ring);
    if (!Number.isFinite(area) || area === 0) throw new Error('Invalid property boundary.');
  }
  return rings;
};

const polygonRecords = async (layer: string, where: string, outFields: string, signal: AbortSignal) => {
  const { features, wkid, geometryType } = await queryFeatures(
    layer,
    { where, outFields, returnGeometry: 'true', outSR: '3857' },
    signal,
    true,
  );
  // ArcGIS uses 102100 as the legacy identifier for Web Mercator.
  if (features.length && (geometryType !== 'esriGeometryPolygon' || (wkid !== 3857 && wkid !== 102100)))
    throw new Error('Unexpected property projection.');
  return features.map(({ attributes, geometry }) => ({ attributes, rings: checkedBoundary(geometry?.rings) }));
};

const spatialQuery = (rings: Rings) => ({
  geometry: JSON.stringify({ rings: checkedBoundary(rings) }),
  geometryType: 'esriGeometryPolygon',
  inSR: '3857',
  spatialRel: 'esriSpatialRelIntersects',
  returnGeometry: 'false',
});

// Planning boundaries often run along lot lines. Subtract only the features that
// touch the edge, keeping overlaps from other features with the same code.
const overlayQuery = async (
  layer: string,
  rings: Rings,
  where: string,
  fields: string,
  signal: AbortSignal,
  idField = 'OBJECTID',
) => {
  const params = { ...spatialQuery(rings), where, outFields: fields ? idField + ',' + fields : idField };
  const { features } = await queryFeatures(layer, params, signal, true);
  const rows = features.map(f => f.attributes);
  if (rows.some(row => !Number.isSafeInteger(row[idField]))) throw new Error('Invalid overlay feature.');
  const excludeEdges = async (matches: Attributes[]) => {
    const edges = new Set<unknown>();
    if (matches.length) {
      const touches = await queryFeatures(layer, { ...params, spatialRel: 'esriSpatialRelTouches' }, signal, true);
      for (const { attributes: row } of touches.features) {
        if (!rows.some(r => r[idField] === row[idField])) throw new Error('Inconsistent boundary check.');
        edges.add(row[idField]);
      }
    }
    return {
      covering: matches.filter(r => !edges.has(r[idField])),
      touching: matches.filter(r => edges.has(r[idField])),
    };
  };
  return { rows, excludeEdges };
};

export { checkedBoundary, overlayQuery, polygonRecords, spatialQuery };
export type { Rings };

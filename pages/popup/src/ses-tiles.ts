import { checkedBoundary } from './boundary';
import { classifyRings, VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { intersection, xor } from 'polyclip-ts';
import type { Rings } from './boundary';

const sesLayers = {
  SFD_1AEP: '1% annual chance',
  SFD_PMF: 'Probable maximum flood',
  SFD_Flood_History: 'Historical flood extent',
};
type SesLayer = keyof typeof sesLayers;

const base = 'https://tiles.arcgis.com/tiles/ote4BhoDTJeZCJbh/arcgis/rest/services/';
const halfWorld = 6378137 * Math.PI;
const tileWidth = (zoom: number) => (2 * halfWorld) / 2 ** zoom;
type Point = [number, number];
type Tile = { x: number; y: number; zoom: number };

// SES publishes vector map tiles, not property records. The tile origin is top left.
// Check every tile beneath the land, including properties crossing a tile boundary.
const tilesFor = (rings: Rings, zoom = 16): Tile[] => {
  const tileSize = tileWidth(zoom);
  const tiles = new Map<string, Tile>();
  for (const ring of rings) {
    let left = Infinity,
      top = Infinity,
      right = -Infinity,
      bottom = -Infinity;
    for (const [x, y] of ring) {
      const column = Math.floor((x + halfWorld) / tileSize);
      const row = Math.floor((halfWorld - y) / tileSize);
      left = Math.min(left, column);
      top = Math.min(top, row);
      right = Math.max(right, column);
      bottom = Math.max(bottom, row);
    }
    if (left < 0 || top < 0 || right >= 2 ** zoom || bottom >= 2 ** zoom) throw new Error('Invalid tile coordinates.');
    for (let x = left; x <= right; x++)
      for (let y = top; y <= bottom; y++) {
        tiles.set(x + '/' + y, { x, y, zoom });
        // Keep all of a large site in view. Level 14 is about 0.6 projected metres per tile coordinate.
        if (tiles.size > 16) {
          if (zoom > 14) return tilesFor(rings, zoom - 1);
          throw new Error('Property too large for a detailed tile check.');
        }
      }
  }
  return [...tiles.values()];
};

const overlapsTile = async (name: SesLayer, { x, y, zoom }: Tile, rings: Rings, signal: AbortSignal) => {
  const tileSize = tileWidth(zoom);
  const url = base + name + '/VectorTileServer/tile/' + zoom + '/' + y + '/' + x + '.pbf';
  const response = await fetch(url, { credentials: 'omit', signal });
  if (response.status !== 200 || !response.headers.get('content-type')?.startsWith('application/octet-stream'))
    throw new Error('Unexpected NSW SES map response.');
  const data = new Uint8Array(await response.arrayBuffer());
  // This service returns HTTP 200 with a zero-byte tile for empty parts of the map.
  // A separate query to the SES no-information layer determines study coverage.
  if (!data.length) return false;
  const layer = new VectorTile(new PbfReader(data)).layers[name];
  if (!layer?.length || !(layer.extent > 0)) throw new Error('Unexpected NSW SES map layer.');
  const boundaries = rings.map(ring =>
    ring.map(
      ([east, north]): Point => [
        ((east + halfWorld) / tileSize - x) * layer.extent,
        ((halfWorld - north) / tileSize - y) * layer.extent,
      ],
    ),
  );
  // Esri multipart boundaries may list inner rings separately. Even-odd fill preserves holes.
  const site = boundaries.length === 1 ? boundaries : xor([boundaries[0]], ...boundaries.slice(1).map(ring => [ring]));
  if (!site.length) throw new Error('Empty property outline.');
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    if (feature.type !== 3) throw new Error('Expected a flood polygon.');
    const polygons = classifyRings(feature.loadGeometry());
    if (!polygons.length) throw new Error('Missing flood geometry.');
    for (const polygon of polygons) {
      const flood = polygon.map(ring => ring.map(({ x, y }): Point => [x, y]));
      if (intersection(site, flood).length) return true;
    }
  }
  return false;
};

const sesOverlap = async (name: SesLayer, rings: Rings, signal: AbortSignal) => {
  const tiles = tilesFor(checkedBoundary(rings));
  let incomplete = false;
  for (const tile of tiles) {
    signal.throwIfAborted();
    try {
      if (await overlapsTile(name, tile, rings, signal)) return true;
    } catch {
      signal.throwIfAborted();
      // One verified hit is sufficient. A negative requires every tile.
      incomplete = true;
    }
  }
  if (incomplete) throw new Error('Missing NSW SES map tiles.');
  return false;
};

export { sesLayers, sesOverlap };
export type { SesLayer };

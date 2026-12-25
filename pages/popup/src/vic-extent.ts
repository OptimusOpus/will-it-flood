import { overlayQuery } from './boundary';
import type { Attributes } from './arcgis';
import type { Rings } from './boundary';

const floodControl = 'https://spatial.planning.vic.gov.au/server/rest/services/planning_flood_control/MapServer/';

// Layers under the "1% AEP Flood Extent" group near metropolitan Melbourne.
// Catchment boundaries can cross council boundaries, including in the Yarra Ranges.
const authorities = new Map([
  ['Melbourne Water', 11],
  ['Corangamite', 10],
  ['Goulburn Broken', 8],
  ['North Central', 6],
  ['West Gippsland', 4],
]);
const presentDay = new Map([
  ['Flood_Extent_1PCT_Waterways', { type: 'Waterways', name: 'Waterways' }],
  ['Flood_Extent_1PCT_UGDrains', { type: 'Underground Drains', name: 'Underground drains' }],
  ['Flood_Extent_1PCT_Coastal', { type: '1PCT_Coastal', name: 'Coastal' }],
]);

const existingFlood = (row: Attributes) => {
  // Even the 2100 coastal projection has MODELLING_SCENARIO = 'Existing Condition'.
  // Exclude climate-change sources and positively identify each current source.
  const source = String(row.MERGE_SRC);
  if (source.startsWith('CC_Flood_Extent_')) return;
  const match = presentDay.get(source);
  if (
    !match ||
    row.FLOOD_TYPE !== match.type ||
    row.FLOOD_EVENT !== '1PCT' ||
    row.MODELLING_SCENARIO !== 'Existing Condition'
  )
    throw new Error('Unrecognised Melbourne Water flood scenario.');
  return match.name;
};

const checkExtent = async (authority: string, rings: Rings, signal: AbortSignal) => {
  const layer = authorities.get(authority);
  if (!layer) throw new Error('No matching catchment map.');
  const fields =
    layer === 11 ? 'FLOOD_TYPE,FLOOD_EVENT,MODELLING_SCENARIO,MERGE_SRC' : layer === 8 || layer === 6 ? 'AEP' : '';
  const { rows, excludeEdges } = await overlayQuery(
    floodControl + layer,
    rings,
    '1=1',
    fields,
    signal,
    layer === 8 ? 'OBJECTID_1' : 'OBJECTID',
  );
  const labels = new Map<Attributes, string>();
  for (const row of rows) {
    if ((layer === 8 && row.AEP !== 1) || (layer === 6 && row.AEP !== '1%'))
      throw new Error('Unconfirmed flood scenario.');
    const name = layer === 11 ? existingFlood(row) : authority + ' CMA';
    if (name) labels.set(row, name);
  }
  const { covering, touching } = await excludeEdges([...labels.keys()]);
  const overlaps = new Set(covering.map(row => labels.get(row)!));
  const contact = new Set(touching.map(row => labels.get(row)!));
  return {
    findings: [...overlaps].sort().map(name => ({ name, value: '1% annual chance' })),
    edgeOnly: [...contact].filter(name => !overlaps.has(name)).map(name => name + ' (1%)'),
  };
};

const victoriaExtents = async (rings: Rings, signal: AbortSignal) => {
  const { rows, excludeEdges } = await overlayQuery(floodControl + '0', rings, '1=1', 'CMANAME', signal);
  const coverage = rows.length > 1 ? (await excludeEdges(rows)).covering : rows;
  if (!coverage.length || coverage.some(row => typeof row.CMANAME !== 'string')) throw new Error('Missing catchment.');
  const catchments = [...new Set(coverage.map(row => String(row.CMANAME)))];
  const responses = await Promise.allSettled(catchments.map(name => checkExtent(name, rings, signal)));
  return {
    findings: responses.flatMap(r => (r.status === 'fulfilled' ? r.value.findings : [])),
    edgeOnly: responses.flatMap(r => (r.status === 'fulfilled' ? r.value.edgeOnly : [])),
    unavailableLayers: responses.flatMap((r, i) =>
      r.status === 'rejected' ? [catchments[i] + ' 1% flood extent'] : [],
    ),
  };
};

export { victoriaExtents };

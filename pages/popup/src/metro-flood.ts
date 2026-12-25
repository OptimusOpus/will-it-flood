import { queryFeatures } from './arcgis';
import { checkedBoundary, overlayQuery, spatialQuery } from './boundary';
import { melbourneBoundary, vicmap } from './melbourne-address';
import { sesLayers, sesOverlap } from './ses-tiles';
import { georgesRiverAreas } from './sydney-sources';
import { victoriaExtents } from './vic-extent';
import type { Rings } from './boundary';
import type { MelbourneParcel } from './melbourne-address';
import type { SesLayer } from './ses-tiles';
import type { SydneyParcel } from './sydney-address';

type Finding = { name: string; value: string };
type MetroFloodResult = {
  status: 'mapped' | 'no-flags' | 'unavailable';
  findings: Finding[];
  edgeOnly: string[];
  unavailableLayers: string[];
  coverageGap: boolean;
};
type CheckResult = Partial<Omit<MetroFloodResult, 'status'>>;
type Check = { name: string; run: () => Promise<CheckResult> };

const controls: Record<string, string> = {
  FO: 'Floodway Overlay',
  LSIO: 'Land Subject to Inundation Overlay',
  RFO: 'Rural Floodway Overlay',
  SBO: 'Special Building Overlay',
  UFZ: 'Urban Floodway Zone',
};
const vicPlan = vicmap + 'Planning/FeatureServer/';
const nswPlan =
  'https://mapprod3.environment.nsw.gov.au/arcgis/rest/services/ePlanning/Planning_Portal_Hazard/MapServer/230';
const ses = 'https://services1.arcgis.com/ote4BhoDTJeZCJbh/arcgis/rest/services/';
const studyMask = ses + 'Public_StudyMaskNSW/FeatureServer/0';
const georgesRiver = 'Georges River (2021)';

const victoriaCheck = async (zones: boolean, rings: Rings, signal: AbortSignal) => {
  const filter = zones
    ? "zone_status='g'"
    : "zone_status='g' AND (zone_code LIKE 'LSIO%' OR zone_code LIKE 'SBO%' OR zone_code LIKE 'FO%' OR zone_code LIKE 'RFO%')";
  const { rows, excludeEdges } = await overlayQuery(
    vicPlan + (zones ? '3' : '2'),
    rings,
    filter,
    'zone_code,zone_status',
    signal,
  );
  // The zones layer should also cover a property with an ordinary residential zone.
  if (zones && !rows.length) throw new Error('Missing planning scheme coverage.');
  const matches = rows.filter(row => {
    if (row.zone_status !== 'g' || typeof row.zone_code !== 'string' || !row.zone_code.trim())
      throw new Error('Unexpected planning control.');
    if (zones && !row.zone_code.startsWith('UFZ')) return false;
    if (!(zones ? /^UFZ\d*$/ : /^(?:LSIO|SBO|R?FO)\d*$/).test(row.zone_code)) throw new Error('Unknown flood control.');
    return true;
  });
  const { covering, touching } = await excludeEdges(matches);
  const codes = new Set(covering.map(row => String(row.zone_code)));
  const edgeOnly = [...new Set(touching.map(row => String(row.zone_code)))].filter(code => !codes.has(code));
  const findings = [...codes].sort().map(value => ({ name: controls[value.replace(/\d+$/, '')], value }));
  return { findings, edgeOnly };
};

const nswPlanning = async (rings: Rings, signal: AbortSignal) => {
  const { rows, excludeEdges } = await overlayQuery(
    nswPlan,
    rings,
    "LAY_CLASS LIKE '%Flood%'",
    'LAY_CLASS,EPI_NAME',
    signal,
  );
  if (
    rows.some(
      r =>
        typeof r.LAY_CLASS !== 'string' ||
        !r.LAY_CLASS.includes('Flood') ||
        typeof r.EPI_NAME !== 'string' ||
        !r.EPI_NAME,
    )
  )
    throw new Error('Unknown NSW flood planning class.');
  const { covering, touching } = await excludeEdges(rows);
  return {
    findings: covering.map(r => ({ name: String(r.EPI_NAME), value: String(r.LAY_CLASS) })),
    edgeOnly: touching.map(r => String(r.LAY_CLASS)),
  };
};

const georgesRiverCheck = async (rings: Rings, signal: AbortSignal) => {
  const { rows, excludeEdges } = await overlayQuery(
    ses + 'GRapp_FloodPotential/FeatureServer/0',
    rings,
    '1=1',
    'Catchment,Name',
    signal,
    'FID',
  );
  if (rows.some(row => row.Catchment !== 'GR' || row.Name !== 'Potential Flooding'))
    throw new Error('Unexpected Georges River flood layer.');
  const { covering, touching } = await excludeEdges(rows);
  return {
    findings: covering.length ? [{ name: georgesRiver, value: 'Potential flooding' }] : [],
    edgeOnly: touching.length && !covering.length ? [georgesRiver] : [],
  };
};

const sydneyChecks = ({ rings, lga }: SydneyParcel, signal: AbortSignal): Check[] => [
  ...(Object.keys(sesLayers) as SesLayer[]).map(key => ({
    name: sesLayers[key],
    run: async () => ({
      findings: (await sesOverlap(key, rings, signal))
        ? [{ name: sesLayers[key], value: key === 'SFD_Flood_History' ? 'Historical' : 'Modelled' }]
        : [],
    }),
  })),
  { name: 'NSW flood planning map', run: () => nswPlanning(rings, signal) },
  ...(georgesRiverAreas.has(lga) ? [{ name: georgesRiver, run: () => georgesRiverCheck(rings, signal) }] : []),
  {
    name: 'NSW SES study coverage',
    run: async () => {
      const { features } = await queryFeatures(studyMask, { ...spatialQuery(rings), outFields: 'State' }, signal, true);
      if (features.some(f => f.attributes.State !== 'NSW')) throw new Error('Unrecognised coverage record.');
      // This is the hatched “No Flood Information Available” layer in Local Flood Insights.
      return { coverageGap: features.length > 0 };
    },
  },
];

const lookupMetroFlood = async (
  parcel: MelbourneParcel | SydneyParcel,
  signal: AbortSignal,
): Promise<MetroFloodResult> => {
  const request = AbortSignal.any([signal, AbortSignal.timeout(25000)]);
  const result: MetroFloodResult = {
    status: 'unavailable',
    findings: [],
    unavailableLayers: [],
    edgeOnly: [],
    coverageGap: false,
  };
  let rings: Rings;
  try {
    rings = checkedBoundary(parcel.council === 'melbourne' ? await melbourneBoundary(parcel, request) : parcel.rings);
  } catch {
    signal.throwIfAborted();
    result.unavailableLayers.push('Property boundary');
    return result;
  }
  const checks: Check[] =
    parcel.council === 'sydney'
      ? sydneyChecks(parcel, request)
      : [
          { name: 'Flood overlays', run: () => victoriaCheck(false, rings, request) },
          { name: 'Urban Floodway Zone', run: () => victoriaCheck(true, rings, request) },
          { name: '1% annual chance flood extent', run: () => victoriaExtents(rings, request) },
        ];
  const responses = await Promise.allSettled(checks.map(c => c.run()));
  signal.throwIfAborted();
  for (const [i, response] of responses.entries()) {
    if (response.status === 'rejected') {
      result.unavailableLayers.push(checks[i].name);
      continue;
    }
    const { coverageGap, edgeOnly, findings, unavailableLayers } = response.value;
    if (unavailableLayers) result.unavailableLayers.push(...unavailableLayers);
    if (coverageGap) result.coverageGap = true;
    if (edgeOnly) result.edgeOnly.push(...edgeOnly);
    for (const finding of findings ?? []) {
      if (!result.findings.some(f => f.name === finding.name && f.value === finding.value))
        result.findings.push(finding);
    }
  }
  if (result.findings.length) result.status = 'mapped';
  else if (!result.coverageGap && !result.unavailableLayers.length) result.status = 'no-flags';
  return result;
};

export { lookupMetroFlood };
export type { MetroFloodResult };

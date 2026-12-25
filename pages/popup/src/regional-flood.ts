import { queryFeatures, sqlString, validRings } from './arcgis';
import { cadastre, parcelWhere, stateServices } from './queensland-address';
import type { StateParcel } from './queensland-address';

const regionalMaps = {
  sydney: { name: 'NSW Flood Data Portal', url: 'https://flooddata.ses.nsw.gov.au/' },
  melbourne: { name: 'VicPlan', url: 'https://mapshare.vic.gov.au/vicplan/' },
  ipswich: { name: 'Ipswich Historical Flood Maps', url: 'https://maps.ipswich.qld.gov.au/flood' },
  'gold-coast': {
    name: 'Gold Coast flood planning map',
    url: 'https://experience.arcgis.com/experience/ba07225a09dc4021910508093d482c2a',
  },
};
const ipswichPlan = 'https://ipswich.isoplan.com.au/eplan/';
const goldCoastReport =
  'https://www.goldcoast.qld.gov.au/Planning-building/Buying-and-selling-property/Mapping-search/Flood-level-search';

type RegionalFloodResult = {
  status: 'mapped' | 'no-flags' | 'unavailable';
  findings: { name: string; value: string }[];
  unavailableLayers: string[];
};
const floodlines = stateServices + '/InlandWaters/FloodLines/MapServer';
const depthLayer =
  'https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/arcgis/rest/services/Flood_Depth_City_Plan_Version_6_update1/FeatureServer/0';
const levelLayer =
  'https://services.arcgis.com/3vStCH7NDoBOZ5zn/arcgis/rest/services/Designated_Flood_Level_for_Residential_Buildings/FeatureServer/0';
const depthBands = ['<30cm', '30cm to 60cm', '60cm to 1.2m', '1.2m to 1.5m', '1.5m to 2.0m', '>2.0m'];
const historyLayers = [
  { name: 'January 1974 · Brisbane and Bremer Rivers', url: floodlines + '/12' },
  { name: 'January 2011 · Queensland towns', url: floodlines + '/14' },
];

const boundaries = async (parcel: StateParcel, signal: AbortSignal) => {
  const { features, wkid, geometryType } = await queryFeatures(
    cadastre,
    {
      where: parcelWhere(parcel.council) + ' AND lotplan=' + sqlString(parcel.lotPlan),
      outFields: 'lotplan',
      returnGeometry: 'true',
      outSR: '7856',
    },
    signal,
  );
  if (!features.length || wkid !== 7856 || geometryType !== 'esriGeometryPolygon')
    throw new Error('Missing parcel boundary.');
  const polygons = new Set<string>();
  for (const { attributes, geometry } of features) {
    if (attributes.lotplan !== parcel.lotPlan || !validRings(geometry?.rings))
      throw new Error('Invalid parcel boundary.');
    polygons.add(JSON.stringify({ rings: geometry!.rings }));
  }
  return polygons;
};

const designatedLevel = async (parcel: StateParcel, signal: AbortSignal) => {
  // The City's property layer represents cadastral CP (common property) as lot 0.
  const lotPlan = parcel.commonProperty ? parcel.lotPlan.replace(/^CP(?=[A-Z]+\d+$)/, '0') : parcel.lotPlan;
  const { features } = await queryFeatures(
    levelLayer,
    {
      where: 'LOTPLAN=' + sqlString(lotPlan),
      outFields: 'LOTPLAN,FLOODLVLDES',
      returnGeometry: 'false',
      returnDistinctValues: 'true',
    },
    signal,
    true,
  );
  // The City's map gives a null level on an existing record a specific meaning.
  // A lot missing entirely (for example, after subdivision) has no such assessment.
  if (!features.length) throw new Error('No matching flood level record.');
  const levels = new Set<number>();
  for (const { attributes } of features) {
    if (attributes.LOTPLAN !== lotPlan) throw new Error('Unexpected lot on the flood level record.');
    if (attributes.FLOODLVLDES === null) continue;
    if (typeof attributes.FLOODLVLDES !== 'number' || !Number.isFinite(attributes.FLOODLVLDES))
      throw new Error('Unknown designated flood level.');
    levels.add(attributes.FLOODLVLDES);
  }
  return [...levels].sort((a, b) => a - b).map(level => Number(level.toFixed(3)) + ' m AHD');
};

const lookupRegionalFlood = async (parcel: StateParcel, signal: AbortSignal): Promise<RegionalFloodResult> => {
  const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(25000)]);
  const findings: RegionalFloodResult['findings'] = [];
  const unavailable = new Set<string>();
  const levelName = 'Designated Flood Level for Residential Buildings';
  const lookupLevel = async () => {
    if (parcel.council !== 'gold-coast') return;
    try {
      const levels = await designatedLevel(parcel, requestSignal);
      if (levels.length) findings.push({ name: levelName, value: levels.join(', ') });
    } catch {
      unavailable.add(levelName);
    }
  };
  const lookupExtents = async () => {
    let polygons: Set<string>;
    try {
      polygons = await boundaries(parcel, requestSignal);
    } catch {
      unavailable.add('Parcel boundary');
      return;
    }
    const depth = parcel.council === 'gold-coast';
    const layers = depth ? [{ name: 'Modelled flood depth', url: depthLayer }] : historyLayers;
    const field = depth ? 'gridcode' : 'featuretype';
    const values = await Promise.all(
      layers.map(async layer => {
        const bands = new Set<number>();
        for (const geometry of polygons) {
          try {
            const { features } = await queryFeatures(
              layer.url,
              {
                geometry,
                geometryType: 'esriGeometryPolygon',
                inSR: '7856',
                spatialRel: 'esriSpatialRelIntersects',
                outFields: field,
                returnGeometry: 'false',
                returnDistinctValues: 'true',
              },
              requestSignal,
              depth,
            );
            for (const { attributes } of features) {
              const value = attributes[field];
              if (
                depth &&
                typeof value === 'number' &&
                Number.isInteger(value) &&
                value >= 1 &&
                value <= depthBands.length
              )
                bands.add(value);
              else if (!depth && value === 'Floodline') bands.add(0);
              else unavailable.add(layer.name);
            }
          } catch {
            unavailable.add(layer.name);
          }
        }
        if (!bands.size) return [];
        return [
          {
            name: layer.name,
            value: depth
              ? [...bands]
                  .sort((a, b) => a - b)
                  .map(code => depthBands[code - 1])
                  .join(', ')
              : 'Historical extent intersects this lot',
          },
        ];
      }),
    );
    findings.push(...values.flat());
  };
  await Promise.all([lookupExtents(), lookupLevel()]);
  signal.throwIfAborted();
  return {
    status: findings.length ? 'mapped' : unavailable.size ? 'unavailable' : 'no-flags',
    findings,
    unavailableLayers: [...unavailable],
  };
};

export { goldCoastReport, ipswichPlan, lookupRegionalFlood, regionalMaps };
export type { RegionalFloodResult };

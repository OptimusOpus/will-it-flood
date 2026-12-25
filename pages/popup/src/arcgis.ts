type Attributes = Record<string, unknown>;
type Feature = { attributes: Attributes; geometry?: { rings?: number[][][] } };

const queryFeatures = async (
  layer: string,
  params: Record<string, string>,
  signal: AbortSignal,
  allowEmptyFeatureService = false,
) => {
  // A complex cadastral polygon can exceed a browser or proxy's GET URL limit.
  const response = await fetch(layer + '/query', {
    method: 'POST',
    body: new URLSearchParams({ f: 'json', ...params }),
    credentials: 'omit',
    signal,
  });
  if (!response.ok) throw new Error('Council map service unavailable.');
  const page = await response.json();
  if (page?.error || page?.exceededTransferLimit || !Array.isArray(page?.features)) {
    throw new Error('Incomplete Council map response.');
  }
  const features: Feature[] = page.features;
  const fields = params.outFields.split(',');
  // Hosted feature services sometimes omit fields on a successful empty page.
  const idField = fields.includes('FID') ? 'FID' : 'OBJECTID';
  if (
    (!(allowEmptyFeatureService && features.length === 0 && page.objectIdFieldName === idField) &&
      !fields.every(field => page.fields?.some((entry: { name: string }) => entry?.name === field))) ||
    !features.every(feature => feature?.attributes && fields.every(field => Object.hasOwn(feature.attributes, field)))
  ) {
    throw new Error('Unexpected Council map fields.');
  }
  return { features, geometryType: page.geometryType, wkid: page.spatialReference?.wkid };
};

const validRings = (rings: number[][][] | undefined) =>
  Array.isArray(rings) &&
  rings.length > 0 &&
  rings.every(
    ring =>
      Array.isArray(ring) &&
      ring.length >= 4 &&
      ring.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)) &&
      ring[0][0] === ring.at(-1)?.[0] &&
      ring[0][1] === ring.at(-1)?.[1],
  );

const sqlString = (value: string) => "'" + value.replaceAll("'", "''") + "'";

export { queryFeatures, sqlString, validRings };
export type { Attributes };

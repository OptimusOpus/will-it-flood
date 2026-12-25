import { titleCase } from './address-input';
import { georgesRiverAreas, sydneySources } from './sydney-sources';
import type { MelbourneParcel } from './melbourne-address';
import type { MetroFloodResult } from './metro-flood';
import type { SydneyParcel } from './sydney-address';

const sesMap = (parcel: SydneyParcel, webmap = '293639a9fcc04d80a8a85f7beb8b395e') => {
  let west = Infinity,
    east = -Infinity,
    south = Infinity,
    north = -Infinity;
  for (const ring of parcel.rings) {
    for (const [x, y] of ring) {
      west = Math.min(west, x);
      east = Math.max(east, x);
      south = Math.min(south, y);
      north = Math.max(north, y);
    }
  }
  const x = (west + east) / 2;
  const y = (south + north) / 2;
  const lon = ((x / 6378137) * 180) / Math.PI;
  const lat = (Math.atan(Math.sinh(y / 6378137)) * 180) / Math.PI;
  return (
    'https://www.arcgis.com/apps/mapviewer/index.html?webmap=' +
    webmap +
    '&center=' +
    lon.toFixed(5) +
    ',' +
    lat.toFixed(5) +
    '&level=16'
  );
};

const MetroFloodDetails = ({
  parcel,
  result,
  headingId,
  retry,
}: {
  parcel: MelbourneParcel | SydneyParcel;
  result: MetroFloodResult;
  headingId: string;
  retry: () => void;
}) => {
  const { status, coverageGap, unavailableLayers, findings, edgeOnly } = result;
  const sydney = parcel.council === 'sydney';
  const local = sydney ? sydneySources.get(parcel.lga) : undefined;
  const title =
    status === 'mapped'
      ? 'Flood mapping overlaps this site'
      : coverageGap
        ? 'Limited flood mapping here'
        : status === 'unavailable'
          ? 'Flood lookup incomplete'
          : edgeOnly.length
            ? 'Flood mapping touches the boundary'
            : 'No overlap in the checked maps';
  return (
    <>
      <section className={'finding finding--' + status} aria-labelledby={headingId}>
        <h3 id={headingId}>{title}</h3>
        {!sydney && parcel.registeredAddress && (
          <p>Vicmap registers the shared site at {parcel.registeredAddress}. The report uses that address.</p>
        )}
        {findings.length > 0 && (
          <dl className="source-list metro-layers">
            {findings.map(({ name, value }) => (
              <div key={name + value}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {edgeOnly.length > 0 && (
          <p>Boundary contact only for {edgeOnly.join(', ')}. Confirm the extent on the official map.</p>
        )}
        {coverageGap && (
          <p>
            The statewide NSW SES map lacks study data for part or all of this site. Check local studies or ask the
            council.
          </p>
        )}
        {unavailableLayers.length > 0 && (
          <>
            <p>Couldn’t check {unavailableLayers.join(', ')}.</p>
            <button type="button" className="text-action" onClick={retry}>
              Retry flood lookup
            </button>
          </>
        )}
        {!coverageGap && (
          <p>
            {sydney
              ? 'NSW SES flood extents and NSW planning maps are approximate and vary in coverage.'
              : 'VicPlan shows planning controls. The separate 1% flood map estimates the extent under current conditions.'}
          </p>
        )}
        <p>
          {status === 'mapped' ? 'The overlap may cover only part of the land.' : 'Flooding is still possible.'} These
          maps cannot predict water levels inside a building.
        </p>
      </section>
      {sydney ? (
        <>
          <a className="primary" href={sesMap(parcel)} target="_blank" rel="noreferrer">
            Open NSW SES flood map <span aria-hidden="true">↗</span>
          </a>
          {local && (
            <div className="footer-links local-links">
              <a href={local.ses} target="_blank" rel="noreferrer">
                NSW SES · {titleCase(parcel.lga)} ↗
              </a>
              {georgesRiverAreas.has(parcel.lga) && (
                <a href={sesMap(parcel, '34109d3c49c34fbbbc5dce408f12b80e')} target="_blank" rel="noreferrer">
                  Georges River map ↗
                </a>
              )}
              {local.studies && (
                <a href={local.studies} target="_blank" rel="noreferrer">
                  Local flood studies ↗
                </a>
              )}
              {local.council && (
                <a href={local.council} target="_blank" rel="noreferrer">
                  Council advice ↗
                </a>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <a
            className="primary"
            href={
              'https://spatial.planning.vic.gov.au/report?pfi=' +
              parcel.propertyId +
              '&Type=' +
              (parcel.lotPlan ? 'Parcel' : 'Property') +
              '&source=vicplan'
            }
            target="_blank"
            rel="noreferrer">
            Open planning report (PDF) <span aria-hidden="true">↗</span>
          </a>
          <div className="footer-links local-links">
            <a
              href="https://www.melbournewater.com.au/building-and-works/flooding-information-and-advice/flood-planning-controls-explained"
              target="_blank"
              rel="noreferrer">
              Flood controls explained ↗
            </a>
            <a
              href="https://www.melbournewater.com.au/about/publications/news/what-1-100-year-flood-event"
              target="_blank"
              rel="noreferrer">
              What 1% means ↗
            </a>
          </div>
        </>
      )}
    </>
  );
};

export { MetroFloodDetails };

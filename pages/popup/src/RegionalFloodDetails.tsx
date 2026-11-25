import type { StateCouncil } from './queensland-address';
import type { RegionalFloodResult } from './regional-flood';

const RegionalFloodDetails = ({
  council,
  result,
  headingId,
  landNumber,
  retry,
}: {
  council: StateCouncil;
  result: RegionalFloodResult;
  headingId: string;
  landNumber?: number;
  retry: () => void;
}) => {
  const historical = council === 'ipswich';
  const { status, findings, unavailableLayers } = result;
  const title =
    status === 'unavailable'
      ? 'Flood lookup incomplete'
      : status === 'no-flags'
        ? historical
          ? 'No overlap in the two historical extents'
          : 'No mapped exposure in the checked records'
        : historical
          ? 'Historical flood extent on this lot'
          : 'Flood planning map identifies this lot';
  return (
    <section className={`finding finding--${status}`} aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      <p>
        {historical
          ? 'Queensland FloodLines maps the January 1974 and January 2011 extents. The 2011 extent comes from imagery taken during the flood and can miss its peak.'
          : 'City of Gold Coast publishes depth bands across the land and a separate designated flood level in metres above the Australian Height Datum (m AHD).'}
      </p>
      {findings.length > 0 && (
        <dl className="source-list">
          {findings.map(({ name, value }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {unavailableLayers.length > 0 && (
        <>
          <p>Unavailable for this lot: {unavailableLayers.join(', ')}.</p>
          <button className="text-action" type="button" onClick={retry}>
            Retry flood lookup
          </button>
        </>
      )}
      <p>
        {historical
          ? 'Open Council’s historical map for its property report and the February 2022 extent. Its City Plan shows flood risk and overland flow. Other events can affect this land.'
          : 'A depth band can apply to just part of a lot. Building and floor exposure require a site assessment. Other flood scenarios and local runoff remain possible.'}
      </p>
      {landNumber && (
        <a
          href={`https://developmenti.ipswich.qld.gov.au/Home/PropertyDetailsView?landNumber=${landNumber}`}
          target="_blank"
          rel="noreferrer">
          View this land record in Ipswich Development.i ↗
        </a>
      )}
    </section>
  );
};

export { RegionalFloodDetails };

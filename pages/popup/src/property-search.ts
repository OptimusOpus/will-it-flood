import { searchAddresses } from './address';
import { AddressSearchError, parseAddress } from './address-input';
import { searchLoganAddresses } from './logan-address';
import { searchMelbourne } from './melbourne-address';
import { searchStateAddresses } from './queensland-address';
import { searchSydney } from './sydney-address';
import type { AddressCandidate } from './address';
import type { LoganCandidate } from './logan-address';
import type { MelbourneParcel } from './melbourne-address';
import type { StateParcel } from './queensland-address';
import type { SydneyParcel } from './sydney-address';

type Parcel =
  | (AddressCandidate & { council: 'brisbane' })
  | LoganCandidate
  | StateParcel
  | SydneyParcel
  | MelbourneParcel;
type Council = Parcel['council'];
type PropertyCandidate = { id: string; council: Council; label: string; parcels: Parcel[] };
type SearchArea = Council | 'all' | 'seq';

const councilNames = {
  brisbane: 'Brisbane City Council',
  logan: 'Logan City Council',
  ipswich: 'Ipswich City Council',
  'gold-coast': 'City of Gold Coast',
  sydney: 'Greater Sydney',
  melbourne: 'Metropolitan Melbourne',
} as const;
const queensland = ['brisbane', 'logan', 'ipswich', 'gold-coast'] as const;

const searchAreas = (parsed: ReturnType<typeof parseAddress>, area: SearchArea): readonly Council[] => {
  const state = parsed.state;
  if (area !== 'all') {
    const selectedState = area === 'sydney' ? 'NSW' : area === 'melbourne' ? 'VIC' : 'QLD';
    if (state && selectedState !== state)
      throw new AddressSearchError(
        'The address and search area do not match. Choose All areas or check the state and postcode.',
      );
    return area === 'seq' ? queensland : [area];
  }
  if (state === 'NSW') return ['sydney'];
  if (state === 'VIC') return ['melbourne'];
  if (state === 'QLD' || 'lotPlan' in parsed) return queensland;
  return [...queensland, 'sydney', 'melbourne'];
};

const searchProperties = async (input: string, area: SearchArea, signal?: AbortSignal) => {
  const parsed = parseAddress(input);
  const lotLookup = 'lotPlan' in parsed;
  const selected = searchAreas(parsed, area);
  const timeout = AbortSignal.timeout(20000);
  const metroSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const results = await Promise.allSettled(
    selected.map(async (council): Promise<Parcel[]> => {
      if (council === 'sydney') return searchSydney(parsed, metroSignal);
      if (council === 'melbourne') return searchMelbourne(parsed, metroSignal);
      if (council === 'ipswich' || council === 'gold-coast') return searchStateAddresses(council, input, signal);
      if (council === 'logan') return searchLoganAddresses(input, signal);
      const matches = await searchAddresses(input, signal);
      return matches.map(match => ({ ...match, council: 'brisbane' }));
    }),
  );
  signal?.throwIfAborted();
  const properties = new Map<string, PropertyCandidate>();
  const issues: string[] = [];
  let unavailable = false;
  for (const [index, result] of results.entries()) {
    if (result.status === 'fulfilled') {
      for (const parcel of result.value) {
        const key = parcel.council === 'logan' ? parcel.propertyKey : (parcel.propertyId ?? parcel.lotPlan);
        const descriptor = parcel.council === 'logan' ? parcel.formattedLotPlan : parcel.lotPlan;
        const id =
          lotLookup && parcel.council !== 'sydney'
            ? `${parcel.council}/${key}/${descriptor}`
            : `${parcel.council}/${key}`;
        const property = properties.get(id);
        if (property) property.parcels.push(parcel);
        else properties.set(id, { id, council: parcel.council, label: parcel.label, parcels: [parcel] });
      }
    } else {
      const council = councilNames[selected[index]];
      if (result.reason instanceof AddressSearchError) {
        issues.push(`${council} — ${result.reason.message}`);
      } else {
        unavailable = true;
        issues.push(`The ${council} address search is unavailable.`);
      }
    }
  }
  return { candidates: [...properties.values()], issues, unavailable };
};

export { councilNames, searchProperties };
export type { Council, Parcel, PropertyCandidate, SearchArea };

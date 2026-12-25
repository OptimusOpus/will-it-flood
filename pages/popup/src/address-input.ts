class AddressSearchError extends Error {}

// Council's address register spells these out. Accept the abbreviations used in listings.
const streetTypes = new Map<string, string>();
for (const forms of [
  'Avenue AV AVE',
  'Bend',
  'Boulevard BVD BLVD',
  'Circuit CCT CRCT',
  'Close CL',
  'Corso CSO',
  'Court CT',
  'Crescent CRES CR',
  'Crossing XING',
  'Drive DR',
  'Esplanade ESP',
  'Freeway FWY FRWY',
  'Grove GR',
  'Highway HWY',
  'Island ISL',
  'Lane LN',
  'Link',
  'Mall',
  'Mews',
  'Motorway MWY',
  'Outlook OTLK',
  'Parade PDE',
  'Parkway PKWY PKY',
  'Place PL',
  'Quay QY',
  'Rise',
  'Road RD',
  'Row',
  'Square SQ',
  'Street ST',
  'Terrace TCE',
  'Track TRK',
  'Walk',
  'Way',
]) {
  const [name, ...aliases] = forms.split(' ');
  for (const alias of [name.toUpperCase(), ...aliases]) streetTypes.set(alias, name);
}

const directions: Record<string, string> = {
  E: 'East',
  EAST: 'East',
  N: 'North',
  NORTH: 'North',
  S: 'South',
  SOUTH: 'South',
  W: 'West',
  WEST: 'West',
};
const titleCase = (value: string) => value.toLowerCase().replace(/\b[a-z]/g, letter => letter.toUpperCase());
type State = 'NSW' | 'VIC' | 'QLD';
const states: Record<string, State> = {
  NSW: 'NSW',
  'NEW SOUTH WALES': 'NSW',
  VIC: 'VIC',
  VICTORIA: 'VIC',
  QLD: 'QLD',
  QUEENSLAND: 'QLD',
};
const postcodeStates = new Map<string, State>([
  ['2', 'NSW'],
  ['3', 'VIC'],
  ['4', 'QLD'],
]);
type LotInput = {
  lotPlan: string;
  lot: string;
  plan: string;
  section?: string;
  state?: State;
  loganDescriptors: string[];
};

const lotPlanInput = (query: string): LotInput | null => {
  // NSW lot/section/plan uses two slashes even when the section is absent.
  const deposited = /^([A-Z\d]{1,8})\/([A-Z\d]{0,8})\/(DP\d{1,9})$/.exec(query);
  if (deposited) {
    const [, lot, section, plan] = deposited;
    return { lot, plan, section: section || undefined, state: 'NSW', lotPlan: query, loganDescriptors: [] };
  }
  const strata = /^(?:\/\/)?(SP\d{1,9})$/.exec(query);
  if (strata) return { lot: '', plan: strata[1], state: 'NSW', lotPlan: '//' + strata[1], loganDescriptors: [] };
  const spi = /^([A-Z\d]{1,10})\\([A-Z]{1,3}\d{1,9}[A-Z]?)$/.exec(query);
  if (spi) return { lot: spi[1], plan: spi[2], state: 'VIC', lotPlan: query, loganDescriptors: [] };
  // A street name followed by a postcode can look like a spaced lot/plan.
  if (
    query.includes(' ') &&
    !/^(?:(?:PT|BAL) )?LOT |^[A-Z] |\bON\b|\b(?:SP|RP|BUP|GTP|SL|AP|DP|PS|LP|TP)\s*\d/.test(query)
  ) {
    return null;
  }
  const explicit = /^(?:(?:(PT|BAL) )?LOT )?(CP|\d+[A-Z]?|[A-Z])(?: ON |\s*\/\s*| )([A-Z]{1,6})\s*(\d{1,9})$/.exec(
    query,
  );
  const compact = /^(?:(?:(PT|BAL) )?LOT )?(CP|\d+|[A-Z])([A-Z]{1,7})(\d{1,9})$/.exec(query);
  const match = explicit || compact;
  if (!match) return null;
  const [, qualifier, lot, plan, number] = match;
  const prefix = qualifier ? titleCase(qualifier) + ' Lot' : 'Lot';
  const format = (lotNumber: string, planCode: string) =>
    `${prefix} ${lotNumber === 'CP' ? '0' : lotNumber} ${planCode} ${number}`;
  const descriptors = [format(lot, plan)];
  // In 2ARP123, A may belong to lot 2A or to the plan prefix.
  if (!explicit && /^\d+$/.test(lot) && plan.length > 1) descriptors.push(format(lot + plan[0], plan.slice(1)));
  const state = plan === 'DP' ? 'NSW' : ['PS', 'LP', 'TP'].includes(plan) ? 'VIC' : undefined;
  return {
    lot,
    plan: plan + number,
    state,
    lotPlan: qualifier ? descriptors[0] : lot + plan + number,
    loganDescriptors: descriptors,
  };
};

type StreetAddress = {
  unit?: string;
  house: string;
  upperHouse?: string;
  words: string[];
  postcode?: string;
  state?: State;
};

const parseAddress = (input: string): StreetAddress | LotInput => {
  const query = input.toUpperCase().trim().replace(/’/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ');
  const lotPlan = lotPlanInput(query);
  if (lotPlan) return lotPlan;

  const cleaned = query
    .replace(/[,.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s+AUSTRALIA$/, '');
  const postal = /\s+(\d{4})$/.exec(cleaned);
  const street = cleaned.slice(0, postal?.index ?? cleaned.length);
  const region = /\s+(NSW|NEW SOUTH WALES|VIC|VICTORIA|QLD|QUEENSLAND)$/.exec(street);
  const withoutState = street.slice(0, region?.index ?? street.length);
  const fromName = region ? states[region[1]] : undefined;
  const fromPostcode = postal ? postcodeStates.get(postal[1][0]) : undefined;
  if (fromName && !postal) {
    const parcel = lotPlanInput(withoutState);
    if (parcel) {
      if (parcel.state && parcel.state !== fromName)
        throw new AddressSearchError('Check the state and lot or plan format.');
      return { ...parcel, state: fromName };
    }
  }
  if (postal && (!fromPostcode || (fromName && fromPostcode !== fromName)))
    throw new AddressSearchError('Check the state and postcode. Supported areas are in NSW, Victoria and Queensland.');
  const parts =
    /^(?:(?:UNIT|APARTMENT|APT|FLAT|TOWNHOUSE)\s+([A-Z0-9]+(?:\s*-\s*[A-Z0-9]+)?)(?:\s*\/\s*|\s+)|([A-Z0-9]+(?:\s*-\s*[A-Z0-9]+)?)\s*\/\s*)?(\d+[A-Z]?)(?:\s*-\s*(\d+[A-Z]?))?\s+([A-Z0-9' -]+)$/.exec(
      withoutState,
    );
  if (!parts || query.length > 160)
    throw new AddressSearchError('Enter a street number and street name, or a lot and plan.');
  const [, namedUnit, slashUnit, house, upperHouse, remainder] = parts;
  const unit = (namedUnit || slashUnit)?.replace(/\s/g, '');
  const words = remainder.trim().split(/\s+/);
  if (words.length > 14) throw new AddressSearchError('Use just the street address, suburb and postcode.');
  return { unit, house, upperHouse, words, postcode: postal?.[1], state: fromName ?? fromPostcode };
};

const matchesNumber = (requested: string, published: string, kind: 'house' | 'unit') => {
  if (requested === published) return true;
  const ends = published.split('-');
  if (ends.length !== 2 || requested.includes('-')) return false;
  if (ends.includes(requested)) return true;
  if (![requested, ...ends].every(n => /^\d+$/.test(n))) return false;
  const [first, last] = ends.map(Number);
  const n = Number(requested);
  // Street numbers on the opposite side can belong to a different lot.
  return first < n && n < last && (kind === 'unit' || first % 2 !== last % 2 || first % 2 === n % 2);
};

// Match a full street and optional locality, with or without its street type.
// Keep directional suffixes in the street when they precede the locality.
const streetLocations = (words: string[]) =>
  words.map((_, i) => {
    const street = words.slice(0, i + 1);
    const locality = words.slice(i + 1).join(' ');
    const full = [...street];
    const last = full.length - 1;
    if (directions[full[last]] && streetTypes.has(full[last - 1])) {
      full[last] = directions[full[last]].toUpperCase();
      full[last - 1] = streetTypes.get(full[last - 1])!.toUpperCase();
    } else if (streetTypes.has(full[last])) {
      full[last] = streetTypes.get(full[last])!.toUpperCase();
    }
    return { full: full.join(' '), bare: street.join(' '), locality };
  });

export { streetLocations, AddressSearchError, directions, matchesNumber, parseAddress, streetTypes, titleCase };
export type { LotInput, State, StreetAddress };

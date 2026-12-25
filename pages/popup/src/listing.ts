// These sites include the property address in the title of individual listing pages.
const addressFromListing = (url: string, title: string): string | null => {
  let page: URL;
  try {
    page = new URL(url);
  } catch {
    return null;
  }
  if (page.protocol !== 'https:') return null;
  const host = page.hostname.replace(/^www\./, '');
  const isListing =
    (host === 'realestate.com.au' && /^\/(?:property-[^/]+-\d+|property\/[^/]+)\/?$/i.test(page.pathname)) ||
    (host === 'domain.com.au' && /^\/(?:[^/]+-\d{6,}|property-profile\/[^/]+)\/?$/i.test(page.pathname));
  if (!isListing) return null;

  const text = title.replace(/\s+/g, ' ').trim();
  const match =
    /^(?:(?:sold|leased)\s*[-:|]\s*)?((?:unit\s+)?(?:\d|[a-z]\d)[^|]{2,150}?,\s*[^|,]+?,?\s+(?:(?:QLD|Queensland)\s+4|(?:NSW|New South Wales)\s+2|(?:VIC|Victoria)\s+3)\d{3})\b/i.exec(
      text,
    );
  if (!match) return null;
  const state = /-(qld|nsw|vic|wa|act|nt|sa|tas)-/i.exec(page.pathname)?.[1].toLowerCase();
  const prefix = match[1].at(-4);
  if (state && state !== (prefix === '2' ? 'nsw' : prefix === '3' ? 'vic' : 'qld')) return null;
  return match[1];
};

const getListingAddress = async (): Promise<string | null> => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.url && tab.title ? addressFromListing(tab.url, tab.title) : null;
  } catch {
    return null;
  }
};

export { addressFromListing, getListingAddress };

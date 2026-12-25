import { AddressSearchError, parseAddress } from '../pages/popup/src/address-input';
import { addressFromListing } from '../pages/popup/src/listing';
import { searchProperties } from '../pages/popup/src/property-search';
import assert from 'node:assert/strict';
import { test } from 'node:test';

test('extracts NSW and Victorian individual listings and rejects inconsistent states and postcodes', () => {
  const domain = 'https://www.domain.com.au/2-1-george-street-marrickville-nsw-2204-2012345678';
  const rea = 'https://www.realestate.com.au/property-house-vic-maribyrnong-123456789';
  const sydney = '2/1 George Street, Marrickville, NSW 2204';
  const melbourne = '1 Navigator Street, Maribyrnong VIC 3032';
  assert.equal(addressFromListing(domain, 'Leased - ' + sydney + ' | Domain'), sydney);
  assert.equal(addressFromListing(rea, melbourne + ' - House for sale'), melbourne);
  assert.equal(addressFromListing(rea, sydney), null);
  assert.equal(addressFromListing(domain, '1 Queen St, Sydney NSW 3000'), null);
  assert.equal(addressFromListing('https://www.domain.com.au/rent/', sydney), null);
});

test('keeps the unit, range and street intact after stripping the state in the address', () => {
  assert.deepEqual(parseAddress('Unit G2/1–7 Chapel St, South Yarra, Victoria 3141, Australia'), {
    house: '1',
    upperHouse: '7',
    unit: 'G2',
    words: ['CHAPEL', 'ST', 'SOUTH', 'YARRA'],
    state: 'VIC',
    postcode: '3141',
  });
  const nsw = parseAddress('483 George Street, Sydney New South Wales');
  assert.ok('words' in nsw);
  assert.deepEqual(nsw.words, ['GEORGE', 'STREET', 'SYDNEY']);
  assert.equal(nsw.state, 'NSW');
  assert.throws(() => parseAddress('10 Main Street, Richmond VIC 2753'), AddressSearchError);
});

test('keeps the lot number and section distinct in NSW and recognises the Victorian SPI separator', () => {
  for (const [text, lot, plan, section] of [
    ['1//DP12345', '1', 'DP12345', undefined],
    ['1/2/DP12345', '1', 'DP12345', '2'],
    ['Lot 1 on DP12345', '1', 'DP12345', undefined],
    ['1 DP12345', '1', 'DP12345', undefined],
    ['1\\PS700001', '1', 'PS700001', undefined],
    ['Lot 1 on PS700001', '1', 'PS700001', undefined],
    ['SP96439', '', 'SP96439', undefined],
  ] as const) {
    const parsed = parseAddress(text);
    assert.ok('lotPlan' in parsed);
    assert.deepEqual([parsed.lot, parsed.plan, parsed.section], [lot, plan, section]);
  }
});

test('never discloses a search to a different state when the area conflicts with the address', async t => {
  const network = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  await assert.rejects(searchProperties('1 Navigator Street, Maribyrnong VIC 3032', 'brisbane'), AddressSearchError);
  await assert.rejects(searchProperties('1//DP12345, VIC', 'all'), AddressSearchError);
  assert.equal(network.mock.callCount(), 0);
});

test('lot searches accept an explicit matching state and keep Queensland SP lots distinct from NSW strata plans', () => {
  for (const [input, state] of [
    ['Lot 1 on DP12345, NSW', 'NSW'],
    ['1//DP12345 New South Wales', 'NSW'],
    ['SP96439 NSW', 'NSW'],
    ['1\\PS700001, Victoria', 'VIC'],
    ['28SP103292 QLD', 'QLD'],
  ]) {
    const result = parseAddress(input);
    assert.ok('lotPlan' in result);
    assert.equal(result.state, state);
  }
});

test('South East Queensland remains available as a group without sharing a suburb-only search interstate', async t => {
  const services: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    services.push(new URL(url).hostname);
    return new Response(null, { status: 503 });
  });
  await searchProperties('119 Lamington St, New Farm', 'seq');
  assert.deepEqual(services.sort(), [
    'data.brisbane.qld.gov.au',
    'services5.arcgis.com',
    'spatial-gis.information.qld.gov.au',
    'web-prod-geoserver-icc-e-01.azurewebsites.net',
  ]);
});

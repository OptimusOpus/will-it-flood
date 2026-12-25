describe('Will It Flood?', () => {
  beforeEach(async () => {
    const extension = await browser.getExtensionPath();
    await browser.url(`${extension}/index.html`);
  });

  it('opens with all regions selected and the official map links', async () => {
    await expect($('h1')).toHaveText('Will it flood?');
    await expect($('form input')).toBeDisplayed();
    await expect($('#council')).toHaveValue('all');
    await expect($('a[href^="https://fam.brisbane.qld.gov.au/"]')).toBeDisplayed();
    await expect($('footer a[href*="logan.qld.gov.au"]')).toBeDisplayed();
    await expect($('footer a[href="https://maps.ipswich.qld.gov.au/flood"]')).toBeDisplayed();
    await expect($('footer a[href^="https://experience.arcgis.com/experience/"]')).toBeDisplayed();
    await expect($('footer a[href*="ses.nsw.gov.au"]')).toBeDisplayed();
    await expect($('footer a[href*="mapshare.vic.gov.au"]')).toBeDisplayed();
  });

  it('scopes the official sources to the chosen metro and catches a conflicting state before searching', async () => {
    await $('#council').selectByAttribute('value', 'melbourne');
    await expect($('footer a[href*="mapshare.vic.gov.au"]')).toBeDisplayed();
    await expect($('footer a[href*="ses.nsw.gov.au"]')).not.toExist();
    await $('#property').setValue('1 Botany Road, Waterloo NSW 2017');
    await $('button[type=submit]').click();
    await expect($('.feedback h2')).toHaveText('Refine your address');
    await $('#council').selectByAttribute('value', 'sydney');
    await expect($('footer a[href*="ses.nsw.gov.au"]')).toBeDisplayed();
    await expect($('.feedback')).not.toExist();
  });

  it('packages the privacy notice for the installed regions with the extension', async () => {
    const link = (await $('a=Privacy policy').getProperty('href')) as string;
    expect(link).toBe(new URL('privacy.txt', await browser.getUrl()).href);
    await browser.url(link);
    const policy = await $('body').getText();
    for (const host of [
      'portal.spatial.nsw.gov.au',
      'services-ap1.arcgis.com',
      'spatial.planning.vic.gov.au',
      'tiles.arcgis.com',
      'services2.arcgis.com',
    ])
      expect(policy).toContain(host);
  });

  it('preserves a Victorian overlay when the zone service fails and retries the selected property', async () => {
    await browser.execute(() => {
      let offline = true;
      window.fetch = async (input, options) => {
        const url = String(input);
        const params = options?.body as URLSearchParams;
        const page = (rows: object[]) =>
          Response.json({
            fields: params
              .get('outFields')!
              .split(',')
              .map(name => ({ name })),
            geometryType: 'esriGeometryPolygon',
            spatialReference: { wkid: 3857 },
            features: rows.map(attributes => ({
              attributes,
              geometry: {
                rings: [
                  [
                    [0, 0],
                    [0, 5],
                    [5, 5],
                    [0, 0],
                  ],
                ],
              },
            })),
          });
        if (url.includes('/Vicmap_Address/'))
          return page([
            {
              property_pfi: '1741286',
              ezi_address: '1 NAVIGATOR STREET MARIBYRNONG 3032',
              road_name: 'NAVIGATOR',
              road_type: 'STREET',
              road_suffix: null,
              locality_name: 'MARIBYRNONG',
              postcode: '3032',
              lga_code: '341',
              property_status: 'A',
            },
          ]);
        if (url.includes('/Vicmap_Property_Address/'))
          return page([
            {
              prop_pfi: '1741286',
              propv_pfi: '2197571',
              propv_graphic_type: 'P',
              prop_lga_code: '341',
              prop_status: 'A',
            },
          ]);
        if (params.get('spatialRel') === 'esriSpatialRelTouches') return page([]);
        if (url.includes('/planning_flood_control/MapServer/0/'))
          return page([{ OBJECTID: 5, CMA_NO: 7, CMANAME: 'Melbourne Water' }]);
        if (url.includes('/planning_flood_control/MapServer/11/')) return page([]);
        if (url.includes('/Vicmap_Planning/FeatureServer/2/'))
          return page([{ OBJECTID: 1, zone_code: 'LSIO', zone_status: 'g' }]);
        if (url.includes('/Vicmap_Planning/FeatureServer/3/')) {
          if (offline) {
            offline = false;
            return new Response(null, { status: 503 });
          }
          return page([{ OBJECTID: 2, zone_code: 'UFZ', zone_status: 'g' }]);
        }
        throw new Error('Unexpected service');
      };
    });
    await $('#property').setValue('1 Navigator Street, Maribyrnong VIC 3032');
    await $('button[type=submit]').click();
    await expect($('.finding--mapped')).toHaveText(expect.stringContaining('LSIO'));
    await expect($('.finding')).toHaveText(expect.stringContaining('Couldn’t check Urban Floodway Zone'));
    await $('button=Retry flood lookup').click();
    await expect($('.source-list')).toHaveText(expect.stringContaining('UFZ'));
    await expect($('button=Retry flood lookup')).not.toExist();
    await expect($('a[href*="pfi=1741286&Type=Property"]')).toBeDisplayed();
  });

  it('keeps failed lookups distinct from a flood assessment and supports retry', async () => {
    await $('#council').selectByAttribute('value', 'brisbane');
    await browser.execute(() => {
      let fail = true;
      window.fetch = async () => {
        if (fail) {
          fail = false;
          throw new TypeError('Offline');
        }
        return Response.json({ total_count: 0, results: [] });
      };
    });
    await $('#property').setValue('2RP210504');
    await $('button[type=submit]').click();
    await expect($('[role=alert]')).toHaveText(expect.stringContaining('Address search unavailable'));
    const retry = $('button[type=submit]');
    await expect(retry).toHaveText(expect.stringContaining('Try address search again'));
    await retry.click();
    await expect($('.feedback h2')).toHaveText('No matching property');
  });

  it('checks every lot for a property and surfaces the highest likelihood', async () => {
    await $('#council').selectByAttribute('value', 'brisbane');
    await browser.execute(() => {
      window.fetch = async (input, init) => {
        const url = new URL(String(input));
        let results;
        if (url.pathname.includes('/property-address-locations/')) {
          results = [
            {
              property_id: '123',
              unit_number: null,
              house_number: '10',
              street_name: 'MAIN',
              street_type: 'Street',
              street_suffix: null,
              suburb: 'NEW FARM',
              postcode: '4005',
            },
          ];
        } else if (url.pathname.includes('/property-boundaries-parcel/')) {
          results = ['1RP12345', '2RP12345'].map(lotplan => ({
            lotplan,
            property_id: '123',
            plan: 'RP12345',
            lot_type: 'NS',
          }));
        } else if (url.pathname.includes('/FAM_Property_Parcel_Metrics/')) {
          const LOTPLAN = (init?.body as URLSearchParams).get('where')?.split("'")[1];
          const attributes =
            LOTPLAN === '1RP12345'
              ? { LOTPLAN, METRIC: 'MIN_GROUND_RL', VALUE: '20' }
              : { LOTPLAN, METRIC: 'FL_HIGH_RIVER', VALUE: '1' };
          return Response.json({ fields: Object.keys(attributes).map(name => ({ name })), features: [{ attributes }] });
        } else {
          throw new Error('Unexpected lookup');
        }
        return Response.json({ total_count: results.length, results });
      };
    });
    await $('#property').setValue('10 Main Street, New Farm');
    await $('button[type=submit]').click();
    await expect($('.property-summary')).toHaveText(expect.stringContaining('1 of 2 lots'));
    await expect($('.property-summary')).toHaveText(expect.stringContaining('High'));
    const mappedLot = $('details*=2RP12345');
    await mappedLot.$('summary').click();
    await expect($('a[href="https://fwpr.brisbane.qld.gov.au/?lotplan=2RP12345"]')).toBeDisplayed();
  });

  it('identifies the unavailable council when the other council has zero matches', async () => {
    await browser.execute(() => {
      window.fetch = async input => {
        if (new URL(String(input)).hostname === 'data.brisbane.qld.gov.au') {
          return Response.json({ total_count: 0, results: [] });
        }
        return new Response(null, { status: 503 });
      };
    });
    await $('#property').setValue('105 George St, Beenleigh');
    await $('button[type=submit]').click();
    await expect($('[role=alert]')).toHaveText(expect.stringContaining('Logan City Council'));
    await expect($('.finding')).not.toExist();
  });

  it('lets the user confirm the available match when only one council replied', async () => {
    await browser.execute(() => {
      window.fetch = async input => {
        const url = new URL(String(input));
        const lotplan = '2RP210504';
        if (url.pathname.includes('/FAM_Property_Parcel_Metrics/')) {
          const attributes = { LOTPLAN: lotplan, METRIC: 'FL_HIGH_RIVER', VALUE: '1' };
          return Response.json({ fields: Object.keys(attributes).map(name => ({ name })), features: [{ attributes }] });
        }
        if (url.hostname !== 'data.brisbane.qld.gov.au') return new Response(null, { status: 503 });
        return Response.json({ total_count: 1, results: [{ lotplan, locality: 'New Farm', property_id: '473920' }] });
      };
    });
    await $('#property').setValue('2RP210504');
    await $('button[type=submit]').click();
    await expect($('#choose-address')).toBeDisplayed();
    await expect($('.feedback')).toHaveText(expect.stringContaining('Logan City Council'));
    await expect($('.finding')).not.toExist();
    await $('button*=2RP210504').click();
    await expect($('a[href="https://fwpr.brisbane.qld.gov.au/?lotplan=2RP210504"]')).toBeDisplayed();
  });

  it('retries a missing Logan boundary before reporting a fully checked lot with no overlap', async () => {
    await $('#council').selectByAttribute('value', 'logan');
    await browser.execute(() => {
      const parcel = {
        Property_Key: 296422,
        Formatted_Lot_Plan: 'Lot 1 RP 128941',
        Address_Formatted: '105 George Street BEENLEIGH QLD 4207',
      };
      let boundaryMissing = true;
      window.fetch = async (input, init) => {
        const isCadastre = String(input).includes('/VIEW_Latest_Cadastre/');
        if (isCadastre && init?.method !== 'POST') return Response.json({ features: [{ attributes: parcel }] });
        const params = init?.body as URLSearchParams;
        const fields = params
          .get('outFields')!
          .split(',')
          .map(name => ({ name }));
        if (!isCadastre) return Response.json({ fields, features: [] });
        const geometry = {
          rings: [
            [
              [0, 0],
              [0, 1],
              [1, 1],
              [0, 0],
            ],
          ],
        };
        const features = boundaryMissing ? [] : [{ attributes: parcel, geometry }];
        boundaryMissing = false;
        return Response.json({
          fields,
          features,
          geometryType: 'esriGeometryPolygon',
          spatialReference: { wkid: 7856 },
        });
      };
    });
    await $('#property').setValue('1RP128941');
    await $('button[type=submit]').click();
    await expect($('.finding h3')).toHaveText('Flood lookup unavailable');
    await expect($('.finding')).toHaveText(expect.stringContaining('parcel boundary'));
    await expect($('a.primary')).toHaveHref('https://flood.logan.qld.gov.au/?propertyKey=296422');
    await $('button=Retry flood lookup').click();
    await expect($('.finding h3')).toHaveText('No overlap in the checked layers');
    await expect($('.finding')).toHaveText(expect.stringContaining('flooding is possible'));
  });

  it('shows a missing Gold Coast level record and retries before reporting a completed empty lookup', async () => {
    await $('#council').selectByAttribute('value', 'gold-coast');
    await browser.execute(() => {
      let missing = true;
      window.fetch = async (input, init) => {
        const url = String(input);
        const params = init?.body as URLSearchParams;
        const fields = params
          .get('outFields')!
          .split(',')
          .map(name => ({ name }));
        const lotplan = '4SP148594';
        if (url.includes('Designated_Flood_Level')) {
          const features = missing ? [] : [{ attributes: { LOTPLAN: lotplan, FLOODLVLDES: null } }];
          missing = false;
          return Response.json({ fields, features });
        }
        if (url.includes('Flood_Depth')) return Response.json({ objectIdFieldName: 'OBJECTID', features: [] });
        if (params.get('returnGeometry') === 'true')
          return Response.json({
            fields,
            geometryType: 'esriGeometryPolygon',
            spatialReference: { wkid: 7856 },
            features: [
              {
                attributes: { lotplan },
                geometry: {
                  rings: [
                    [
                      [0, 0],
                      [3, 0],
                      [0, 3],
                      [0, 0],
                    ],
                  ],
                },
              },
            ],
          });
        return Response.json({
          fields,
          features: [
            {
              attributes: {
                lotplan,
                plan: 'SP148594',
                locality: 'Surfers Paradise',
                lga: 'Gold Coast City',
                source: 'Lot',
                is_cp: null,
              },
            },
          ],
        });
      };
    });
    await $('#property').setValue('Lot 4 on SP148594');
    await $('button[type=submit]').click();
    await expect($('.finding h3')).toHaveText('Flood lookup incomplete');
    await expect($('.finding')).toHaveText(expect.stringContaining('Designated Flood Level'));
    await $('button=Retry flood lookup').click();
    await expect($('.finding h3')).toHaveText('No mapped exposure in the checked records');
    await expect($('footer a[href$="/Flood-level-search"]')).toBeDisplayed();
  });

  if (process.env.E2E_LIVE_COUNCIL === 'true') {
    it('finds both NSW SES modelled extents on a Waterloo property', async () => {
      await $('#property').setValue('1 Botany Rd, Waterloo NSW 2017');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 45000 });
      await expect($('.source-list')).toHaveText(expect.stringContaining('1% annual chance'));
      await expect($('.source-list')).toHaveText(expect.stringContaining('Probable maximum flood'));
      await expect($('a[href*="cityofsydney.nsw.gov.au"]')).toBeDisplayed();
    });
    it('keeps the unit when a Sydney address uses the last number of a street range', async () => {
      await $('#property').setValue('105/3 Botany Rd, Waterloo NSW 2017');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 45000 });
      await expect($('.property h2')).toHaveText('105/1-3 Botany Road, Waterloo NSW 2017');
      await expect($('.source-list')).toHaveText(expect.stringContaining('1% annual chance'));
    });
    it('shows the NSW SES coverage gap at Lidcombe with a local source', async () => {
      await $('#council').selectByAttribute('value', 'sydney');
      await $('#property').setValue('1 George St, Lidcombe');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 45000 });
      await expect($('.finding h3')).toHaveText('Limited flood mapping here');
      await expect($('.finding')).toHaveText(expect.stringContaining('NSW SES'));
      await expect($('.property')).toHaveText(expect.stringMatching(/Cumberland/i));
      await expect($('a[href="https://www.ses.nsw.gov.au/local-information/cumberland"]')).toBeDisplayed();
      await expect($('a[href="https://flooddata.ses.nsw.gov.au/organization/cumberland-council"]')).toBeDisplayed();
    });
    it('keeps the Georges River map result alongside the statewide coverage warning', async () => {
      await $('#property').setValue('103 Central Avenue, Chipping Norton NSW 2170');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 45000 });
      await expect($('.finding--mapped')).toHaveText(expect.stringContaining('Georges River'));
      await expect($('.finding')).toHaveText(expect.stringContaining('lacks study data'));
      await expect($('a[href*="34109d3c49c34fbbbc5dce408f12b80e"]')).toBeDisplayed();
    });
    it('opens the matching Victorian planning report and distinguishes an empty check', async () => {
      await $('#property').setValue('1 Navigator Street, Maribyrnong VIC 3032');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 45000 });
      await expect($('.source-list')).toHaveText(expect.stringContaining('Land Subject to Inundation Overlay'));
      await expect($('.source-list')).toHaveText(expect.stringContaining('Waterways'));
      await expect($('.source-list')).toHaveText(expect.stringContaining('1% annual chance'));
      await expect($('.source-list')).not.toHaveText(expect.stringContaining('Coastal'));
      await expect($('a[href*="pfi=1741286"]')).toBeDisplayed();
      await $('button=Change address').click();
      await $('#council').selectByAttribute('value', 'melbourne');
      await $('#property').setValue('1 Raven Lane, Maribyrnong');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 45000 });
      await expect($('.finding h3')).toHaveText('No overlap in the checked maps');
    });
    it('separates the three current Ipswich properties at 11 Nicholas Street and checks the selected lot', async () => {
      await $('#property').setValue('11 Nicholas St, Ipswich QLD 4305');
      await $('button[type=submit]').click();
      await $('#choose-address').waitForDisplayed({ timeout: 40000 });
      await expect($$('.candidate-list li')).toBeElementsArrayOfSize(3);
      await $('button*=1SP349831').click();
      await expect($('.finding')).toHaveText(expect.stringContaining('January 2011'));
      await expect($('a[href*="PropertyDetailsView?landNumber=197723"]')).toBeDisplayed();
    });

    it('assesses the Civic Chamber in the Gold Coast flood planning map', async () => {
      await $('#property').setValue('135 Bundall Rd, Surfers Paradise QLD 4217');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 40000 });
      await expect($('.property-meta')).toHaveText(expect.stringContaining('4SP148594'));
      await expect($('.source-list')).toHaveText(expect.stringContaining('3.108 m AHD'));
      await expect($('.source-list')).toHaveText(expect.stringContaining('>2.0m'));
      await expect($('footer a[href^="https://experience.arcgis.com/experience/"]')).toBeDisplayed();
    });

    it('checks all four registered lots at Waterford Court, including its common-property flood level', async () => {
      await $('#council').selectByAttribute('value', 'gold-coast');
      await $('#property').setValue('10 Waterford Ct, Bundall QLD 4217');
      await $('button[type=submit]').click();
      await $('.property-summary').waitForDisplayed({ timeout: 40000 });
      await expect($('.property-summary')).toHaveText(expect.stringContaining('4 of 4 lots'));
      const common = $('details*=Common property CPBUP12372');
      await common.$('summary').click();
      await expect(common.$('.source-list')).toHaveText(expect.stringContaining('3.712 m AHD'));
    });

    it('shows modelled creek coverage on a Brisbane lot with no awareness flag', async () => {
      await $('#council').selectByAttribute('value', 'brisbane');
      await $('#property').setValue('84 Pritchard Rd, Virginia QLD 4014');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 40000 });
      await expect($('.finding')).toHaveText(expect.stringContaining('5% annual chance'));
      await expect($('.finding')).toHaveText(expect.stringContaining('Creek'));
      const ground = $('section[aria-label="Estimated ground elevations"]');
      await expect(ground).toHaveText(expect.stringContaining('7.2 m AHD'));
      await expect(ground).toHaveText(expect.stringContaining('8.4 m AHD'));
    });

    it('distinguishes a strata unit from mapped common property in its holding summary', async () => {
      await $('#council').selectByAttribute('value', 'brisbane');
      await $('#property').setValue('4/9 Elma Street, Salisbury');
      await $('button[type=submit]').click();
      await $('.property-summary').waitForDisplayed({ timeout: 40000 });
      await expect($('.property-summary')).toHaveText(expect.stringContaining('1 of 2 lots'));
      const common = $('details*=Common property CPSP170677');
      await common.$('summary').click();
      await expect(common.$('.source-list')).toHaveText(expect.stringContaining('High'));
    });

    it('finds Brisbane Powerhouse in Council’s live address and parcel records', async () => {
      await $('#property').setValue('119 Lamington Street, New Farm');
      await $('button[type=submit]').click();
      const report = $('a[href="https://fwpr.brisbane.qld.gov.au/?lotplan=2RP210504"]');
      await report.waitForDisplayed({ timeout: 40000 });
      await expect($('.history')).toHaveText(expect.stringContaining('January 2011'));
      await $('button=Change address').click();
      await expect($('#property')).toBeFocused();
    });

    it('matches Beenleigh Customer Service Centre to its Logan parcel in an all-councils search', async () => {
      await $('#property').setValue('105 George St, Beenleigh QLD 4207');
      await $('button[type=submit]').click();
      await $('.finding').waitForDisplayed({ timeout: 40000 });
      await expect($('.property-meta')).toHaveText(expect.stringContaining('1RP128941'));
      await expect($('.source-list')).toHaveText(expect.stringMatching(/overland flow/i));
      await expect($('a.primary[href="https://flood.logan.qld.gov.au/?propertyKey=296422"]')).toBeDisplayed();
    });
  }
});

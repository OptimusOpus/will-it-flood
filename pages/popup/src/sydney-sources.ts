// NSW Spatial Services LGA names are the coverage boundary. SES and the
// NSW Flood Data Portal use different identifiers for the same councils.
const source = (local: string, organisation?: string, council?: string) => ({
  ses: 'https://www.ses.nsw.gov.au/local-information/' + local,
  studies: organisation && 'https://flooddata.ses.nsw.gov.au/organization/' + organisation,
  council,
});

const sydneySources = new Map([
  [
    'BAYSIDE',
    source(
      'bayside',
      'bayside-council',
      'https://www.bayside.nsw.gov.au/environment/floodplain-management/flood-studies',
    ),
  ],
  [
    'BLACKTOWN',
    source(
      'blacktown',
      'blacktown-city-council',
      'https://www.blacktown.nsw.gov.au/Our-environment/Waterways/Flooding-in-Blacktown-City/Flood-maps',
    ),
  ],
  ['BLUE MOUNTAINS', source('blue-mountains', 'blue-mountains-city-council')],
  ['BURWOOD', source('burwood', 'burwood-council')],
  ['CAMDEN', source('camden', 'camden-council', 'https://www.camden.nsw.gov.au/environment/flood-information')],
  [
    'CAMPBELLTOWN',
    source(
      'campbelltown',
      'campbelltown-city-council',
      'https://www.campbelltown.nsw.gov.au/Local-Environment/Sustainability-and-Resilience/What-were-vulnerable-to/Floods-and-Storms',
    ),
  ],
  [
    'CANADA BAY',
    source(
      'canada-bay',
      'city-of-canada-bay-council',
      'https://www.canadabay.nsw.gov.au/development/plans-policies-and-controls/flood-studies',
    ),
  ],
  [
    'CANTERBURY-BANKSTOWN',
    source(
      'canterbury-bankstown',
      'canterbury-bankstown-council',
      'https://www.cbcity.nsw.gov.au/environment/rivers-creeks-and-waterways/floodplain-and-stormwater-management',
    ),
  ],
  [
    'CITY OF PARRAMATTA',
    source(
      'city-parramatta',
      'city-of-parramatta-council',
      'https://www.cityofparramatta.nsw.gov.au/environment/flooding-and-emergencies/floodsmart-parramatta',
    ),
  ],
  ['CUMBERLAND', source('cumberland', 'cumberland-council')],
  [
    'FAIRFIELD',
    source(
      'fairfield',
      'fairfield-city-council',
      'https://www.fairfieldcity.nsw.gov.au/Planning-and-Building/Planning-and-Policies/Flood-Maps',
    ),
  ],
  [
    'GEORGES RIVER',
    source(
      'georges-river',
      'georges-river-council',
      'https://www.georgesriver.nsw.gov.au/Development/Planning-Controls/Draft-Plans/Overland-Flood-Study',
    ),
  ],
  [
    'HAWKESBURY',
    source(
      'hawkesbury',
      'hawkesbury-city-council',
      'https://www.hawkesbury.nsw.gov.au/for-residents/mapping/flood-extent-maps',
    ),
  ],
  [
    'HORNSBY',
    source(
      'hornsby',
      'the-council-of-the-shire-of-hornsby',
      'https://yoursay.hornsby.nsw.gov.au/flood-risk-management',
    ),
  ],
  ['HUNTERS HILL', source('hunters-hill', 'the-council-of-the-municipality-of-hunters-hill')],
  [
    'INNER WEST',
    source('inner-west', 'inner-west-council', 'https://www.innerwest.nsw.gov.au/rivers-and-waterways/flooding'),
  ],
  [
    'KU-RING-GAI',
    source(
      'ku-ring-gai',
      'ku-ring-gai-council',
      'https://www.krg.nsw.gov.au/Environment/Sustainable-living/Prepare-for-extreme-weather/Flooding',
    ),
  ],
  ['LANE COVE', source('lane-cove', undefined, 'https://www.lanecove.nsw.gov.au/Community/Emergency-Management')],
  [
    'LIVERPOOL',
    source(
      'liverpool',
      'liverpool-city-council',
      'https://www.liverpool.nsw.gov.au/environment/waterways-management/floodplain-risk-management',
    ),
  ],
  ['MOSMAN', source('mosman', 'mosman-municipal-council', 'https://mosman.nsw.gov.au/environment/water')],
  ['NORTH SYDNEY', source('north-sydney', 'north-sydney-council', 'https://www.northsydney.nsw.gov.au/floodstudy')],
  [
    'NORTHERN BEACHES',
    source(
      'northern-beaches',
      'northern-beaches-council',
      'https://www.northernbeaches.nsw.gov.au/environment/natural-hazards/flooding',
    ),
  ],
  [
    'PENRITH',
    source(
      'penrith',
      'penrith-city-council',
      'https://www.penrithcity.nsw.gov.au/services/other-services/floodplain-management',
    ),
  ],
  [
    'RANDWICK',
    source(
      'randwick',
      'randwick-city-council',
      'https://www.randwick.nsw.gov.au/environment-and-sustainability/what-were-doing/managing-flooding',
    ),
  ],
  [
    'RYDE',
    source(
      'ryde',
      'ryde-city-council',
      'https://www.ryde.nsw.gov.au/Planning-and-Development/Planning-Controls/Other-Planning-Considerations/Floodplain-Risk-Management',
    ),
  ],
  ['STRATHFIELD', source('strathfield', 'strathfield-municipal-council')],
  [
    'SUTHERLAND SHIRE',
    source(
      'sutherland-shire',
      'sutherland-shire-council',
      'https://www.sutherlandshire.nsw.gov.au/play-and-explore/beaches-and-waterways/floodplain-management-program',
    ),
  ],
  [
    'SYDNEY',
    source('sydney', 'council-of-the-city-of-sydney', 'https://www.cityofsydney.nsw.gov.au/floodplain-management'),
  ],
  ['THE HILLS SHIRE', source('hills-shire', 'the-hills-shire-council')],
  [
    'WAVERLEY',
    source(
      'waverley',
      'waverley-council',
      'https://www.waverley.nsw.gov.au/trees-gardens-animals-noise-and-property/stormwater-and-flooding/flooding-in-waverley',
    ),
  ],
  ['WILLOUGHBY', source('willoughby', 'willoughby-city-council')],
  ['WOLLONDILLY', source('wollondilly', 'wollondilly-shire-council')],
  [
    'WOOLLAHRA',
    source(
      'woollahra',
      'woollahra-municipal-council',
      'https://www.woollahra.nsw.gov.au/Environment/water-and-our-harbour/floodplain-management',
    ),
  ],
]);

// The GRapp_LGA layer lists the councils in the separate SES Georges River map.
const georgesRiverAreas = new Set([
  'BAYSIDE',
  'CAMPBELLTOWN',
  'CANTERBURY-BANKSTOWN',
  'CUMBERLAND',
  'FAIRFIELD',
  'GEORGES RIVER',
  'LIVERPOOL',
  'SUTHERLAND SHIRE',
]);

export { georgesRiverAreas, sydneySources };

# Will It Flood? — Privacy policy

Effective 25 December 2026. Taylor publishes Will It Flood?, an independent tool for checking official flood mapping in South East Queensland, Greater Sydney and metropolitan Melbourne.

## Opening the popup

When you open the Chrome extension, Chrome gives it temporary access to the active tab’s URL and title. The popup checks them on your device. On a supported Domain or realestate.com.au listing, it extracts a property address from the title and puts it in an editable search field. The extension does not transmit the tab URL or full title, read the page body or monitor other tabs. The standalone Android app uses manual entry and has no access to browser tabs.

Opening the popup or typing in the search field does not send a search.

## Running a search

Choosing **Check flood mapping** sends the address components you confirm, or the lot and plan you enter, directly to the public services for the selected areas.

- With **All areas** selected, a recognised state or postcode limits the address search to the matching state. Without either, a street address can go to all supported regions. A plan format can also identify the state. Ambiguous lot and plan searches default to Queensland.
- You can narrow the search to one metropolitan area, South East Queensland or an individual Queensland council.
- To match the property and check the maps, the app can send property and parcel identifiers, registered coordinates, boundary outlines or map tile coordinates near the property. A retry repeats the relevant lookup. These locations describe the property you searched for. The app does not ask for your device’s GPS location.

## Services that can receive lookup data

- Greater Sydney uses NSW Spatial Services at `portal.spatial.nsw.gov.au` for properties, lots and administrative areas, and NSW planning maps at `mapprod3.environment.nsw.gov.au`. NSW SES study coverage and Georges River mapping use `services1.arcgis.com`. Flood map tiles come from `tiles.arcgis.com`. The app compares the site with the downloaded tile polygons on your device.
- Metropolitan Melbourne uses Victorian Government Vicmap address, property, parcel and planning records hosted by Esri at `services-ap1.arcgis.com`. The Victorian planning service at `spatial.planning.vic.gov.au` receives the site boundary for catchment and flood extent checks.
- Brisbane uses Brisbane City Council open data at `data.brisbane.qld.gov.au` for addresses and parcels and its flood metrics hosted by Esri at `services2.arcgis.com`.
- Logan uses Logan City Council address and parcel records at `services5.arcgis.com` and flood maps at `arcgis.lcc.wspdigital.com`.
- Ipswich uses Ipswich City Council Development.i at `web-prod-geoserver-icc-e-01.azurewebsites.net` and Queensland Government parcel and historical flood services at `spatial-gis.information.qld.gov.au`.
- The Gold Coast uses Queensland Government address, postcode and parcel services at `spatial-gis.information.qld.gov.au` and City of Gold Coast flood layers at `services.arcgis.com` and `services-ap1.arcgis.com`.

Requests use HTTPS. The services receive your connection’s IP address and may keep logs under their own policies. Following a map, local information or report link opens the provider’s website. A link can include the property’s council area, map centre, lot, land number or property identifier.

## Storage and sharing

Searches and results stay in memory while the popup is open. Closing the popup discards them. The app has no account system, saved search history, analytics or advertising. Taylor operates no server that receives your searches. Taylor does not sell lookup information or use it for advertising, credit or lending decisions.

Will It Flood?’s use of information received from Google APIs complies with the Chrome Web Store User Data Policy, including its Limited Use requirements. [Chrome Web Store Limited Use policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use)

## Contact

For privacy questions, contact Taylor through the project’s support page. Issues are public, so please leave personal details and private addresses out of your message. [Will It Flood? support](https://github.com/OptimusOpus/will-it-flood/issues)

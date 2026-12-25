# Will It Flood?

Check official flood maps for a street address or lot and plan in **Greater Sydney**, **metropolitan Melbourne** or **South East Queensland**. The Chrome extension and personal Android build use the same public data. A result describes the land and the maps checked. It cannot tell you whether water will reach a building or apartment, or provide emergency warnings.

| Search area | Coverage | What the app checks |
| --- | --- | --- |
| Greater Sydney | [33 councils](https://www.planning.nsw.gov.au/plans-in-nsw/the-sydney-plan/frequently-asked-questions) | NSW SES modelled and historical flood extents, study coverage, NSW flood planning maps and the separate Georges River map in its eight council areas |
| Metropolitan Melbourne | [31 metropolitan councils](https://www.viccouncils.asn.au/find-your-council/council-map) | Current flood overlays, the Urban Floodway Zone and the relevant catchment’s 1% annual chance flood extent |
| South East Queensland | Brisbane, Logan, Ipswich and Gold Coast | Council and state layers described below, with individual council filters |

Address coverage is broader than flood study coverage. **Limited flood mapping here** means the statewide map marks some or all of the site as missing information. **No overlap** applies only to the layers checked. Flooding is still possible in either case. When a service fails, the popup names the missing check and keeps any verified findings.

## Install from the Chrome Web Store

[Will It Flood? on the Chrome Web Store](https://chromewebstore.google.com/detail/will-it-flood/baehbpjhogeneifjkpjolgecglmlngjm) is available in Australia. To use changes in this checkout before release, [build from source](#build-from-source) and load the local extension.

<details>
<summary>Earlier Queensland release screenshots</summary>

<img width="1280" height="800" alt="image" src="https://github.com/user-attachments/assets/3cf8add4-70d4-4ea1-94b8-20ff33290e49" />
<img width="1280" height="800" alt="image" src="https://github.com/user-attachments/assets/63ff9d7e-3fc1-49c8-b3b5-ffe9fc8c6e50" />

</details>

## Load or reload locally in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. If you already loaded this checkout’s `dist/` folder, click **Reload** on the **Will It Flood?** card. For a first installation, choose **Load unpacked** and select `dist/`.
3. If you use the portable ZIP, extract the new ZIP into the folder Chrome already loads and click **Reload**, or choose **Load unpacked** for a new folder. Select the folder that directly contains `manifest.json`.
4. Open the Extensions menu, pin **Will It Flood?**, then open the toolbar popup.

The extension queries public services directly. It needs an internet connection and works without an account, API key or local server. [Chrome’s unpacked extension guide](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)

## Install on an Android phone

Copy `dist-zip/will-it-flood-android.apk` to the phone, open the file in **Files** or **Downloads**, and tap **Install**. If Android asks, allow that file manager to install this app. Open **Will It Flood?** from the app drawer and type or paste an address. This standalone app uses the same property lookups and opens official reports in your browser. Automatic listing prefill is available in the desktop Chrome extension.

## Try a property

Leave **All areas** selected, enter a full address, then choose **Check flood mapping**. A state or postcode directs a street address to just that state. Without either, all supported regions can receive the search. You can also select a metro area, all four Queensland councils or a single Queensland council. If several records match, choose the correct property. Use **Change address** to edit the search.

The Sydney and Melbourne examples below were checked on 25 December 2026. Live records can change.

| Search for | What to look for |
| --- | --- |
| **1 Botany Road, Waterloo NSW 2017** | NSW records show **1–3 Botany Road**. The 1% annual chance and probable maximum flood maps both overlap the site. |
| **77 Macquarie Street, Windsor NSW 2756** | The two modelled extents and the historical flood extent overlap the property. |
| **1 George Street, Lidcombe NSW 2141** | NSW SES marks a gap in study coverage. The result links to Cumberland’s local information and studies. |
| **103 Central Avenue, Chipping Norton NSW 2170** | The Georges River map shows potential flooding. The separate statewide study gap remains visible. |
| **1 Navigator Street, Maribyrnong VIC 3032** | The Land Subject to Inundation Overlay and Melbourne Water’s 1% waterway flood extent both overlap the land. [Open the VicPlan property report](https://spatial.planning.vic.gov.au/report?pfi=1741286&Type=Property&source=vicplan). |
| **1 Raven Lane, Maribyrnong VIC 3032** | The planning and 1% flood extent checks completed without an overlap. |
| **250 Elizabeth Street, Melbourne VIC 3000** | Vicmap links the building to a shared site at 222–260 Elizabeth Street. The site has a Special Building Overlay (SBO2) and intersects the 1% underground drainage flood extent. |
| **11 Nicholas Street, Ipswich QLD 4305** | The Nicholas Street Precinct has three current Council property records at this address. Choose **1SP349831** for a January 2011 historical extent intersection. The two checked extents had no overlap on **3SP349831** or **4SP349831** on 24 November 2026. [Council land record](https://developmenti.ipswich.qld.gov.au/Home/PropertyDetailsView?landNumber=197723) |
| **16 Merle Finimore Avenue, Ipswich QLD 4305** | Queens Park, **1SP154140**. Both historical extent checks completed with no intersection on 24 November 2026. [Council land record](https://developmenti.ipswich.qld.gov.au/Home/PropertyDetailsView?landNumber=144688) |
| **135 Bundall Road, Surfers Paradise QLD 4217** | Gold Coast Civic Chamber, **4SP148594**. On 24 November 2026 the flood planning map returned **3.108 m AHD** for the Designated Flood Level and all six modelled depth bands across the lot, from **<30cm** to **>2.0m**. [Council meeting location](https://www.goldcoast.qld.gov.au/Council/Council-meetings) |
| **10 Waterford Court, Bundall QLD 4217** | Four registered lots, including common property **CPBUP12372**. On 24 November 2026 all four intersected the modelled depth layer. The common-property designated level was **3.712 m AHD**. |
| **105 George Street, Beenleigh QLD 4207** | Logan City Council’s Beenleigh Customer Service Centre. The popup resolves it to **1RP128941**. On 24 November 2026 the overland flow layer intersected the lot. |
| **12 Cardwell Court, Meadowbrook QLD 4131** | Riverdale Park, lot **997SP104713**. On 24 November 2026 different parts of the lot intersected high, moderate and low risk areas. Both the river and creek results showed a 20% annual-chance scenario. [Council park directory](https://www.logan.qld.gov.au/community/parks-and-gardens/holding-an-event-in-a-park) |
| **119 Lamington Street, New Farm** | Brisbane Powerhouse, lot **2RP210504**. The January 2011 river level is 3.0 m AHD. Council estimates minimum ground at 3.4 m AHD. The popup links to the FloodWise report. |

On a supported realestate.com.au or Domain listing in NSW, Victoria or Queensland, the Chrome popup can suggest the address from the tab title. Check it before submitting. Manual entry works on any tab.

## Reading a Greater Sydney result

[NSW Spatial Services](https://portal.spatial.nsw.gov.au/server/rest/services/NSW_Land_Parcel_Property_Theme/MapServer) supplies the property or lot outline. The app checks the council, suburb and supplied postcode against administrative boundaries. Include a unit where the register has one, for example `2/1 George St, Marrickville NSW 2204`. A unit must match the registered address. If an address has no linked outline, try its official lot identifier.

Sydney searches prefer the exact registered address. If you enter a number inside a range, include the street type and suburb. For example, `105/3 Botany Rd, Waterloo NSW 2017` matches `105/1–3 Botany Road`. For ranges spanning more than 40 street numbers, enter the complete range.

For a deposited plan, enter `lot//DPnumber`, `lot/section/DPnumber` or `Lot 1 on DP12345`. A strata plan checks the shared site. For example, `SP68853` resolves to the Waterloo site above. A Queensland lot such as `28SP103292` still searches Queensland.

- [NSW SES Local Flood Insights](https://storymaps.arcgis.com/stories/e4d6136f7fc044d3a63739c2674f291e) supplies the 1% annual chance, probable maximum flood and historical extent maps. The app intersects the property with vector polygons on the device. Historical mapping combines events and does not identify a date or depth. Empty map tiles alone cannot establish study coverage.
- The statewide **No Flood Information Available** layer marks gaps. Even inside a study area, the public maps may omit hazards such as local overland flow. Check [local flood studies](https://flooddata.ses.nsw.gov.au/) or ask the council. A very large site can exceed the detailed tile limit and return an incomplete check.
- The [NSW flood planning layer](https://www.planningportal.nsw.gov.au/opendata/dataset/epi-flood) covers selected planning instruments. In the eight councils on the [SES Georges River map](https://www.arcgis.com/apps/mapviewer/index.html?webmap=34109d3c49c34fbbbc5dce408f12b80e), the app also checks that map’s 2021 potential flooding layer. A local overlap can appear alongside a statewide data gap.

## Reading a metropolitan Melbourne result

[Vicmap Address](https://www.land.vic.gov.au/maps-and-spatial/spatial-data/vicmap-catalogue/vicmap-address) and Vicmap Property link the street address to an active property polygon in a metropolitan council. Include the apartment number for a unit search. For a shared site, the registered base can have another frontage. The popup displays that address when available. Use the standard parcel identifier, for example `1\PS700001` or `Lot 1 on PS700001`, to check a specific surveyed parcel.

The app checks gazetted **Land Subject to Inundation** (LSIO), **Special Building** (SBO), **Floodway** (FO) and **Rural Floodway** (RFO) overlays, including schedule numbers, and the **Urban Floodway Zone** (UFZ). These are planning controls. They do not give an annual probability, flood depth or floor level. Edge-only contact is shown separately. A missing zone record leaves the check incomplete.

The app separately checks the [1% annual chance flood extent](https://spatial.planning.vic.gov.au/server/rest/services/planning_flood_control/MapServer/2) for the catchment beneath the property. For [Melbourne Water](https://spatial.planning.vic.gov.au/server/rest/services/planning_flood_control/MapServer/11), it separates waterway, underground drainage and coastal extents under existing conditions. It excludes future climate scenarios. A 1% event has a one-in-100 chance of being reached or exceeded in a given year. The mapped extent describes the land. It cannot establish the probability of water entering a specific building. Study coverage varies. [Melbourne Water’s guide to annual chance](https://www.melbournewater.com.au/about/publications/news/what-1-100-year-flood-event)

The planning report PDF uses the matched property or parcel identifier. Its planning controls can differ from the flood extent map. Confirm the location in [VicPlan](https://www.planning.vic.gov.au/planning-schemes/using-vicplan) and see [Melbourne Water’s guide to flood planning controls](https://www.melbournewater.com.au/building-and-works/flooding-information-and-advice/flood-planning-controls-explained).

## Reading a Queensland result

For a property with several lots, the popup summarises the findings across the holding. Expand a lot to see its result. A missing assessment appears separately. For a Brisbane strata address, a separate **Common property** entry shows the scheme land when Council confirms a current common lot.

## Reading an Ipswich result

Development.i supplies Council’s current property number, land number and lot/plan relationships. An address can identify several properties. Choose by lot or property number. The popup checks all registered lots for the chosen property, including lots with a different street address. A direct lot/plan search checks only that cadastral lot. Queensland’s current cadastre supplies each boundary. [Ipswich Development.i](https://developmenti.ipswich.qld.gov.au/) · [Queensland cadastre](https://spatial-gis.information.qld.gov.au/arcgis/rest/services/PlanningCadastre/QSCF_LandParcelPropertyFramework/MapServer/115)

The popup checks two Queensland **FloodLines** layers. The January 1974 layer maps the maximum inundation extent along the Brisbane and Bremer rivers. The January 2011 layer represents water visible in imagery at the time of capture and can miss the flood peak. A verified intersection can cover just part of a lot. An empty result applies only to these two published extents. Historic depth at a building and future flood likelihood require other evidence. [1974 Floodline](https://spatial-gis.information.qld.gov.au/arcgis/rest/services/InlandWaters/FloodLines/MapServer/12) · [January 2011 Floodline](https://spatial-gis.information.qld.gov.au/arcgis/rest/services/InlandWaters/FloodLines/MapServer/14)

Open **Ipswich Historical Flood Maps** to select the property and generate Council’s historical report, including February 2022 where available. For the planning overlay, open **Ipswich City Plan** and select **OV12 Flood Risk and Overland Flow**. The automated result covers the two historical events only. [Council’s flood mapping guide](https://www.ipswich.qld.gov.au/About-Council/Initiatives/Environment/Waterways/Floods/Flood-Mapping)

## Reading a Gold Coast result

The Queensland address register links each official address, including its unit when supplied, to its recorded lots. The popup confirms those lots in the Gold Coast City local government area. A unit search also checks confirmed common property on the strata plan. The result covers the lots attached to the address in these records. A separately titled or unaddressed holding may require its own lot/plan search. The Queensland geocoder uses 9999 for scheme common property. The popup reconciles it with the cadastral CP identifier and the City flood map’s lot 0. A provided postcode is checked at the registered address point. Flood mapping uses the entire cadastral polygon. [Queensland addresses](https://spatial-gis.information.qld.gov.au/arcgis/rest/services/PlanningCadastre/QSCF_LandParcelPropertyFramework/MapServer/0) · [Postcode boundaries](https://spatial-gis.information.qld.gov.au/arcgis/rest/services/Boundaries/AdministrativeBoundaries/MapServer/3)

- **Modelled flood depth** lists each City flood planning map band that intersects the lot or its boundary. The six bands describe different parts of the land. They cannot determine the depth inside a building or on an apartment floor. [City depth layer and legend](https://services-ap1.arcgis.com/lnVW0dLI3fvST2hd/arcgis/rest/services/Flood_Depth_City_Plan_Version_6_update1/FeatureServer/0)
- **Designated Flood Level for Residential Buildings** is a separate elevation in metres above the Australian Height Datum. The popup reads the record for the exact lot/plan and rounds to three decimal places. The City’s map treats a matching record with a null level as having no designated level for the mapped scenario. A missing lot record leaves the level check incomplete, even when the depth layer responds. [City property flood level layer](https://services.arcgis.com/3vStCH7NDoBOZ5zn/arcgis/rest/services/Designated_Flood_Level_for_Residential_Buildings/FeatureServer/0)
- Open the **Gold Coast flood planning map** to inspect these published model results. For an official property report, Council offers a paid flood level search. Its City Plan provides the current statutory flood overlay. Local runoff and other flood scenarios can still affect the site. [Planning for flood](https://www.goldcoast.qld.gov.au/Planning-building/Development-resources/Planning-for-flood) · [Flood level search](https://www.goldcoast.qld.gov.au/Planning-building/Buying-and-selling-property/Mapping-search/Flood-level-search)

## Reading a Logan result

The lookup matches a Logan City Council primary address to its current cadastral lots via Council’s property key. It checks each lot boundary against layers from the **May 2025 Logan Flood Portal** map service. One lot can intersect several features or risk categories. A result describes the land. It cannot tell you whether floodwater entered a building, reached a particular floor, or how deep it was there. [Council’s flood studies and reports](https://www.logan.qld.gov.au/residents/disasters-and-emergencies/types-of-disasters/flood) · [Map layers](https://arcgis.lcc.wspdigital.com/server/rest/services/FloodPortal/ConsolidatedFloodData_20250505/MapServer)

- **Flood risk areas** combine the likelihood of flooding with how hazardous floodwater may be, including its depth and speed. **Investigation area** means Council needs further study to establish the risk. Where Council identifies an investigation area without a risk category, the popup qualifies the river, creek and isolation information. When Council has additional information for the property, the popup directs you to the notice in the Logan Flood Portal.
- **River flooding** and **Creek flooding** show the most frequent modelled scenario from the published study extents that intersects the lot, including its boundary. The annual percentage is the chance of an event of that size or larger in a given year. The study scenarios include projected climate conditions. Council also models the probable maximum flood, which has no assigned annual percentage here. The portal separately maps current-climate scenarios and local depths. [Logan flood study extents](https://arcgis.lcc.wspdigital.com/server/rest/services/FloodPortal/AllStudyExtent_20250505/MapServer/0)
- **High flow area** identifies land that carries hazardous floodwater. **Overland flow** identifies land that surface runoff may cross during heavy rain. **Isolation** means rising water can cut access. A low flood island can subsequently go under water. A high flood island can lose access while higher ground remains above water. [Council’s Flood Portal guide](https://s3-ap-southeast-2.amazonaws.com/lcc-docs-planning/root/Flood/Logan%20Flood%20Portal%20-%20Help%20Guide.pdf)
- **No overlap in the checked layers** applies only to this lot and the layers the popup successfully checked. Local waterways can lack a completed study, and flooding remains possible. If only some layers answer, the popup names the unavailable layers and displays any verified intersections. A missing boundary or incomplete checks without a verified intersection give **Flood lookup unavailable**.
- **Open property in Logan Flood Portal** uses Council’s property key. Select **Property Flood Report** there for Council’s assessment and maps. Council’s guide says the interactive portal is available from Australia. A multi-lot property report may cover a larger area than a directly entered lot. Council publishes changes to its mapping and future planning instruments separately. [Logan Flood Portal](https://flood.logan.qld.gov.au/) · [Council mapping updates](https://www.logan.qld.gov.au/planning-and-building/Flood-maps)

Council lists the Beenleigh example as a public service centre. Queensland’s land parcel register independently identifies its lot as Beenleigh, Logan City. A Logan-only lookup uses Council’s services. [Council service centres](https://www.logan.qld.gov.au/connect-with-us) · [Queensland record for 1RP128941](https://spatial-gis.information.qld.gov.au/arcgis/rest/services/PlanningCadastre/QSCF_LandParcelPropertyFramework/MapServer/120/query?where=lotplan%3D%271RP128941%27&f=pjson&outFields=lotplan%2Clocality%2Clga&returnGeometry=false)

## Reading a Brisbane result

- River, creek and storm tide show the highest Council likelihood band recorded on any part of the selected lot. The overland flow entry means some part of the lot overlaps a mapped overland flow area.
- **Modelled flood coverage** shows the most frequent modelled event with a positive area of overlap for each source among the 20%, 5%, 2% and 1% annual-chance scenarios. Council publishes these areas separately from its likelihood bands. A lot can have modelled coverage without a likelihood flag.
- Recorded historical flood levels are elevations in metres above the Australian Height Datum (m AHD). Compare them with the estimated ground elevations on the lot. A date or modelled elevation alone does not establish whether water reached a building.
- **No mapped overlap recorded** means the available record contains no likelihood or overland flow flags and no positive coverage in the modelled scenarios checked. Flooding is still possible. The popup reports an unavailable assessment separately when the parcel has no usable flood data.
- For flood depths, planning details or an official FloodWise property report, follow the Council links. [Brisbane’s guide to flood maps and property reports](https://www.brisbane.qld.gov.au/community-support-and-safety/natural-disasters-and-emergencies/flooding-in-brisbane/flood-maps-and-reports)

## Data and privacy

The popup reads the active tab’s title and URL locally for listing prefill. Only submitting the search sends property details to public map services. The popup keeps no search history. The [privacy policy](PRIVACY.md) lists the hosts, data sent and search-area rules. Both packages include this notice and [source credits](chrome-extension/public/credits.txt). The additional services support cross-origin requests, so the extension needs no new Chrome host permissions.

The State of Queensland supplies the cadastral and state address records and publishes FloodLines, including 1974 source mapping from Ipswich and Brisbane City Councils. Australia Post and Geoscape supply the postcode boundaries. Ipswich City Council supplies Development.i records. City of Gold Coast supplies the flood planning map data. [Queensland FloodLines dataset and CC BY 4.0 licence](https://www.data.qld.gov.au/dataset/flood-extent-series) · [Packaged credits and source layers](chrome-extension/public/credits.txt)

Logan City Council supplies the primary address register, cadastre and flood mapping. The primary address dataset is licensed under CC BY 3.0 Australia. The popup joins Council records and summarises map intersections. [Primary property addresses and licence](https://www.arcgis.com/home/item.html?id=38de8363dd93425199ac449eac4b1891) · [Logan cadastre](https://services5.arcgis.com/ZUCWDRj8F77Xo351/arcgis/rest/services/VIEW_Latest_Cadastre/FeatureServer/0) · [Logan flood map service](https://arcgis.lcc.wspdigital.com/server/rest/services/FloodPortal/ConsolidatedFloodData_20250505/MapServer)

Brisbane parcel boundaries are © Brisbane City Council and © State of Queensland (Department of Resources). Address and flood records are © Brisbane City Council. The extension matches addresses to parcels and summarises Council’s likelihood flags, modelled flood coverage, historical levels and estimated ground elevations. The four Brisbane datasets are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

- [Property address locations](https://data.brisbane.qld.gov.au/explore/dataset/property-address-locations/)
- [Property boundaries — Parcel](https://data.brisbane.qld.gov.au/explore/dataset/property-boundaries-parcel/)
- [Flood awareness property parcel metrics](https://brisbane.hub.arcgis.com/maps/b5dd1159f3024397b8035239216fed1a_0)
- [Council’s metric definitions](https://data.brisbane.qld.gov.au/explore/dataset/flood-awareness-property-parcel-metrics-reference/)

## Build from source

Use Node.js 22.15.1 or newer and pnpm 10.11.0. Run these commands from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm build
```

This writes the unpacked extension to `dist/`. Run `pnpm zip` to rebuild it and create `dist-zip/will-it-flood.zip`.

For a personal Android APK, run `pnpm build` followed by `bash android/build.sh`. The script uses a JDK, Android SDK Platform 36, Android Build Tools 35.0.0 and the local Android debug signing key. It checks the standard macOS and Linux SDK directories. Set `ANDROID_HOME` for a custom location. It writes `dist-zip/will-it-flood-android.apk`.

Run `pnpm test` for the lookup and listing tests, `pnpm type-check` for TypeScript, `pnpm lint` for ESLint, and `pnpm e2e` to exercise the packaged popup in Chrome for Testing. Set `E2E_LIVE_COUNCIL=true` to include live checks in Sydney, Melbourne and all four Queensland council areas. The tests use public services and require an internet connection. On Ubuntu where Chrome for Testing needs the installed Chrome sandbox, run `CHROME_DEVEL_SANDBOX=/opt/google/chrome/chrome-sandbox E2E_LIVE_COUNCIL=true pnpm e2e`.

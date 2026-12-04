# SkyWindow observing map

Search 6,394 observing spots across all 50 states by city or GPS, darkness, parking, and cell service.

## Cell service

Filter by carrier for predicted outdoor 4G LTE or 5G, by nearby measurements for a mobile test in the spot’s map tile, or by park-reported service. Filters combine. Each pin shows all three sources, including conflicting reports. An empty match means the source has no matching evidence.

Carrier records come from [FCC filings via Esri Living Atlas](https://www.arcgis.com/home/item.html?id=dd4bdbfa87df4910a08ee727e5e36614), matched by resolution-9 H3 hexagon. Test counts come from the latest four published quarters of [Speedtest by Ookla](https://registry.opendata.aws/speedtest-global-performance/), matched by zoom-16 tile. These derived counts use [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Tests can be elsewhere in the same tile and do not identify a carrier. Source dates and counts are in `data/manifest.json`.

## Campground previews

The daily refresh matches [Recreation.gov RIDB media](https://ridb.recreation.gov/download) by facility ID or by a campsite’s recorded parent facility. Existing National Park Service photos take priority. The catalogue keeps the selected photo URL, caption and credit. For campgrounds without a photo or with a broken link, the preview requests a labeled [USGS aerial image](https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer) centered on the pin. Image files stay with their providers.

## Run locally

From the repository root, run `python3 -m http.server 8000 --directory skywindow-map` and open [localhost:8000](http://localhost:8000). The bundled data works without an API key. To verify the snapshot, run `python3 skywindow-map/skywindow_data/check.py skywindow-map/data`.

## Data and refresh

Locations come from [Campsite Atlas / Recreation.gov](https://github.com/kirkwood-justin/campsite-atlas-data), [NPS campgrounds and parking lots](https://www.nps.gov/subjects/developer/api-documentation.htm), and [Wikipedia contributors](https://en.wikipedia.org/wiki/Wikipedia:Reusing_Wikipedia_content). Bortle estimates use [David Lorenz’s VIIRS atlas](https://djlorenz.github.io/astronomy/lp/) and the [ClearDarkSky scale](https://server1.cleardarksky.com/lp/2FrkRvrILlp.html). [NASA Black Marble](https://ladsweb.modaps.eosdis.nasa.gov/missions-and-measurements/products/VJ146A1) supplies daily night lights. City references use [GeoNames via Joelacus (CC BY 4.0)](https://github.com/joelacus/world-cities), and [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api) handles city searches.

The daily workflow checks providers at 19:37 UTC. It prefers the repository Actions secret `NPS_API_KEY` and can use api.data.gov’s lower-quota public demo key. On NPS rate limits or temporary outages it uses the latest complete NPS input on hand. The manifest records the original NPS fetch date and fallback reason. Pull requests that change the refresh workflow or data pipeline build a downloadable catalogue for review. Scheduled runs on the default branch publish it to `skywindow-data`.

## App integration

The React map is in `client/`. For new member pins it samples the Lorenz numerical atlas at the submitted coordinates. If the atlas is unavailable, the API uses the nearest catalogue estimate and the spot detail labels it. State is assigned from the nearest catalogue site within 250 miles.

To enable production database sync, apply `006_catalogue_evidence.sql` after the team’s migration 005 and configure repository Actions secrets `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The publish job reports a skipped sync until these are configured. It upserts the validated snapshot in one transaction, preserving existing spot IDs and attached reviews and photos. Production Browse reads these changes when configured for the live API. Mock mode uses the snapshot packaged at client build time.

For a local check, run `node server/scripts/import-catalogue.js --dry-run`. Set `CATALOGUE_FILE` to use a different snapshot. Kemil Beach is the positive example for overnight observing access. Its permission is limited to active night-sky viewing. The cell-service switch requires a positive site report. The additional controls match FCC outdoor carrier predictions and nearby Ookla mobile tests independently.

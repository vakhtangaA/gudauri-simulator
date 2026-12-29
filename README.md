# Gudauri simulator

The real Gudauri in 3D, in the browser: tap lifts, pistes, peaks and places, read their stories, take a guided flight, see today's weather, or ski, jump and paraglide. Georgian, English and Russian. WebGL 2, no server needed.

    npm install
    npm run dev      # http://localhost:5173
    npm run build    # finished site in dist/, any static host will do

`npm run data` rebuilds `public/data` from `raw/dem.tif` (Copernicus GLO-30, tile N42 E044) and `raw/osm.json` (Overpass export).

`node tools/shot.mjs <script.mjs>` opens the running game in Chrome for tests; `window.G` is the handle.

## Data

- Map: (c) OpenStreetMap contributors, ODbL 1.0. `public/data/map.json` is derived from it and stays under the ODbL.
- Heights: produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.
- Weather: Open-Meteo.com, CC BY 4.0, asked for live by the visitor's browser.
- Typeface: FiraGO, SIL Open Font License 1.1.

Unofficial fan project, not affiliated with or endorsed by the Gudauri resort. Not for real-world navigation.

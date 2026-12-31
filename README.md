# Gudauri simulator

The real Gudauri in 3D, in the browser: tap lifts, pistes, peaks and places, read their stories, take a guided flight, see today's weather, or ski, jump and paraglide. Georgian, English and Russian. WebGL 2, no server needed.

    npm install
    npm run dev      # http://localhost:5173
    npm run build    # finished site in dist/, any static host will do

`npm run data` rebuilds `public/data` from `raw/dem.tif` (Copernicus GLO-30, tile N42 E044) and `raw/osm.json` (Overpass export).
`npm run photo` downloads two clear winter Sentinel-2 pictures (8 January 2025 and 11 March 2026) and works out from them where rock and grass show through the snow, what colour the ground is, and the bumps the 30 m heights miss. It needs Python with Pillow.

`node tools/shot.mjs <script.mjs>` opens the running game in Chrome for tests; `window.G` is the handle.

Links: `#/lift/goodaura`, `#/piste/kobi`, `#/story/khinkali`, `#/list/peak`, `#/plan/2/half` (level 1-3, `half` or `day`) and `#/race/<piste>/<hundredths>/<ghost>` (`src/dare.js`).
Offline: `npm run build` writes `dist/sw.js` from `tools/sw.js` and the list of built files (`vite.config.js`). Goals, best times, choices and location stay on the device.

Readable pages for search engines and link previews: `tools/export-guide.mjs` reads them out of the running game into `tools/guide.json` and `public/pic`, and every build writes `/en`, `/ka`, `/ru` and `sitemap.xml` from that (`tools/guide.mjs`).

## Data

- Map: (c) OpenStreetMap contributors, ODbL 1.0. `public/data/map.json` is derived from it and stays under the ODbL.
- Rock, snow cover and fine relief: contains modified Copernicus Sentinel data 2025 and 2026.
- Heights: produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.
- Weather: Open-Meteo.com, CC BY 4.0, asked for live by the visitor's browser.
- Typeface: FiraGO, SIL Open Font License 1.1.

Unofficial fan project, not affiliated with or endorsed by the Gudauri resort. Not for real-world navigation.

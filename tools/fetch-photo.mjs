// Copies the pieces of two clear winter Sentinel-2 pictures that cover the map into raw/ (free data, see README).
import { writeFileSync, existsSync } from 'node:fs';
import { fromUrl } from 'geotiff';

const BASE = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/38/T';
const DAYS = { jan: ['2025/1', '20250108'], mar: ['2026/3', '20260311'] };
const CX = 457880, CY = 4704660; // ORIGIN in UTM 38N, rounded; build-photo.mjs works out the exact place
const jobs = [];
for (const b of ['B02', 'B03', 'B04', 'B08', 'B11']) {
  for (const day of ['jan', 'mar']) jobs.push([day, 'MN', b, 'in', 8200, b === 'B11' ? 20 : 10]);
  if (b !== 'B08') for (const tile of ['MN', 'MM']) jobs.push(['jan', tile, b, 'out', 32000, 40]);
}
async function get([day, tile, band, part, half, res]) {
  const file = `raw/s2-${day}-${tile}-${band}-${part}.bin`; if (existsSync(file)) return;
  const [dir, date] = DAYS[day], tif = await fromUrl(`${BASE}/${tile}/${dir}/S2B_38T${tile}_${date}_0_L2A/${band}.tif`), n = Math.round((2 * half) / res);
  const d = await tif.readRasters({ bbox: [CX - half, CY - half, CX + half, CY + half], width: n, height: n, interleave: true, fillValue: 0, resampleMethod: 'bilinear' });
  writeFileSync(file, Uint16Array.from(d)); let zero = 0; for (const v of d) zero += v === 0; console.log(file, n, 'empty', ((zero / d.length) * 100).toFixed(1) + '%');
}
await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = jobs.shift()); ) for (let i = 1; ; i++) try { await get(j); break; } catch (e) { if (i === 4) throw e; } }));

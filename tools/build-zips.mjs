// Builds server/zips.json from the public US Census file "Gaz_zcta_national" (ZIP code areas and their center points).
// Run: unzip -p 2025_Gaz_zcta_national.zip | node tools/build-zips.mjs
// near: ZIP → miles in a straight line from Jeffersontown, KY (up to 100). known: every ZIP in the file, as differences in base 36.
import { readFileSync, writeFileSync } from 'node:fs';
const HOME = [38.2186, -85.5558], // 1746 Watterson Trail, Jeffersontown, KY 40299
  rad = x => x * Math.PI / 180;
const miles = (a, b) => { const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2; return 3958.8 * 2 * Math.asin(Math.sqrt(h)); };
const [head, ...lines] = readFileSync(0, 'utf8').trim().split(/\r?\n/), sep = head.includes('|') ? '|' : '\t', cols = head.split(sep).map(x => x.trim());
const at = n => { const i = cols.indexOf(n); if (i < 0) throw new Error(`No column ${n}`); return i; }, Z = at('GEOID'), LA = at('INTPTLAT'), LO = at('INTPTLONG');
const near = {}, all = [];
for (const l of lines) { const c = l.split(sep).map(x => x.trim()), m = miles(HOME, [Number(c[LA]), Number(c[LO])]); if (!/^\d{5}$/.test(c[Z]) || !Number.isFinite(m)) throw new Error(`Bad line: ${l}`); all.push(Number(c[Z])); if (m <= 100) near[c[Z]] = Math.max(1, Math.round(m)); }
all.sort((a, b) => a - b);
writeFileSync(new URL('../server/zips.json', import.meta.url), JSON.stringify({ source: 'US Census Bureau Gazetteer, ZCTA', home: HOME, near, known: all.map((x, i) => (x - (all[i - 1] || 0)).toString(36)).join(',') }));
console.log(all.length, 'ZIP codes,', Object.keys(near).length, 'within 100 miles', ['40299', '40202', '40502', '45202', '46204', '37201', '22030'].map(z => `${z}: ${near[z] ?? 'far'}`).join(', '));

// FenceSets server: serves site/ and the /api for order requests, contractor accounts,
// restricted contractor pricing and the admin panel. Node 24+, no npm dependencies.
//
// Env:
//   PORT (default 8787)            DB_PATH (default server/data/fencesets.db)
//   ADMIN_EMAIL, ADMIN_PASSWORD    creates/updates the admin account on start
//   NOTIFY_WEBHOOK_URL             optional: POST JSON here on new orders/applications
//   RESEND_API_KEY                 optional: turns on email notifications via Resend
//   NOTIFY_EMAIL                   optional: where they go (the address from Admin → Invoices & email comes first, the owner's email last)
//   NOTIFY_FROM                    optional: sender on a domain confirmed in Resend; needed to email customers
//   STRIPE_SECRET_KEY              optional: the "Pay" button on invoices (Stripe Checkout)
//   COOKIE_SECURE=1                set when served over HTTPS
//   HOST (default 127.0.0.1)       set HOST=0.0.0.0 on a hosting platform
//   CATALOG_GZ_B64                 private price list for hosting (gzip+base64 of catalog/catalog.json)
//   SITE_URL (default https://www.fencesets.com)  the address search engines should show
//   GEOCODER_URL                   optional: another address for the US Census address search (used in tests)
//   UPLOADS_DIR (default next to the database)  photos/videos uploaded in the admin panel
import http from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream, createWriteStream, mkdirSync, unlinkSync } from 'node:fs';
import { join, dirname, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { gunzipSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import { migratePages, pagesError, themeError } from './page-model.mjs';
import { STATUSES, createCrm } from './crm.mjs';
import { createStats, gaTag } from './stats.mjs';
import { newCodes, oldCode, renewed } from './codes.mjs';
import { PUBLIC_PAGES, DAY, pageKey, renderPublicPage, sitemap, listed, robots, llms, pageTexts } from './seo.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');
const BASE = (process.env.SITE_URL || 'https://www.fencesets.com').replace(/\/*$/, '/');
const PORT = Number(process.env.PORT || 8787);
const DB_PATH = process.env.DB_PATH || join(ROOT, 'server/data/fencesets.db');
mkdirSync(dirname(DB_PATH), { recursive: true });
const UPLOADS = process.env.UPLOADS_DIR || join(dirname(DB_PATH), 'uploads');
mkdirSync(UPLOADS, { recursive: true });

// Private price list (official contractor pricing). Never in the public repo. Loaded from, in order:
// 1) the file the owner uploaded in the admin panel (next to the database), 2) CATALOG_GZ_B64 (gzip+base64),
// 3) catalog/catalog.json (local development). Without it the site still runs and shows "Request a Quote".
const PRIVATE_CATALOG = join(dirname(DB_PATH), 'private-catalog.json');
const ORDER_PHOTOS = join(dirname(DB_PATH), 'order-photos'); // yard photos from quote requests: only the team can open them
mkdirSync(ORDER_PHOTOS, { recursive: true });
const EMPTY_CATALOG = { styles: [], gates: { kits: [], frames: [] }, components: [], retail: {}, flags: [] };
export function validPriceList(c) {
  return c && Array.isArray(c.styles) && c.styles.every(s => Array.isArray(s.variants)) && c.gates && Array.isArray(c.gates.kits) && Array.isArray(c.components);
}
function decodeEnvCatalog(v) {
  const b = Buffer.from(String(v).trim().replace(/^["']|["']$/g, '').replace(/\s+/g, ''), 'base64');
  return JSON.parse((b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b).toString('utf8'));
}
let CATALOG_SOURCE = 'none';
function loadCatalog() {
  const tries = [['uploaded', () => existsSync(PRIVATE_CATALOG) && JSON.parse(readFileSync(PRIVATE_CATALOG, 'utf8'))],
    ['variable', () => process.env.CATALOG_GZ_B64 && decodeEnvCatalog(process.env.CATALOG_GZ_B64)],
    ['file', () => existsSync(join(ROOT, 'catalog/catalog.json')) && JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8'))]];
  for (const [src, fn] of tries) {
    try { const c = fn(); if (c && validPriceList(c)) { CATALOG_SOURCE = src; return renewed(c); } if (c) console.error(`Price list (${src}) has the wrong format; skipped.`); }
    catch (e) { console.error(`Price list (${src}) could not be read: ${e.message}`); }
  }
  console.error('No price list loaded: contractor prices are empty until the owner uploads it in Admin → Prices.');
  return EMPTY_CATALOG;
}
let CATALOG = loadCatalog();

export { STATUSES };

// ---------- catalog ----------
// The public catalog (names, photos, SKUs — no prices) is editable in the admin panel. Default: site/catalog.js.
// Source prices come only from the private catalog/catalog.json (official pricing PDF).
const readJsConst = file => { const t = readFileSync(file, 'utf8'); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); };
export const DEFAULT_CATALOG = readJsConst(join(SITE, 'catalog.js'));
export const DEFAULT_CONTENT = readJsConst(join(SITE, 'content.js'));
const SOURCE_PRICE = new Map();
function buildSourcePrices() {
  SOURCE_PRICE.clear();
  for (const s of CATALOG.styles) for (const v of s.variants) SOURCE_PRICE.set(v.sku, v.price);
  for (const k of CATALOG.gates.kits) for (const o of k.options || []) SOURCE_PRICE.set(o.sku, o.price);
  for (const x of [...(CATALOG.gates.frames || []), ...CATALOG.components]) SOURCE_PRICE.set(x.sku, x.price);
}
buildSourcePrices();

let ITEMS = new Map(), COLORS = new Set(); // sku -> {sku, kind, name, sourcePrice, colorRequired}
function rebuildIndex(pub) {
  const m = new Map();
  for (const s of pub.styles) for (const v of s.variants)
    m.set(v.sku, { sku: v.sku, kind: 'kit', name: `${s.name} Fence Kit (${v.height}' H × ${v.width || 6}' W)`, style: s.id, height: v.height, colorRequired: true });
  for (const k of pub.gates.kits) for (const o of k.options)
    m.set(o.sku, { sku: o.sku, kind: 'gate', name: `${k.name} Kit — ${o.label}`, colorRequired: o.infill === 'composite' });
  for (const f of pub.gates.frames) m.set(f.sku, { sku: f.sku, kind: 'gate-frame', name: `${f.name} (${f.size}, frame only)`, colorRequired: false });
  for (const c of pub.components) if (!m.has(c.sku)) m.set(c.sku, { sku: c.sku, kind: 'part', name: c.name, colorRequired: c.sku === 'FSF109' });
  for (const it of m.values()) it.sourcePrice = SOURCE_PRICE.get(it.sku) ?? null;
  ITEMS = m; COLORS = new Set(pub.colors.map(c => c.name));
}

// ---------- database ----------
export const db = new DatabaseSync(DB_PATH);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, role TEXT NOT NULL, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL,
  status TEXT NOT NULL, company TEXT, first_name TEXT, last_name TEXT, phone TEXT, address TEXT, ein TEXT, business_type TEXT,
  website TEXT, review_note TEXT, created_at TEXT NOT NULL, reviewed_at TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, ref TEXT UNIQUE NOT NULL, type TEXT NOT NULL, user_id INTEGER, customer TEXT NOT NULL,
  items TEXT NOT NULL, subtotal REAL, price_basis TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS order_events(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), status TEXT, note TEXT, by TEXT, at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS prices(sku TEXT PRIMARY KEY, contractor REAL, retail REAL, updated_at TEXT, updated_by TEXT);
CREATE TABLE IF NOT EXISTS content(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT);
CREATE TABLE IF NOT EXISTS content_drafts(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL, updated_by TEXT, rev TEXT NOT NULL, note TEXT);
CREATE TABLE IF NOT EXISTS content_history(id INTEGER PRIMARY KEY, key TEXT NOT NULL, value TEXT, at TEXT NOT NULL, by TEXT, note TEXT);
CREATE TABLE IF NOT EXISTS media(id INTEGER PRIMARY KEY, file TEXT UNIQUE NOT NULL, name TEXT, mime TEXT NOT NULL, size INTEGER NOT NULL, at TEXT NOT NULL, by TEXT);
CREATE TABLE IF NOT EXISTS page_dates(url TEXT PRIMARY KEY, hash TEXT NOT NULL, day TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY, at TEXT NOT NULL, by TEXT, action TEXT NOT NULL, detail TEXT);`);
const logActivity = (by, action, detail = '') => db.prepare('INSERT INTO activity(at,by,action,detail) VALUES(?,?,?,?)').run(new Date().toISOString(), by || null, action, String(detail).slice(0, 500));
const CRM = createCrm(db, logActivity, { base: BASE, site: () => getKey('site') });
const STATS = createStats({ keyFile: join(dirname(DB_PATH), 'google-key.json'), loginFile: join(dirname(DB_PATH), 'google-login.json'), base: BASE, names: () => Object.fromEntries(publicCatalog().styles.map(s => [s.id, s.name])), urls: () => listed(publicCatalog()).map((u, n) => ({ u, n })),
  setting: k => db.prepare('SELECT value FROM crm_settings WHERE key=?').get(k)?.value || '', put: (k, v) => db.prepare('INSERT OR REPLACE INTO crm_settings(key,value) VALUES(?,?)').run(k, v) });
// The counter of www.fencesets.com, once and only on the live server (test copies are not counted). The owner can change or empty it in Admin → Statistics.
if (process.env.RAILWAY_GIT_COMMIT_SHA) db.prepare("INSERT OR IGNORE INTO crm_settings(key,value) VALUES('ga_id','G-9T60CSNDNK'),('ga_property','571453276')").run();

// ---------- editable content ----------
// Every key is stored whole; a missing key means "use the default from site/content.js / site/catalog.js".
export const CONTENT_KEYS = ['site', 'pages', 'faq', 'install', 'calculator', 'texts', 'catalog'];
// Page titles for Google that were never changed by the owner follow the site's newer default titles.
const OLD_TITLES = { home: 'FenceSets — Composite Fence Kits. One Kit = One Section.', diy: 'DIY — Do It Yourself Composite Fence Kits & Installation | FenceSets',
  contractors: 'Contractor Program — Contractor Pricing on Fence Kits | FenceSets', support: 'Support — Installation, Shipping, Warranty, Returns & FAQ | FenceSets' };
// FenceSets is its own company: texts saved earlier that name another one are dropped when they are read.
const OTHER = /^FenceSets (·|is) a brand of United Source Group LLC\.?$/;
const ownName = (key, v) => {
  if (key === 'site' && OTHER.test(v.footerLegal || '')) v.footerLegal = DEFAULT_CONTENT.site.footerLegal;
  if (key === 'pages') for (const p of Object.values(v)) for (const b of p.blocks || []) if (b.cols) b.cols = b.cols.map(c => c.filter(e => !(e.kind === 'text' && OTHER.test(e.text || ''))));
  return v;
};
// Home page update of 2026-12-15 (family-owned, prices upfront, comparison; returns are 100% refundable).
// Applied once, when the server starts, to pages saved earlier (published and draft): the owner's own edits stay,
// and the new blocks can be removed in the admin panel afterwards without coming back.
const OLD_HERO = { subtitle: 'Everything You Need. One Complete Kit.', text: 'FenceSets sells complete composite fence kits: co-extruded WPC boards with a matte black aluminum post and rail system. One kit = one 6-foot section, in 10 styles and 3 heights.' };
const OLD_RETURNS = 'Please contact us about returns before you order. Our team explains the terms for your order when we confirm it.';
const homeUpdate = v => {
  const h = v?.home, D = DEFAULT_CONTENT.pages, find = (bl, t) => bl.find(b => b.type === t);
  if (!h?.blocks || (h.rev || 1) >= D.home.rev) return v;
  const col = find(h.blocks, 'hero')?.cols?.[0], dcol = find(D.home.blocks, 'hero').cols[0];
  if (col) {
    if (!col.some(e => e.kind === 'label')) col.unshift(structuredClone(dcol.find(e => e.kind === 'label')));
    for (const kind of ['subtitle', 'text']) { const e = col.find(e => e.kind === kind); if (e && e.text === OLD_HERO[kind]) e.text = dcol.find(x => x.kind === kind).text; }
  }
  const add = ['prices', 'compare'].filter(t => !find(h.blocks, t)).map(t => structuredClone(find(D.home.blocks, t)));
  h.blocks.splice(h.blocks.findIndex(b => b.type === 'hero') + 1, 0, ...add);
  const card = bl => (bl || []).flatMap(b => (b.cols || []).flat()).find(e => e.anchor === 'returns');
  const r = card(v.support?.blocks); if (r && r.text === OLD_RETURNS) r.text = card(D.support.blocks).text;
  h.rev = D.home.rev;
  return v;
};
const OLD_GOOGLE = { // titles and descriptions of the site before 2026-12-23
  home: ['Composite Fence Kits — Privacy & Modern Fence Panels | FenceSets', "Complete composite fence kits: co-extruded WPC boards with a matte black aluminum post and rail system. 10 styles, 4', 5' or 6' tall, 6' wide sections, 4 board colors."],
  diy: ['DIY Fence Kits — Composite Fence You Install Yourself | FenceSets', "DIY composite fence kits for homeowners: 10 styles, 4', 5' or 6' tall, 6' wide sections, 4 board colors, matching gates. Installation video and step-by-step instructions."],
  contractors: ['Composite Fence for Contractors — Contractor Pricing & Bulk Orders | FenceSets', 'Contractors, builders and dealers: apply to the FenceSets contractor program for contractor pricing on complete composite fence section kits and bulk orders.'],
  support: ['How to Install a Composite Fence — Guide, FAQ & Support | FenceSets'] };
const newTitles = v => {
  for (const [k, old] of Object.entries(OLD_TITLES)) if (v?.[k] && [old, OLD_GOOGLE[k][0]].includes(v[k].title)) v[k].title = DEFAULT_CONTENT.pages[k].title;
  for (const [k, [, old]] of Object.entries(OLD_GOOGLE)) if (old && v?.[k]?.description === old) v[k].description = DEFAULT_CONTENT.pages[k].description;
  return v;
};
const defaultOf = key => key === 'catalog' ? DEFAULT_CATALOG : DEFAULT_CONTENT[key];
function getKey(key) {
  const r = db.prepare('SELECT value FROM content WHERE key=?').get(key);
  const v = r ? JSON.parse(newCodes(r.value)) : structuredClone(defaultOf(key));
  return key === 'pages' ? ownName(key, newTitles(migratePages(v))) : ownName(key, v); // pages saved in the older format are read as the current one
}
const FOOT_GUIDES = [{ label: 'Buying Guide', href: 'guide.html' }, { label: 'Composite Fence Cost', href: 'composite-fence-cost.html' }, { label: 'Composite vs. Vinyl', href: 'composite-vs-vinyl-fence.html' }, { label: 'Fence Louisville, KY', href: 'fence-louisville-ky.html' }];
for (const table of ['content', 'content_drafts']) { // 2026-12-18: "Our Work" in the menu, once
  const r = db.prepare(`SELECT value FROM ${table} WHERE key='site'`).get(); if (!r) continue;
  const v = JSON.parse(r.value);
  if (v && !Array.isArray(v.work)) { v.work = structuredClone(DEFAULT_CONTENT.site.work); db.prepare(`UPDATE ${table} SET value=? WHERE key='site'`).run(JSON.stringify(v)); } // Our Work videos, now edited in the admin panel
  if (!Array.isArray(v?.nav) || (v.navRev || 1) >= 2) continue;
  if (!v.nav.some(n => n.href === 'work.html')) { const c = v.nav.findIndex(n => n.href === 'contractors.html'); v.nav.splice(c < 0 ? v.nav.length : c + 1, 0, { label: 'Our Work', href: 'work.html' }); }
  v.navRev = 2; db.prepare(`UPDATE ${table} SET value=? WHERE key='site'`).run(JSON.stringify(v));
  if (table === 'content') logActivity('system', 'update', 'Menu: Our Work page');
}
for (const table of ['content', 'content_drafts']) { // 2026-12-19: the buying guides in the footer, once
  const r = db.prepare(`SELECT value FROM ${table} WHERE key='site'`).get(); if (!r) continue;
  const v = JSON.parse(r.value), col = v?.footerColumns?.find?.(c => c.title === 'Support') || v?.footerColumns?.at?.(-1);
  if (!Array.isArray(col?.links) || v.footRev >= 3) continue;
  for (const l of FOOT_GUIDES) if (!v.footerColumns.some(c => (c.links || []).some(x => x.href === l.href))) col.links.push({ ...l });
  for (const l of col.links) if (l.label === 'FAQ' && l.href === 'support.html#faq') l.href = 'fence-faq.html';
  v.footRev = 3; db.prepare(`UPDATE ${table} SET value=? WHERE key='site'`).run(JSON.stringify(v));
}
for (const table of ['content', 'content_drafts']) { // 2026-12-23: the page with all states in the footer, once
  const r = db.prepare(`SELECT value FROM ${table} WHERE key='site'`).get(), v = r && JSON.parse(r.value), l = { label: 'Fence Delivery by State', href: 'fence-delivery-by-state.html' };
  const col = v?.footerColumns?.find?.(c => c.title === 'Support') || v?.footerColumns?.at?.(-1); if (!Array.isArray(col?.links) || v.footRev >= 4) continue;
  if (!v.footerColumns.some(c => (c.links || []).some(x => x.href === l.href))) col.links.push(l);
  v.footRev = 4; db.prepare(`UPDATE ${table} SET value=? WHERE key='site'`).run(JSON.stringify(v));
}
const DELIVERY = [["Delivery is quoted for your address before you pay.", "Free delivery within 100 miles of Jeffersontown, KY. Over 100 miles, delivery is paid by the customer and quoted before you pay."],
  ["Fence systems are supplied from Kentucky. Delivery cost and timing depend on your address and order size. Our team confirms delivery details with you before the order is confirmed and before you pay.", "Third-party carriers deliver your order. Delivery is free within 100 miles of Jeffersontown, Kentucky. Over 100 miles, the customer pays for delivery, and we tell you the cost before you pay. Timing depends on your address and order size."]];
for (const table of ['content', 'content_drafts']) { // 2026-12-19: free delivery within 100 miles; only texts nobody changed are replaced
  const r = db.prepare(`SELECT value FROM ${table} WHERE key='pages'`).get(); if (!r) continue;
  const s = DELIVERY.reduce((x, [a, b]) => x.replaceAll(JSON.stringify(a), () => JSON.stringify(b)), r.value);
  if (s !== r.value) db.prepare(`UPDATE ${table} SET value=? WHERE key='pages'`).run(s);
}
for (const table of ['content', 'content_drafts']) { // 2026-12-19: the quote page is now 3 steps; its old intro text is replaced only if nobody changed it
  const r = db.prepare(`SELECT value FROM ${table} WHERE key='texts'`).get(); if (!r) continue;
  const v = JSON.parse(r.value);
  if (v && v['quote.intro'] === 'Leave your name, phone and email. Our team contacts you with the price and delivery details.') { v['quote.intro'] = DEFAULT_CONTENT.texts['quote.intro']; db.prepare(`UPDATE ${table} SET value=? WHERE key='texts'`).run(JSON.stringify(v)); }
}
for (const table of ['content', 'content_drafts']) {
  const r = db.prepare(`SELECT value FROM ${table} WHERE key='pages'`).get(); if (!r) continue;
  const v = JSON.parse(r.value);
  if (v?.home?.rev === 3 && v.home.blocks) { // the camera preview was taken off the site: drop its block from saved home pages
    v.home.blocks = v.home.blocks.filter(b => b.anchor !== 'try'); v.home.rev = 2;
    db.prepare(`UPDATE ${table} SET value=? WHERE key='pages'`).run(JSON.stringify(v));
  }
  if (!v?.home?.blocks || (v.home.rev || 1) >= DEFAULT_CONTENT.pages.home.rev) continue;
  db.prepare(`UPDATE ${table} SET value=? WHERE key='pages'`).run(JSON.stringify(homeUpdate(migratePages(v))));
  if (table === 'content') logActivity('system', 'update', 'Home page: family-owned, prices upfront, comparison; returns text');
}
for (const table of ['content', 'content_drafts']) { // 2026-12-19: main headings say what we sell; once, and only if nobody changed them
  const p = db.prepare(`SELECT value FROM ${table} WHERE key='pages'`).get(), v = p && JSON.parse(p.value);
  if (v?.home?.blocks && !v.home.h1Rev) {
    const t = v.home.blocks.filter(b => b.type === 'hero').flatMap(b => (b.cols || []).flat()).find(e => e?.kind === 'title');
    if (t?.text?.trim() === 'Custom Fence' && t.accent?.trim() === 'Wholesale Price') t.text = 'Composite Fence Panels & Kits';
    v.home.h1Rev = 1; db.prepare(`UPDATE ${table} SET value=? WHERE key='pages'`).run(JSON.stringify(v));
  }
  const r = db.prepare(`SELECT value FROM ${table} WHERE key='texts'`).get(), x = r && JSON.parse(r.value);
  if (x?.['shop.title'] === 'Shop Fence Kits') { x['shop.title'] = DEFAULT_CONTENT.texts['shop.title']; db.prepare(`UPDATE ${table} SET value=? WHERE key='texts'`).run(JSON.stringify(x)); }
}
for (const table of ['content', 'content_drafts']) { // 2026-12-22: the short calculator on the home page, once; the owner can move, hide or delete it
  const r = db.prepare(`SELECT value FROM ${table} WHERE key='pages'`).get(), v = r && JSON.parse(r.value), h = v?.home;
  if (!Array.isArray(h?.blocks) || h.calcRev) continue;
  if (!h.blocks.some(b => b.type === 'calculator')) h.blocks.splice(h.blocks.findIndex(b => b.type === (h.blocks.some(x => x.type === 'prices') ? 'prices' : 'hero')) + 1, 0, structuredClone(DEFAULT_CONTENT.pages.home.blocks.find(b => b.type === 'calculator')));
  h.calcRev = 1; db.prepare(`UPDATE ${table} SET value=? WHERE key='pages'`).run(JSON.stringify(v));
}
let jsCache = {};
function publicCatalog() {
  const c = getKey('catalog');
  return { ...c, colors: c.colors.filter(x => !x.hidden), styles: c.styles.filter(s => !s.hidden).map(s => ({ ...s, variants: s.variants.filter(v => !v.hidden) })).filter(s => s.variants.length),
    gates: { ...c.gates, kits: c.gates.kits.filter(k => !k.hidden).map(k => ({ ...k, options: (k.options || []).filter(o => !o.hidden) })).filter(k => k.options.length) } };
}
function generatedJs(name) {
  if (jsCache[name]) return jsCache[name];
  const data = name === 'catalog' ? publicCatalog() : Object.fromEntries(CONTENT_KEYS.filter(k => k !== 'catalog').map(k => [k, getKey(k)]));
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16));
  return (jsCache[name] = `/* Generated by the FenceSets server from the admin panel. */\nconst ${name === 'catalog' ? 'CATALOG' : 'CONTENT'}=${json};\n`);
}

// Validation: the site escapes every text it renders; here we only guard shape and size.
function checkJson(v, depth = 0) {
  if (depth > 12) throw Object.assign(new Error('Content is nested too deeply.'), { code: 400 });
  if (typeof v === 'string') { if (v.length > 20000) throw Object.assign(new Error('A text is too long (max 20,000 characters).'), { code: 400 }); return; }
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return;
  if (Array.isArray(v)) { if (v.length > 500) throw Object.assign(new Error('A list is too long.'), { code: 400 }); v.forEach(x => checkJson(x, depth + 1)); return; }
  if (typeof v === 'object') { for (const [k, x] of Object.entries(v)) { if (k.length > 60 || k === '__proto__') throw Object.assign(new Error('Invalid field name.'), { code: 400 }); checkJson(x, depth + 1); } return; }
  throw Object.assign(new Error('Invalid content.'), { code: 400 });
}
const bad = msg => { throw Object.assign(new Error(msg), { code: 400 }); };
function validateContent(key, v) {
  checkJson(v);
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  if (key === 'faq') { if (!Array.isArray(v) || v.some(x => !obj(x) || typeof x.q !== 'string' || typeof x.a !== 'string')) bad('Each FAQ item needs a question and an answer.'); return; }
  if (!obj(v)) bad('Invalid content.');
  if (key === 'pages') { const e = pagesError(v); if (e) bad(e); }
  if (key === 'texts' && Object.values(v).some(x => typeof x !== 'string')) bad('Invalid content.');
  if (key === 'install' && (!Array.isArray(v.steps) || v.steps.some(s => !obj(s)))) bad('Installation steps are missing.');
  if (key === 'calculator') { const w = Number(v.sectionWidth), e = Number(v.extraPercent ?? 0);
    if (!(w > 0 && w <= 50)) bad('Section width must be between 0 and 50 ft.'); if (!(e >= 0 && e <= 100)) bad('Extra must be 0–100%.'); }
  if (key === 'site' && (typeof v.phone !== 'string' || typeof v.email !== 'string' || !Array.isArray(v.nav))) bad('Phone, email and menu are required.');
  if (key === 'site') { const e = themeError(v.theme); if (e) bad(e); }
  if (key === 'catalog') {
    for (const k of ['colors', 'categories', 'styles', 'components']) if (!Array.isArray(v[k])) bad(`Catalog is missing ${k}.`);
    if (!obj(v.gates) || !Array.isArray(v.gates.kits) || !Array.isArray(v.gates.frames)) bad('Catalog is missing gates.');
    const skus = new Set(), sku = x => { if (typeof x !== 'string' || !/^[A-Za-z0-9-]{2,40}$/.test(x)) bad(`Invalid SKU: ${x}`); if (skus.has(x)) bad(`Duplicate SKU: ${x}`); skus.add(x); };
    const ids = new Set();
    for (const s of v.styles) {
      if (!obj(s) || typeof s.id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(s.id) || ids.has(s.id)) bad(`Invalid or duplicate style id: ${s && s.id}`); ids.add(s.id);
      if (!s.name || !Array.isArray(s.variants)) bad(`Style ${s.id} needs a name and sizes.`);
      for (const x of s.variants) { if (!obj(x)) bad('Invalid size.'); sku(x.sku); if (!(Number(x.height) > 0)) bad(`Height is missing for ${x.sku}.`); }
    }
    for (const k of v.gates.kits) { if (!obj(k) || !Array.isArray(k.options)) bad('Invalid gate kit.'); k.options.forEach(o => sku(o.sku)); }
    v.gates.frames.forEach(f => sku(f.sku));
    for (const c of v.components) if (!skus.has(c.sku)) sku(c.sku);
    if (v.colors.some(c => !obj(c) || !c.name)) bad('Each color needs a name.');
  }
}
// Drafts: one shared draft per key. The website shows only published content; publishing makes the drafts live.
// rev = which version an editor started from, so nobody silently overwrites someone else's newer changes.
const draftRow = key => db.prepare('SELECT * FROM content_drafts WHERE key=?').get(key);
const draftRev = key => { const d = draftRow(key); return d ? d.rev : 'p' + (db.prepare('SELECT updated_at FROM content WHERE key=?').get(key)?.updated_at || ''); };
const draftValue = key => { const d = draftRow(key); if (!d) return getKey(key); const v = JSON.parse(newCodes(d.value)); return ownName(key, key === 'pages' ? migratePages(v) : v); };
const draftInfo = key => { const d = draftRow(key); return { rev: draftRev(key), draft: d ? { at: d.updated_at, by: d.updated_by } : null }; };
const checkRev = (key, rev) => { if (rev !== undefined && rev !== draftRev(key)) throw Object.assign(new Error('This section was changed in another window.'), { code: 409, data: { key, by: draftRow(key)?.updated_by || '' } }); };
function saveDraft(key, value, by, note = null) {
  if (key === 'pages') value = migratePages(value);
  if (isDeepStrictEqual(JSON.parse(JSON.stringify(value)), getKey(key))) db.prepare('DELETE FROM content_drafts WHERE key=?').run(key); // same as on the website: no draft needed
  else db.prepare('INSERT INTO content_drafts(key,value,updated_at,updated_by,rev,note) VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at, updated_by=excluded.updated_by, rev=excluded.rev, note=excluded.note')
    .run(key, JSON.stringify(value), now(), by, randomBytes(6).toString('hex'), note);
  return { ok: true, key, value: draftValue(key), ...draftInfo(key) };
}
function publishDrafts(revs, by) {
  const rows = db.prepare('SELECT * FROM content_drafts').all();
  for (const d of rows) if (revs[d.key] !== d.rev) checkRev(d.key, String(revs[d.key] || '-')); // publish only what this editor has seen
  for (const d of rows) { d.value = newCodes(d.value); validateContent(d.key, JSON.parse(d.value)); }
  const t = now();
  db.exec('BEGIN');
  try {
    for (const d of rows) {
      // Content equal to the original is not stored, so later updates of the original reach the website.
      if (isDeepStrictEqual(JSON.parse(d.value), defaultOf(d.key))) db.prepare('DELETE FROM content WHERE key=?').run(d.key);
      else db.prepare('INSERT INTO content(key,value,updated_at,updated_by) VALUES(?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at, updated_by=excluded.updated_by').run(d.key, d.value, t, by);
      db.prepare('INSERT INTO content_history(key,value,at,by,note) VALUES(?,?,?,?,?)').run(d.key, d.value, t, by, d.note || 'Published');
      db.prepare('DELETE FROM content_history WHERE key=? AND id NOT IN (SELECT id FROM content_history WHERE key=? ORDER BY id DESC LIMIT 200)').run(d.key, d.key);
      db.prepare('DELETE FROM content_drafts WHERE key=?').run(d.key);
      logActivity(by, 'content.published', d.key);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  jsCache = {}; rebuildIndex(getKey('catalog'));
  return rows.map(d => d.key);
}
rebuildIndex(getKey('catalog'));

// ---------- media ----------
const MEDIA = [ // [mime, ext, maxBytes, magic test]
  ['image/jpeg', 'jpg', 15e6, b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', 'png', 15e6, b => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))],
  ['image/webp', 'webp', 15e6, b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
  ['image/gif', 'gif', 15e6, b => b.toString('latin1', 0, 4) === 'GIF8'],
  ['video/mp4', 'mp4', 80e6, b => b.toString('latin1', 4, 8) === 'ftyp'],
  ['application/pdf', 'pdf', 30e6, b => b.toString('latin1', 0, 5) === '%PDF-'],
];

const now = () => new Date().toISOString();
const hashPass = p => { const salt = randomBytes(16); return salt.toString('hex') + ':' + scryptSync(p, salt, 64).toString('hex'); };
const checkPass = (p, stored) => { const [s, h] = String(stored).split(':'); if (!s || !h) return false;
  const a = scryptSync(p, Buffer.from(s, 'hex'), 64), b = Buffer.from(h, 'hex'); return a.length === b.length && timingSafeEqual(a, b); };
const sha = t => createHash('sha256').update(t).digest('hex');

if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
  const u = db.prepare('SELECT id FROM users WHERE email=?').get(email);
  if (u) db.prepare("UPDATE users SET pass=?, role='admin', status='approved' WHERE id=?").run(hashPass(process.env.ADMIN_PASSWORD), u.id);
  else db.prepare("INSERT INTO users(role,email,pass,status,first_name,created_at) VALUES('admin',?,?,'approved','Admin',?)").run(email, hashPass(process.env.ADMIN_PASSWORD), now());
}

// ---------- pricing ----------
// contractor price = official pricing PDF unless an admin changed it; retail = only if an admin approved one.
export function priceRow(sku) {
  const it = ITEMS.get(sku); if (!it) return null;
  const own = db.prepare('SELECT contractor, retail FROM prices WHERE sku=?'), o = own.get(sku) || own.get(oldCode(sku)) || {};
  const retail = o.retail ?? CATALOG.retail?.[sku] ?? null;
  return { sku, contractor: o.contractor ?? it.sourcePrice, retail, source: it.sourcePrice };
}
const allPrices = () => [...ITEMS.keys()].map(priceRow);
const retailPrices = () => Object.fromEntries(allPrices().filter(r => r.retail != null).map(r => [r.sku, r.retail])); // what every visitor may see

// ---------- helpers ----------
export const LIMIT = new Map();
function rateLimited(ip, key, max = 20, windowMs = 10 * 60 * 1000) {
  const k = ip + '|' + key, t = Date.now(), a = (LIMIT.get(k) || []).filter(x => t - x < windowMs);
  a.push(t); LIMIT.set(k, a); return a.length > max;
}
const send = (res, code, data, headers = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(data)); };
const fail = (res, code, error) => send(res, code, { error });
async function body(req, max = 100_000) {
  if (!/application\/json/.test(req.headers['content-type'] || '')) throw Object.assign(new Error('JSON body required'), { code: 415 });
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > max) throw Object.assign(new Error('Body too large'), { code: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { code: 400 }); }
}
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const INSTALL = { diy: 'I install it myself (DIY)', installer: 'Needs an installer', contractor: 'Contractor' };
const TIMELINE = { asap: 'As soon as possible', month: 'Within a month', quarter: 'In 1–3 months', research: 'Just researching' };
const isImage = b => (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) || b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) || (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP');
function cookies(req) { return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))])); }
function currentUser(req) {
  const t = cookies(req).fs_session; if (!t) return null;
  const r = db.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.status<>'disabled'").get(sha(t), Date.now());
  return r || null;
}
function startSession(res, userId) {
  const t = randomBytes(32).toString('hex'), days = 14;
  db.prepare('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)').run(sha(t), userId, Date.now() + days * 864e5);
  return `fs_session=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${process.env.COOKIE_SECURE ? '; Secure' : ''}`;
}
const publicUser = u => u && ({ id: u.id, role: u.role, email: u.email, status: u.status, company: u.company, first_name: u.first_name, last_name: u.last_name });
const approvedContractor = u => u && u.role === 'contractor' && u.status === 'approved';
const isAdmin = u => u && (u.role === 'admin' || u.role === 'staff'); // team member: owner or staff
const isOwner = u => u && u.role === 'admin';
const teamUser = u => ({ id: u.id, role: u.role, email: u.email, name: [u.first_name, u.last_name].filter(Boolean).join(' '), status: u.status, created_at: u.created_at });
// Short request number that is easy to say on the phone: FS-1001, FS-1002… Requests made before this keep their long number.
const makeRef = () => `FS-${1001 + db.prepare('SELECT COALESCE(MAX(id),0) AS n FROM orders').get().n}`;

async function notify(subject, text, data, replyTo) {
  try { if (process.env.NOTIFY_WEBHOOK_URL) await fetch(process.env.NOTIFY_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, text, ...data }) }); }
  catch (e) { console.error('notify webhook failed:', e.message); }
  try { const to = CRM.notifyTo(); if (CRM.mailOn() && to) await CRM.mail({ to, subject, text, replyTo }); }
  catch (e) { console.error('notify email failed:', e.message); }
  console.log(`[notify] ${subject}`);
}

// ---------- validation of order lines ----------
function validateItems(raw, basis) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw Object.assign(new Error('Invalid items.'), { code: 400 });
  if (raw.length > 60) throw Object.assign(new Error('Too many lines in one request.'), { code: 400 });
  return raw.map(x => {
    const it = ITEMS.get(newCodes(str(x.sku, 40)));
    if (!it) throw Object.assign(new Error(`Unknown product: ${str(x.sku, 40)}`), { code: 400 });
    const qty = Number(x.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 9999) throw Object.assign(new Error(`Invalid quantity for ${it.name}`), { code: 400 });
    const color = it.colorRequired ? str(x.color, 20) : null;
    if (it.colorRequired && !COLORS.has(color)) throw Object.assign(new Error(`Choose a board color for ${it.name}`), { code: 400 });
    const p = priceRow(it.sku), unit = basis === 'contractor' ? p.contractor : p.retail;
    return { sku: it.sku, name: it.name, kind: it.kind, color, qty, unitPrice: unit ?? null, lineTotal: unit == null ? null : Math.round(unit * qty * 100) / 100 };
  });
}

// ---------- delivery: free within 100 miles (straight line) of Jeffersontown, KY ----------
const ZIPS = JSON.parse(readFileSync(join(ROOT, 'server/zips.json'), 'utf8')); let lastZip = 0; // built by tools/build-zips.mjs
const KNOWN_ZIPS = new Set(ZIPS.known.split(',').map(x => lastZip += parseInt(x, 36)));
const deliveryTo = zip => Object.hasOwn(ZIPS.near, zip) ? { status: 'free', miles: ZIPS.near[zip] } : { status: KNOWN_ZIPS.has(Number(zip)) ? 'quoted' : 'unknown' };

const rad = x => x * Math.PI / 180;
const milesFromHome = (lat, lon) => { const [a, b] = ZIPS.home, h = Math.sin(rad(lat - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(lat)) * Math.sin(rad(lon - b) / 2) ** 2; return 3958.8 * 2 * Math.asin(Math.sqrt(h)); };
const GEOCODER = process.env.GEOCODER_URL || 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress', GEO = new Map(); // free service of the US Census Bureau, no key; gets the address only, never the name or phone
async function geocode(line, zip) { // → exact miles, or null when the address was not found in this ZIP
  const k = line.toLowerCase() + '|' + zip; if (GEO.has(k)) return GEO.get(k);
  if (rateLimited('all', 'geocode', 300)) return null;
  try {
    const r = await fetch(`${GEOCODER}?${new URLSearchParams({ address: line, benchmark: 'Public_AR_Current', format: 'json' })}`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return null;
    const hit = ((await r.json()).result?.addressMatches || []).find(x => x.addressComponents?.zip === zip), lat = Number(hit?.coordinates?.y), lon = Number(hit?.coordinates?.x);
    const miles = hit && Number.isFinite(lat) && Number.isFinite(lon) ? milesFromHome(lat, lon) : null;
    if (GEO.size > 2000) GEO.clear(); GEO.set(k, miles); return miles;
  } catch { return null; }
}
// By the full address when it can be found, else by the center of the ZIP code.
async function deliveryFor(address, zip) {
  if (address && /\d/.test(address) && zip) {
    let miles = await geocode(`${address}, ${zip}`, zip);
    if (miles == null && address.includes(',')) miles = await geocode(`${address.split(',')[0]}, ${zip}`, zip); // a wrong city name should not matter
    if (miles != null) return miles <= 100 ? { status: 'free', miles: Math.max(1, Math.round(miles)), by: 'address' } : { status: 'quoted', miles: Math.ceil(miles), by: 'address' };
  }
  return { ...deliveryTo(zip), by: 'zip' };
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname, m = req.method, ip = req.socket.remoteAddress || '';
  const user = currentUser(req);

  if (p === '/api/health') return send(res, 200, { ok: true, version: (process.env.RAILWAY_GIT_COMMIT_SHA || '').slice(0, 7) || null }); // shows which commit is live

  if (p === '/api/prices' && m === 'GET') {
    const out = { retail: retailPrices(), basis: 'retail' };
    if (approvedContractor(user)) { out.contractor = Object.fromEntries(allPrices().map(r => [r.sku, r.contractor])); out.basis = 'contractor'; }
    return send(res, 200, out);
  }

  if (p === '/api/delivery' && m === 'GET') {
    const zip = url.searchParams.get('zip') || ''; if (!/^\d{5}$/.test(zip)) return fail(res, 400, 'Please enter a 5-digit ZIP code.');
    return send(res, 200, { zip, ...deliveryTo(zip) });
  }

  if (p === '/api/delivery' && m === 'POST') { // full address: in the body, so it stays out of addresses and logs
    const b = await body(req), zip = str(b.zip, 10).slice(0, 5); if (!/^\d{5}$/.test(zip)) return fail(res, 400, 'Please enter a 5-digit ZIP code.');
    return send(res, 200, { zip, ...await deliveryFor(str(b.address, 240), zip) });
  }

  if (p === '/api/auth/me' && m === 'GET') return send(res, 200, { user: publicUser(user) });

  if (p === '/api/auth/register' && m === 'POST') {
    if (rateLimited(ip, 'register', 5)) return fail(res, 429, 'Too many attempts. Please try again later.');
    const b = await body(req);
    const f = { company: str(b.company), first_name: str(b.first_name, 80), last_name: str(b.last_name, 80), email: str(b.email, 160).toLowerCase(),
      phone: str(b.phone, 40), address: str(b.address, 300), ein: str(b.ein, 12), business_type: str(b.business_type, 60), website: str(b.website, 200) };
    const pass = typeof b.password === 'string' ? b.password : '';
    for (const k of ['company', 'first_name', 'last_name', 'email', 'phone', 'address', 'ein', 'business_type']) if (!f[k]) return fail(res, 400, 'Please fill in all required fields.');
    if (!isEmail(f.email)) return fail(res, 400, 'Please enter a valid email.');
    if (!/^\d{2}-?\d{7}$/.test(f.ein)) return fail(res, 400, 'EIN should be 9 digits, e.g. 12-3456789.');
    if (f.phone.replace(/\D/g, '').length < 10) return fail(res, 400, 'Please enter a phone number with at least 10 digits.');
    if (pass && pass.length < 8) return fail(res, 400, 'Password must be at least 8 characters.');
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(f.email)) return fail(res, 409, 'We already have an application with this email. Our team will contact you.');
    const r = db.prepare(`INSERT INTO users(role,email,pass,status,company,first_name,last_name,phone,address,ein,business_type,website,created_at)
      VALUES('contractor',?,?,'pending',?,?,?,?,?,?,?,?,?)`).run(f.email, pass ? hashPass(pass) : '!', f.company, f.first_name, f.last_name, f.phone, f.address, f.ein, f.business_type, f.website, now());
    notify(`New contractor application: ${f.company}`, `${f.first_name} ${f.last_name} <${f.email}>, ${f.phone}\n${f.business_type}\nReview it in the admin panel.`, { type: 'contractor_application' });
    const created = { user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid)) };
    return pass ? send(res, 201, created, { 'Set-Cookie': startSession(res, r.lastInsertRowid) }) : send(res, 201, created);
  }

  if (p === '/api/auth/login' && m === 'POST') {
    const b = await body(req), email = str(b.email, 160).toLowerCase();
    if (rateLimited(ip, 'login', 60) || rateLimited(ip, 'login:' + email, 10)) return fail(res, 429, 'Too many attempts. Please try again later.');
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (!u || !checkPass(String(b.password || ''), u.pass)) return fail(res, 401, 'Wrong email or password.');
    if (u.status === 'disabled') return fail(res, 403, 'This account is turned off. Ask the owner.');
    return send(res, 200, { user: publicUser(u) }, { 'Set-Cookie': startSession(res, u.id) });
  }

  if (p === '/api/auth/logout' && m === 'POST') {
    const t = cookies(req).fs_session; if (t) db.prepare('DELETE FROM sessions WHERE token=?').run(sha(t));
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'fs_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
  }

  // order request (DIY or contractor). Never charges, never confirms stock.
  if (p === '/api/orders' && m === 'POST') {
    if (rateLimited(ip, 'order', 10)) return fail(res, 429, 'Too many requests. Please call us.');
    const b = await body(req, 6_000_000), c = b.customer || {};
    // Quote request: name, phone, email; from the quote page also ZIP, who installs, when, fence length and yard photos.
    const first = str(c.first_name, 80), last = str(c.last_name, 80);
    const customer = { first_name: first, last_name: last, name: str(c.name, 120) || [first, last].filter(Boolean).join(' '),
      email: str(c.email, 160), phone: str(c.phone, 40), notes: str(c.notes, 2000) };
    const zip = str(c.zip, 10), len = Number(c.length_ft);
    if (zip && !/^\d{5}(-\d{4})?$/.test(zip)) return fail(res, 400, 'Please enter a 5-digit ZIP code.');
    if (zip) customer.zip = zip;
    const address = [str(c.street, 120), str(c.city, 80), str(c.state, 30)].filter(Boolean).join(', '); if (address) customer.address = address; // delivery address, optional
    if (zip) { const d = await deliveryFor(address, zip.slice(0, 5)); customer.delivery = d.status; customer.miles_by = d.by; if (d.miles) customer.miles = d.miles; }
    if (INSTALL[c.install]) customer.install = c.install;
    if (TIMELINE[c.timeline]) customer.timeline = c.timeline;
    if (c.length_ft != null && c.length_ft !== '') { if (!(len > 0 && len <= 100000)) return fail(res, 400, 'Please enter a fence length in feet.'); customer.length_ft = Math.round(len * 10) / 10; }
    // from the fence calculator
    if (c.mode === 'homeowner' || c.mode === 'contractor') customer.mode = c.mode;
    if (Number.isInteger(c.corners) && c.corners > 0 && c.corners < 100) customer.corners = c.corners;
    if (Array.isArray(c.sides) && c.sides.length > 1 && c.sides.length <= 20 && c.sides.every(x => typeof x === 'number' && x > 0 && x <= 2000)) customer.sides = c.sides.map(x => Math.round(x * 10) / 10);
    if (str(c.style, 80)) customer.style = str(c.style, 80);
    if (!first || !last) return fail(res, 400, 'Please enter your first and last name.');
    if (customer.phone.replace(/\D/g, '').length < 10) return fail(res, 400, 'Please enter a phone number with at least 10 digits.');
    if (!isEmail(customer.email)) return fail(res, 400, 'Please enter a valid email.');
    const contractor = approvedContractor(user);
    if (b.type === 'contractor' && !contractor) return fail(res, 403, 'Contractor ordering needs an approved contractor account.');
    const basis = contractor ? 'contractor' : 'retail';
    const items = validateItems(b.items, basis);
    if (!items.length && !customer.notes && !customer.length_ft && !customer.style) return fail(res, 400, 'Please tell us what you need in the message.');
    const photos = Array.isArray(b.photos) ? b.photos.slice(0, 3) : [];
    for (const d of photos) {
      const m2 = typeof d === 'string' && d.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/), buf = m2 && Buffer.from(m2[2], 'base64');
      if (!buf || buf.length > 2_000_000 || !isImage(buf)) return fail(res, 400, 'Photos must be JPG, PNG or WebP pictures under 2 MB.');
      const file = randomBytes(10).toString('hex') + '.' + (m2[1] === 'jpeg' ? 'jpg' : m2[1]);
      await new Promise((ok, no) => { const w = createWriteStream(join(ORDER_PHOTOS, file)); w.on('error', no); w.on('finish', ok); w.end(buf); });
      (customer.photos ||= []).push(file);
    }
    const priced = items.length && items.every(i => i.lineTotal != null);
    const subtotal = priced ? Math.round(items.reduce((a, i) => a + i.lineTotal, 0) * 100) / 100 : null;
    if (contractor) Object.assign(customer, { company: user.company });
    const ref = makeRef(), t = now();
    const r = db.prepare('INSERT INTO orders(ref,type,user_id,customer,items,subtotal,price_basis,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(ref, contractor ? 'contractor' : 'diy', user?.id ?? null, JSON.stringify(customer), JSON.stringify(items), subtotal, basis, 'New Request', t, t);
    db.prepare('INSERT INTO order_events(order_id,status,note,by,at) VALUES(?,?,?,?,?)').run(r.lastInsertRowid, 'New Request', 'Submitted on website', customer.email, t);
    notify(`New request: ${customer.name}${customer.zip ? ', ZIP ' + customer.zip : ''}${customer.length_ft ? ', ' + customer.length_ft + ' ft' : ''} (${ref})`,
      `${customer.name} · ${customer.phone} · ${customer.email}\n` +
      [customer.zip && `ZIP: ${customer.zip}`, customer.address && `Delivery address: ${customer.address}`, customer.install && `Installation: ${INSTALL[customer.install]}`, customer.timeline && `When: ${TIMELINE[customer.timeline]}`,
       customer.length_ft && `Fence length: ${customer.length_ft} ft${customer.sides ? ` (${customer.sides.join(' + ')})` : ''}`, customer.corners && `90° corners: ${customer.corners}`, customer.mode && `Calculator: ${customer.mode}`,
       customer.zip && `Delivery: ${{ free: 'free, within 100 miles', quoted: 'over 100 miles, needs a price', unknown: 'check the distance' }[customer.delivery]}${customer.miles ? ` (about ${customer.miles} miles in a straight line, by ${customer.miles_by === 'address' ? 'the full address' : 'ZIP code only'})` : ''}`, customer.style && `Style: ${customer.style}`, customer.photos && `Yard photos: ${customer.photos.length}`].filter(Boolean).map(x => x + '\n').join('') +
      `${customer.notes ? customer.notes + '\n' : ''}\n` +
      items.map(i => `${i.qty} × ${i.sku} ${i.name}${i.color ? ' — ' + i.color : ''}`).join('\n') + `\n\nSubtotal: ${subtotal == null ? 'to be quoted' : '$' + subtotal.toFixed(2)}\n\nOpen it in the admin panel: ${BASE}admin.html#client-${r.lastInsertRowid}`, { type: 'order', ref }, customer.email);
    CRM.confirm(Number(r.lastInsertRowid)).catch(e => console.error('confirmation failed:', e.message)); // "Thank you" to the customer
    return send(res, 201, { ref, status: 'New Request', subtotal, items });
  }

  if (p === '/api/auth/password' && m === 'POST') {
    if (!user) return fail(res, 401, 'Please sign in.');
    if (rateLimited(ip, 'password', 10)) return fail(res, 429, 'Too many attempts. Please try again later.');
    const b = await body(req), next = typeof b.next === 'string' ? b.next : '';
    if (!checkPass(String(b.current || ''), user.pass)) return fail(res, 400, 'Current password is wrong.');
    if (next.length < 8) return fail(res, 400, 'New password must be at least 8 characters.');
    db.prepare('UPDATE users SET pass=? WHERE id=?').run(hashPass(next), user.id);
    db.prepare('DELETE FROM sessions WHERE user_id=? AND token<>?').run(user.id, sha(cookies(req).fs_session));
    logActivity(user.email, 'password.changed', 'own password');
    return send(res, 200, { ok: true });
  }

  const inv = p.match(/^\/api\/invoice\/([a-f0-9]{40})$/);
  if (inv && m === 'GET') { if (rateLimited(ip, 'invoice', 300)) return fail(res, 429, 'Too many requests. Please try again later.'); return send(res, 200, await CRM.publicInvoice(inv[1], url.searchParams.get('paid') === '1')); }
  const pay = p.match(/^\/api\/invoice\/([a-f0-9]{40})\/pay$/);
  if (pay && m === 'POST') { if (rateLimited(ip, 'pay', 60)) return fail(res, 429, 'Too many requests. Please try again later.'); await body(req); return send(res, 200, await CRM.startPayment(pay[1])); }

  if (p === '/api/my/orders' && m === 'GET') {
    if (!user) return fail(res, 401, 'Please sign in.');
    const rows = db.prepare('SELECT ref,type,items,subtotal,status,created_at,updated_at FROM orders WHERE user_id=? ORDER BY id DESC').all(user.id);
    return send(res, 200, { orders: rows.map(o => ({ ...o, items: JSON.parse(o.items) })) });
  }

  // ----- admin -----
  if (p.startsWith('/api/admin/')) {
    if (!isAdmin(user)) return fail(res, user ? 403 : 401, 'Admin access only.');
    // Non-JSON writes (uploads) must carry this header, so other sites cannot post them with the cookie.
    if (m !== 'GET' && req.headers['x-fs-admin'] !== '1' && !/application\/json/.test(req.headers['content-type'] || '')) return fail(res, 403, 'Missing admin header.');
    if (p === '/api/admin/me' && m === 'GET') return send(res, 200, { user: { ...teamUser(user), owner: isOwner(user) } });
    const op = p.match(/^\/api\/admin\/order-photo\/([a-f0-9]{20}\.(jpg|png|webp))$/);
    if (op && m === 'GET') { const f = join(ORDER_PHOTOS, op[1]); if (!existsSync(f)) return fail(res, 404, 'Not found'); return sendFile(req, res, f, 'private, max-age=86400'); }

    // ----- content (pages, blocks, FAQ, installation, calculator, site settings, catalog) -----
    if (p === '/api/admin/content' && m === 'GET') {
      return send(res, 200, { content: Object.fromEntries(CONTENT_KEYS.map(k => [k, draftValue(k)])), state: Object.fromEntries(CONTENT_KEYS.map(k => [k, draftInfo(k)])), pageTexts: pageTexts(SITE, DEFAULT_CONTENT.texts) });
    }
    if (p === '/api/admin/publish' && m === 'POST') {
      const b = await body(req);
      return send(res, 200, { ok: true, published: publishDrafts(b.revs && typeof b.revs === 'object' ? b.revs : {}, user.email), state: Object.fromEntries(CONTENT_KEYS.map(k => [k, draftInfo(k)])) });
    }
    let mk;
    if ((mk = p.match(/^\/api\/admin\/content\/([a-z]+)$/)) && CONTENT_KEYS.includes(mk[1]) && (m === 'PUT' || m === 'DELETE')) {
      const key = mk[1];
      if (m === 'PUT') { // save the draft
        const b = await body(req, 3_000_000);
        validateContent(key, b.value); checkRev(key, b.rev);
        return send(res, 200, saveDraft(key, b.value, user.email));
      }
      // original=1: the draft becomes the original version; otherwise the draft is dropped
      checkRev(key, url.searchParams.get('rev') ?? undefined);
      if (url.searchParams.get('original') === '1') { logActivity(user.email, 'content.reset', key); return send(res, 200, saveDraft(key, structuredClone(defaultOf(key)), user.email, 'Reset to original')); }
      if (draftRow(key)) { db.prepare('DELETE FROM content_drafts WHERE key=?').run(key); logActivity(user.email, 'content.discarded', key); }
      return send(res, 200, { ok: true, key, value: getKey(key), ...draftInfo(key) });
    }
    if (p === '/api/admin/history' && m === 'GET') {
      const key = str(url.searchParams.get('key'), 20);
      const rows = key ? db.prepare('SELECT id,key,at,by,note,length(value) size FROM content_history WHERE key=? ORDER BY id DESC LIMIT 200').all(key)
        : db.prepare('SELECT id,key,at,by,note,length(value) size FROM content_history ORDER BY id DESC LIMIT 200').all();
      return send(res, 200, { history: rows });
    }
    if ((mk = p.match(/^\/api\/admin\/history\/(\d+)$/)) && m === 'GET') {
      const r = db.prepare('SELECT * FROM content_history WHERE id=?').get(Number(mk[1]));
      return r ? send(res, 200, { ...r, value: JSON.parse(newCodes(r.value)) }) : fail(res, 404, 'Version not found.');
    }
    if ((mk = p.match(/^\/api\/admin\/history\/(\d+)\/restore$/)) && m === 'POST') {
      const r = db.prepare('SELECT * FROM content_history WHERE id=?').get(Number(mk[1]));
      if (!r) return fail(res, 404, 'Version not found.');
      const v = JSON.parse(newCodes(r.value)); validateContent(r.key, v);
      logActivity(user.email, 'content.restored', r.key); // the version goes to the draft; Publish puts it on the website
      return send(res, 200, saveDraft(r.key, v, user.email, `Restored version from ${r.at.slice(0, 16).replace('T', ' ')}`));
    }
    if (p === '/api/admin/activity' && m === 'GET')
      return send(res, 200, { activity: db.prepare('SELECT * FROM activity ORDER BY id DESC LIMIT 300').all() });

    // ----- media library -----
    if (p === '/api/admin/media' && m === 'GET') {
      const all = CONTENT_KEYS.map(k => JSON.stringify(getKey(k)) + JSON.stringify(draftValue(k))).join(); // used = on the website or in a draft
      return send(res, 200, { media: db.prepare('SELECT * FROM media ORDER BY id DESC').all().map(x => ({ ...x, url: 'uploads/' + x.file, used: all.includes(x.file) })) });
    }
    if (p === '/api/admin/media' && m === 'POST') {
      if (rateLimited(ip, 'upload', 120, 60 * 60 * 1000)) return fail(res, 429, 'Too many uploads. Try again later.');
      const type = MEDIA.find(t => t[0] === String(req.headers['content-type'] || '').split(';')[0].trim());
      if (!type) return fail(res, 415, 'Only JPG, PNG, WEBP, GIF, MP4 or PDF files.');
      let size = 0; const chunks = [];
      for await (const c of req) { size += c.length; if (size > type[2]) return fail(res, 413, `File is too large (max ${type[2] / 1e6} MB).`); chunks.push(c); }
      const buf = Buffer.concat(chunks);
      if (buf.length < 12 || !type[3](buf)) return fail(res, 400, 'The file content does not match its type.');
      const file = randomBytes(10).toString('hex') + '.' + type[1];
      await new Promise((ok, no) => { const w = createWriteStream(join(UPLOADS, file)); w.on('error', no); w.on('finish', ok); w.end(buf); });
      const name = str(url.searchParams.get('name'), 120) || file;
      const r = db.prepare('INSERT INTO media(file,name,mime,size,at,by) VALUES(?,?,?,?,?,?)').run(file, name, type[0], buf.length, now(), user.email);
      logActivity(user.email, 'media.upload', name);
      return send(res, 201, { media: { id: Number(r.lastInsertRowid), file, name, mime: type[0], size: buf.length, url: 'uploads/' + file } });
    }
    if ((mk = p.match(/^\/api\/admin\/media\/(\d+)$/)) && m === 'DELETE') {
      const x = db.prepare('SELECT * FROM media WHERE id=?').get(Number(mk[1]));
      if (!x) return fail(res, 404, 'File not found.');
      try { unlinkSync(join(UPLOADS, x.file)); } catch {}
      db.prepare('DELETE FROM media WHERE id=?').run(x.id);
      logActivity(user.email, 'media.delete', x.name);
      return send(res, 200, { ok: true });
    }

    // ----- team (owner only) -----
    if (p.startsWith('/api/admin/team')) {
      if (!isOwner(user)) return fail(res, 403, 'Only the owner can manage the team.');
      if (p === '/api/admin/team' && m === 'GET')
        return send(res, 200, { team: db.prepare("SELECT * FROM users WHERE role IN ('admin','staff') ORDER BY role, id").all().map(teamUser) });
      if (p === '/api/admin/team' && m === 'POST') {
        const b = await body(req), email = str(b.email, 160).toLowerCase(), pass = typeof b.password === 'string' ? b.password : '';
        if (!isEmail(email)) return fail(res, 400, 'Please enter a valid email.');
        if (pass.length < 8) return fail(res, 400, 'Password must be at least 8 characters.');
        if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return fail(res, 409, 'A user with this email already exists.');
        const r = db.prepare("INSERT INTO users(role,email,pass,status,first_name,created_at) VALUES('staff',?,?,'approved',?,?)").run(email, hashPass(pass), str(b.name, 80), now());
        logActivity(user.email, 'team.add', email);
        return send(res, 201, { member: teamUser(db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid)) });
      }
      if ((mk = p.match(/^\/api\/admin\/team\/(\d+)$/))) {
        const t = db.prepare("SELECT * FROM users WHERE id=? AND role='staff'").get(Number(mk[1]));
        if (!t) return fail(res, 404, 'Staff member not found.');
        if (m === 'PATCH') {
          const b = await body(req);
          if (typeof b.password === 'string' && b.password) {
            if (b.password.length < 8) return fail(res, 400, 'Password must be at least 8 characters.');
            db.prepare('UPDATE users SET pass=? WHERE id=?').run(hashPass(b.password), t.id);
            db.prepare('DELETE FROM sessions WHERE user_id=?').run(t.id);
          }
          if (typeof b.name === 'string') db.prepare('UPDATE users SET first_name=?, last_name=NULL WHERE id=?').run(str(b.name, 80), t.id);
          if (b.active === false || b.active === true) {
            db.prepare('UPDATE users SET status=? WHERE id=?').run(b.active ? 'approved' : 'disabled', t.id);
            if (!b.active) db.prepare('DELETE FROM sessions WHERE user_id=?').run(t.id);
          }
          logActivity(user.email, 'team.update', t.email + (b.password ? ' (password)' : '') + (b.active === false ? ' (turned off)' : b.active === true ? ' (turned on)' : ''));
          return send(res, 200, { member: teamUser(db.prepare('SELECT * FROM users WHERE id=?').get(t.id)) });
        }
        if (m === 'DELETE') {
          db.prepare('DELETE FROM sessions WHERE user_id=?').run(t.id);
          db.prepare('DELETE FROM users WHERE id=?').run(t.id);
          logActivity(user.email, 'team.remove', t.email);
          return send(res, 200, { ok: true });
        }
      }
    }
    const crm = await CRM.admin({ p, m, body: () => body(req), user, owner: isOwner(user), replyTo: getKey('site').email });
    if (crm !== undefined) return send(res, 200, crm);
    let mm;
    if (p === '/api/admin/contractors' && m === 'GET') {
      const rows = db.prepare("SELECT id,email,status,company,first_name,last_name,phone,address,ein,business_type,website,review_note,created_at,reviewed_at FROM users WHERE role='contractor' ORDER BY id DESC").all();
      return send(res, 200, { contractors: rows });
    }
    if ((mm = p.match(/^\/api\/admin\/contractors\/(\d+)$/)) && m === 'PATCH') {
      const b = await body(req), status = str(b.status, 20);
      if (!['approved', 'rejected', 'pending'].includes(status)) return fail(res, 400, 'Unknown status.');
      const r = db.prepare("UPDATE users SET status=?, review_note=?, reviewed_at=? WHERE id=? AND role='contractor'").run(status, str(b.note, 1000), now(), Number(mm[1]));
      if (r.changes) logActivity(user.email, 'contractor.' + status, db.prepare('SELECT company FROM users WHERE id=?').get(Number(mm[1]))?.company);
      return r.changes ? send(res, 200, { ok: true }) : fail(res, 404, 'Contractor not found.');
    }
    if (p === '/api/admin/prices' && m === 'GET') {
      return send(res, 200, { prices: allPrices().map(r => ({ ...r, name: ITEMS.get(r.sku).name, kind: ITEMS.get(r.sku).kind })), flags: CATALOG.flags || [],
        priceList: { source: CATALOG_SOURCE, count: SOURCE_PRICE.size } });
    }
    // ----- statistics: Google Analytics and Search Console -----
    if (p === '/api/admin/stats' && m === 'GET') return send(res, 200, STATS.info());
    if (p === '/api/admin/stats' && m === 'PUT') {
      if (!isOwner(user)) return fail(res, 403, 'Only the owner can change this.');
      const r = STATS.save(await body(req)); logActivity(user.email, 'stats.settings', r.ga_id); return send(res, 200, r);
    }
    if (p === '/api/admin/stats/google') { // "Connect Google": the way there (POST) and the way back (GET, Google sends the owner's browser here)
      if (!isOwner(user)) return fail(res, 403, 'Only the owner can change this.');
      if (m === 'POST') return send(res, 200, { url: STATS.connect(user.id) });
      if (m === 'GET') {
        const r = await STATS.connected(user.id, url.searchParams); if (r === 'ok') logActivity(user.email, 'stats.connected');
        res.writeHead(302, { Location: `/admin.html?google=${r}#stats`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); return res.end();
      }
    }
    if (p === '/api/admin/stats/report' && m === 'GET') return send(res, 200, await STATS.report({ from: url.searchParams.get('from'), to: url.searchParams.get('to'), days: Number(url.searchParams.get('days')) }));
    if (p === '/api/admin/stats/index' && m === 'GET') return send(res, 200, await STATS.index());
    if (p === '/api/admin/price-list' && m === 'PUT') { // owner uploads the private price list file (catalog.json)
      if (!isOwner(user)) return fail(res, 403, 'Only the owner can upload the price list.');
      const b = await body(req, 3_000_000);
      if (!validPriceList(b.catalog)) return fail(res, 400, 'This file is not the FenceSets price list (catalog.json).');
      await new Promise((ok, no) => { const w = createWriteStream(PRIVATE_CATALOG, { mode: 0o600 }); w.on('error', no); w.on('finish', ok); w.end(JSON.stringify(b.catalog)); });
      CATALOG = renewed(b.catalog); CATALOG_SOURCE = 'uploaded'; buildSourcePrices(); rebuildIndex(getKey('catalog'));
      logActivity(user.email, 'price.list_uploaded', `${SOURCE_PRICE.size} prices`);
      return send(res, 200, { ok: true, priceList: { source: CATALOG_SOURCE, count: SOURCE_PRICE.size } });
    }
    if (p === '/api/admin/prices' && m === 'PUT') {
      const b = await body(req), sku = newCodes(str(b.sku, 40));
      if (!ITEMS.has(sku)) return fail(res, 404, 'Unknown SKU.');
      const num = v => (v === null || v === '' ? null : Number(v));
      const contractor = num(b.contractor), retail = num(b.retail);
      for (const v of [contractor, retail]) if (v !== null && !(Number.isFinite(v) && v >= 0 && v < 100000)) return fail(res, 400, 'Invalid price.');
      db.prepare(`INSERT INTO prices(sku,contractor,retail,updated_at,updated_by) VALUES(?,?,?,?,?)
        ON CONFLICT(sku) DO UPDATE SET contractor=excluded.contractor, retail=excluded.retail, updated_at=excluded.updated_at, updated_by=excluded.updated_by`)
        .run(sku, contractor, retail, now(), user.email);
      logActivity(user.email, 'price.update', sku);
      return send(res, 200, { price: priceRow(sku) });
    }
  }
  return fail(res, 404, 'Not found.');
}

// ---------- static files ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };
TYPES['.gif'] = 'image/gif';
// Smaller copies of our own photos (tools/build-avif.sh): address → size of the JPG the copy was made from.
const AVIF = JSON.parse(readFileSync(join(ROOT, 'server/avif.json'), 'utf8'));
function sendFile(req, res, file, cache, extra = {}) {
  const st = statSync(file), size = st.size, etag = `"${size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`, type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
  const h = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Accept-Ranges': 'bytes', 'Cache-Control': cache, ETag: etag, ...extra };
  // the browser keeps a copy and asks whether it is still the same: "304" = yes, nothing is downloaded again
  if (String(req.headers['if-none-match'] || '').split(',').some(x => x.trim().replace(/^W\//, '') === etag)) { res.writeHead(304, { 'Cache-Control': cache, ETag: etag, ...extra }); return res.end(); }
  const range = req.headers['if-range'] && req.headers['if-range'] !== etag ? null : /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) { // video players ask for parts of the file
    let start = range[1] ? Number(range[1]) : size - Number(range[2]), end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start < 0) start = 0;
    if (start > end || start >= size) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...h, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    return req.method === 'HEAD' ? res.end() : createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...h, 'Content-Length': size });
  return req.method === 'HEAD' ? res.end() : createReadStream(file).pipe(res);
}
// Public pages are sent already drawn, for search engines and AI assistants (see seo.mjs). Kept in memory until content or prices change.
const drawn = new Map(); let drawnFor = '';
function publicData() {
  const retail = retailPrices(), generated = generatedJs; generated('content'); generated('catalog');
  const uploadDay = f => { const m = /^\/?uploads\/([a-f0-9]{20}\.mp4)$/.exec(f || ''), p = m && join(UPLOADS, m[1]); return p && existsSync(p) ? statSync(p).mtime.toISOString().slice(0, 10) : ''; };
  return { base: BASE, site: SITE, retail, generated, uploadDay, catalog: publicCatalog(), content: Object.fromEntries(CONTENT_KEYS.filter(k => k !== 'catalog').map(k => [k, getKey(k)])) };
}
function sendText(req, res, type, text) {
  const etag = `"${sha(text).slice(0, 24)}"`, h = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache', ETag: etag };
  if (String(req.headers['if-none-match'] || '').split(',').some(x => x.trim().replace(/^W\//, '') === etag)) { res.writeHead(304, h); return res.end(); }
  res.writeHead(200, { ...h, 'Content-Length': Buffer.byteLength(text) }); res.end(req.method === 'HEAD' ? undefined : text);
}
function drawnPage(page, q) {
  const ga = STATS.info().ga_id, now = sha(generatedJs('content') + generatedJs('catalog') + JSON.stringify(retailPrices()) + ga);
  if (now !== drawnFor) { drawn.clear(); drawnFor = now; }
  const key = pageKey(page, q, publicCatalog()); if (!key) return null;
  const id = key.page + key.search;
  if (!drawn.has(id)) {
    const html = renderPublicPage(key, publicData()).replace('</head>', () => gaTag(ga) + '</head>'), main = key.page === 'index.html' ? '' : key.canonical;
    // a product page with a chosen height belongs to the page of the product and has its day
    drawn.set(id, html.replaceAll(DAY, id === (main || 'index.html') ? pageDay(main, html) : pageDay(main)));
  }
  return drawn.get(id);
}
function servePublicPage(req, res, page, q) { const html = drawnPage(page, q); if (html) sendText(req, res, TYPES['.html'], html); return !!html; }
// The day a page's title, description or main part last changed, for the sitemap. Search engines trust these dates only while they are true.
function pageDay(u, html) {
  if (html == null) { const [page, q] = u.split('?'); html = drawnPage(page || 'index.html', new URLSearchParams(q)) || ''; }
  const hash = sha([/<title>[^<]*/, /<meta name="description"[^>]*>/, /<main[\s\S]*<\/main>/].map(r => (html.match(r) || [''])[0]).join('\n'));
  const was = db.prepare('SELECT hash, day FROM page_dates WHERE url=?').get(u); if (was?.hash === hash) return was.day;
  const day = now().slice(0, 10);
  db.prepare('INSERT INTO page_dates(url,hash,day) VALUES(?,?,?) ON CONFLICT(url) DO UPDATE SET hash=excluded.hash, day=excluded.day').run(u, hash, day);
  return day;
}
// Bing and the other IndexNow search engines are told about new and changed pages by themselves. Google does not use IndexNow, it reads the sitemap.
const INDEXNOW = '7c1e94b02f6d4ad8a35be1907d2c46f3';
export async function tellSearch(api = 'https://api.indexnow.org/indexnow') {
  const all = listed(publicCatalog()), row = u => { pageDay(u); return db.prepare('SELECT hash FROM page_dates WHERE url=?').get(u).hash.slice(0, 16); };
  const saved = db.prepare("SELECT value FROM crm_settings WHERE key='indexnow'").get()?.value, was = saved ? JSON.parse(saved) : {}, is = Object.fromEntries(all.map(u => [u, row(u)])), changed = all.filter(u => is[u] !== was[u]);
  if (!changed.length) return 0;
  const r = await fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ host: new URL(BASE).host, key: INDEXNOW, keyLocation: `${BASE}${INDEXNOW}.txt`, urlList: changed.map(u => BASE + u) }) });
  if (!r.ok) throw new Error('IndexNow answered ' + r.status);
  db.prepare("INSERT OR REPLACE INTO crm_settings(key,value) VALUES('indexnow',?)").run(JSON.stringify(is)); return changed.length;
}
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  const now = newCodes(rel + url.search); // old photo addresses and quote links lead to the current ones
  if (now !== rel + url.search && !/[\r\n]/.test(now)) { res.writeHead(301, { Location: encodeURI(newCodes(url.pathname)) + newCodes(url.search) }); return res.end(); }
  if (rel === '/robots.txt') return sendText(req, res, 'text/plain; charset=utf-8', robots({ base: BASE }));
  if (rel === '/sitemap.xml') return sendText(req, res, 'application/xml; charset=utf-8', sitemap({ ...publicData(), day: u => pageDay(u), page: u => { const [p, q] = u.split('?'); return drawnPage(p || 'index.html', new URLSearchParams(q)); } }));
  if (rel === '/llms.txt') return sendText(req, res, 'text/plain; charset=utf-8', llms(publicData()));
  if (rel === `/${INDEXNOW}.txt`) return sendText(req, res, 'text/plain; charset=utf-8', INDEXNOW); // IndexNow: proves to Bing that we may send it our addresses (not a secret)
  if (rel === '/index.html') { res.writeHead(301, { Location: '/' + url.search }); return res.end(); } // one address for the home page
  if (/^\/(favicon\.ico|apple-touch-icon(-precomposed)?\.png)$/.test(rel)) return sendFile(req, res, join(SITE, 'img/icon-180.png'), 'public, max-age=86400');
  const page = rel === '/' ? 'index.html' : rel.slice(1);
  if (PUBLIC_PAGES.includes(page) && servePublicPage(req, res, page, url.searchParams)) return;
  if (page === 'product.html') { res.writeHead(302, { Location: '/shop.html' }); return res.end(); } // no such fence: all fences
  if (rel === '/content.js' || rel === '/catalog.js') return sendText(req, res, TYPES['.js'], generatedJs(rel === '/content.js' ? 'content' : 'catalog'));
  let mu;
  if ((mu = rel.match(/^\/uploads\/([a-f0-9]{20}\.(jpg|png|webp|gif|mp4|pdf))$/))) {
    const file = join(UPLOADS, mu[1]);
    if (!existsSync(file)) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    return sendFile(req, res, file, 'public, max-age=31536000, immutable');
  }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(SITE, rel));
  if (!file.startsWith(SITE + sep) || rel.split('/').some(s => s.startsWith('.'))) { res.writeHead(404); return res.end('Not found'); }
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  if (AVIF[rel] && AVIF[rel] === statSync(file).size) { // the same photo, about 3 times lighter, for browsers that can open it
    const light = file + '.avif', ok = /image\/avif/.test(req.headers.accept || '') && existsSync(light);
    // kept in the browser for a day, so the next page shows it at once; a replaced photo needs a new file name (photos uploaded in the admin panel always get one)
    return sendFile(req, res, ok ? light : file, 'public, max-age=86400, stale-while-revalidate=604800', { Vary: 'Accept' });
  }
  sendFile(req, res, file, 'no-cache'); // always checked with the server, so a replaced logo, photo or PDF is seen at once
}

export const server = http.createServer(async (req, res) => {
  let url;
  try { url = new URL(req.url.replace(/^\/+/, '/'), 'http://localhost'); } catch { res.writeHead(400); return res.end('Bad request'); }
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    serveStatic(req, res, url);
  } catch (e) {
    if (e.code && Number.isInteger(e.code)) return send(res, e.code, { error: e.message, ...e.data });
    console.error(e); fail(res, 500, 'Server error. Please try again.');
  }
});

setInterval(() => CRM.checkPayments().catch(e => console.error('payment check failed:', e.message)), 60000).unref();

if (process.env.RAILWAY_GIT_COMMIT_SHA) { // only the live server
  const tell = () => tellSearch().then(n => n && console.log(`IndexNow: ${n} pages sent`)).catch(e => console.error('IndexNow:', e.message));
  setTimeout(tell, 3 * 60000).unref(); setInterval(tell, 60 * 60000).unref();
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  server.listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`FenceSets running on http://localhost:${PORT}`));

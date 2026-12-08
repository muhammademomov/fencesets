// FenceSets server: serves site/ and the /api for order requests, contractor accounts,
// restricted contractor pricing and the admin panel. Node 24+, no npm dependencies.
//
// Env:
//   PORT (default 8787)            DB_PATH (default server/data/fencesets.db)
//   ADMIN_EMAIL, ADMIN_PASSWORD    creates/updates the admin account on start
//   NOTIFY_WEBHOOK_URL             optional: POST JSON here on new orders/applications
//   RESEND_API_KEY, NOTIFY_EMAIL, NOTIFY_FROM   optional: email notifications via Resend
//   COOKIE_SECURE=1                set when served over HTTPS
//   HOST (default 127.0.0.1)       set HOST=0.0.0.0 on a hosting platform
import http from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream, mkdirSync } from 'node:fs';
import { join, dirname, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');
const CATALOG = JSON.parse(readFileSync(join(ROOT, 'catalog/catalog.json'), 'utf8'));
const PORT = Number(process.env.PORT || 8787);
const DB_PATH = process.env.DB_PATH || join(ROOT, 'server/data/fencesets.db');
mkdirSync(dirname(DB_PATH), { recursive: true });

export const STATUSES = ['New Request', 'Pending Manual Review', 'Confirmed', 'Awaiting Payment', 'Paid', 'Processing', 'Shipped', 'Completed', 'Cancelled'];

// ---------- catalog index (source prices from the official pricing PDF) ----------
const ITEMS = new Map(); // sku -> {sku, kind, name, sourcePrice, ...}
for (const s of CATALOG.styles) for (const v of s.variants)
  ITEMS.set(v.sku, { sku: v.sku, kind: 'kit', name: `${s.name} Fence Kit (${v.height}' H × 6' W)`, style: s.id, height: v.height, sourcePrice: v.price, colorRequired: true });
for (const k of CATALOG.gates.kits) for (const o of k.options)
  ITEMS.set(o.sku, { sku: o.sku, kind: 'gate', name: `${k.name} Kit — ${o.label}`, sourcePrice: o.price, colorRequired: o.infill === 'composite' });
for (const f of CATALOG.gates.frames)
  ITEMS.set(f.sku, { sku: f.sku, kind: 'gate-frame', name: `${f.name} (${f.size}, frame only)`, sourcePrice: f.price, colorRequired: false });
for (const c of CATALOG.components)
  ITEMS.set(c.sku, { sku: c.sku, kind: 'part', name: c.name, sourcePrice: c.price, colorRequired: c.sku === 'USGF109' });
const COLORS = new Set(CATALOG.colors.map(c => c.name));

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
CREATE TABLE IF NOT EXISTS prices(sku TEXT PRIMARY KEY, contractor REAL, retail REAL, updated_at TEXT, updated_by TEXT);`);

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
  const o = db.prepare('SELECT contractor, retail FROM prices WHERE sku=?').get(sku) || {};
  const retail = o.retail ?? CATALOG.retail?.[sku] ?? null;
  return { sku, contractor: o.contractor ?? it.sourcePrice, retail, source: it.sourcePrice };
}
const allPrices = () => [...ITEMS.keys()].map(priceRow);

// ---------- helpers ----------
const LIMIT = new Map();
function rateLimited(ip, key, max = 20, windowMs = 10 * 60 * 1000) {
  const k = ip + '|' + key, t = Date.now(), a = (LIMIT.get(k) || []).filter(x => t - x < windowMs);
  a.push(t); LIMIT.set(k, a); return a.length > max;
}
const send = (res, code, data, headers = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }); res.end(JSON.stringify(data)); };
const fail = (res, code, error) => send(res, code, { error });
async function body(req) {
  if (!/application\/json/.test(req.headers['content-type'] || '')) throw Object.assign(new Error('JSON body required'), { code: 415 });
  let size = 0; const chunks = [];
  for await (const c of req) { size += c.length; if (size > 100_000) throw Object.assign(new Error('Body too large'), { code: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw Object.assign(new Error('Invalid JSON'), { code: 400 }); }
}
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
function cookies(req) { return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))])); }
function currentUser(req) {
  const t = cookies(req).fs_session; if (!t) return null;
  const r = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?').get(sha(t), Date.now());
  return r || null;
}
function startSession(res, userId) {
  const t = randomBytes(32).toString('hex'), days = 14;
  db.prepare('INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)').run(sha(t), userId, Date.now() + days * 864e5);
  return `fs_session=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${days * 86400}${process.env.COOKIE_SECURE ? '; Secure' : ''}`;
}
const publicUser = u => u && ({ id: u.id, role: u.role, email: u.email, status: u.status, company: u.company, first_name: u.first_name, last_name: u.last_name });
const approvedContractor = u => u && u.role === 'contractor' && u.status === 'approved';
const isAdmin = u => u && u.role === 'admin';
function makeRef() { const d = new Date(), p = n => String(n).padStart(2, '0');
  return `FS-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${randomBytes(3).toString('hex').toUpperCase()}`; }

async function notify(subject, text, data) {
  try {
    if (process.env.NOTIFY_WEBHOOK_URL) await fetch(process.env.NOTIFY_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subject, text, ...data }) });
    if (process.env.RESEND_API_KEY && process.env.NOTIFY_EMAIL) await fetch('https://api.resend.com/emails', { method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.NOTIFY_FROM || 'FenceSets <onboarding@resend.dev>', to: [process.env.NOTIFY_EMAIL], subject, text }) });
  } catch (e) { console.error('notify failed:', e.message); }
  console.log(`[notify] ${subject}`);
}

// ---------- validation of order lines ----------
function validateItems(raw, basis) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw Object.assign(new Error('Invalid items.'), { code: 400 });
  if (raw.length > 60) throw Object.assign(new Error('Too many lines in one request.'), { code: 400 });
  return raw.map(x => {
    const it = ITEMS.get(str(x.sku, 40));
    if (!it) throw Object.assign(new Error(`Unknown product: ${str(x.sku, 40)}`), { code: 400 });
    const qty = Number(x.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 9999) throw Object.assign(new Error(`Invalid quantity for ${it.name}`), { code: 400 });
    const color = it.colorRequired ? str(x.color, 20) : null;
    if (it.colorRequired && !COLORS.has(color)) throw Object.assign(new Error(`Choose a board color for ${it.name}`), { code: 400 });
    const p = priceRow(it.sku), unit = basis === 'contractor' ? p.contractor : p.retail;
    return { sku: it.sku, name: it.name, kind: it.kind, color, qty, unitPrice: unit ?? null, lineTotal: unit == null ? null : Math.round(unit * qty * 100) / 100 };
  });
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname, m = req.method, ip = req.socket.remoteAddress || '';
  const user = currentUser(req);

  if (p === '/api/health') return send(res, 200, { ok: true });

  if (p === '/api/prices' && m === 'GET') {
    const retail = {}; for (const r of allPrices()) if (r.retail != null) retail[r.sku] = r.retail;
    const out = { retail, basis: 'retail' };
    if (approvedContractor(user)) { out.contractor = Object.fromEntries(allPrices().map(r => [r.sku, r.contractor])); out.basis = 'contractor'; }
    return send(res, 200, out);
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
    if (rateLimited(ip, 'login', 10)) return fail(res, 429, 'Too many attempts. Please try again later.');
    const b = await body(req), email = str(b.email, 160).toLowerCase();
    const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (!u || !checkPass(String(b.password || ''), u.pass)) return fail(res, 401, 'Wrong email or password.');
    return send(res, 200, { user: publicUser(u) }, { 'Set-Cookie': startSession(res, u.id) });
  }

  if (p === '/api/auth/logout' && m === 'POST') {
    const t = cookies(req).fs_session; if (t) db.prepare('DELETE FROM sessions WHERE token=?').run(sha(t));
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'fs_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
  }

  // order request (DIY or contractor). Never charges, never confirms stock.
  if (p === '/api/orders' && m === 'POST') {
    if (rateLimited(ip, 'order', 10)) return fail(res, 429, 'Too many requests. Please call us.');
    const b = await body(req), c = b.customer || {};
    // Quote request: first name, last name, phone and email only (no address, no ZIP).
    const first = str(c.first_name, 80), last = str(c.last_name, 80);
    const customer = { first_name: first, last_name: last, name: str(c.name, 120) || [first, last].filter(Boolean).join(' '),
      email: str(c.email, 160), phone: str(c.phone, 40), notes: str(c.notes, 2000) };
    if (!first || !last) return fail(res, 400, 'Please enter your first and last name.');
    if (customer.phone.replace(/\D/g, '').length < 10) return fail(res, 400, 'Please enter a phone number with at least 10 digits.');
    if (!isEmail(customer.email)) return fail(res, 400, 'Please enter a valid email.');
    const contractor = approvedContractor(user);
    if (b.type === 'contractor' && !contractor) return fail(res, 403, 'Contractor ordering needs an approved contractor account.');
    const basis = contractor ? 'contractor' : 'retail';
    const items = validateItems(b.items, basis);
    if (!items.length && !customer.notes) return fail(res, 400, 'Please tell us what you need in the message.');
    const priced = items.every(i => i.lineTotal != null);
    const subtotal = priced ? Math.round(items.reduce((a, i) => a + i.lineTotal, 0) * 100) / 100 : null;
    if (contractor) Object.assign(customer, { company: user.company });
    const ref = makeRef(), t = now();
    const r = db.prepare('INSERT INTO orders(ref,type,user_id,customer,items,subtotal,price_basis,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(ref, contractor ? 'contractor' : 'diy', user?.id ?? null, JSON.stringify(customer), JSON.stringify(items), subtotal, basis, 'New Request', t, t);
    db.prepare('INSERT INTO order_events(order_id,status,note,by,at) VALUES(?,?,?,?,?)').run(r.lastInsertRowid, 'New Request', 'Submitted on website', customer.email, t);
    notify(`New ${contractor ? 'contractor' : 'DIY'} order request ${ref}`,
      `${customer.name} · ${customer.phone} · ${customer.email}\n${customer.notes ? customer.notes + '\n' : ''}\n` +
      items.map(i => `${i.qty} × ${i.sku} ${i.name}${i.color ? ' — ' + i.color : ''}`).join('\n') + `\n\nSubtotal: ${subtotal == null ? 'to be quoted' : '$' + subtotal.toFixed(2)}`, { type: 'order', ref });
    return send(res, 201, { ref, status: 'New Request', subtotal, items });
  }

  if (p === '/api/my/orders' && m === 'GET') {
    if (!user) return fail(res, 401, 'Please sign in.');
    const rows = db.prepare('SELECT ref,type,items,subtotal,status,created_at,updated_at FROM orders WHERE user_id=? ORDER BY id DESC').all(user.id);
    return send(res, 200, { orders: rows.map(o => ({ ...o, items: JSON.parse(o.items) })) });
  }

  // ----- admin -----
  if (p.startsWith('/api/admin/')) {
    if (!isAdmin(user)) return fail(res, user ? 403 : 401, 'Admin access only.');
    if (p === '/api/admin/orders' && m === 'GET') {
      const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 500').all();
      return send(res, 200, { statuses: STATUSES, orders: rows.map(o => ({ ...o, customer: JSON.parse(o.customer), items: JSON.parse(o.items),
        events: db.prepare('SELECT status,note,by,at FROM order_events WHERE order_id=? ORDER BY id').all(o.id) })) });
    }
    let mm;
    if ((mm = p.match(/^\/api\/admin\/orders\/(\d+)$/)) && m === 'PATCH') {
      const b = await body(req), o = db.prepare('SELECT * FROM orders WHERE id=?').get(Number(mm[1]));
      if (!o) return fail(res, 404, 'Order not found.');
      const status = str(b.status, 40), note = str(b.note, 2000);
      if (status && !STATUSES.includes(status)) return fail(res, 400, 'Unknown status.');
      if (status) db.prepare('UPDATE orders SET status=?, updated_at=? WHERE id=?').run(status, now(), o.id);
      if (status || note) db.prepare('INSERT INTO order_events(order_id,status,note,by,at) VALUES(?,?,?,?,?)').run(o.id, status || null, note || null, user.email, now());
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/contractors' && m === 'GET') {
      const rows = db.prepare("SELECT id,email,status,company,first_name,last_name,phone,address,ein,business_type,website,review_note,created_at,reviewed_at FROM users WHERE role='contractor' ORDER BY id DESC").all();
      return send(res, 200, { contractors: rows });
    }
    if ((mm = p.match(/^\/api\/admin\/contractors\/(\d+)$/)) && m === 'PATCH') {
      const b = await body(req), status = str(b.status, 20);
      if (!['approved', 'rejected', 'pending'].includes(status)) return fail(res, 400, 'Unknown status.');
      const r = db.prepare("UPDATE users SET status=?, review_note=?, reviewed_at=? WHERE id=? AND role='contractor'").run(status, str(b.note, 1000), now(), Number(mm[1]));
      return r.changes ? send(res, 200, { ok: true }) : fail(res, 404, 'Contractor not found.');
    }
    if (p === '/api/admin/prices' && m === 'GET') {
      return send(res, 200, { prices: allPrices().map(r => ({ ...r, name: ITEMS.get(r.sku).name, kind: ITEMS.get(r.sku).kind })), flags: CATALOG.flags });
    }
    if (p === '/api/admin/prices' && m === 'PUT') {
      const b = await body(req), sku = str(b.sku, 40);
      if (!ITEMS.has(sku)) return fail(res, 404, 'Unknown SKU.');
      const num = v => (v === null || v === '' ? null : Number(v));
      const contractor = num(b.contractor), retail = num(b.retail);
      for (const v of [contractor, retail]) if (v !== null && !(Number.isFinite(v) && v >= 0 && v < 100000)) return fail(res, 400, 'Invalid price.');
      db.prepare(`INSERT INTO prices(sku,contractor,retail,updated_at,updated_by) VALUES(?,?,?,?,?)
        ON CONFLICT(sku) DO UPDATE SET contractor=excluded.contractor, retail=excluded.retail, updated_at=excluded.updated_at, updated_by=excluded.updated_by`)
        .run(sku, contractor, retail, now(), user.email);
      return send(res, 200, { price: priceRow(sku) });
    }
  }
  return fail(res, 404, 'Not found.');
}

// ---------- static files ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(SITE, rel));
  if (!file.startsWith(SITE + sep) || rel.split('/').some(s => s.startsWith('.'))) { res.writeHead(404); return res.end('Not found'); }
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': TYPES[extname(file).toLowerCase()] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': /\.(jpg|png|webp|svg|mp4|pdf)$/.test(file) ? 'public, max-age=86400' : 'no-cache' });
  createReadStream(file).pipe(res);
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    serveStatic(req, res, url);
  } catch (e) {
    if (e.code && Number.isInteger(e.code)) return fail(res, e.code, e.message);
    console.error(e); fail(res, 500, 'Server error. Please call (502) 919-7005.');
  }
});

if (process.argv[1] === fileURLToPath(import.meta.url))
  server.listen(PORT, process.env.HOST || '127.0.0.1', () => console.log(`FenceSets running on http://localhost:${PORT}`));

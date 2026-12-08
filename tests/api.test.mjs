// End-to-end API tests against a fresh database. Run: node --test tests/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = join(mkdtempSync(join(tmpdir(), 'fs-')), 'test.db');
process.env.ADMIN_EMAIL = 'admin@test.local'; process.env.ADMIN_PASSWORD = 'admin-pass-123';
const { server } = await import('../server/server.mjs');
const cat = JSON.parse(readFileSync(new URL('../catalog/catalog.json', import.meta.url)));
// Prices are read from the private catalog file so none are written in this public repo.
const P = sku => [...cat.styles.flatMap(s => s.variants), ...cat.gates.kits.flatMap(g => g.options), ...cat.gates.frames, ...cat.gates.posts, ...cat.components].find(x => x.sku === sku).price;
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

function client() {
  let cookie = '';
  return async (path, opts = {}) => {
    const r = await fetch(base + path, { method: opts.method || 'GET', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, data: await r.json().catch(() => null) };
  };
}
const customer = { first_name: 'Test', last_name: 'Buyer', email: 'buyer@test.local', phone: '502-555-0100' };

test('public prices hide contractor prices; no retail approved → quote', async () => {
  const r = await client()('/api/prices');
  assert.equal(r.status, 200); assert.equal(r.data.contractor, undefined); assert.deepEqual(r.data.retail, {});
});

test('public site files contain no contractor prices', () => {
  const js = readFileSync(new URL('../site/catalog.js', import.meta.url), 'utf8');
  for (const v of cat.styles.flatMap(s => s.variants)) assert.ok(!js.includes(String(v.price)), `catalog.js leaks ${v.sku} price`);
});

test('DIY order request: saved as New Request, unpriced, validated', async () => {
  const c = client();
  let r = await c('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'USG-LBP-6', qty: 10, color: 'Teak' }] } });
  assert.equal(r.status, 201); assert.match(r.data.ref, /^FS-\d{6}-[0-9A-F]{6}$/); assert.equal(r.data.status, 'New Request'); assert.equal(r.data.subtotal, null);
  r = await c('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'USG-LBP-6', qty: 1, color: 'Grey' }] } });
  assert.equal(r.status, 400, 'invented color rejected');
  r = await c('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'USG-LBP-7', qty: 1, color: 'Teak' }] } });
  assert.equal(r.status, 400, 'invented SKU rejected');
  r = await c('/api/orders', { method: 'POST', body: { customer, type: 'contractor', items: [{ sku: 'USG-LBP-6', qty: 1, color: 'Teak' }] } });
  assert.equal(r.status, 403, 'contractor order needs approval');
  r = await c('/api/orders', { method: 'POST', body: { customer: { ...customer, last_name: '' }, items: [{ sku: 'USG-LBP-6', qty: 1, color: 'Teak' }] } });
  assert.equal(r.status, 400, 'last name required');
  r = await c('/api/orders', { method: 'POST', body: { customer, items: [] } });
  assert.equal(r.status, 400, 'empty request without a message rejected');
  r = await c('/api/orders', { method: 'POST', body: { customer: { ...customer, notes: 'Need 80 ft, two corners' }, items: [] } });
  assert.equal(r.status, 201, 'general quote with only a message is accepted (no address, no ZIP)');
  // contractor application without a password: saved as pending, no login session
  r = await client()('/api/auth/register', { method: 'POST', body: { company: 'NoPass LLC', first_name: 'Bo', last_name: 'Lee', email: 'bo@nopass.test', phone: '5025550199',
    address: '3 Elm St, Louisville, KY', ein: '98-7654321', business_type: 'Landscaper' } });
  assert.equal(r.status, 201); assert.equal(r.data.user.status, 'pending');
});

test('contractor: register → pending (no prices) → admin approves → sees PDF prices, orders at contractor price', async () => {
  const k = client(), a = client();
  let r = await k('/api/auth/register', { method: 'POST', body: { company: 'Acme Fence LLC', first_name: 'Ann', last_name: 'Lee', email: 'ann@acme.test', phone: '502-555-0101',
    address: '2 Oak St, Louisville, KY 40202', ein: '12-3456789', business_type: 'Fence contractor', password: 'contractor-pass' } });
  assert.equal(r.status, 201); assert.equal(r.data.user.status, 'pending');
  r = await k('/api/prices'); assert.equal(r.data.contractor, undefined, 'pending contractor sees no contractor prices');
  r = await k('/api/admin/orders'); assert.equal(r.status, 403, 'contractor cannot open admin');
  r = await a('/api/admin/orders'); assert.equal(r.status, 401, 'anonymous cannot open admin');
  r = await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } }); assert.equal(r.status, 200);
  const list = (await a('/api/admin/contractors')).data.contractors; const id = list.find(x => x.email === 'ann@acme.test').id;
  r = await a(`/api/admin/contractors/${id}`, { method: 'PATCH', body: { status: 'approved' } }); assert.equal(r.status, 200);
  r = await k('/api/prices');
  for (const v of cat.styles.flatMap(s => s.variants)) assert.equal(r.data.contractor[v.sku], v.price, v.sku);
  assert.equal(r.data.contractor['USG-G12-ES'], P('USG-G12-ES')); assert.equal(r.data.contractor['USGF500EP'], P('USGF500EP'));
  r = await k('/api/orders', { method: 'POST', body: { type: 'contractor', customer, items: [{ sku: 'USG-SKS-6', qty: 20, color: 'Black' }, { sku: 'USG-G4-TG', qty: 1 }, { sku: 'USGF506GP', qty: 2 }] } });
  assert.equal(r.status, 201); assert.equal(r.data.subtotal, Math.round((20 * P('USG-SKS-6') + P('USG-G4-TG') + 2 * P('USGF506GP')) * 100) / 100, 'no extra discount applied');
  r = await k('/api/my/orders'); assert.equal(r.data.orders.length, 1);
});

test('admin: status workflow and retail price approval', async () => {
  const a = client();
  await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
  const { orders, statuses } = (await a('/api/admin/orders')).data;
  assert.deepEqual(statuses, ['New Request', 'Pending Manual Review', 'Confirmed', 'Awaiting Payment', 'Paid', 'Processing', 'Shipped', 'Completed', 'Cancelled']);
  let r = await a(`/api/admin/orders/${orders[0].id}`, { method: 'PATCH', body: { status: 'Pending Manual Review', note: 'checking stock' } }); assert.equal(r.status, 200);
  r = await a(`/api/admin/orders/${orders[0].id}`, { method: 'PATCH', body: { status: 'Shipped-ish' } }); assert.equal(r.status, 400);
  r = await a('/api/admin/prices', { method: 'PUT', body: { sku: 'USG-LBP-6', contractor: P('USG-LBP-6'), retail: 300 } }); assert.equal(r.status, 200);
  r = await client()('/api/prices'); assert.deepEqual(r.data.retail, { 'USG-LBP-6': 300 });
  r = await client()('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'USG-LBP-6', qty: 2, color: 'White' }] } });
  assert.equal(r.data.subtotal, 600);
});

test('static: serves site, blocks traversal and dotfiles', async () => {
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/../catalog/catalog.json')).status, 404);
  assert.equal((await fetch(base + '/%2e%2e/catalog/catalog.json')).status, 404);
  assert.equal((await fetch(base + '/.claude/launch.json')).status, 404);
});

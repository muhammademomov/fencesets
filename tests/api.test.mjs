// End-to-end API tests against a fresh database. Run: node --test tests/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.DB_PATH = join(mkdtempSync(join(tmpdir(), 'fs-')), 'test.db');
process.env.ADMIN_EMAIL = 'admin@test.local'; process.env.ADMIN_PASSWORD = 'admin-pass-123';
// A pretend address search: "Near" streets are in Louisville, "Far" ones in Indianapolis, everything else is not found.
const geoAsked = [], geo = (await import('node:http')).createServer((q, r) => {
  const a = new URL(q.url, 'http://x').searchParams.get('address'); geoAsked.push(a); const at = /Near/.test(a) ? [38.2543, -85.7604] : /Far/.test(a) ? [39.7672, -86.1618] : null;
  r.end(JSON.stringify({ result: { addressMatches: at ? [{ coordinates: { y: at[0], x: at[1] }, addressComponents: { zip: a.slice(-5) } }] : [] } }));
}); await new Promise(r => geo.listen(0, '127.0.0.1', r)); process.env.GEOCODER_URL = `http://127.0.0.1:${geo.address().port}/`; after(() => geo.close());
const G = await import('./google-mock.mjs'); await new Promise(r => G.google.listen(0, '127.0.0.1', r)); process.env.GOOGLE_TEST_URL = `http://127.0.0.1:${G.google.address().port}/`; after(() => G.google.close());
const { server, db, priceRow } = await import('../server/server.mjs'), { newCodes } = await import('../server/codes.mjs');
const cat = JSON.parse(newCodes(readFileSync(new URL('../catalog/catalog.json', import.meta.url), 'utf8')));
// Prices are read from the private catalog file so none are written in this public repo.
const P = sku => [...cat.styles.flatMap(s => s.variants), ...cat.gates.kits.flatMap(g => g.options), ...cat.gates.frames, ...cat.gates.posts, ...cat.components].find(x => x.sku === sku).price;
let base;
before(() => new Promise(r => server.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; r(); })));
after(() => server.close());

function client() {
  let cookie = '';
  return async (path, opts = {}) => {
    const r = await fetch(base + path, { method: opts.method || 'GET', redirect: opts.redirect || 'follow', headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, headers: r.headers, data: await r.json().catch(() => null) };
  };
}
const customer = { first_name: 'Test', last_name: 'Buyer', email: 'buyer@test.local', phone: '502-555-0100' };

test('public prices hide contractor prices; no retail approved → quote', async () => {
  const r = await client()('/api/prices');
  assert.equal(r.status, 200); assert.equal(r.data.contractor, undefined); assert.deepEqual(r.data.retail, cat.retail || {}); // retail = what the price list approves (may be empty)
});

test('public site files contain no contractor prices', () => {
  const js = readFileSync(new URL('../site/catalog.js', import.meta.url), 'utf8');
  for (const v of cat.styles.flatMap(s => s.variants)) assert.ok(!js.includes(String(v.price)), `catalog.js leaks ${v.sku} price`);
});

test('DIY order request: saved as New Request, priced at retail (or unpriced), validated', async () => {
  const c = client();
  let r = await c('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'FS-LBP-6', qty: 10, color: 'Teak' }] } });
  assert.equal(r.status, 201); assert.match(r.data.ref, /^FS-1\d{3}$/); assert.equal(r.data.status, 'New Request');
  const rp = cat.retail?.['FS-LBP-6']; assert.equal(r.data.subtotal, rp != null ? Math.round(rp * 10 * 100) / 100 : null);
  r = await c('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'FS-LBP-6', qty: 1, color: 'Grey' }] } });
  assert.equal(r.status, 400, 'invented color rejected');
  r = await c('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'FS-LBP-7', qty: 1, color: 'Teak' }] } });
  assert.equal(r.status, 400, 'invented SKU rejected');
  r = await c('/api/orders', { method: 'POST', body: { customer, type: 'contractor', items: [{ sku: 'FS-LBP-6', qty: 1, color: 'Teak' }] } });
  assert.equal(r.status, 403, 'contractor order needs approval');
  r = await c('/api/orders', { method: 'POST', body: { customer: { ...customer, last_name: '' }, items: [{ sku: 'FS-LBP-6', qty: 1, color: 'Teak' }] } });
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
  assert.equal(r.data.contractor['FS-G12-ES'], P('FS-G12-ES')); assert.equal(r.data.contractor['FSF500EP'], P('FSF500EP'));
  r = await k('/api/orders', { method: 'POST', body: { type: 'contractor', customer, items: [{ sku: 'FS-SKS-6', qty: 20, color: 'Black' }, { sku: 'FS-G4-TG', qty: 1 }, { sku: 'FSF506GP', qty: 2 }] } });
  assert.equal(r.status, 201); assert.equal(r.data.subtotal, Math.round((20 * P('FS-SKS-6') + P('FS-G4-TG') + 2 * P('FSF506GP')) * 100) / 100, 'no extra discount applied');
  r = await k('/api/my/orders'); assert.equal(r.data.orders.length, 1);
});

test('admin: status workflow and retail price approval', async () => {
  const a = client();
  await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
  const { orders, statuses } = (await a('/api/admin/orders')).data;
  assert.deepEqual(statuses, ['New Request', 'Callback', 'Awaiting Payment', 'Delivery', 'Delivered', 'Cancelled']);
  let r = await a(`/api/admin/orders/${orders[0].id}`, { method: 'PATCH', body: { status: 'Callback', note: 'checking stock' } }); assert.equal(r.status, 200);
  r = await a(`/api/admin/orders/${orders[0].id}`, { method: 'PATCH', body: { status: 'Shipped-ish' } }); assert.equal(r.status, 400);
  r = await a('/api/admin/prices', { method: 'PUT', body: { sku: 'FS-LBP-6', contractor: P('FS-LBP-6'), retail: 300 } }); assert.equal(r.status, 200);
  r = await client()('/api/prices'); assert.deepEqual(r.data.retail, { ...(cat.retail || {}), 'FS-LBP-6': 300 });
  r = await client()('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'FS-LBP-6', qty: 2, color: 'White' }] } });
  assert.equal(r.data.subtotal, 600);
});

test('CRM: contact, payment marks, invoice with prepayment, secret link, replaced invoice', async () => {
  const a = client(), c = client(), get = async id => (await a('/api/admin/orders')).data.orders.find(o => o.id === id);
  await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
  const { ref } = (await c('/api/orders', { method: 'POST', body: { customer: { ...customer, length_ft: 60 }, items: [] } })).data;
  const id = (await a('/api/admin/orders')).data.orders.find(o => o.ref === ref).id, P1 = `/api/admin/orders/${id}`, post = (x, body) => a(P1 + x, { method: 'POST', body });
  let o = await get(id); assert.equal(o.payment, 'unpaid'); assert.equal(o.contact_at, null); assert.equal(o.invoice, null);
  for (const x of ['/contact', '/invoice', '/email']) assert.equal((await c(P1 + x, { method: 'POST', body: {} })).status, 401);
  assert.equal((await post('/contact', { via: 'pigeon' })).status, 400);
  assert.equal((await post('/contact', { via: 'sms', text: 'Hi' })).status, 200); o = await get(id); assert.equal(o.status, 'Callback'); assert.ok(o.contact_at);
  assert.equal((await post('/email', { subject: 's', text: 't' })).status, 409, 'email is not connected in tests');
  for (const bad of [{ lines: [] }, { lines: [{ name: 'x', qty: 1, price: 0 }] }, { lines: [{ name: 'x', qty: 1, price: 10 }], deposit: 11 }, { lines: [{ name: 'x', qty: 1, price: 10 }], discount: 11 }, { lines: [{ name: 'x', qty: -1, price: 10 }] }]) assert.equal((await post('/invoice', bad)).status, 400);
  await a('/api/admin/crm', { method: 'PUT', body: { notify_email: '', pay_info: 'Pay by check' } });
  let r = await post('/invoice', { lines: [{ name: 'Fence <b>', qty: 3, price: 100.1 }], delivery: 50, discount: 0.3, tax: 10, deposit: 180, due: '2030-01-31' });
  assert.equal(r.status, 200); assert.equal(r.data.total, 360); assert.equal((await get(id)).status, 'Awaiting Payment');
  const t1 = r.data.token; let v = await c('/api/invoice/' + t1); assert.equal(v.status, 200); assert.equal(v.data.balance, 360); assert.equal(v.data.pay, 'Pay by check'); assert.equal(v.data.payBefore, '2030-01-31'); assert.ok(!JSON.stringify(v.data).includes('admin@'));
  assert.equal((await a(P1, { method: 'PATCH', body: { payment: 'deposit' } })).status, 400);
  assert.equal((await a(P1, { method: 'PATCH', body: { payment: 'deposit', paid_amount: 180 } })).status, 200); assert.equal((await c('/api/invoice/' + t1)).data.balance, 180);
  await a(P1, { method: 'PATCH', body: { status: 'Delivered' } }); o = await get(id); assert.equal(o.payment, 'deposit', 'the payment mark stays when the status changes');
  await a(P1, { method: 'PATCH', body: { payment: 'paid' } }); assert.equal((await c('/api/invoice/' + t1)).data.balance, 0);
  r = await post('/invoice', { lines: [{ name: 'x', qty: 1, price: 10 }] }); assert.deepEqual(Object.keys((await c('/api/invoice/' + t1)).data).sort(), ['number', 'replaced']); assert.equal((await get(id)).status, 'Delivered');
  assert.equal((await c('/api/invoice/' + 'a'.repeat(40))).status, 404);
});

test('CRM: requests with the older statuses move to the new ones', async () => {
  const { DatabaseSync } = await import('node:sqlite'), { createCrm } = await import('../server/crm.mjs'), file = join(mkdtempSync(join(tmpdir(), 'fs-')), 'old.db'), d = new DatabaseSync(file);
  d.exec(`CREATE TABLE orders(id INTEGER PRIMARY KEY, ref TEXT, customer TEXT, items TEXT, status TEXT, created_at TEXT, updated_at TEXT);
    CREATE TABLE order_events(id INTEGER PRIMARY KEY, order_id INTEGER, status TEXT, note TEXT, by TEXT, at TEXT);`);
  const old = ['New Request', 'Pending Manual Review', 'Confirmed', 'Awaiting Payment', 'Paid', 'Processing', 'Shipped', 'Completed', 'Cancelled'];
  old.forEach((s, i) => d.prepare('INSERT INTO orders(id,status) VALUES(?,?)').run(i + 1, s)); d.prepare("INSERT INTO order_events(order_id,status,at) VALUES(5,'Paid','x'),(8,'Paid','x')").run();
  createCrm(d, () => {}); createCrm(d, () => {});
  assert.deepEqual(d.prepare('SELECT status,payment FROM orders ORDER BY id').all().map(o => o.status + '/' + o.payment), ['New Request/unpaid', 'Callback/unpaid', 'Callback/unpaid', 'Awaiting Payment/unpaid', 'Delivery/paid', 'Delivery/unpaid', 'Delivery/unpaid', 'Delivered/paid', 'Cancelled/unpaid']);
  assert.deepEqual(new DatabaseSync(file + '.before-crm').prepare('SELECT status FROM orders ORDER BY id').all().map(o => o.status), old, 'the copy keeps the old statuses');
});

test('CRM email: the notification goes to the chosen address with the customer as reply-to; errors are shown', async () => {
  const { DatabaseSync } = await import('node:sqlite'), { createCrm } = await import('../server/crm.mjs'), d = new DatabaseSync(':memory:');
  d.exec('CREATE TABLE orders(id INTEGER PRIMARY KEY, status TEXT, ref TEXT); CREATE TABLE order_events(id INTEGER PRIMARY KEY, order_id INTEGER, status TEXT, note TEXT, by TEXT, at TEXT);');
  const crm = createCrm(d, () => {}), real = globalThis.fetch; let sent, ok = true;
  globalThis.fetch = async (u, o) => { sent = { u, ...JSON.parse(o.body) }; return ok ? new Response('{}') : new Response('{"message":"bad key"}', { status: 401 }); };
  process.env.RESEND_API_KEY = 'test-value';
  try {
    await crm.admin({ p: '/api/admin/crm', m: 'PUT', owner: true, user: {}, body: async () => ({ notify_email: 'team@test.local' }) });
    await crm.mail({ to: crm.notifyTo(), subject: 'a\nb', text: 't', replyTo: 'buyer@test.local' });
    assert.deepEqual([sent.to[0], sent.reply_to, sent.subject], ['team@test.local', 'buyer@test.local', 'a b']);
    ok = false; await assert.rejects(crm.mail({ to: 'x@y.z', subject: 's', text: 't' }), /bad key/);
  } finally { globalThis.fetch = real; delete process.env.RESEND_API_KEY; }
});

test('whole way of a customer: thank-you, invoice, online prepayment, delivery, final invoice, payment', async () => {
  const a = client(), c = client(), real = globalThis.fetch, mails = [], sessions = new Map(); let mailOk = true;
  const until = async f => { for (let i = 0; i < 100; i++) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 10)); } assert.fail('timeout: ' + f); };
  globalThis.fetch = async (u, o = {}) => {
    u = String(u);
    if (u.startsWith('https://script.google.com/')) { const m = JSON.parse(o.body); if (!mailOk) return new Response('<html>'); mails.push(m); return new Response('{"ok":true}'); }
    if (u.startsWith('https://api.stripe.com/v1/checkout/sessions')) {
      if (o.method === 'POST') { const f = Object.fromEntries(new URLSearchParams(o.body)), key = o.headers['Idempotency-Key'], x = [...sessions.values()].find(y => y.key === key) || { id: 'cs_' + (sessions.size + 1), key, f, url: 'https://checkout.stripe.com/c/pay/x', status: 'open', payment_status: 'unpaid', amount_total: +f['line_items[0][price_data][unit_amount]'] }; sessions.set(x.id, x); return new Response(JSON.stringify(x)); }
      return new Response(JSON.stringify(sessions.get(u.split('/').pop())));
    }
    return real(u, o);
  };
  (await import('../server/server.mjs')).LIMIT.clear(); // the tests above used up the requests allowed in 10 minutes
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  try {
    await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
    const put = gmail_url => a('/api/admin/crm', { method: 'PUT', body: { notify_email: 'team@test.local', pay_info: '', gmail_url } });
    assert.equal((await put('https://evil.example/macros/s/x/exec')).status, 400);
    const set = (await put('https://script.google.com/macros/s/AbC-1/exec')).data; assert.ok(set.gmail && set.customerMail);
    const { ref } = (await c('/api/orders', { method: 'POST', body: { customer: { ...customer, first_name: 'Ann <a href=http://x.y>', length_ft: 60 }, items: [{ sku: 'FS-LBP-6', qty: 10, color: 'Teak' }] } })).data; assert.ok(ref);
    const thanks = await until(() => mails.find(m => m.to === customer.email)); assert.match(thanks.subject, /We received your request/); assert.match(thanks.text, /within 100 miles/); assert.ok(!/href=http:/.test(thanks.html) && !/http:\/\/x/.test(thanks.text)); assert.ok(set.gmail_script.includes(thanks.key));
    assert.ok(await until(() => mails.find(m => m.to === 'team@test.local' && m.subject.startsWith('New request'))));
    const find = async () => (await a('/api/admin/orders')).data.orders.find(o => o.ref === ref), id = (await find()).id, P1 = '/api/admin/orders/' + id;
    const made = (await a(P1 + '/invoice', { method: 'POST', body: { lines: [{ name: 'Kit', qty: 10, price: 100 }], deposit: 200, send: true } })).data; assert.equal(made.mailed, true);
    let last = mails.at(-1); assert.match(last.text, /Prepayment due now: \$200\.00/); assert.ok(last.text.includes('invoice.html#' + made.token)); assert.match(last.text, /60 ft/);
    const inv = async q => (await c('/api/invoice/' + made.token + (q || ''))).data, pay = () => c(`/api/invoice/${made.token}/pay`, { method: 'POST', body: {} });
    { const v = await inv(); assert.equal(v.due, 200); assert.equal(v.payBefore, ''); } assert.equal((await pay()).data.url, 'https://checkout.stripe.com/c/pay/x'); await pay(); assert.equal(sessions.size, 1, 'a second click opens the same payment');
    let x = [...sessions.values()][0]; assert.equal(x.amount_total, 20000); assert.equal((await inv('?paid=1')).paid, 0, 'coming back without paying changes nothing');
    Object.assign(x, { status: 'complete', payment_status: 'unpaid' }); assert.equal((await inv('?paid=1')).processing, true); assert.equal((await pay()).status, 409, 'no second payment while the bank works');
    x.payment_status = 'paid'; await Promise.all([inv('?paid=1'), inv('?paid=1'), inv('?paid=1')]);
    let o = await find(); assert.deepEqual([o.payment, o.paid_amount, o.status], ['deposit', 200, 'Delivery']); assert.equal(mails.filter(m => /prepayment!/.test(m.text)).length, 1, 'one thank-you');
    const r = await a(P1, { method: 'PATCH', body: { status: 'Delivered', tell: true } }); assert.equal(r.data.mailed, true); assert.match(mails.at(-1).subject, /Final invoice/); assert.match(mails.at(-1).text, /Amount due: \$800\.00/);
    await pay(); x = [...sessions.values()][1]; assert.equal(x.amount_total, 80000); Object.assign(x, { status: 'complete', payment_status: 'paid' }); assert.equal((await inv('?paid=1')).balance, 0);
    o = await find(); assert.deepEqual([o.payment, o.paid_amount, o.status], ['paid', 1000, 'Delivered']); assert.ok(mails.some(m => /Stay with us/.test(m.text))); assert.equal((await pay()).status, 409);
    mailOk = false; const f = await a(P1, { method: 'PATCH', body: { payment: 'paid', tell: true } }); assert.equal(f.status, 200); assert.equal(f.data.mailed, false, 'saved even when the letter fails'); mailOk = true;
    const n = mails.length; for (let i = 0; i < 4; i++) await c('/api/orders', { method: 'POST', body: { customer: { ...customer, email: 'many@test.local', length_ft: 5 }, items: [] } });
    await until(() => mails.filter(m => m.to === 'team@test.local').length >= 4); await new Promise(r => setTimeout(r, 30)); assert.ok(mails.slice(n).filter(m => m.to === 'many@test.local').length <= 3);
  } finally { globalThis.fetch = real; delete process.env.STRIPE_SECRET_KEY; await a('/api/admin/crm', { method: 'PUT', body: { gmail_url: '' } }); }
});

test('the owner edits letters, quick messages and the invoice page', async () => {
  const a = client(), c = client(), real = globalThis.fetch, mails = [];
  (await import('../server/server.mjs')).LIMIT.clear();
  globalThis.fetch = async (u, o = {}) => { if (!String(u).startsWith('https://script.google.com/')) return real(u, o); mails.push(JSON.parse(o.body)); return new Response('{"ok":true}'); };
  const put = (id, fields) => a('/api/admin/texts', { method: 'PUT', body: { id, fields } });
  try {
    assert.equal((await c('/api/admin/texts')).status, 401);
    await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
    await a('/api/admin/crm', { method: 'PUT', body: { gmail_url: 'https://script.google.com/macros/s/AbC-1/exec' } });
    const list = (await a('/api/admin/texts')).data.texts, get = id => list.find(t => t.id === id).fields;
    for (const t of list) { const r = await a('/api/admin/texts/example', { method: 'POST', body: { id: t.id, fields: t.fields } }); assert.equal(r.status, 200, t.id); assert.ok(!/\{\w+\}|undefined|NaN/.test(JSON.stringify(r.data)), t.id + ': every word in braces is filled in'); }
    assert.equal((await put('confirm', { ...get('confirm'), text: 'Hi {nmae}' })).status, 400); assert.equal((await put('confirm', { ...get('confirm'), text: '{link}' })).status, 400, 'no invoice yet');
    assert.equal((await put('confirm', { ...get('confirm'), subject: ' ' })).status, 400); assert.equal((await put('__proto__', {})).status, 404);
    assert.equal((await put('confirm', { ...get('confirm'), subject: 'Got it, {name}: {request}', text: 'Line one\nLine two <b>\n\nCall {phone}', after: '' })).status, 200);
    assert.equal((await put('hello', { text: 'Howdy {name}' })).status, 200); assert.equal((await put('page', { ...get('page'), title: 'Bill', mention: 'Write {invoice}', terms: 'Warranty: ask us.' })).status, 200);
    const { ref } = (await c('/api/orders', { method: 'POST', body: { customer: { ...customer, first_name: 'Ann{total}', email: 'texts@test.local', length_ft: 60 }, items: [{ sku: 'FS-LBP-6', qty: 2, color: 'Teak' }] } })).data;
    let x; for (let i = 0; i < 100 && !(x = mails.find(m => m.to === 'texts@test.local')); i++) await new Promise(r => setTimeout(r, 10));
    assert.equal(x.subject, `Got it, Anntotal: ${ref}`); assert.match(x.html, /Line one<br>Line two &lt;b&gt;/); assert.ok(!/within 100 miles/.test(x.text));
    const all = (await a('/api/admin/orders')).data, id = all.orders.find(o => o.ref === ref).id; assert.equal(all.quick.hello, 'Howdy {name}');
    const inv = (await a(`/api/admin/orders/${id}/invoice`, { method: 'POST', body: { lines: [{ name: 'Kit', qty: 1, price: 100 }], deposit: 20 } })).data, v = (await c('/api/invoice/' + inv.token)).data;
    assert.deepEqual([v.texts.title, v.texts.mention, v.texts.terms], ['Bill', 'Write ' + inv.number, 'Warranty: ask us.']); assert.equal((await a('/api/admin/orders')).data.orders.find(o => o.id === id).due, 20);
    for (const k of ['confirm', 'hello', 'page']) await put(k, list.find(t => t.id === k).standard);
    assert.deepEqual((await a('/api/admin/texts')).data.texts, list, 'the standard texts are back');
  } finally { globalThis.fetch = real; await a('/api/admin/crm', { method: 'PUT', body: { gmail_url: '' } }); }
});

test('a wrong Gmail connection says exactly what is wrong', async () => {
  const a = client(), real = globalThis.fetch; let answer;
  globalThis.fetch = async (u, o) => String(u).startsWith('https://script.google.com/') ? answer() : real(u, o);
  const page = (status, text, url) => () => { const r = new Response(`<html><style>a{}</style><body><div>${text}</div></body></html>`, { status }); if (url) Object.defineProperty(r, 'url', { value: url }); return r; };
  try {
    await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
    await a('/api/admin/crm', { method: 'PUT', body: { notify_email: 'team@test.local', gmail_url: 'https://script.google.com/macros/s/AbC-1/exec' } });
    for (const [f, want] of [[page(200, 'Script function not found: doPost'), /empty or old/], [page(200, 'Sign in', 'https://accounts.google.com/v3/signin'), /does not let/], [page(403, 'No'), /does not let/], [page(404, 'No'), /does not find/], [page(200, 'Strange thing'), /Google 200\. Strange thing/],
      [() => new Response('{"error":"wrong key"}'), /not the code from this page/], [() => new Response('{"error":"Daily limit"}'), /Daily limit/], [() => { throw new TypeError('net'); }, /did not answer/]]) {
      answer = f; const r = await a('/api/admin/crm/test', { method: 'POST', body: {} }); assert.equal(r.status, 502); assert.match(r.data.error, want);
    }
    answer = () => new Response('{"ok":true}'); assert.equal((await a('/api/admin/crm/test', { method: 'POST', body: {} })).data.to, 'team@test.local');
  } finally { globalThis.fetch = real; await a('/api/admin/crm', { method: 'PUT', body: { gmail_url: '' } }); }
});

test('the team fixes a wrong customer email', async () => {
  const a = client();
  await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
  const o = (await a('/api/admin/orders')).data.orders[0];
  assert.equal((await a(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: { email: 'not an email' } })).status, 400);
  assert.equal((await a(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: { email: ' Fixed.Person@Example.com ' } })).status, 200);
  const n = (await a('/api/admin/orders')).data.orders.find(x => x.id === o.id);
  assert.equal(n.customer.email, 'fixed.person@example.com'); assert.equal(n.customer.name, o.customer.name);
  assert.ok(n.events.some(e => e.note === `Email changed: ${o.customer.email} → fixed.person@example.com`));
});

test('delivery by ZIP: free within 100 miles, quoted farther away, unknown ZIPs are not promised anything', async () => {
  const c = client(), at = async z => (await c('/api/delivery?zip=' + z)).data;
  assert.equal((await at('40299')).status, 'free'); assert.equal((await at('45202')).status, 'free'); assert.ok((await at('40502')).miles > 50);
  for (const z of ['22030', '37201', '90001']) { const d = await at(z); assert.equal(d.status, 'quoted'); assert.equal(d.miles, undefined); }
  assert.equal((await at('00000')).status, 'unknown'); for (const z of ['', '4029', 'abcde', '402990']) assert.equal((await c('/api/delivery?zip=' + z)).status, 400);
});

test('delivery by the full address: exact miles; an address that is not found falls back to the ZIP', async () => {
  const c = client(), a = client(); await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
  const at = async (address, zip) => (await c('/api/delivery', { method: 'POST', body: { address, zip } })).data;
  let d = await at('1 Near St, Louisville, KY', '40202'); assert.deepEqual([d.status, d.miles, d.by], ['free', 11, 'address']);
  d = await at('1 Far St, Indianapolis, IN', '46204'); assert.equal(d.status, 'quoted'); assert.equal(d.by, 'address'); assert.ok(d.miles > 105 && d.miles < 120);
  assert.equal((await at('9 Lost Rd, Louisville, KY', '40202')).by, 'zip'); assert.equal((await at('', '40202')).by, 'zip'); assert.equal((await c('/api/delivery', { method: 'POST', body: { address: '1 Near St' } })).status, 400);
  const r = await c('/api/orders', { method: 'POST', body: { customer: { ...customer, zip: '46204', street: '1 Far St', city: 'Indianapolis', state: 'IN' }, items: [{ sku: 'FS-LBP-6', qty: 2, color: 'Teak' }] } });
  const s = (await a('/api/admin/orders')).data.orders.find(o => o.ref === r.data.ref).customer; assert.deepEqual([s.delivery, s.miles_by, s.miles], ['quoted', 'address', d.miles]);
  assert.ok(!geoAsked.some(x => /Buyer|555|@/.test(x))); // only the address leaves the server
});

test('fence calculator: sections are rounded up, the list reaches the request', async () => {
  const vm = await import('node:vm'), code = readFileSync(new URL('../site/common.js', import.meta.url), 'utf8').match(/const sectionWidth[\s\S]*?const kitsFor.*\n/)[0];
  const kits = (ft, extraPercent = 0) => vm.runInNewContext(code + `;kitsFor(${ft})`, { CONTENT: { calculator: { sectionWidth: 6, extraPercent } } });
  assert.deepEqual([0, 6, 7, 12, 60.5, 100, 2000].map(x => kits(x)), [0, 1, 2, 2, 11, 17, 334]); assert.equal(kits(60, 10), 11);
  const c = client(), a = client(); await a('/api/auth/login', { method: 'POST', body: { email: 'admin@test.local', password: 'admin-pass-123' } });
  const send = x => c('/api/orders', { method: 'POST', body: { customer: { ...customer, zip: '40299', length_ft: 100, ...x }, items: [{ sku: 'FS-LBP-6', qty: 17, color: 'Teak' }, { sku: 'FS-G4-CP', qty: 1, color: 'Teak' }] } });
  const saved = async ref => (await a('/api/admin/orders')).data.orders.find(o => o.ref === ref).customer;
  let r = await send({ mode: 'homeowner', corners: 2, sides: [40, 60] }); assert.equal(r.status, 201);
  let s = await saved(r.data.ref); assert.deepEqual([s.mode, s.corners, s.sides], ['homeowner', 2, [40, 60]]);
  assert.equal(s.address, undefined);
  r = await send({ street: ' 125 Main St ', city: 'Louisville', state: 'KY' }); assert.equal((await saved(r.data.ref)).address, '125 Main St, Louisville, KY');
  r = await send({ mode: '<b>', corners: -1, sides: ['<img>', 5] }); s = await saved(r.data.ref); assert.deepEqual([s.mode, s.corners, s.sides], [undefined, undefined, undefined]);
});

test('static: serves site, blocks traversal and dotfiles', async () => {
  assert.equal((await fetch(base + '/')).status, 200);
  assert.equal((await fetch(base + '/../catalog/catalog.json')).status, 404);
  assert.equal((await fetch(base + '/%2e%2e/catalog/catalog.json')).status, 404);
  assert.equal((await fetch(base + '/.claude/launch.json')).status, 404);
});

const sessions = {}; // one sign-in per account, so the login rate limit is not hit
const login = async (email = 'admin@test.local', password = 'admin-pass-123') => {
  if (sessions[email + password]) return sessions[email + password];
  const a = client(); const r = await a('/api/auth/login', { method: 'POST', body: { email, password } }); assert.equal(r.status, 200); return (sessions[email + password] = a);
};

// Publishes every draft, as the Publish button does.
const publish = async a => { const { state } = (await a('/api/admin/content')).data; return a('/api/admin/publish', { method: 'POST', body: { revs: Object.fromEntries(Object.entries(state).map(([k, v]) => [k, v.rev])) } }); };
const reset = async (a, key) => { assert.equal((await a(`/api/admin/content/${key}?original=1`, { method: 'DELETE' })).status, 200); assert.equal((await publish(a)).status, 200); };

test('content: admin edits a page block, site serves it, history restores it', async () => {
  const anon = client();
  assert.equal((await anon('/api/admin/content')).status, 401);
  const a = await login();
  let r = await a('/api/admin/content'); assert.equal(r.status, 200);
  const pages = r.data.content.pages, title = p => p.home.blocks[0].cols[0].find(e => e.kind === 'title'), oldTitle = title(pages).text;
  title(pages).text = 'New <b>title</b> test';
  r = await a('/api/admin/content/pages', { method: 'PUT', body: { value: pages } }); assert.equal(r.status, 200); assert.ok(r.data.draft);
  assert.ok(!(await (await fetch(base + '/content.js')).text()).includes('New \\u003cb>title'), 'a draft does not change the website');
  r = await publish(a); assert.deepEqual(r.data.published, ['pages']); assert.equal(r.data.state.pages.draft, null);
  let js = await (await fetch(base + '/content.js')).text();
  assert.ok(js.includes('New \\u003cb>title'), 'content.js shows the saved title, with < escaped');
  assert.ok(!js.includes('<b>'));
  // invalid content rejected
  r = await a('/api/admin/content/calculator', { method: 'PUT', body: { value: { sectionWidth: -1 } } }); assert.equal(r.status, 400);
  r = await a('/api/admin/content/faq', { method: 'PUT', body: { value: [{ q: 'x' }] } }); assert.equal(r.status, 400);
  // history: restore the first save of pages → then reset to original
  r = await a('/api/admin/history?key=pages'); assert.ok(r.data.history.length >= 1);
  r = await a('/api/admin/content/pages?original=1', { method: 'DELETE' }); assert.equal(r.status, 200); assert.equal(title(r.data.value).text, oldTitle);
  assert.ok((await (await fetch(base + '/content.js')).text()).includes('New \\u003cb>title'), 'a reset waits for Publish');
  await publish(a); assert.ok(!(await (await fetch(base + '/content.js')).text()).includes('New \\u003cb>title'));
  const saved = (await a('/api/admin/history?key=pages')).data.history.find(h => h.note === 'Published');
  r = await a(`/api/admin/history/${saved.id}/restore`, { method: 'POST' }); assert.equal(r.status, 200); assert.equal(title(r.data.value).text, 'New <b>title</b> test');
  await publish(a); assert.ok((await (await fetch(base + '/content.js')).text()).includes('New \\u003cb>title'), 'a restored version is live after Publish');
  assert.match((await a('/api/admin/history?key=pages')).data.history[0].note, /^Restored version from/);
  await reset(a, 'pages');
  r = await a('/api/admin/activity'); assert.ok(r.data.activity.some(x => x.action === 'content.published' && x.by === 'admin@test.local'));
});

test('pages: the older block format is converted to elements; bad elements are rejected', async () => {
  const a = await login(), put = blocks => a('/api/admin/content/pages', { method: 'PUT', body: { value: { home: { title: 'T', description: '', blocks } } } });
  let r = await put([
    { type: 'hero', anchor: 'top', title: 'H', accent: 'A', text: 'x', image: 'img/a.jpg', imageAlt: 'alt', imageSide: 'left', imageSize: 'large', buttons: [{ label: 'Go', href: 'diy.html', style: 'outline' }], paths: [{ title: 'P', href: 'a.html', style: 'tinted' }], badges: ['b'] },
    { type: 'contact', title: 'C', showAddress: true }, { type: 'faq', title: 'FAQ', limit: 4 }]);
  assert.equal(r.status, 200);
  const [hero, contact, faq] = r.data.value.home.blocks;
  assert.deepEqual(hero, { type: 'hero', anchor: 'top', split: '3-2', cols: [[{ kind: 'image', src: 'img/a.jpg', alt: 'alt' }],
    [{ kind: 'title', text: 'H', accent: 'A' }, { kind: 'text', text: 'x' }, { kind: 'choice', title: 'P', href: 'a.html', style: 'tinted' }, { kind: 'button', label: 'Go', href: 'diy.html', style: 'outline' }, { kind: 'badges', items: ['b'] }]] });
  assert.deepEqual(contact.cols.map(c => c.map(e => e.kind)), [['title', 'address'], ['call', 'email']]);
  assert.deepEqual(faq, { type: 'faq', title: 'FAQ', limit: 4 });
  const again = await put(r.data.value.home.blocks); assert.deepEqual(again.data.value, r.data.value); // a second save changes nothing
  for (const bad of [{ type: 'hero', cols: 'x' }, { type: 'hero', cols: [[], [], []] }, { type: 'hero', cols: [[{ kind: 'script' }], []] }, { type: 'hero', cols: [[{ kind: 'constructor' }]] },
    { type: 'hero', cols: [[{ kind: 'title', text: { a: 1 } }]] }, { type: 'hero', cols: [[{ kind: 'badges', items: [1] }]] }, { type: 'hero', split: '9-1', cols: [[]] }, { type: 'faq', cols: [[]] }, { type: 'text', cols: [[null]] }, { type: 'text', cols: [[{ kind: 'title', text: 'x', mo: '1;color:red' }]] }, { type: 'text', cols: [[{ kind: 'title', text: 'x', mo: -1 }]] }])
    assert.equal((await put([bad])).status, 400, JSON.stringify(bad));
  assert.deepEqual((await a('/api/admin/content')).data.content.pages, r.data.value); // rejected saves left the content as it was
  r = await put([{ type: 'text', cols: [[{ kind: 'title', text: 'x', mo: 1 }, { kind: 'text', text: 'y', mo: 0 }]] }]); // own order on phones
  assert.equal(r.status, 200); assert.equal(r.data.value.home.blocks[0].cols[0][1].mo, 0);
  await reset(a, 'pages');
});

test('style: own colors of blocks, elements and the site theme are checked', async () => {
  const a = await login(), put = (key, value) => a('/api/admin/content/' + key, { method: 'PUT', body: { value } });
  const page = (look, el) => ({ home: { title: 'T', description: '', blocks: [{ type: 'text', look, cols: [[{ kind: 'title', text: 'x', look: el }]] }] } });
  let r = await put('pages', page({ bg: '@dark', color: '#ffffff', bgImage: '/uploads/a.jpg', shade: 50, pt: 'xl', pb: 'none', align: 'center', full: true }, { color: '@accent', color2: '#00ff00', size: 48, weight: 700, align: 'right' }));
  assert.equal(r.status, 200); assert.equal(r.data.value.home.blocks[0].look.bg, '@dark');
  for (const bad of [{ bg: 'red;position:fixed' }, { bg: '@nope' }, { pt: '10px' }, { shade: 200 }, { bgImage: "x.jpg');color:red" }, { other: 1 }, 'x', null]) assert.equal((await put('pages', page(bad))).status, 400, JSON.stringify(bad));
  for (const bad of [{ size: '48px' }, { size: 999 }, { weight: 123 }, { ratio: '9/9' }, { color: 'url(x)' }]) assert.equal((await put('pages', page(undefined, bad))).status, 400, JSON.stringify(bad));
  await reset(a, 'pages');
  const site = (await a('/api/admin/content')).data.content.site;
  r = await put('site', { ...site, theme: { primary: '#123456', btnShape: '99', headFont: 'Playfair Display' } }); assert.equal(r.status, 200); await publish(a);
  assert.ok((await (await fetch(base + '/content.js')).text()).includes('"primary":"#123456"'));
  for (const bad of [{ primary: 'blue' }, { font: 'x"}' }, { btnShape: 5 }, { unknown: '#123456' }, []]) assert.equal((await put('site', { ...site, theme: bad })).status, 400, JSON.stringify(bad));
  await reset(a, 'site');
});

test('drafts: discard, no silent overwriting, publish only what was seen', async () => {
  const a = await login(), get = async () => (await a('/api/admin/content')).data, put = (value, rev) => a('/api/admin/content/faq', { method: 'PUT', body: { value, rev } });
  const { content, state } = await get(), faq = content.faq, one = [{ q: 'one', a: '1' }], two = [{ q: 'two', a: '2' }];
  let r = await put(one, state.faq.rev); assert.equal(r.status, 200); const rev1 = r.data.rev;
  r = await put(two, state.faq.rev); assert.equal(r.status, 409); assert.deepEqual([r.data.key, r.data.by], ['faq', 'admin@test.local']); // started from an older version
  assert.deepEqual((await get()).content.faq, one);
  r = await put(two, rev1); assert.equal(r.status, 200);
  r = await a('/api/admin/publish', { method: 'POST', body: { revs: { faq: rev1 } } }); assert.equal(r.status, 409); // draft changed after it was seen
  r = await a('/api/admin/publish', { method: 'POST', body: {} }); assert.equal(r.status, 409);
  assert.ok(!(await (await fetch(base + '/content.js')).text()).includes('"two"'));
  assert.equal((await a('/api/admin/content/faq?rev=' + rev1, { method: 'DELETE' })).status, 409);
  r = await a('/api/admin/content/faq', { method: 'DELETE' }); assert.deepEqual(r.data.value, faq); assert.equal(r.data.draft, null);
  r = await put(two); r = await put(faq, r.data.rev); assert.equal(r.data.draft, null, 'a draft equal to the website goes away');
  assert.deepEqual((await publish(a)).data.published, []);
  assert.equal((await client()('/api/admin/publish', { method: 'POST', body: {} })).status, 401);
});

test('catalog: hidden styles leave the public catalog; generated files carry no prices', async () => {
  const a = await login();
  const cat0 = (await a('/api/admin/content')).data.content.catalog;
  const c = structuredClone(cat0); c.styles[0].hidden = true;
  let r = await a('/api/admin/content/catalog', { method: 'PUT', body: { value: c } }); assert.equal(r.status, 200); await publish(a);
  const js = await (await fetch(base + '/catalog.js')).text();
  assert.ok(!js.includes(`"id":"${c.styles[0].id}"`)); assert.ok(js.includes(`"id":"${c.styles[1].id}"`));
  for (const v of cat.styles.flatMap(s => s.variants)) assert.ok(!js.includes(`:${v.price}`) && !js.includes(`"price"`), 'no prices in /catalog.js');
  const dup = structuredClone(cat0); dup.styles[1].variants[0].sku = dup.styles[0].variants[0].sku;
  r = await a('/api/admin/content/catalog', { method: 'PUT', body: { value: dup } }); assert.equal(r.status, 400);
  await reset(a, 'catalog');
});

test('media: upload checks file type and content, serves the file, deletes it', async () => {
  const a = await login();
  const cookieClient = async (path, type, buf, extra = {}) => {
    const lr = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@test.local', password: 'admin-pass-123' }) });
    const cookie = lr.headers.get('set-cookie').split(';')[0];
    return fetch(base + path, { method: 'POST', headers: { 'Content-Type': type, Cookie: cookie, ...extra }, body: buf });
  };
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]);
  assert.equal((await cookieClient('/api/admin/media?name=x.png', 'image/png', png)).status, 403, 'needs the admin header');
  assert.equal((await cookieClient('/api/admin/media', 'image/svg+xml', Buffer.from('<svg/>'), { 'X-FS-Admin': '1' })).status, 415);
  assert.equal((await cookieClient('/api/admin/media', 'image/jpeg', png, { 'X-FS-Admin': '1' })).status, 400, 'content must match type');
  const r = await cookieClient('/api/admin/media?name=fence.png', 'image/png', png, { 'X-FS-Admin': '1' }); assert.equal(r.status, 201);
  const m = (await r.json()).media;
  const f = await fetch(base + '/' + m.url); assert.equal(f.status, 200); assert.equal(f.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(base + '/uploads/../server/server.mjs')).status, 404);
  assert.equal((await a(`/api/admin/media/${m.id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await fetch(base + '/' + m.url)).status, 404);
});

test('team: owner adds staff; staff edits content but not the team; turned-off staff cannot sign in', async () => {
  const o = await login();
  let r = await o('/api/admin/team', { method: 'POST', body: { email: 'staff@test.local', password: 'short', name: 'Sam' } }); assert.equal(r.status, 400);
  r = await o('/api/admin/team', { method: 'POST', body: { email: 'staff@test.local', password: 'staff-pass-1', name: 'Sam' } }); assert.equal(r.status, 201);
  const id = r.data.member.id;
  const s = await login('staff@test.local', 'staff-pass-1');
  assert.equal((await s('/api/admin/orders')).status, 200);
  assert.equal((await s('/api/admin/team')).status, 403);
  const faq = (await s('/api/admin/content')).data.content.faq;
  assert.equal((await s('/api/admin/content/faq', { method: 'PUT', body: { value: faq } })).status, 200);
  assert.equal((await s('/api/auth/password', { method: 'POST', body: { current: 'wrong', next: 'staff-pass-2' } })).status, 400);
  assert.equal((await s('/api/auth/password', { method: 'POST', body: { current: 'staff-pass-1', next: 'staff-pass-2' } })).status, 200);
  r = await o(`/api/admin/team/${id}`, { method: 'PATCH', body: { active: false } }); assert.equal(r.status, 200);
  assert.equal((await s('/api/admin/orders')).status, 401, 'session ended');
  const x = client(); assert.equal((await x('/api/auth/login', { method: 'POST', body: { email: 'staff@test.local', password: 'staff-pass-2' } })).status, 403);
  assert.equal((await o(`/api/admin/team/${id}`, { method: 'DELETE' })).status, 200);
});

test('price list: owner uploads catalog.json; wrong files rejected; staff cannot', async () => {
  const o = await login();
  assert.equal((await o('/api/admin/price-list', { method: 'PUT', body: { catalog: { hello: 1 } } })).status, 400);
  const r = await o('/api/admin/price-list', { method: 'PUT', body: { catalog: cat } });
  assert.equal(r.status, 200); assert.ok(r.data.priceList.count > 30);
  assert.equal((await o('/api/admin/prices')).data.priceList.source, 'uploaded');
  await o('/api/admin/team', { method: 'POST', body: { email: 'staff2@test.local', password: 'staff-pass-9' } });
  const s = await login('staff2@test.local', 'staff-pass-9');
  assert.equal((await s('/api/admin/price-list', { method: 'PUT', body: { catalog: cat } })).status, 403);
});

test('odd addresses like // do not crash the server', async () => {
  const net = await import('node:net');
  for (const path of ['//', '//x', '///api/health']) await new Promise(ok => {
    const c = net.connect(server.address().port, '127.0.0.1', () => c.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
    c.on('data', () => {}); c.on('close', ok);
  });
  assert.equal((await fetch(base + '/api/health')).status, 200);
});

test('replaced pictures are seen at once: files are revalidated, unchanged ones answer 304', async () => {
  const r = await fetch(base + '/img/logo.svg'); const etag = r.headers.get('etag'); await r.arrayBuffer();
  assert.equal(r.status, 200); assert.equal(r.headers.get('cache-control'), 'no-cache'); assert.ok(etag);
  assert.equal((await fetch(base + '/img/logo.svg?v=2', { headers: { 'If-None-Match': etag } })).status, 304);
  const old = await fetch(base + '/img/logo.svg', { headers: { 'If-None-Match': '"old"' } }); await old.arrayBuffer(); assert.equal(old.status, 200);
  const part = await fetch(base + '/install-guide.mp4', { headers: { Range: 'bytes=0-99' } });
  assert.equal(part.status, 206); assert.equal((await part.arrayBuffer()).byteLength, 100);
});

test('photos are sent lighter to browsers that can open them, and as JPG to the others', async () => {
  const get = accept => fetch(base + '/img/cat/hero-cover.jpg', { headers: { Accept: accept } }), a = await get('image/avif,image/webp,*/*'), j = await get('image/jpeg');
  assert.equal(a.headers.get('content-type'), 'image/avif'); assert.equal(j.headers.get('content-type'), 'image/jpeg');
  assert.equal(a.headers.get('vary'), 'Accept'); assert.match(a.headers.get('cache-control'), /max-age=86400/); assert.ok((await a.arrayBuffer()).byteLength < (await j.arrayBuffer()).byteLength / 2);
});

test('light photo copies have even sides: with an odd one the picture is fully transparent in browsers', () => {
  const list = JSON.parse(readFileSync(new URL('../server/avif.json', import.meta.url), 'utf8'));
  for (const p of Object.keys(list)) {
    const b = readFileSync(new URL('../site' + p + '.avif', import.meta.url)), i = b.indexOf('ispe'), w = b.readUInt32BE(i + 8), h = b.readUInt32BE(i + 12);
    assert.ok(i > 0 && w % 2 === 0 && h % 2 === 0 && !b.includes('clap'), `${p} ${w}x${h}`);
  }
});

test('scripts of every page work together: no name is declared twice', async () => {
  const { Script } = await import('node:vm'); const { readdirSync, existsSync } = await import('node:fs');
  const dir = new URL('../site/', import.meta.url);
  for (const page of readdirSync(dir).filter(f => f.endsWith('.html'))) {
    const html = readFileSync(new URL(page, dir), 'utf8'); let code = '';
    for (const [, attrs, inline] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/type="(?!text\/javascript)/.test(attrs)) continue;
      const file = (attrs.match(/src="([^"?]+)/) || [])[1];
      if (!file) code += inline + '\n;'; else if (existsSync(new URL(file, dir))) code += readFileSync(new URL(file, dir), 'utf8') + '\n;';
    }
    assert.doesNotThrow(() => new Script(code), undefined, page);
  }
});

test('search engines and AI assistants get finished pages: text, title, canonical address, data; no contractor prices', async () => {
  const { PUBLIC_PAGES, realPhone } = await import('../server/seo.mjs');
  const get = async p => { const r = await fetch(base + p); assert.equal(r.status, 200, p); return r.text(); };
  const contractorOnly = cat.styles.flatMap(s => s.variants).filter(v => cat.retail?.[v.sku] !== v.price).map(v => v.price.toFixed(2)), titles = new Set();
  const paths = [...PUBLIC_PAGES.filter(p => p !== 'product.html').map(p => '/' + p), ...['privacy', 'semi-privacy', 'decorative', 'modern'].map(c => '/shop.html?cat=' + c), ...cat.styles.map(s => '/product.html?style=' + s.id)];
  for (const p of paths) {
    const html = await get(p), body = html.slice(html.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/g, '');
    const text = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.ok(text.length > 700, `${p}: only ${text.length} characters of text`);
    assert.equal((body.match(/<h1\b/g) || []).length, 1, `${p}: one h1`); assert.ok(!/undefined|NaN|\[object/.test(text), p);
    const title = html.match(/<title>([^<]+)/)[1]; assert.ok(!titles.has(title), `${p}: title repeats`); titles.add(title);
    const url = 'https://www.fencesets.com' + (p === '/index.html' ? '/' : p); assert.ok(html.includes(`<link rel="canonical" href="${url}">`), p);
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]); assert.ok(ld['@graph'].length >= 3);
    for (const x of contractorOnly) assert.ok(!html.includes(x), `${p} shows a contractor price`);
  }
  assert.match(await get('/product.html?style=liberty-privacy&h=4'), /FS-LBP-4/);
  const map = await get('/sitemap.xml'); for (const s of cat.styles) assert.ok(map.includes('product.html?style=' + s.id));
  assert.match(await get('/robots.txt'), /Sitemap: https:\/\/www\.fencesets\.com\/sitemap\.xml/); assert.match(await get('/llms.txt'), /Liberty Privacy/);
  assert.ok(!(await get('/admin.html')).includes('rel="canonical"')); await get('/product.html?style=nothing');
  assert.equal(realPhone('(111) 111-1111'), ''); assert.equal(realPhone('(502) 919-7005'), '+1-502-919-7005');
});

test('finished pages follow the admin panel: new text is served after Publish; unchanged pages answer 304', async () => {
  const a = await login(), state = (await a('/api/admin/content')).data.state;
  const first = await fetch(base + '/support.html'), etag = first.headers.get('etag'); await first.arrayBuffer();
  assert.equal((await fetch(base + '/support.html', { headers: { 'If-None-Match': etag } })).status, 304);
  const faq = [{ q: 'Is this a </script><b>test</b>?', a: 'Yes, a test.' }];
  assert.equal((await a('/api/admin/content/faq', { method: 'PUT', body: { value: faq, rev: state.faq.rev } })).status, 200); assert.equal((await publish(a)).status, 200);
  const html = await (await fetch(base + '/support.html')).text();
  assert.ok(html.includes('Yes, a test.')); assert.ok(!html.includes('</script><b>test')); await reset(a, 'faq');
});

test('texts of the fixed pages: listed for the admin, changed, hidden and restored', async () => {
  const a = await login(), { content, state, pageTexts } = (await a('/api/admin/content')).data, page = async p => (await fetch(base + p)).text();
  const all = pageTexts.flatMap(p => [...p.items, ...p.google]); assert.equal(new Set(all.map(x => x.k)).size, all.length, 'every text has its own name');
  assert.ok(all.every(x => x.text && !/<\w|&\w+;/.test(x.text)), 'plain texts without HTML'); assert.equal(pageTexts[0].items[0].text, 'Our Work');
  const texts = { ...content.texts, 'work.1': 'Customer <Builds>', 'work.2': '', 'work.google-title': 'Builds | FenceSets', 'fence-faq.7': 'See [cost](composite-fence-cost.html)', 'shop.title': 'Our Fences' };
  assert.equal((await a('/api/admin/content/texts', { method: 'PUT', body: { value: { ...texts, 'work.1': 5 }, rev: state.texts.rev } })).status, 400);
  assert.equal((await a('/api/admin/content/texts', { method: 'PUT', body: { value: texts, rev: state.texts.rev } })).status, 200); await publish(a);
  const w = await page('/work.html'); assert.match(w, /<h1 data-t="work.1"[^>]*>Customer &lt;Builds&gt;<\/h1>/); assert.match(w, /data-t="work.2"[^>]* hidden><\/p>/); assert.match(w, /<title>Builds \| FenceSets<\/title>/); assert.match(w, />Want a fence like this\?</);
  assert.match(await page('/fence-faq.html'), /data-t="fence-faq.7"[^>]*>See <a class="link" href="composite-fence-cost.html">cost<\/a>/); assert.match(await page('/fence-faq.html'), /"@type":"FAQPage","mainEntity":\[\{"@type":"Question"/);
  assert.match(await page('/shop.html'), />Our Fences<\/h1>/); assert.match(await page('/shop.html?cat=privacy'), />Privacy Fence Panels &amp; Kits<\/h1>/);
  assert.equal((await a('/api/admin/content')).data.pageTexts[0].items[0].text, 'Our Work', 'the original stays known');
  const r = (await a('/api/admin/content')).data.state.texts.rev; await a('/api/admin/content/texts', { method: 'PUT', body: { value: content.texts, rev: r } }); await publish(a); assert.match(await page('/work.html'), />Our Work<\/h1>/);
});
test('page with all states: every state once, in the sitemap, the footer and llms.txt', async () => {
  const get = async p => (await fetch(base + p)).text(), h = await get('/fence-delivery-by-state.html');
  const names = [...h.matchAll(/<h3[^>]*>([^<]+) fence kits<\/h3>/g)].map(m => m[1]); assert.equal(names.length, 51); assert.equal(new Set(names).size, 51);
  const ids = [...h.matchAll(/<div class="card pad" id="([a-z-]+)">/g)].map(m => m[1]); for (const id of ids) assert.ok(h.includes(`<a href="#${id}">`), id);
  assert.ok(ids.includes('texas')); for (const p of ['/sitemap.xml', '/llms.txt', '/']) assert.match(await get(p), /fence-delivery-by-state\.html/, p);
});
test('FenceSets stands on its own: no other company on the site, also in texts saved earlier', async () => {
  const { db } = await import('../server/server.mjs'), { DEFAULT_CONTENT } = await import('../server/server.mjs'), a = await login();
  const site = { ...structuredClone(DEFAULT_CONTENT.site), footerLegal: 'FenceSets · a brand of United Source Group LLC' }, pages = structuredClone(DEFAULT_CONTENT.pages);
  pages.support.blocks.at(-1).cols[0].push({ kind: 'text', text: 'FenceSets is a brand of United Source Group LLC.' });
  for (const [k, v] of [['site', site], ['pages', pages]]) db.prepare('INSERT OR REPLACE INTO content(key,value,updated_at) VALUES(?,?,?)').run(k, JSON.stringify(v), 'x');
  // publishing anything else makes the server read the saved texts again
  const { state } = (await a('/api/admin/content')).data; assert.ok(!JSON.stringify((await a('/api/admin/content')).data).match(/United ?Source/i));
  assert.equal((await a('/api/admin/content/faq', { method: 'PUT', body: { value: [{ q: 'Q', a: 'A' }], rev: state.faq.rev } })).status, 200); await publish(a);
  for (const p of ['/', '/support.html', '/content.js', '/llms.txt', '/product.html?style=metro-privacy']) assert.ok(!/United ?Source/i.test(await (await fetch(base + p)).text()), p);
  db.prepare("DELETE FROM content WHERE key IN ('site','pages','faq')").run();
});

test('older product codes, photo addresses, prices and Google titles saved earlier keep working; visitors see only the current ones', async () => {
  const old = 'US' + 'G-LBP-5', c = client(), get = (p, o) => fetch(base + p, { redirect: 'manual', ...o });
  let r = await c('/api/orders', { method: 'POST', body: { customer, items: [{ sku: old, qty: 2, color: 'Teak' }] } }); assert.equal(r.status, 201);
  assert.equal(JSON.parse(db.prepare('SELECT items FROM orders ORDER BY id DESC LIMIT 1').get().items)[0].sku, 'FS-LBP-5');
  db.prepare("INSERT INTO prices(sku,contractor,retail) VALUES(?,1,777)").run(old); assert.equal(priceRow('FS-LBP-5').retail, 777); // a price saved under the old code
  db.prepare("INSERT INTO prices(sku,contractor,retail) VALUES('FS-LBP-5',1,888)").run(); assert.equal(priceRow('FS-LBP-5').retail, 888); // a newer one wins
  db.prepare("DELETE FROM prices WHERE sku IN (?,'FS-LBP-5')").run(old);
  r = await get('/img/cat/us' + 'g-lbp-6.jpg'); assert.equal(r.status, 301); assert.equal(r.headers.get('location'), '/img/cat/liberty-privacy-composite-fence-6ft.jpg');
  assert.equal((await get(r.headers.get('location'))).status, 200);
  r = await get(`/quote.html?sku=${old}&qty=3&note=Fence%20length%3A%2018%20ft`); assert.equal(r.headers.get('location'), '/quote.html?sku=FS-LBP-5&qty=3&note=Fence%20length%3A%2018%20ft');
  const map = await (await get('/sitemap.xml')).text(), urls = [...map.matchAll(/<loc>https:\/\/www\.fencesets\.com([^<]*)<\/loc><lastmod>\d{4}-\d\d-\d\d<\/lastmod>/g)].map(m => m[1].replace(/&amp;/g, '&'));
  assert.equal(urls.length, (map.match(/<url>/g) || []).length); assert.ok(urls.length > 25);
  for (const u of [...urls, '/catalog.js', '/content.js', '/data.js', '/common.js', '/llms.txt', '/sitemap.xml', '/api/prices']) {
    const t = await (await get(u)).text(); assert.ok(!/usg/i.test(t), u);
    const title = t.match(/<title>([^<]+)/)?.[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'"), d = t.match(/<meta name="description" content="([^"]*)/)?.[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    if (title) { assert.ok(title.length <= 72, `${u}: title ${title.length}`); assert.ok(d.length <= 175, `${u}: description ${d.length}`); }
  }
  for (const m of map.matchAll(/<image:loc>https:\/\/www\.fencesets\.com([^<]+)/g)) assert.equal((await get(m[1], { method: 'HEAD' })).status, 200, m[1]);
});

test('statistics: the counter goes on public pages only; the key is never sent back; reports, index check and errors', async () => {
  const a = await login(), page = async p => (await fetch(base + p)).text();
  assert.equal((await client()('/api/admin/stats')).status, 401); assert.equal((await client()('/api/admin/stats/report')).status, 401);
  assert.ok(!(await page('/index.html')).includes('googletagmanager'));
  const put = body => a('/api/admin/stats', { method: 'PUT', body });
  assert.equal((await put({ ga_id: 'G-1"><script>' })).status, 400); assert.equal((await put({ ga_id: '', ga_property: 'abc' })).status, 400); assert.equal((await put({ key: '{"type":"other"}' })).status, 400);
  assert.equal((await a('/api/admin/stats/report')).data.ga.error, 'no-key');
  let r = await put({ ga_id: 'g-test12345', ga_property: '123456789', key: G.keyFile }); assert.equal(r.status, 200);
  assert.deepEqual(r.data, { ga_id: 'G-TEST12345', ga_property: '123456789', account: 'stats@fence-test.iam.gserviceaccount.com', client_id: '', connected: false, back: r.data.back }); assert.ok(r.data.back.endsWith('/api/admin/stats/google'));
  assert.ok(!JSON.stringify((await a('/api/admin/stats')).data).includes('PRIVATE')); assert.equal((await fetch(base + '/google-key.json')).status, 404);
  for (const p of ['/index.html', '/quote.html', '/product.html?style=liberty-privacy']) assert.ok((await page(p)).includes("gtag('config','G-TEST12345'"), p);
  // The scripts of one page share their names: a name declared twice stops the whole page (Order Now did nothing because of it).
  const files = {}, style = '?style=liberty-privacy';
  for (const f of readdirSync(new URL('../site/', import.meta.url)).filter(x => /^[a-z][\w-]*\.html$/.test(x) && !x.startsWith('google'))) {
    const parts = [], html = await page('/' + f + (f === 'product.html' ? style : ''));
    for (const [, attrs, inline] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/type="(application|module)/.test(attrs)) continue;
      const src = (attrs.match(/src="([^":]+)"/) || [])[1];
      parts.push(src ? files[src] ??= await page('/' + src) : inline);
    }
    assert.doesNotThrow(() => new Script(parts.join('\n;\n')), f);
  }
  for (const p of ['/admin.html', '/invoice.html', '/account.html']) assert.ok(!(await page(p)).includes('googletagmanager'), p);
  r = (await a('/api/admin/stats/report?days=7')).data; assert.deepEqual(r.ga.now, [412, 530, 1890, 350, 95.4]); assert.deepEqual(r.ga.events[0], ['quote_request', 9]); assert.deepEqual(r.ga.events[1], ['contractor_apply', 0]);
  assert.equal(r.ga.live, 3); assert.deepEqual(r.ga.devices, [['mobile', 371], ['desktop', 143], ['tablet', 16]]); assert.equal(r.ga.systems[0][0], 'iOS'); assert.equal(r.ga.browsers.length, 2); assert.equal(r.ga.sources[2][0], 'chatgpt.com'); assert.equal(r.ga.cities[0][0], 'Louisville'); assert.deepEqual(r.ga.pages, [['/', 700], ['/shop.html', 420]]); assert.deepEqual(r.ga.regions, [['Kentucky', 160], ['Arizona', 31], ['(not set)', 7]]);
  assert.deepEqual(r.ga.products, [['Liberty Privacy', 42], ['Heritage Privacy', 21]]); // the same fence in different colors is one line; unknown ones are left out
  assert.equal(r.ga.days.length, 7); assert.deepEqual(r.ga.days.map(d => d[1]), [0, 0, 0, 0, 14, 0, 5]); assert.equal(r.ga.days[6][0], new Date().toISOString().slice(0, 10));
  assert.deepEqual(r.search.queries.map(x => x[0]), ['composite fence kits <b>', 'fence near me']); assert.deepEqual(r.search.devices[0], ['MOBILE', 30, 1500, 17]);
  assert.deepEqual(r.search.now, [38, 2100, 18.4]); assert.deepEqual(r.search.pages[0].slice(0, 2), ['/shop.html', 20]); assert.equal(r.search.sitemap[0].errors, 0);
  // the calendar: any days, the same number of days before them to compare, nothing after today
  const now = new Date().toISOString().slice(0, 10), back = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), days = async (from, to) => a('/api/admin/stats/report?' + new URLSearchParams({ from, to }));
  r = (await days(back(4), back(2))).data; assert.deepEqual([r.from, r.to, r.days, r.today], [back(4), back(2), 3, now]); assert.deepEqual(r.was, { from: back(7), to: back(5) });
  assert.deepEqual(G.state.ranges, [[back(4), back(2)], [back(7), back(5)]]); assert.deepEqual(G.state.searched, [back(4), back(2)]); assert.deepEqual(r.ga.days.map(d => [d[0], d[1]]), [[back(4), 0], [back(3), 0], [back(2), 14]]);
  r = (await days(back(1), back(-9))).data; assert.deepEqual([r.to, r.days], [now, 2]);
  for (const [x, y] of [[back(2), back(4)], ['2026-02-31', '2026-03-02'], ['x', 'y'], [back(2), ''], [back(400), now], [back(-1), back(-2)]]) assert.equal((await days(x, y)).status, 400, x + ' ' + y);
  r = (await a('/api/admin/stats/index')).data; assert.ok(r.pages.length > 25); assert.deepEqual(r.pages[0].slice(0, 2), ['/', true]); assert.equal(r.pages.find(x => x[0].includes('product'))[1], false);
  G.state.deny = '/ga'; r = (await a('/api/admin/stats/report?days=90')).data; assert.equal(r.ga.error, 'no-access'); assert.equal(r.search.now[0], 38); G.state.deny = '';
  r = await put({ ga_id: '', ga_property: '', key: null }); assert.equal(r.data.account, ''); assert.ok(!(await page('/index.html')).includes('googletagmanager'));
});

test('statistics: the owner connects Google by signing in there; only the owner, only once per try, both permissions; nothing secret comes back', async () => {
  const a = await login(), put = body => a('/api/admin/stats', { method: 'PUT', body: { ga_id: '', ga_property: '123456789', ...body } }), start = () => a('/api/admin/stats/google', { method: 'POST', body: {} });
  const back = async q => (await a('/api/admin/stats/google?' + new URLSearchParams(q), { redirect: 'manual' })).headers.get('location');
  assert.equal((await client()('/api/admin/stats/google?code=CODE&state=x')).status, 401); assert.equal((await start()).status, 400);
  assert.equal((await put({ client_id: 'abc' })).status, 400); assert.equal((await put({ client_id: G.CLIENT.client_id })).status, 400);
  let r = await put(G.CLIENT); assert.equal(r.data.client_id, G.CLIENT.client_id); assert.equal(r.data.connected, false); assert.ok(!JSON.stringify(r.data).includes(G.CLIENT.client_secret));
  const go = async () => { const u = new URL((await start()).data.url); assert.equal(u.searchParams.get('access_type'), 'offline'); assert.ok(!/auth\/(analytics|webmasters)( |$)/.test(u.searchParams.get('scope'))); assert.equal(u.searchParams.get('redirect_uri'), r.data.back); return u.searchParams.get('state'); };
  assert.equal(await back({ code: 'CODE', state: 'other' }), '/admin.html?google=late#stats');
  assert.equal(await back({ error: 'access_denied', state: await go() }), '/admin.html?google=cancelled#stats');
  const all = G.state.scope; G.state.scope = all.split(' ')[0]; assert.equal(await back({ code: 'CODE', state: await go() }), '/admin.html?google=boxes#stats'); G.state.scope = all;
  assert.equal((await a('/api/admin/stats/report')).data.ga.error, 'no-key');
  const state = await go(); assert.equal(await back({ code: 'CODE', state }), '/admin.html?google=ok#stats'); assert.equal(G.state.form.redirect_uri, r.data.back);
  assert.equal(await back({ code: 'CODE', state }), '/admin.html?google=late#stats'); // the same way back does not work twice
  r = await a('/api/admin/stats'); assert.equal(r.data.connected, true); assert.ok(!/KEEP|client-word/.test(JSON.stringify(r.data)));
  r = (await a('/api/admin/stats/report')).data; assert.equal(r.ga.now[0], 412); assert.equal(r.search.now[0], 38); assert.equal(r.ga.days.length, 28);
  assert.equal((await put({ client_id: G.CLIENT.client_id, client_secret: '' })).data.connected, true); // saving the other fields keeps the connection
  G.state.revoked = true; assert.equal((await a('/api/admin/stats/report')).data.ga.error, 'ended'); G.state.revoked = false; // taken back at Google
  r = await put({ disconnect: true }); assert.equal(r.data.connected, false); assert.equal(r.data.client_id, G.CLIENT.client_id); assert.equal((await a('/api/admin/stats/report')).data.search.error, 'no-key');
  await put({ ga_property: '' });
});

test('search data: business address, questions of the home page, prices of the Louisville page', async () => {
  const graph = async p => JSON.parse((await (await fetch(base + p)).text()).match(/ld\+json">(.*?)<\/script>/s)[1])['@graph'], has = (g, t) => g.find(x => [x['@type']].flat().includes(t));
  const home = await graph('/index.html'), biz = has(home, 'LocalBusiness');
  assert.equal(biz.address.addressCountry, 'US'); assert.ok(biz.address.streetAddress && biz.image);
  const faq = has(home, 'FAQPage').mainEntity; assert.ok(faq.length); for (const q of faq) assert.ok(q.name && q.acceptedAnswer.text && !/[<>]/.test(q.acceptedAnswer.text));
  assert.ok(!has(await graph('/fence-delivery-by-state.html'), 'FAQPage')); assert.ok(has(await graph('/fence-faq.html'), 'FAQPage').mainEntity.length > 5);
  for (const { item } of has(await graph('/fence-louisville-ky.html'), 'ItemList').itemListElement) { assert.ok(item.image && Number(item.offers.lowPrice) > 0); assert.equal(item.offers.priceCurrency, 'USD'); }
});

test('pages of single states: own text, prices, questions, links from the page with all states', async () => {
  const { STATE_PAGES } = await import('../server/seo.mjs'), get = async p => (await fetch(base + p)).text(), all = await get('/fence-delivery-by-state.html'), map = await get('/sitemap.xml'), ai = await get('/llms.txt');
  assert.equal(STATE_PAGES.length, 10); const seen = { title: new Set(), description: new Set() };
  for (const { page, name } of STATE_PAGES) {
    const r = await fetch(`${base}/${page}`), h = await r.text(); assert.equal(r.status, 200, page);
    for (const x of [all, map, ai]) assert.ok(x.includes(page), page);
    assert.ok(h.includes(`Composite Fence Kits in ${name}</h1>`)); assert.equal(h.match(/id="sStyles">(.*?)<\/div>/s)[1].split('class="card"').length, 5, page); assert.match(h, /id="sExample">\d+ feet/);
    seen.title.add(h.match(/<title>(.*?)</)[1]); seen.description.add(h.match(/name="description" content="(.*?)"/)[1]);
    const g = JSON.parse(h.match(/ld\+json">(.*?)<\/script>/s)[1])['@graph'], of = t => g.find(x => x['@type'] === t);
    assert.equal(of('FAQPage').mainEntity.length, 3); assert.equal(of('BreadcrumbList').itemListElement.length, 3); assert.equal(of('ItemList').itemListElement.length, 4, page);
    for (const [, l] of h.matchAll(/href="(fence-kits-[a-z-]+\.html)"/g)) assert.ok(STATE_PAGES.some(s => s.page === l), l);
    const keys = [...h.matchAll(/data-t="([\w.-]+)"/g)].map(m => m[1]); assert.equal(new Set(keys).size, keys.length); assert.ok(keys.every(k => k.startsWith(page.slice(0, -5) + '.')));
  }
  assert.equal(seen.title.size, 10); assert.equal(seen.description.size, 10);
});

test('prices are in the page itself, and search engines may open them: no page hides its prices behind a closed address', async () => {
  const get = async p => (await fetch(base + p)).text(), retail = (await client()('/api/prices')).data.retail;
  assert.match(await get('/robots.txt'), /Disallow: \/api\/\nAllow: \/api\/prices\n/);
  for (const p of ['/', '/shop.html', '/composite-fence-cost.html', '/product.html?style=liberty-privacy', '/fence-kits-ohio.html']) {
    const h = await get(p), inside = JSON.parse(h.match(/<script>window\.FS_RETAIL=(.*?)<\/script>/)[1]); assert.deepEqual(inside, retail, p);
    assert.ok(h.indexOf('FS_RETAIL') < h.indexOf('src="common.js"'), p);
  }
  // the page's own script starts with these prices and keeps them when the address of the prices does not answer
  const { createContext, runInContext } = await import('node:vm'), code = readFileSync(new URL('../site/common.js', import.meta.url), 'utf8').match(/const Prices = \{[\s\S]*?\n\};/)[0];
  const c = createContext({ window: { FS_RETAIL: { A: 5 } }, api: async () => { throw new Error('closed'); }, usd: String }); runInContext(code + ';globalThis.P=Prices', c);
  assert.equal(c.P.of('A').value, 5); await c.P.load(); assert.equal(c.P.of('A').value, 5);
});

test('one address for every page: home page, unknown fence, icons; scripts are sent with a length and answer 304', async () => {
  const get = (p, o) => fetch(base + p, { redirect: 'manual', ...o });
  let r = await get('/index.html?x=1'); assert.equal(r.status, 301); assert.equal(r.headers.get('location'), '/?x=1');
  for (const p of ['/product.html', '/product.html?style=nothing']) { r = await get(p); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/shop.html'); }
  for (const p of ['/', '/shop.html', '/fence-kits-ohio.html']) assert.ok(!(await (await get(p)).text()).includes('href="index.html"'), p);
  for (const p of ['/favicon.ico', '/apple-touch-icon.png']) { r = await get(p); assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/png'); }
  for (const p of ['/catalog.js', '/content.js']) { r = await get(p); assert.ok(Number(r.headers.get('content-length')) > 1000, p); assert.equal((await get(p, { headers: { 'If-None-Match': r.headers.get('etag') } })).status, 304); }
});

test('search data: contacts, returns, gates, guides, installation video, own photo and day of every page', async () => {
  const get = async p => (await fetch(base + p)).text(), graph = h => JSON.parse(h.match(/ld\+json">(.*?)<\/script>/s)[1])['@graph'], has = (g, t) => g.find(x => [x['@type']].flat().includes(t));
  const map = await get('/sitemap.xml'), urls = [...map.matchAll(/<loc>https:\/\/www\.fencesets\.com([^<]*)<\/loc><lastmod>([^<]+)/g)].map(m => [m[1].replace(/&amp;/g, '&'), m[2]]);
  for (const [u, day] of urls) { const h = await get(u), page = has(graph(h), 'WebPage'); assert.ok(!h.includes('@day'), u); assert.equal(page.dateModified, day, u); assert.match(h, /property="og:image:alt" content="[^"]+/); }
  assert.equal(has(graph(await get('/product.html?style=liberty-privacy&h=4')), 'WebPage').dateModified, urls.find(x => x[0].endsWith('liberty-privacy'))[1]);
  const biz = has(graph(await get('/')), 'LocalBusiness'); assert.ok(biz.geo.latitude && biz.contactPoint.email); assert.match(biz.priceRange, /^\$\d+\.\d\d - \$\d+/); assert.match(biz.hasMerchantReturnPolicy.merchantReturnLink, /support\.html/);
  const gates = has(graph(await get('/gates.html')), 'ItemList').itemListElement; assert.ok(gates.length >= 3); for (const { item } of gates) assert.ok(Number(item.offers.lowPrice) > 0 && item.image);
  assert.equal(has(graph(await get('/')), 'ItemList').itemListElement.length, cat.styles.length);
  const guide = has(graph(await get('/guide.html')), 'Article'); assert.ok(guide.headline && guide.datePublished <= guide.dateModified); for (const d of [guide.datePublished, guide.dateModified]) assert.match(d, /^\d{4}-\d\d-\d\dT00:00:00-05:00$/);
  const foot = (await get('/composite-fence-cost.html')).match(/costs (\$[\d.]+ to \$[\d.]+) per linear foot/)[1]; assert.ok((await get('/llms.txt')).includes(`6 ft tall: ${foot}, materials only`), 'the summary for AI has the same price as the page');
  for (const p of ['/support.html', '/diy.html']) assert.equal(has(graph(await get(p)), 'VideoObject').duration, 'PT60S', p);
  assert.notEqual((await get('/fence-kits-ohio.html')).match(/og:image" content="([^"]+)/)[1], (await get('/')).match(/og:image" content="([^"]+)/)[1]);
});

test('IndexNow: all pages the first time, then only the changed ones; a refusal is tried again', async () => {
  const { tellSearch } = await import('../server/server.mjs'), http = await import('node:http'), got = []; let code = 500;
  const s = http.createServer((q, r) => { let b = ''; q.on('data', d => b += d).on('end', () => { got.push(JSON.parse(b)); r.writeHead(code); r.end(); }); }); await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${s.address().port}/`; await assert.rejects(tellSearch(url)); code = 200;
  assert.ok(await tellSearch(url) > 25); assert.equal(got[1].host, 'www.fencesets.com'); assert.ok(got[1].urlList.includes('https://www.fencesets.com/')); assert.equal((await fetch(`${base}/${got[1].key}.txt`)).status, 200);
  assert.equal(await tellSearch(url), 0); assert.equal(got.length, 2);
  db.prepare("UPDATE page_dates SET hash='old', day='2026-01-01' WHERE url='gates.html'").run(); assert.equal(await tellSearch(url), 0, 'the same text again is not a change');
  db.prepare("UPDATE crm_settings SET value=json_set(value,'$.\"gates.html\"','old') WHERE key='indexnow'").run(); assert.equal(await tellSearch(url), 1); assert.deepEqual(got[2].urlList, ['https://www.fencesets.com/gates.html']); s.close();
});

test('the menu of the admin panel belongs only to admin.js: a section must not take over its buttons', () => {
  // Statistics once used data-go for its arrows, and after opening it the menu did nothing.
  for (const f of ['admin-stats.js', 'admin-crm.js']) {
    const js = readFileSync(new URL('../site/' + f, import.meta.url), 'utf8');
    assert.doesNotMatch(js, /data-go=/, f); assert.doesNotMatch(js, /\[data-go\]'\)\.forEach\(b => b\.onclick/, f);
  }
});

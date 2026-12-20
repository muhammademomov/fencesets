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
  assert.equal(r.status, 200); assert.equal(r.data.contractor, undefined); assert.deepEqual(r.data.retail, cat.retail || {}); // retail = what the price list approves (may be empty)
});

test('public site files contain no contractor prices', () => {
  const js = readFileSync(new URL('../site/catalog.js', import.meta.url), 'utf8');
  for (const v of cat.styles.flatMap(s => s.variants)) assert.ok(!js.includes(String(v.price)), `catalog.js leaks ${v.sku} price`);
});

test('DIY order request: saved as New Request, priced at retail (or unpriced), validated', async () => {
  const c = client();
  let r = await c('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'USG-LBP-6', qty: 10, color: 'Teak' }] } });
  assert.equal(r.status, 201); assert.match(r.data.ref, /^FS-\d{6}-[0-9A-F]{6}$/); assert.equal(r.data.status, 'New Request');
  const rp = cat.retail?.['USG-LBP-6']; assert.equal(r.data.subtotal, rp != null ? Math.round(rp * 10 * 100) / 100 : null);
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
  assert.deepEqual(statuses, ['New Request', 'Callback', 'Awaiting Payment', 'Delivery', 'Delivered', 'Cancelled']);
  let r = await a(`/api/admin/orders/${orders[0].id}`, { method: 'PATCH', body: { status: 'Callback', note: 'checking stock' } }); assert.equal(r.status, 200);
  r = await a(`/api/admin/orders/${orders[0].id}`, { method: 'PATCH', body: { status: 'Shipped-ish' } }); assert.equal(r.status, 400);
  r = await a('/api/admin/prices', { method: 'PUT', body: { sku: 'USG-LBP-6', contractor: P('USG-LBP-6'), retail: 300 } }); assert.equal(r.status, 200);
  r = await client()('/api/prices'); assert.deepEqual(r.data.retail, { ...(cat.retail || {}), 'USG-LBP-6': 300 });
  r = await client()('/api/orders', { method: 'POST', body: { customer, items: [{ sku: 'USG-LBP-6', qty: 2, color: 'White' }] } });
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
  let r = await post('/invoice', { lines: [{ name: 'Fence <b>', qty: 3, price: 100.1 }], delivery: 50, discount: 0.3, tax: 10, deposit: 180 });
  assert.equal(r.status, 200); assert.equal(r.data.total, 360); assert.equal((await get(id)).status, 'Awaiting Payment');
  const t1 = r.data.token; let v = await c('/api/invoice/' + t1); assert.equal(v.status, 200); assert.equal(v.data.balance, 360); assert.equal(v.data.pay, 'Pay by check'); assert.ok(!JSON.stringify(v.data).includes('admin@'));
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
  assert.match(await get('/product.html?style=liberty-privacy&h=4'), /USG-LBP-4/);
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

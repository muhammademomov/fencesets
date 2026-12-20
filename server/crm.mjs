// CRM: request statuses, payment marks, contacts with customers, invoices and email. Used by server.mjs.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';

export const STATUSES = ['New Request', 'Callback', 'Awaiting Payment', 'Delivery', 'Delivered', 'Cancelled'];
export const PAYMENTS = ['unpaid', 'deposit', 'paid'];
const VIA = { call: 'Call', sms: 'SMS', email: 'Email' };
const bad = (message, code = 400) => { throw Object.assign(new Error(message), { code }); };
const now = () => new Date().toISOString();
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = e => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(e);
const cents = n => Math.round(n * 100) / 100;

export function createCrm(db, logActivity) {
  db.exec(`CREATE TABLE IF NOT EXISTS crm_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), number TEXT UNIQUE NOT NULL, token TEXT UNIQUE NOT NULL,
  data TEXT NOT NULL, total REAL NOT NULL, created_at TEXT NOT NULL, by TEXT, replaced INTEGER NOT NULL DEFAULT 0);`);
  const has = new Set(db.prepare('PRAGMA table_info(orders)').all().map(c => c.name));
  const file = db.prepare('PRAGMA database_list').all().find(x => x.name === 'main')?.file;
  if (!has.has('payment') && file && db.prepare('SELECT COUNT(*) n FROM orders').get().n) { // once, before the statuses change: a full copy next to the database
    const copy = file + '.before-crm';
    try { if (!existsSync(copy)) db.prepare('VACUUM INTO ?').run(copy); console.log('Database copy saved before the CRM update.'); } catch (e) { console.error('Database copy failed:', e.message); }
  }
  if (!has.has('payment')) db.exec("ALTER TABLE orders ADD COLUMN payment TEXT NOT NULL DEFAULT 'unpaid'");
  if (!has.has('paid_amount')) db.exec('ALTER TABLE orders ADD COLUMN paid_amount REAL');
  if (!has.has('contact_at')) db.exec('ALTER TABLE orders ADD COLUMN contact_at TEXT');
  // Requests saved with the nine older statuses move to the new ones; the history of each request stays as it was.
  db.exec(`UPDATE orders SET payment='paid' WHERE payment='unpaid' AND status IN ('Paid','Processing','Shipped','Completed') AND id IN (SELECT order_id FROM order_events WHERE status='Paid')`);
  for (const [old, next] of [['Pending Manual Review', 'Callback'], ['Confirmed', 'Callback'], ['Paid', 'Delivery'], ['Processing', 'Delivery'], ['Shipped', 'Delivery'], ['Completed', 'Delivered']])
    db.prepare('UPDATE orders SET status=? WHERE status=?').run(next, old);

  const setting = k => db.prepare('SELECT value FROM crm_settings WHERE key=?').get(k)?.value || '';
  const order = id => db.prepare('SELECT * FROM orders WHERE id=?').get(id) || bad('Order not found.', 404);
  const event = (id, status, note, by) => db.prepare('INSERT INTO order_events(order_id,status,note,by,at) VALUES(?,?,?,?,?)').run(id, status || null, note || null, by, now());

  // ---------- email (Resend) ----------
  // Requests go to the address from the admin panel, else NOTIFY_EMAIL, else the owner's sign-in email.
  const notifyTo = () => setting('notify_email') || process.env.NOTIFY_EMAIL || process.env.ADMIN_EMAIL || '';
  const from = () => process.env.NOTIFY_FROM || 'FenceSets <onboarding@resend.dev>';
  const mailOn = () => !!process.env.RESEND_API_KEY;
  const customerMailOn = () => mailOn() && !/@resend\.dev>?$/.test(from()); // Resend sends to other people only from an own, confirmed domain
  async function mail({ to, subject, text, replyTo }) {
    if (!mailOn()) bad('Email is not connected yet.', 409);
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: from(), to: [to], subject: subject.replace(/[\r\n]+/g, ' '), text, ...(replyTo ? { reply_to: replyTo } : {}) }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); bad(`The email was not sent: ${str(d.message, 300) || 'error ' + r.status}`, 502); }
  }

  // ---------- invoices ----------
  const num = (v, name, min, max) => { const n = v === '' || v == null ? 0 : Number(v); if (!Number.isFinite(n) || n < min || n > max) bad(`Please check the number: ${name}.`); return n; };
  function makeInvoice(o, b, by) {
    if (!Array.isArray(b.lines) || !b.lines.length || b.lines.length > 60) bad('Add at least one line to the invoice.');
    const lines = b.lines.map(l => {
      const name = str(l?.name, 200); if (!name) bad('Every invoice line needs a name.');
      const qty = num(l.qty, 'quantity', 0.01, 99999), price = cents(num(l.price, 'price', 0, 1e6));
      return { name, qty, price, total: cents(qty * price) };
    });
    const subtotal = cents(lines.reduce((a, l) => a + l.total, 0));
    const delivery = cents(num(b.delivery, 'delivery', 0, 1e6)), discount = cents(num(b.discount, 'discount', 0, subtotal)), tax = cents(num(b.tax, 'tax', 0, 1e6));
    const total = cents(subtotal + delivery - discount + tax); if (!(total > 0)) bad('The invoice total must be more than zero.');
    const deposit = cents(num(b.deposit, 'prepayment', 0, total)), due = str(b.due, 10);
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) bad('Please check the due date.');
    const c = JSON.parse(o.customer), n = db.prepare('SELECT COUNT(*) n FROM invoices WHERE order_id=?').get(o.id).n + 1;
    const number = 'INV-' + o.ref.replace(/^FS-/, '') + (n > 1 ? '-' + n : ''), token = randomBytes(20).toString('hex');
    const data = { to: { name: c.name, company: c.company || '', phone: c.phone, email: c.email, address: str(b.address, 300) }, lines, subtotal, delivery, discount, tax, total, deposit, due, note: str(b.note, 1000), pay: setting('pay_info') };
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE invoices SET replaced=1 WHERE order_id=?').run(o.id);
      db.prepare('INSERT INTO invoices(order_id,number,token,data,total,created_at,by) VALUES(?,?,?,?,?,?,?)').run(o.id, number, token, JSON.stringify(data), total, now(), by);
      const status = ['New Request', 'Callback'].includes(o.status) ? 'Awaiting Payment' : null;
      db.prepare('UPDATE orders SET status=?, updated_at=? WHERE id=?').run(status || o.status, now(), o.id);
      event(o.id, status, `Invoice ${number}: $${total.toFixed(2)}${deposit && deposit < total ? `, prepayment $${deposit.toFixed(2)}` : ''}`, by);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    logActivity(by, 'order.invoice', `${o.ref} ${number}`);
    return { number, token, total, deposit };
  }
  const lastInvoice = id => { const r = db.prepare('SELECT number,token,data,total,created_at FROM invoices WHERE order_id=? AND replaced=0').get(id); return r ? { ...r, data: JSON.parse(r.data) } : null; };
  const paidOf = (o, total) => o.payment === 'paid' ? total : o.payment === 'deposit' ? Math.min(o.paid_amount || 0, total) : 0;

  // What the customer sees by the secret link: no internal notes, no statuses of the team.
  function publicInvoice(token) {
    const r = db.prepare('SELECT i.*, o.payment, o.paid_amount, o.status FROM invoices i JOIN orders o ON o.id=i.order_id WHERE i.token=?').get(token);
    if (!r) bad('This invoice was not found. Please check the link or contact us.', 404);
    if (r.replaced) return { replaced: true, number: r.number };
    const d = JSON.parse(r.data), paid = paidOf(r, d.total);
    return { number: r.number, date: r.created_at, ...d, pay: d.pay || setting('pay_info'), paid, balance: cents(d.total - paid), cancelled: r.status === 'Cancelled' };
  }

  function listOrders() {
    return db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 2000').all().map(o => ({ ...o, customer: JSON.parse(o.customer), items: JSON.parse(o.items), invoice: lastInvoice(o.id),
      events: db.prepare('SELECT status,note,by,at FROM order_events WHERE order_id=? ORDER BY id').all(o.id) }));
  }

  function update(o, b, by) {
    const status = str(b.status, 40), note = str(b.note, 2000), payment = str(b.payment, 20);
    if (status && !STATUSES.includes(status)) bad('Unknown status.');
    if (payment && !PAYMENTS.includes(payment)) bad('Unknown payment mark.');
    const amount = payment === 'deposit' ? cents(num(b.paid_amount, 'amount received', 0.01, 1e7)) : null;
    if (status && status !== o.status) { db.prepare('UPDATE orders SET status=?, updated_at=? WHERE id=?').run(status, now(), o.id); event(o.id, status, note, by); }
    else if (note) event(o.id, null, note, by);
    if (payment) {
      db.prepare('UPDATE orders SET payment=?, paid_amount=?, updated_at=? WHERE id=?').run(payment, amount, now(), o.id);
      event(o.id, null, payment === 'paid' ? 'Payment: paid in full' : payment === 'deposit' ? `Payment: prepayment received $${amount.toFixed(2)}` : 'Payment: not paid', by);
    }
    if (status || note || payment) logActivity(by, 'order.update', `${o.ref}${status ? ' → ' + status : ''}${payment ? ' · ' + payment : ''}`);
  }
  // We wrote to or called the customer: the waiting time starts again, and a new request goes to "Callback".
  function contacted(o, via, text, by, how) {
    const status = o.status === 'New Request' ? 'Callback' : null;
    db.prepare('UPDATE orders SET contact_at=?, status=?, updated_at=? WHERE id=?').run(now(), status || o.status, now(), o.id);
    event(o.id, status, `${VIA[via]}${how ? ` (${how})` : ''}${text ? ': ' + text : ''}`, by);
    logActivity(by, 'order.contact', `${o.ref} ${VIA[via]}`);
  }
  const settings = () => ({ notify_email: setting('notify_email'), notify_to: notifyTo(), pay_info: setting('pay_info'), mail: mailOn(), customerMail: customerMailOn() });

  // ---------- /api/admin/… ---------- returns undefined when the address is not ours
  async function admin({ p, m, body, user, owner, replyTo }) {
    if (p === '/api/admin/orders' && m === 'GET') return { statuses: STATUSES, customerMail: customerMailOn(), payInfo: !!setting('pay_info'), orders: listOrders() };
    if (p === '/api/admin/crm' && m === 'GET') return settings();
    if (p === '/api/admin/crm' && m === 'PUT') {
      if (!owner) bad('Only the owner can change this.', 403);
      const b = await body(), email = str(b.notify_email, 160), pay = str(b.pay_info, 2000);
      if (email && !isEmail(email)) bad('Please enter a valid email.');
      const save = db.prepare('INSERT OR REPLACE INTO crm_settings(key,value) VALUES(?,?)'); save.run('notify_email', email); save.run('pay_info', pay);
      logActivity(user.email, 'crm.settings', ''); return settings();
    }
    if (p === '/api/admin/crm/test' && m === 'POST') {
      if (!owner) bad('Only the owner can change this.', 403);
      await body(); const to = notifyTo(); if (!to) bad('Enter the email for notifications first.');
      await mail({ to, subject: 'FenceSets: test email', text: 'Email notifications work. New requests from the website will come to this address.' });
      return { ok: true, to };
    }
    const mm = p.match(/^\/api\/admin\/orders\/(\d+)(?:\/(contact|email|invoice))?$/); if (!mm) return undefined;
    const want = mm[2] ? 'POST' : 'PATCH'; if (m !== want) return undefined;
    const b = await body(), o = order(Number(mm[1]));
    if (!mm[2]) { update(o, b, user.email); return { ok: true }; }
    if (mm[2] === 'invoice') return makeInvoice(o, b, user.email);
    const text = str(b.text, 4000);
    if (mm[2] === 'contact') { if (!Object.hasOwn(VIA, str(b.via, 10))) bad('Unknown contact type.'); contacted(o, b.via, text, user.email, 'opened'); return { ok: true }; }
    if (!customerMailOn()) bad('Email to customers is not connected yet.', 409);
    const subject = str(b.subject, 200), to = JSON.parse(o.customer).email;
    if (!subject || !text) bad('Please write a subject and a message.'); if (!isEmail(to)) bad('The customer email looks wrong.');
    await mail({ to, subject, text, replyTo }); contacted(o, 'email', `${subject}\n${text}`, user.email, 'sent'); return { ok: true };
  }
  return { admin, publicInvoice, mail, mailOn, notifyTo };
}

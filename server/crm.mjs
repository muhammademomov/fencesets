// CRM: request statuses, payment marks, contacts with customers, invoices and email. Used by server.mjs.
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { TEXTS, checkText, fill } from './texts.mjs';

export const STATUSES = ['New Request', 'Callback', 'Awaiting Payment', 'Delivery', 'Delivered', 'Cancelled'];
export const PAYMENTS = ['unpaid', 'deposit', 'paid'];
const VIA = { call: 'Call', sms: 'SMS', email: 'Email' };
const bad = (message, code = 400) => { throw Object.assign(new Error(message), { code }); };
const now = () => new Date().toISOString();
const str = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isEmail = e => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(e);
const cents = n => Math.round(n * 100) / 100;

const usd = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GMAIL_URL = /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/;

// One letter, as plain text and as a simple page with a button.
export function letter({ title, text = [], rows = [], button, after = [], site }) {
  const foot = [site.phone, site.email].filter(Boolean).join(' · ');
  const plain = [title, ...text, rows.map(([k, v]) => `${k}: ${v}`).join('\n'), button && `${button[0]}: ${button[1]}`, ...after, `FenceSets\n${foot}`].filter(Boolean).join('\n\n');
  const p = x => `<p style="margin:0 0 14px;font-size:16px;line-height:1.5">${esc(x).replace(/\n/g, '<br>')}</p>`;
  const html = `<div style="background:#f6f7f5;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#1c2220"><div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e2e7e4;border-radius:14px;padding:28px">
<p style="margin:0 0 18px;font-size:20px;font-weight:bold;color:#1f6b4f">FenceSets</p><h1 style="margin:0 0 14px;font-size:23px;line-height:1.3">${esc(title)}</h1>${text.map(p).join('')}
${rows.length ? `<table style="width:100%;border-collapse:collapse;margin:4px 0 18px;font-size:15px">${rows.map(([k, v, big]) => `<tr><td style="padding:9px 0;border-bottom:1px solid #e2e7e4;color:#5d6964">${esc(k)}</td><td style="padding:9px 0;border-bottom:1px solid #e2e7e4;text-align:right${big ? ';font-weight:bold;font-size:18px' : ''}">${esc(v)}</td></tr>`).join('')}</table>` : ''}
${button ? `<p style="margin:0 0 20px"><a href="${esc(button[1])}" style="display:inline-block;background:#1f6b4f;color:#fff;text-decoration:none;font-weight:bold;font-size:17px;padding:14px 28px;border-radius:10px">${esc(button[0])}</a></p>` : ''}${after.map(p).join('')}
<p style="margin:20px 0 0;font-size:13px;color:#5d6964">FenceSets<br>${esc(foot)}</p></div></div>`;
  return { text: plain, html };
}

export function createCrm(db, logActivity, { base = 'http://localhost/', site = () => ({}) } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS crm_settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), number TEXT UNIQUE NOT NULL, token TEXT UNIQUE NOT NULL,
  data TEXT NOT NULL, total REAL NOT NULL, created_at TEXT NOT NULL, by TEXT, replaced INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS pay_sessions(id TEXT PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), number TEXT NOT NULL, created_at TEXT NOT NULL, checked_at TEXT, state TEXT NOT NULL DEFAULT 'open', amount REAL);`);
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

  // ---------- email: the owner's Gmail (a small Google Apps Script), or Resend ----------
  // Requests go to the address from the admin panel, else NOTIFY_EMAIL, else the owner's sign-in email.
  const put = (k, v) => db.prepare('INSERT OR REPLACE INTO crm_settings(key,value) VALUES(?,?)').run(k, v);
  if (!setting('gmail_secret')) put('gmail_secret', randomBytes(24).toString('hex'));
  const notifyTo = () => setting('notify_email') || process.env.NOTIFY_EMAIL || process.env.ADMIN_EMAIL || '';
  const from = () => process.env.NOTIFY_FROM || 'FenceSets <onboarding@resend.dev>';
  const gmailOn = () => !!setting('gmail_url');
  const mailOn = () => gmailOn() || !!process.env.RESEND_API_KEY;
  const customerMailOn = () => gmailOn() || (mailOn() && !/@resend\.dev>?$/.test(from())); // Resend sends to other people only from an own, confirmed domain
  const gmailScript = () => `// FenceSets: sends emails from this Gmail account. Keep this code private.
const KEY = '${setting('gmail_secret')}';
function doPost(e) {
  const answer = x => ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.key !== KEY) return answer({ error: 'wrong key' });
    const options = { name: 'FenceSets' };
    if (d.html) options.htmlBody = d.html;
    if (d.replyTo) options.replyTo = d.replyTo;
    MailApp.sendEmail(d.to, d.subject, d.text, options);
    return answer({ ok: true });
  } catch (err) { return answer({ error: String(err.message || err) }); }
}
`;
  // Google answered with a page instead of our script: say what exactly is wrong there.
  function gmailPage(r, body) {
    const page = body.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    console.error('Gmail script:', r.status, page.slice(0, 300));
    if (/doPost/.test(page)) bad('The deployed script is empty or old. Save the code in Google and make a new deployment.', 502);
    if (/^https:\/\/accounts\.google\.com\//.test(r.url) || r.status === 401 || r.status === 403) bad('Google does not let the website in. In the deployment set "Who has access: Anyone".', 502);
    if (r.status === 404) bad('Google does not find this script. Copy the Web app URL from the deployment again.', 502);
    bad(`The email was not sent: Google ${r.status}. ${page.slice(0, 200)}`, 502);
  }
  async function mail({ to, subject, text, html, replyTo }) {
    if (!mailOn()) bad('Email is not connected yet.', 409);
    subject = subject.replace(/[\r\n]+/g, ' ');
    if (gmailOn()) {
      let r, body, d;
      try { r = await fetch(setting('gmail_url'), { method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: setting('gmail_secret'), to, subject, text, html, replyTo }) }); body = await r.text(); }
      catch (e) { console.error('Gmail script:', e.name, e.cause?.code || ''); bad('Google did not answer in 30 seconds. Please try again.', 502); }
      try { d = JSON.parse(body); } catch { gmailPage(r, body); }
      if (d?.error === 'wrong key') bad('The code in the Google script is not the code from this page. Copy the code again, save it there and make a new deployment.', 502);
      if (!d?.ok) bad(`The email was not sent: ${str(d?.error, 300) || 'Gmail error'}`, 502);
      return;
    }
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: from(), to: [to], subject, text, ...(html ? { html } : {}), ...(replyTo ? { reply_to: replyTo } : {}) }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); bad(`The email was not sent: ${str(d.message, 300) || 'error ' + r.status}`, 502); }
  }

  // ---------- letters to the customer ----------
  const invLink = i => `${base}invoice.html#${i.token}`;
  const feet = c => c.length_ft ? [['Fence length', `${c.length_ft} ft`]] : [];
  // The name comes from a public form: only letters, so nobody can put a link or an ad into our letter.
  const nameOf = c => String(c.first_name || c.name || '').replace(/[^\p{L}\p{M}' -]/gu, '').trim().slice(0, 40) || 'there';
  // Texts: the owner's version from the admin panel, or the standard one from texts.mjs.
  const ownTexts = () => { try { return JSON.parse(setting('texts') || '{}'); } catch { return {}; } };
  const textOf = id => ({ ...TEXTS[id].fields, ...(ownTexts()[id] || {}) });
  const words = ({ o, c, inv, m }) => ({ name: nameOf(c), request: o.ref, phone: site().phone || '', invoice: inv?.number || '', link: inv ? invLink(inv) : '', total: inv ? usd(m.total) : o.subtotal == null || (c.mode === 'contractor' && o.type !== 'contractor') ? 'to be quoted' : usd(o.subtotal),
    paid: usd(m.paid || 0), due: usd(m.due || 0), balance: usd(m.part ? cents(m.total - m.deposit) : m.balance || 0) });
  const paras = x => x.split(/\n{2,}/).map(y => y.trim()).filter(Boolean);
  const ROWS = { // the table in each letter
    confirm: ({ o, c, items, ask = c.mode === 'contractor' && o.type !== 'contractor' }) => [['Request', o.ref], ...items.map(i => [`${i.qty} × ${i.name}${i.color ? ', ' + i.color : ''}`, ask || i.lineTotal == null ? 'to be quoted' : usd(i.lineTotal)]), ...feet(c), ['Estimated total', !ask && items.length && o.subtotal != null ? usd(o.subtotal) : 'We will tell you when we call', true]],
    invoice_part: ({ c, inv, m }) => [['Invoice', inv.number], ...feet(c), ['Order total', usd(m.total)], ...(m.paid ? [['Paid', usd(m.paid)]] : []), ['Prepayment due now', usd(m.due), true], ['Balance after delivery', usd(cents(m.total - m.deposit))]],
    invoice_full: ({ c, inv, m }) => [['Invoice', inv.number], ...feet(c), ['Order total', usd(m.total)], ...(m.paid ? [['Paid', usd(m.paid)]] : []), ['Amount due', usd(m.due), true]],
    deposit: ({ o, inv, m }) => [['Request', o.ref], ['Received', usd(m.paid)], ...(inv ? [['Order total', usd(m.total)], ['Balance after delivery', usd(m.balance)]] : [])],
    balance: ({ inv, m }) => [['Invoice', inv.number], ['Order total', usd(m.total)], ['Paid', usd(m.paid)], ['Amount due', usd(m.due), true]],
  };
  function compose(id, x, f = textOf(id)) { // one letter: { subject, text, html }
    const w = words(x), button = f.button && x.inv ? [payOn() && f.button === TEXTS[id].fields.button ? 'View and pay' : fill(f.button, w), invLink(x.inv)] : null;
    const split = y => paras(fill(y || '', w));
    return { subject: fill(f.subject, w), ...letter({ title: fill(f.title, w), text: split(f.text), rows: ROWS[id]?.(x) || [], button, after: split(f.after), site: site() }) };
  }
  const letterId = (kind, o, m) => kind === 'invoice' ? (m.part ? 'invoice_part' : 'invoice_full') : kind === 'paid' && o.status !== 'Delivered' ? 'paid_early' : kind;
  function example(id, f) { // what the text looks like for an invented customer
    const total = 4000, deposit = 800, paid = { paid: total, deposit, balance: deposit, paid_early: total }[id] || 0, part = id === 'invoice_part', inv = { number: 'INV-1024', token: '0'.repeat(40) };
    const x = { o: { ref: 'FS-1024', subtotal: total, status: 'Delivered' }, c: { first_name: 'Emma', length_ft: 100 }, items: [{ qty: 17, name: "Heritage Privacy Fence Kit (6' H × 6' W)", color: 'Coffee', lineTotal: total }], m: { total, deposit, paid, part, balance: total - paid, due: part ? deposit : total - paid } };
    if (id === 'balance') x.m = { ...x.m, paid: deposit, balance: total - deposit, due: total - deposit };
    if (TEXTS[id].group !== 'email' || f.button || id === 'deposit') x.inv = inv;
    if (TEXTS[id].group === 'email') { const l = compose(id, x, f); return { subject: l.subject, html: l.html }; }
    const w = { ...words(x), due: usd(deposit) }; return { texts: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, fill(v, w)])) };
  }
  const listTexts = () => ({ texts: Object.entries(TEXTS).map(([id, t]) => ({ id, group: t.group, vars: t.vars, standard: t.fields, fields: textOf(id) })) });
  async function tell(id, kind, by) { // sends one of the letters above and writes it in the history
    const o = order(id), c = JSON.parse(o.customer), inv = lastInvoice(id);
    if (!customerMailOn()) bad('Email to customers is not connected yet.', 409);
    if (!isEmail(c.email)) bad('The customer email looks wrong.');
    if (['invoice', 'balance'].includes(kind) && !inv) bad('Make an invoice first.');
    const m = inv ? moneyOf(o, inv.data) : { paid: o.paid_amount || 0 }, l = compose(letterId(kind, o, m), { o, c, items: JSON.parse(o.items), inv, m });
    await mail({ to: c.email, ...l, replyTo: site().email });
    event(id, null, `Email sent: ${l.subject}`, by);
  }
  const tryTell = async (id, kind, by) => { // the payment or status is saved even when the letter fails
    try { await tell(id, kind, by); return { mailed: true }; }
    catch (e) { if (!e.code) console.error(e); event(id, null, `Email not sent (${kind}): ${e.message}`, by); return { mailed: false, mailError: e.message }; }
  };
  // The automatic answer to a new request. Limited, so the public form cannot be used to flood somebody or use up the daily Gmail limit.
  const confirms = [];
  async function confirm(id) {
    if (!customerMailOn()) return;
    const to = JSON.parse(order(id).customer).email.toLowerCase(), t = Date.now();
    while (confirms.length && t - confirms[0][0] > 864e5) confirms.shift();
    if (confirms.length >= 60 || confirms.filter(x => x[1] === to).length >= 3) return event(id, null, 'Email not sent (confirm): too many requests today', 'system');
    confirms.push([t, to]); return tryTell(id, 'confirm', 'system');
  }

  // ---------- online payment (Stripe Checkout) ----------
  // The card is entered on Stripe's page only. We ask Stripe itself whether a payment went through, so no webhook is needed.
  const payOn = () => !!process.env.STRIPE_SECRET_KEY, payTest = () => /^(sk|rk)_test_/.test(process.env.STRIPE_SECRET_KEY || '');
  async function stripe(path, form, key) {
    const r = await fetch('https://api.stripe.com/v1/' + path, { method: form ? 'POST' : 'GET', signal: AbortSignal.timeout(20000),
      headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...(key ? { 'Idempotency-Key': key } : {}) }, ...(form ? { body: new URLSearchParams(form).toString() } : {}) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('stripe:', r.status, d.error?.code || d.error?.type || ''); bad('Online payment is not available right now. Please contact us.', 502); }
    return d;
  }
  async function startPayment(token) {
    if (!payOn()) bad('Online payment is not available. Please contact us.', 409);
    const r = db.prepare('SELECT * FROM invoices WHERE token=?').get(token); if (!r || r.replaced) bad('This invoice was not found. Please check the link or contact us.', 404);
    await checkPayments(r.order_id, true);
    const o = order(r.order_id), m = moneyOf(o, JSON.parse(r.data)), c = JSON.parse(o.customer);
    if (o.status === 'Cancelled') bad('This order was cancelled.', 409); if (!(m.due > 0)) bad('This invoice is already paid.', 409);
    if (db.prepare("SELECT 1 FROM pay_sessions WHERE order_id=? AND state='processing'").get(o.id)) bad('Your bank payment is still being processed. Please wait or contact us.', 409);
    const url = `${base}invoice.html`;
    const s = await stripe('checkout/sessions', { mode: 'payment', 'line_items[0][quantity]': 1, 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': Math.round(m.due * 100),
      'line_items[0][price_data][product_data][name]': `FenceSets ${m.part ? 'prepayment' : 'payment'}, invoice ${r.number}`, ...(isEmail(c.email) ? { customer_email: c.email } : {}),
      'metadata[order]': o.ref, 'metadata[invoice]': r.number, 'payment_intent_data[metadata][order]': o.ref, 'payment_intent_data[metadata][invoice]': r.number,
      success_url: `${url}?paid=1#${token}`, cancel_url: `${url}#${token}` }, `fs-${r.token.slice(0, 12)}-${Math.round(m.paid * 100)}-${Math.round(m.due * 100)}-${new Date().toISOString().slice(0, 10)}`);
    if (!/^https:\/\/[\w.-]+\//.test(s.url || '')) bad('Online payment is not available right now. Please contact us.', 502);
    db.prepare('INSERT OR IGNORE INTO pay_sessions(id,order_id,number,created_at) VALUES(?,?,?,?)').run(s.id, o.id, r.number, now());
    return { url: s.url };
  }
  function paymentArrived(x, amount) { // returns false when it was counted before
    db.exec('BEGIN');
    try {
      if (!db.prepare("UPDATE pay_sessions SET state='paid', amount=?, checked_at=? WHERE id=? AND state<>'paid'").run(amount, now(), x.id).changes) { db.exec('ROLLBACK'); return false; }
      const o = order(x.order_id), inv = lastInvoice(o.id), total = inv ? inv.total : amount, sum = cents((o.payment === 'paid' ? o.paid_amount ?? total : o.paid_amount || 0) + amount), full = sum >= total - 0.004;
      const next = ['New Request', 'Callback', 'Awaiting Payment'].includes(o.status) ? 'Delivery' : null;
      db.prepare('UPDATE orders SET payment=?, paid_amount=?, status=?, updated_at=? WHERE id=?').run(full ? 'paid' : 'deposit', sum, next || o.status, now(), o.id);
      event(o.id, next, `Online payment received: ${usd(amount)} (${x.number})${sum > total + 0.004 ? `. Attention: paid ${usd(cents(sum - total))} more than the total` : ''}`, 'Stripe');
      db.exec('COMMIT'); return full ? 'paid' : 'deposit';
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  async function checkPayments(orderId, force) {
    if (!payOn()) return;
    const list = db.prepare(`SELECT * FROM pay_sessions WHERE state IN ('open','processing')${orderId ? ' AND order_id=?' : ''}`).all(...(orderId ? [orderId] : []));
    for (const x of list) {
      if (!force && x.state === 'processing' && Date.now() - new Date(x.checked_at) < 36e5) continue; // bank payments take days: once an hour is enough
      try {
        const s = await stripe('checkout/sessions/' + encodeURIComponent(x.id));
        if (s.payment_status === 'paid') {
          const kind = paymentArrived(x, cents(s.amount_total / 100)); if (!kind) continue;
          const o = order(x.order_id), c = JSON.parse(o.customer);
          await tryTell(o.id, kind, 'system');
          if (mailOn() && notifyTo()) await mail({ to: notifyTo(), subject: `Payment received: ${usd(s.amount_total / 100)}, ${c.name} (${o.ref})`, text: `${c.name} paid ${usd(s.amount_total / 100)} online.\n${kind === 'paid' ? 'The order is paid in full.' : 'This is a prepayment.'}\n\n${base}admin.html#client-${o.id}` }).catch(e => console.error('payment notice failed:', e.message));
        } else {
          const old = Date.now() - new Date(x.created_at) > 20 * 864e5; // a bank payment that failed, or a page nobody finished
          db.prepare('UPDATE pay_sessions SET state=?, checked_at=? WHERE id=?').run(s.status === 'expired' || old ? 'closed' : s.status === 'complete' ? 'processing' : 'open', now(), x.id);
        }
      } catch (e) { console.error('payment check failed:', e.message); }
    }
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
  function moneyOf(o, d) { // what is paid and what the customer should pay now
    const paid = paidOf(o, d.total), part = d.deposit > 0 && d.deposit < d.total && paid < d.deposit && o.status !== 'Delivered', balance = cents(d.total - paid);
    return { total: d.total, deposit: d.deposit, paid, balance, part, due: part ? cents(d.deposit - paid) : balance };
  }

  // What the customer sees by the secret link: no internal notes, no statuses of the team.
  async function publicInvoice(token, justPaid) {
    const id = db.prepare('SELECT order_id FROM invoices WHERE token=?').get(token)?.order_id;
    if (id && justPaid) await checkPayments(id, true);
    const r = db.prepare('SELECT i.*, o.ref, o.payment, o.paid_amount, o.status, o.customer FROM invoices i JOIN orders o ON o.id=i.order_id WHERE i.token=?').get(token);
    if (!r) bad('This invoice was not found. Please check the link or contact us.', 404);
    if (r.replaced) return { replaced: true, number: r.number };
    const d = JSON.parse(r.data), w = words({ o: r, c: JSON.parse(r.customer), inv: r, m: moneyOf(r, d) });
    return { texts: Object.fromEntries(Object.entries(textOf('page')).map(([k, v]) => [k, fill(v, w)])), number: r.number, date: r.created_at, ...d, payBefore: d.due, pay: d.pay || setting('pay_info'), ...moneyOf(r, d), feet: JSON.parse(r.customer).length_ft || null, delivered: r.status === 'Delivered', cancelled: r.status === 'Cancelled',
      online: payOn(), test: payTest(), processing: !!db.prepare("SELECT 1 FROM pay_sessions WHERE order_id=? AND state='processing'").get(r.order_id) };
  }

  function listOrders() {
    return db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 2000').all().map(o => { const invoice = lastInvoice(o.id); return { ...o, customer: JSON.parse(o.customer), items: JSON.parse(o.items), invoice, due: invoice ? moneyOf(o, invoice.data).due : null,
      events: db.prepare('SELECT status,note,by,at FROM order_events WHERE order_id=? ORDER BY id').all(o.id) }; });
  }

  function update(o, b, by) {
    const status = str(b.status, 40), note = str(b.note, 2000), payment = str(b.payment, 20);
    if (status && !STATUSES.includes(status)) bad('Unknown status.');
    if (payment && !PAYMENTS.includes(payment)) bad('Unknown payment mark.');
    const amount = payment === 'deposit' ? cents(num(b.paid_amount, 'amount received', 0.01, 1e7)) : null;
    if (status && status !== o.status) { db.prepare('UPDATE orders SET status=?, updated_at=? WHERE id=?').run(status, now(), o.id); event(o.id, status, note, by); }
    else if (note) event(o.id, null, note, by);
    if (payment) {
      const cur = status || o.status, next = payment !== 'unpaid' && ['New Request', 'Callback', 'Awaiting Payment'].includes(cur) ? 'Delivery' : null; // paid: the order goes to delivery
      db.prepare('UPDATE orders SET payment=?, paid_amount=?, status=?, updated_at=? WHERE id=?').run(payment, amount, next || cur, now(), o.id);
      event(o.id, next, payment === 'paid' ? 'Payment: paid in full' : payment === 'deposit' ? `Payment: prepayment received $${amount.toFixed(2)}` : 'Payment: not paid', by);
    }
    const email = str(b.email, 200).toLowerCase();
    if (b.email !== undefined) { // the team fixes a mistake in the customer's email
      if (!isEmail(email)) bad('Please enter a valid email.');
      const c = JSON.parse(o.customer), old = c.email || '';
      if (email !== old.toLowerCase()) {
        db.prepare('UPDATE orders SET customer=?, updated_at=? WHERE id=?').run(JSON.stringify({ ...c, email }), now(), o.id);
        event(o.id, null, `Email changed: ${old || '—'} → ${email}`, by); logActivity(by, 'order.email', `${o.ref}: ${old} → ${email}`);
      }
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
  const settings = owner => ({ notify_email: setting('notify_email'), notify_to: notifyTo(), pay_info: setting('pay_info'), mail: mailOn(), customerMail: customerMailOn(), gmail: gmailOn(), online: payOn(), onlineTest: payTest(),
    ...(owner ? { gmail_url: setting('gmail_url'), gmail_script: gmailScript() } : {}) });

  // ---------- /api/admin/… ---------- returns undefined when the address is not ours
  async function admin({ p, m, body, user, owner, replyTo }) {
    if (p === '/api/admin/orders' && m === 'GET') return { statuses: STATUSES, customerMail: customerMailOn(), payInfo: !!setting('pay_info') || payOn(), quick: Object.fromEntries(Object.keys(TEXTS).filter(k => TEXTS[k].group === 'quick').map(k => [k, textOf(k).text])), orders: listOrders() };
    if (p === '/api/admin/texts' && m === 'GET') return listTexts();
    if ((p === '/api/admin/texts' && m === 'PUT') || (p === '/api/admin/texts/example' && m === 'POST')) {
      const save = m === 'PUT'; if (save && !owner) bad('Only the owner can change this.', 403);
      const b = await body(), id = str(b.id, 40); if (!Object.hasOwn(TEXTS, id)) bad('This text was not found.', 404);
      const r = checkText(id, b.fields); if (r.error) bad(r.word ? `${r.error} ${r.word}` : r.error);
      if (!save) return example(id, r.fields);
      const all = ownTexts(), mine = Object.fromEntries(Object.entries(r.fields).filter(([k, v]) => v !== TEXTS[id].fields[k])); // only what differs from the standard text
      if (Object.keys(mine).length) all[id] = mine; else delete all[id];
      put('texts', JSON.stringify(all)); logActivity(user.email, 'crm.text', id); return listTexts();
    }
    if (p === '/api/admin/crm' && m === 'GET') return settings(owner);
    if (p === '/api/admin/crm' && m === 'PUT') {
      if (!owner) bad('Only the owner can change this.', 403);
      const b = await body(), email = str(b.notify_email, 160), pay = str(b.pay_info, 2000);
      if (email && !isEmail(email)) bad('Please enter a valid email.');
      const g = b.gmail_url === undefined ? null : str(b.gmail_url, 400);
      if (g && !GMAIL_URL.test(g)) bad('The Gmail link must look like https://script.google.com/macros/s/…/exec');
      put('notify_email', email); put('pay_info', pay); if (g != null) put('gmail_url', g);
      logActivity(user.email, 'crm.settings', ''); return settings(owner);
    }
    if (p === '/api/admin/crm/test' && m === 'POST') {
      if (!owner) bad('Only the owner can change this.', 403);
      await body(); const to = notifyTo(); if (!to) bad('Enter the email for notifications first.');
      await mail({ to, subject: 'FenceSets: test email', text: 'Email notifications work. New requests from the website will come to this address.' });
      return { ok: true, to };
    }
    const mm = p.match(/^\/api\/admin\/orders\/(\d+)(?:\/(contact|email|invoice|send))?$/); if (!mm) return undefined;
    const want = mm[2] ? 'POST' : 'PATCH'; if (m !== want) return undefined;
    const b = await body(), o = order(Number(mm[1]));
    if (!mm[2]) {
      update(o, b, user.email);
      const kind = b.tell !== true ? '' : b.payment === 'paid' ? 'paid' : b.payment === 'deposit' ? 'deposit' : b.status === 'Delivered' ? (o.payment === 'paid' ? 'paid' : 'balance') : '';
      return { ok: true, ...(kind ? await tryTell(o.id, kind, user.email) : {}) };
    }
    if (mm[2] === 'invoice') { const made = makeInvoice(o, b, user.email); return { ...made, ...(b.send === true ? await tryTell(o.id, 'invoice', user.email) : {}) }; }
    if (mm[2] === 'send') { // the current invoice again: the prepayment, or the rest after delivery
      const inv = lastInvoice(o.id); if (!inv) bad('Make an invoice first.'); const y = moneyOf(o, inv.data); if (!(y.due > 0)) bad('This invoice is already paid.', 409);
      await tell(o.id, o.status === 'Delivered' && y.paid ? 'balance' : 'invoice', user.email); return { ok: true };
    }
    const text = str(b.text, 4000);
    if (mm[2] === 'contact') { if (!Object.hasOwn(VIA, str(b.via, 10))) bad('Unknown contact type.'); contacted(o, b.via, text, user.email, 'opened'); return { ok: true }; }
    if (!customerMailOn()) bad('Email to customers is not connected yet.', 409);
    const subject = str(b.subject, 200), to = JSON.parse(o.customer).email;
    if (!subject || !text) bad('Please write a subject and a message.'); if (!isEmail(to)) bad('The customer email looks wrong.');
    await mail({ to, subject, text, replyTo }); contacted(o, 'email', `${subject}\n${text}`, user.email, 'sent'); return { ok: true };
  }
  return { admin, publicInvoice, startPayment, checkPayments, confirm, mail, mailOn, notifyTo };
}

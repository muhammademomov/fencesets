/* CRM in the admin panel: requests by status, waiting customers, payment marks, quick SMS/email, invoices.
   Loaded before admin.js and uses its helpers (L, D, redraw, go, when, money). */
'use strict';
const CRM_ST = [['status-new', 'New Request', 'New'], ['status-callback', 'Callback', 'Callback'], ['status-payment', 'Awaiting Payment', 'Awaiting payment'],
  ['status-delivery', 'Delivery', 'Delivery'], ['status-delivered', 'Delivered', 'Delivered'], ['status-cancelled', 'Cancelled', 'Cancelled']];
const CRM_NAV = [['waiting', 'Waiting over 1 hour'], ['orders', 'All requests'], ...CRM_ST.slice(0, 5).map(([k, , t]) => [k, t]), ['contractors', 'Contractors'], ['crm', 'Invoices & email'], ['texts', 'Message texts']];
const OR = { filter: 'open', open: null, pay: 'all', days: 0, note: {}, seen: null, tab: 'items', from: 'orders', text: 'confirm', draft: {} };
const SHARES = [['full', 'Full amount'], ['10', '10%'], ['20', '20%'], ['30', '30%'], ['50', '50%']];
const HOUR = 36e5, DAY = 24 * HOUR;
const stName = s => L((CRM_ST.find(x => x[1] === s) || [, , s])[2]);

/* ---------- who waits for us ----------
   New and Callback requests. The time runs from the request, or from our last call, SMS or email.
   After we wrote or called, the customer is not "waiting" again for one day. */
const waitMs = o => ['New Request', 'Callback'].includes(o.status) ? Date.now() - new Date(o.contact_at || o.created_at) : 0;
const isWaiting = o => waitMs(o) >= (o.contact_at ? DAY : HOUR);
const waiting = days => (D.orders || []).filter(o => days ? waitMs(o) >= days * DAY : isWaiting(o)).sort((a, b) => waitMs(b) - waitMs(a));
// Where to deliver: the full address when the customer gave it, else the ZIP. The map shows the road from our warehouse.
const shipTo = c => c.address ? [c.address, c.zip].filter(Boolean).join(' ') : c.zip ? 'ZIP ' + c.zip : '';
const distText = d => { const how = L(d.by === 'address' ? 'by the full address' : 'by ZIP code only'), mi = d.miles ? `${L('about')} ${d.miles} ${L('miles in a straight line')}, ` : '';
  return d.status === 'free' ? `${L('Free delivery')}: ${mi}${how}` : d.status === 'quoted' ? `${L('Over 100 miles, the customer pays for delivery')}: ${mi}${how}` : L('ZIP code not found, check the map'); };
async function checkDist(to) {
  const zip = (to.match(/\b(\d{5})(-\d{4})?\s*$/) || [])[1]; if (!zip) return L('Add the ZIP code at the end of the address.');
  try { return distText(await api('/api/delivery', { method: 'POST', body: { zip, address: to.replace(/[\s,]*\d{5}(-\d{4})?\s*$/, '').replace(/^ZIP$/, '') } })); } catch (e) { return e.message; }
}
const mapUrl = to => 'https://www.google.com/maps/dir/?api=1&origin=' + encodeURIComponent('1746 Watterson Trail, Jeffersontown, KY 40299') + '&destination=' + encodeURIComponent(to.replace(/^ZIP (\d{5}).*/, '$1, USA'));

function ago(ms) {
  const d = Math.floor(ms / DAY), h = Math.floor(ms / HOUR);
  return d ? `${d} ${L('d')}` : h ? `${h} ${L('h')}` : `${Math.max(1, Math.floor(ms / 6e4))} ${L('min')}`;
}
function showCounts() {
  if (!D.orders) return;
  const set = (k, n, red) => { const el = $('#n-' + k); if (el) { el.textContent = n; el.hidden = !n; el.classList.toggle('red', !!red); } }, w = waiting(0).length;
  set('waiting', w, true); set('menu', w, true);
  for (const [k, s] of CRM_ST.slice(0, 4)) set(k, D.orders.filter(o => o.status === s).length);
  set('contractors', (D.contractors || []).filter(x => x.status === 'pending').length);
  document.title = (w ? `(${w}) ` : '') + 'Admin — FenceSets';
}
async function refreshCounts() {
  try {
    const [o, c] = await Promise.all([api('/api/admin/orders'), api('/api/admin/contractors')]);
    D.orders = o.orders; D.statuses = o.statuses; D.customerMail = o.customerMail; D.payInfo = o.payInfo; D.quick = o.quick; D.contractors = c.contractors;
    const fresh = OR.seen ? o.orders.filter(x => !OR.seen.has(x.id)) : []; OR.seen = new Set(o.orders.map(x => x.id));
    if (fresh.length) toast(`${L('New request from the website')}: ${fresh[0].customer.name}`);
    showCounts();
  } catch (e) { }
}
setInterval(async () => { // new requests and waiting times show up by themselves
  if (!ME || !C || document.hidden) return;
  await refreshCounts();
  if (SECTIONS[cur].crmList && !$('#edm').open && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) redraw();
}, 60000);

// The address after #: a section, or client-12 for the page of one customer. Links in emails and the Back button work too.
function sectionOf(hash) {
  const m = hash.match(/^#client-(\d+)$/); if (m) { if (OR.open !== +m[1]) OR.tab = 'items'; OR.open = +m[1]; return 'client'; }
  const k = hash.slice(1); return k !== 'client' && Object.hasOwn(SECTIONS, k) ? k : '';
}
addEventListener('hashchange', () => {
  if (!ME || !C) return;
  const was = cur, id = OR.open, k = sectionOf(location.hash); if (!k || (k === was && (k !== 'client' || id === OR.open))) return;
  if (k === 'client') { if (was !== 'client') OR.from = SECTIONS[was].crmList ? was : 'orders'; scrollTo(0, 0); }
  if ($('#edm').open) $('#edm').close();
  go(k);
});

/* ---------- list ---------- */
const payBadge = o => o.payment === 'paid' ? `<span class="pay ok">✓ ${L('Paid')}</span>`
  : o.payment === 'deposit' ? `<span class="pay part">${L('Prepaid')} ${usd(o.paid_amount || 0)}</span>`
  : `<span class="pay no">${L('Not paid')}</span>`;
const orderSum = o => o.invoice ? o.invoice.total : o.items.length ? o.subtotal : null;
function wants(o) {
  const c = o.customer, n = o.items.reduce((a, i) => a + i.qty, 0);
  return [c.style || (o.items[0] && o.items[0].name), c.length_ft && `${c.length_ft} ft`, n && `${n} ${L('pcs')}`, c.zip && `ZIP ${c.zip}`].filter(Boolean).join(' · ') || L('See the message');
}
const telNum = p => { const d = String(p || '').replace(/\D/g, ''); return d.length === 10 ? '+1' + d : '+' + d; };
const quick = o => `<div class="qk"><a class="btn sm ghost" href="tel:${esc(telNum(o.customer.phone))}" data-call="${o.id}">${L('Call')}</a><button class="btn sm" type="button" data-msg="sms" data-id="${o.id}">${L('SMS')}</button><button class="btn sm" type="button" data-msg="email" data-id="${o.id}">${L('Email')}</button></div>`;
function rows(list) {
  if (!list.length) return emptyBox('No order requests here.');
  return `<div class="crm">${list.map(o => `<div class="card cr"><div class="cr-h">
    <a class="cr-o" href="#client-${o.id}"><b>${esc(o.customer.name)}</b>${o.type === 'contractor' ? ` <span class="badge">${L('Contractor')}</span>` : ''}<span>${esc(wants(o))}</span><small>${esc(o.ref)} · ${when(o.created_at)}</small></a>
    <div class="cr-s"><span class="st">${esc(stName(o.status))}</span>${payBadge(o)}${isWaiting(o) ? `<span class="wait">${L('Waiting')} ${ago(waitMs(o))}</span>` : ''}${o.contact_at && ['New Request', 'Callback'].includes(o.status) ? `<small class="mute">${L('Last contact')}: ${when(o.contact_at)}</small>` : ''}</div>
    <b class="cr-m">${orderSum(o) == null ? L('To quote') : usd(orderSum(o))}</b>${quick(o)}</div></div>`).join('')}</div>`;
}
const payFilter = () => `<div class="filters" style="margin-bottom:12px">${[['all', 'All'], ['no', 'Not paid in full'], ['paid', 'Paid']].map(([k, t]) => `<button class="chip" type="button" data-pf="${k}" aria-pressed="${OR.pay === k}">${L(t)}</button>`).join('')}</div>`;
const byPay = o => OR.pay === 'all' || (OR.pay === 'paid') === (o.payment === 'paid');

const INSTALL_L = { diy: 'I install it myself (DIY)', installer: 'Needs an installer', contractor: 'Contractor' };
const TIMELINE_L = { asap: 'As soon as possible', month: 'Within a month', quarter: 'In 1–3 months', research: 'Just researching' };
/* Invoice: the window with details (products and prices are filled in) → the finished invoice → send by email. */
const draftLines = o => o.items.map(i => ({ name: i.name + (i.color ? ', ' + i.color : ''), qty: i.qty, price: i.unitPrice ?? '' }));
const shareOf = (total, k) => k === 'full' ? 0 : Math.round(total * k) / 100;
function ask(title, text, yes, no) { // → 'yes', 'no' or null (closed)
  return new Promise(done => {
    const dm = $('#edm'); let a = null; dm.oninput = null;
    dm.innerHTML = `<div class="m-h"><h3>${esc(title)}</h3></div><div class="m-b cf"><p>${esc(text)}</p><div class="qk"><button class="btn sm" type="button" data-a="yes">${esc(yes)}</button><button class="btn sm ghost" type="button" data-a="no">${esc(no)}</button><button class="btn sm ghost" type="button" data-a="">${L('Close')}</button></div></div>`;
    $$('#edm [data-a]').forEach(b => b.onclick = () => { a = b.dataset.a || null; dm.close(); });
    dm.addEventListener('close', () => done(a), { once: true }); dm.showModal();
  });
}
const invUrl = o => `${location.origin}/invoice.html#${o.invoice.token}`;

/* ---------- the page of one customer ---------- */
const same = (a, b) => { const p = x => String(x.customer.phone || '').replace(/\D/g, '').slice(-10), e = x => String(x.customer.email || '').trim().toLowerCase(); return a.id === b.id || (p(a).length === 10 && p(a) === p(b)) || (e(a) && e(a) === e(b)); };
const facts = list => `<dl class="facts">${list.filter(x => x[1]).map(([k, v]) => `<div><dt>${L(k)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
function clientPage(o) {
  const c = o.customer, inv = o.invoice, all = D.orders.filter(x => same(x, o)), total = orderSum(o);
  const paid = o.payment === 'paid' ? total ?? o.paid_amount : o.payment === 'deposit' ? o.paid_amount || 0 : 0;
  const name = [c.first_name, c.last_name].filter(Boolean).join(' ') || c.name, ini = name.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
  const tabs = [['items', L('Items and invoice')], ['orders', `${L('Requests of the customer')} (${all.length})`], ['history', L('History')]];
  const body = {
    items: () => `<div class="cl-i"><div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>${L('Product')}</th><th>${L('Color')}</th><th class="ta-r">${L('Quantity')}</th><th class="ta-r">${L('Price')}</th><th class="ta-r">${L('Total')}</th></tr></thead><tbody>${o.items.map(i => `<tr><td><b>${esc(i.name)}</b><div class="small mute">${esc(i.sku)}</div></td><td data-l="${L('Color')}">${esc(i.color || '—')}</td><td class="ta-r" data-l="${L('Quantity')}">${i.qty}</td><td class="ta-r" data-l="${L('Price')}">${money(i.unitPrice)}</td><td class="ta-r" data-l="${L('Total')}">${money(i.lineTotal)}</td></tr>`).join('') || `<tr><td colspan="5" class="mute">${L('No product selected — see the message.')}</td></tr>`}
      <tr class="sum"><td colspan="4"><b>${L('Subtotal')}</b></td><td class="ta-r"><b>${o.subtotal == null || !o.items.length ? L('To quote') : usd(o.subtotal)}</b></td></tr></tbody></table></div>
     <div class="cl-inv"><h3>${L('Invoice')}</h3>${inv ? `<p><b>${esc(inv.number)}</b><br>${L('Total')}: <b>${usd(inv.total)}</b>${inv.data.deposit && inv.data.deposit < inv.total ? `<br>${L('Prepayment')}: ${usd(inv.data.deposit)}` : ''}</p>
      <div class="qk"><button class="btn sm" type="button" data-view="${o.id}">${L('Open the invoice')}</button><button class="btn sm ghost" type="button" data-inv="${o.id}">${L('Edit')}</button></div>` : `<p class="mute small">${L('Products and prices are already filled in. Check them, add the prepayment and create the invoice.')}</p><button class="btn sm" type="button" data-inv="${o.id}">${L('Create invoice')}</button>`}</div></div>`,
    orders: () => `<div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>${L('Reference')}</th><th>${L('Received')}</th><th>${L('Items')}</th><th>${L('Status')}</th><th>${L('Payment')}</th><th class="ta-r">${L('Total')}</th></tr></thead><tbody>${all.map(x => `<tr${x.id === o.id ? ' class="now"' : ''}><td>${x.id === o.id ? `<b>${esc(x.ref)}</b>` : `<a href="#client-${x.id}">${esc(x.ref)}</a>`}</td><td data-l="${L('Received')}">${when(x.created_at)}</td><td data-l="${L('Items')}">${esc(wants(x))}</td><td data-l="${L('Status')}"><span class="st">${esc(stName(x.status))}</span></td><td data-l="${L('Payment')}">${payBadge(x)}</td><td class="ta-r" data-l="${L('Total')}">${orderSum(x) == null ? L('To quote') : usd(orderSum(x))}</td></tr>`).join('')}</tbody></table></div>`,
    history: () => `<ul class="hist">${[...o.events].reverse().map(e => `<li><span class="small mute">${when(e.at)} · ${esc(e.by || '')}</span><br>${e.status ? `<b>${esc(stName(e.status))}</b> ` : ''}<span style="white-space:pre-wrap">${esc(e.note || '')}</span></li>`).join('')}</ul>`,
  };
  const docs = [inv && `<li><a href="${esc(invUrl(o))}" data-view="${o.id}">${L('Invoice')} ${esc(inv.number)}</a><span class="mute small">${when(inv.created_at)}</span>${payBadge(o)}</li>`].filter(Boolean);
  const photos = c.photos || [], adr = (inv && inv.data.to.address) || shipTo(c);
  return `<div class="cl">
   <section class="card cl-c"><div class="cl-t"><span class="ava" aria-hidden="true">${esc(ini)}</span><div><h2>${esc(name)}</h2><div class="cr-s">${o.type === 'contractor' ? `<span class="badge">${L('Contractor')}</span>` : ''}${payBadge(o)}${isWaiting(o) ? `<span class="wait">${L('Waiting')} ${ago(waitMs(o))}</span>` : ''}</div></div>${quick(o)}</div>
    ${facts([['Company', esc(c.company)], ['Style', esc(c.style)], ['Fence length', c.length_ft && `${esc(c.length_ft)} ft${c.sides ? ` (${c.sides.map(esc).join(' + ')})` : ''}`], ['90° corners', c.corners], ['Calculated as', c.mode && L(c.mode === 'contractor' ? 'Contractor' : 'Homeowner')], ['ZIP code', esc(c.zip)], ['Delivery address', esc(c.address)], ['Distance', c.delivery && distText({ status: c.delivery, miles: c.miles, by: c.miles_by })], ['Installation', c.install && L(INSTALL_L[c.install])], ['When', c.timeline && L(TIMELINE_L[c.timeline])], ['Received', when(o.created_at)], ['Last contact', o.contact_at ? when(o.contact_at) : L('Not yet')]])}
    ${c.notes ? `<h3>${L('Message')}</h3><p class="cl-m">${esc(c.notes)}</p>` : ''}</section>
   <section class="card cl-c"><h3>${L('Order')} <span class="mute">${esc(o.ref)}</span></h3>
    <div class="cl-n"><div><span>${L('Total')}</span><b>${total == null ? L('To quote') : usd(total)}</b></div><div><span>${L('Paid')}</span><b>${usd(paid || 0)}</b></div><div><span>${L('Left to pay')}</span><b>${total == null ? '—' : usd(Math.max(0, total - (paid || 0)))}</b></div></div>
    <h4>${L('Status')}</h4><div class="seg2">${D.statuses.map(x => `<button type="button" data-st="${esc(x)}" data-id="${o.id}" aria-pressed="${x === o.status}">${esc(stName(x))}</button>`).join('')}</div>
    <h4>${L('Payment')}</h4><div class="seg2">${[['unpaid', 'Not paid'], ['deposit', 'Prepaid'], ['paid', 'Paid in full']].map(([k, t]) => `<button type="button" class="p-${k}" data-pay="${k}" data-id="${o.id}" aria-pressed="${k === o.payment}">${L(t)}</button>`).join('')}</div></section>
   <section class="card cl-c cl-w"><div class="filters">${tabs.map(([k, t]) => `<button class="chip" type="button" data-tab="${k}" aria-pressed="${OR.tab === k}">${esc(t)}</button>`).join('')}</div>${body[OR.tab]()}</section>
   <section class="card cl-c"><h3>${L('Documents and photos')}</h3>${docs.length ? `<ul class="docs">${docs.join('')}</ul>` : ''}${photos.length ? `<div class="o-ph">${photos.map(f => `<a href="/api/admin/order-photo/${esc(f)}" target="_blank" rel="noopener"><img src="/api/admin/order-photo/${esc(f)}" alt="${L('Yard photo')}" loading="lazy"></a>`).join('')}</div>` : ''}${docs.length || photos.length ? '' : `<p class="mute small">${L('Nothing here yet. The invoice and yard photos will be here.')}</p>`}
    <h3 style="margin-top:20px">${L('Note')}</h3><textarea id="oNote" aria-label="${L('Note')}" placeholder="${L('For the team only (e.g. asked to call on Friday)')}">${esc(OR.note[o.id] || '')}</textarea><button class="btn sm" type="button" id="saveNote" data-id="${o.id}">${L('Save note')}</button></section>
   <section class="card cl-c"><h3>${L('Contacts')}</h3><ul class="docs"><li><div><b>${esc(c.phone)}</b><span class="mute small">${L('Phone')}</span></div><div class="qk"><a class="btn sm ghost" href="tel:${esc(telNum(c.phone))}" data-call="${o.id}">${L('Call')}</a><button class="btn sm ghost" type="button" data-msg="sms" data-id="${o.id}">${L('SMS')}</button><button class="btn sm ghost" type="button" data-copy="${esc(c.phone)}">${L('Copy')}</button></div></li>
     <li><div><b>${esc(c.email)}</b><span class="mute small">${L('Email')}</span></div><div class="qk"><button class="btn sm ghost" type="button" data-msg="email" data-id="${o.id}">${L('Email')}</button><button class="btn sm ghost" type="button" data-copy="${esc(c.email)}">${L('Copy')}</button><button class="btn sm ghost" type="button" data-fixmail="${o.id}">${L('Fix')}</button></div></li>
     ${adr ? `<li><div><b>${esc(adr)}</b><span class="mute small">${L('Delivery address')}</span><span class="small" id="distOut" role="status" style="display:block"></span></div><div class="qk"><a class="btn sm ghost" href="${esc(mapUrl(adr))}" target="_blank" rel="noopener noreferrer">${L('Open the map')}</a><button class="btn sm ghost" type="button" data-dist="${esc(adr)}">${L('Check 100 miles')}</button><button class="btn sm ghost" type="button" data-copy="${esc(adr)}">${L('Copy')}</button></div></li>` : ''}</ul></section>
  </div>`;
}
const mailText = m => { const p = 'The email was not sent: '; return m.startsWith(p) ? `${L('The email was not sent')}: ${m.slice(p.length)}` : L(m); };
const orderOf = id => D.orders.find(o => o.id === +id);
async function act(fn, msg) { try { const r = await fn(); if (r && r.mailError) toast(`${L('Saved, but the email was not sent')}: ${mailText(r.mailError)}`); else if (r && r.mailed) toast(L('Saved. The email was sent to the customer.')); else if (msg) toast(L(msg)); await refreshCounts(); redraw(); return true; } catch (x) { toast(L(x.message)); return false; } }
function bindRows() {
  $$('[data-view]').forEach(b => b.onclick = e => { e.preventDefault(); invoiceView(orderOf(b.dataset.view)); });
  $$('[data-tab]').forEach(b => b.onclick = () => { OR.tab = b.dataset.tab; redraw(); });
  $$('[data-pf]').forEach(b => b.onclick = () => { OR.pay = b.dataset.pf; redraw(); });
  $$('[data-call]').forEach(a => a.onclick = () => { act(() => api(`/api/admin/orders/${a.dataset.call}/contact`, { method: 'POST', body: { via: 'call' } }), 'The call is in the history.'); });
  $$('#ed [data-msg]').forEach(b => b.onclick = () => composer(orderOf(b.dataset.id), b.dataset.msg, b.dataset.t));
  $$('[data-inv]').forEach(b => b.onclick = () => invoiceForm(orderOf(b.dataset.inv)));
  const dist = $('#ed [data-dist]'); if (dist) dist.onclick = async () => { const out = $('#distOut'); dist.disabled = true; out.textContent = L('Checking…'); out.textContent = await checkDist(dist.dataset.dist); dist.disabled = false; };
  $$('#ed [data-copy]').forEach(b => b.onclick = () => copyText(b.dataset.copy));
  $$('#ed [data-fixmail]').forEach(b => b.onclick = () => {
    const o = orderOf(b.dataset.fixmail), v = prompt(L('The correct email of the customer:'), o.customer.email || ''); if (v == null) return;
    const email = v.trim(); if (!email || email.toLowerCase() === String(o.customer.email || '').toLowerCase()) return;
    if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(email)) return toast(L('Please enter a valid email.'));
    act(() => api('/api/admin/orders/' + o.id, { method: 'PATCH', body: { email } }), 'The email is fixed. Letters will go to the new address.');
  });
  const patch = (id, body) => act(() => api('/api/admin/orders/' + id, { method: 'PATCH', body }), 'Order updated.');
  $$('[data-st]').forEach(b => b.onclick = async () => {
    const o = orderOf(b.dataset.id), body = { status: b.dataset.st };
    if (body.status === 'Delivered' && o.status !== 'Delivered' && D.customerMail && (o.invoice || o.payment === 'paid')) {
      const a = await ask(L('The order is finished?'), L(o.payment === 'paid' ? 'The customer gets a thank-you email.' : 'The customer gets the invoice for the rest of the amount.'), L('Yes, send the email'), L('Only change the status'));
      if (!a) return; body.tell = a === 'yes';
    }
    patch(o.id, body);
  });
  $$('[data-pay]').forEach(b => b.onclick = async () => {
    const o = orderOf(b.dataset.id), body = { payment: b.dataset.pay };
    if (body.payment === 'deposit') {
      const v = prompt(L('How much did the customer pay, $?'), o.paid_amount || (o.invoice && o.invoice.data.deposit) || ''); if (v == null) return;
      body.paid_amount = Number(String(v).replace(/[$,\s]/g, '')); if (!(body.paid_amount > 0)) return toast(L('Enter the amount as a number.'));
    }
    if (body.payment !== 'unpaid' && body.payment !== o.payment && D.customerMail) {
      const a = await ask(L('The money has arrived?'), L('The customer gets a thank-you email.'), L('Yes, send the email'), L('Only mark as paid'));
      if (!a) return; body.tell = a === 'yes';
    }
    patch(o.id, body);
  });
  const n = $('#oNote'); if (n) n.oninput = () => { OR.note[OR.open] = n.value; };
  const sv = $('#saveNote'); if (sv) sv.onclick = async () => { const id = sv.dataset.id, note = n.value.trim(); if (!note) return toast(L('Write a note first.')); delete OR.note[id]; if (!await patch(id, { note })) OR.note[id] = note; };
}
async function copyText(t) { try { await navigator.clipboard.writeText(t); toast(L('Copied.')); } catch (e) { prompt(L('Copy:'), t); } }

/* ---------- quick SMS and email ---------- */
const MSG = { // the texts are edited in "Message texts"
  hello: ['First message'], missed: ['No answer yet'], invoice: ['Invoice', o => o.invoice], pay: ['Payment reminder', o => o.invoice], delivery: ['Delivery'],
};
function quickText(k, o) {
  const c = o.customer, i = o.invoice, w = { name: c.first_name || c.name, request: o.ref, phone: CONTENT.site.phone, ...(i ? { invoice: i.number, total: usd(i.total), due: usd(o.due), link: invUrl(o) } : {}) };
  return D.quick[k].replace(/\{(\w+)\}/g, (all, x) => Object.hasOwn(w, x) ? w[x] : all);
}
function composer(o, via, tpl) {
  const dm = $('#edm'), mail = via === 'email';
  let t = tpl || (o.status === 'New Request' ? 'hello' : o.status === 'Callback' ? 'missed' : o.status === 'Awaiting Payment' && o.invoice ? 'pay' : ['Delivery', 'Delivered'].includes(o.status) ? 'delivery' : 'hello');
  const text = k => quickText(k, o);
  const subj = k => k === 'invoice' || k === 'pay' ? `FenceSets invoice ${o.invoice.number}` : `Your fence request ${o.ref}`;
  dm.innerHTML = `<div class="m-h"><h3>${mail ? L('Email') : L('SMS')}: ${esc(o.customer.name)}</h3><button class="btn sm ghost" type="button" id="mX">${L('Close')}</button></div><div class="m-b cf">
   <p class="mute small">${esc(mail ? o.customer.email : o.customer.phone)}</p><div class="filters">${Object.entries(MSG).filter(([, m]) => !m[1] || m[1](o)).map(([k, m]) => `<button class="chip" type="button" data-tp="${k}" aria-pressed="${k === t}">${L(m[0])}</button>`).join('')}</div>
   ${mail ? `<label class="af">${L('Subject')}<input id="mS" maxlength="200" value="${esc(subj(t))}"></label>` : ''}<label class="af">${L('Message')}<textarea id="mT" rows="7" maxlength="4000">${esc(text(t))}</textarea></label>
   <div class="qk">${mail ? (D.customerMail ? `<button class="btn sm" type="button" id="mSend">${L('Send')}</button>` : `<a class="btn sm" id="mG" target="_blank" rel="noopener">${L('Open in Gmail')}</a><a class="btn sm ghost" id="mA">${L('Open in the mail app')}</a>`) : `<a class="btn sm" id="mA">${L('Open in Messages')}</a>`}<button class="btn sm ghost" type="button" id="mC">${L('Copy text')}</button></div>
   ${mail && D.customerMail ? '' : `<p class="mute small">${L('Your app opens with the text ready. Press Send there.')}</p>`}</div>`;
  const body = () => $('#mT').value.trim(), subject = () => mail ? $('#mS').value.trim() : '', e = encodeURIComponent;
  const links = () => {
    const a = $('#mA'), g = $('#mG');
    if (a) a.href = mail ? `mailto:${e(o.customer.email)}?subject=${e(subject())}&body=${e(body())}` : `sms:${telNum(o.customer.phone)}?&body=${e(body())}`;
    if (g) g.href = `https://mail.google.com/mail/?view=cm&fs=1&to=${e(o.customer.email)}&su=${e(subject())}&body=${e(body())}`;
  };
  links(); dm.oninput = links; $('#mX').onclick = () => dm.close(); $('#mC').onclick = () => copyText(body());
  $$('#edm [data-tp]').forEach(b => b.onclick = () => { t = b.dataset.tp; $$('#edm [data-tp]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#mT').value = text(t); if (mail) $('#mS').value = subj(t); links(); });
  const opened = () => { const said = (mail ? subject() + '\n' : '') + body(); setTimeout(() => { dm.close(); act(() => api(`/api/admin/orders/${o.id}/contact`, { method: 'POST', body: { via, text: said } }), 'Saved in the history.'); }, 300); };
  for (const id of ['#mA', '#mG']) if ($(id)) $(id).onclick = opened;
  const s = $('#mSend'); if (s) s.onclick = async () => { s.disabled = true; const ok = await act(() => api(`/api/admin/orders/${o.id}/email`, { method: 'POST', body: { subject: subject(), text: body() } }), 'Email sent.'); if (ok) dm.close(); else s.disabled = false; };
  if (!dm.open) dm.showModal();
}

/* ---------- invoice ---------- */
function invoiceForm(o) {
  const dm = $('#edm'), old = o.invoice && o.invoice.data;
  const lines = old ? clone(old.lines) : o.items.length ? draftLines(o) : [{ name: o.customer.style ? `${o.customer.style} fence` : '', qty: 1, price: '' }];
  let share = !old ? '20' : old.deposit && old.deposit < old.total ? (SHARES.find(([k]) => k !== 'full' && shareOf(old.total, k) === old.deposit) || ['own'])[0] : 'full';
  const line = l => `<div class="il"><input data-f="name" maxlength="200" value="${esc(l.name)}" placeholder="${L('Product or service')}" aria-label="${L('Product or service')}"><input data-f="qty" type="number" min="0" step="any" value="${esc(l.qty)}" aria-label="${L('Quantity')}"><input data-f="price" type="number" min="0" step="0.01" value="${esc(l.price)}" placeholder="$" aria-label="${L('Price')}"><button type="button" class="q-x" aria-label="${L('Delete')}">×</button></div>`;
  const inp = (id, t, v = '', type = 'number') => `<label class="af">${L(t)}<input id="${id}" type="${type}"${type === 'number' ? ' min="0" step="0.01" placeholder="0"' : ' maxlength="300"'} value="${esc(v || '')}"></label>`;
  dm.innerHTML = `<div class="m-h"><h3>${L('Invoice')}: ${esc(o.customer.name)}</h3><button class="btn sm ghost" type="button" id="iX">${L('Close')}</button></div><div class="m-b cf">
   ${D.payInfo ? '' : `<p class="warn small">${L('The invoice does not say how to pay yet. Add it in "Invoices & email".')}</p>`}${old ? `<p class="note small">${L('The earlier invoice stops working when you create a new one.')}</p>` : ''}
   <div class="il il-h"><span>${L('Product or service')}</span><span>${L('Quantity')}</span><span>${L('Price')}, $</span><span></span></div><div id="iL">${lines.map(line).join('')}</div><button class="btn sm ghost" type="button" id="iAdd">+ ${L('Add line')}</button>
   <div class="row3">${inp('iDel', 'Delivery, $', old && old.delivery)}${inp('iDis', 'Discount, $', old && old.discount)}${inp('iTax', 'Tax, $', old && old.tax)}</div><p class="mute small">${L('Delivery is free up to 100 miles. Farther: enter the price.')}</p>
   ${inp('iAdr', 'Delivery address', old ? old.to.address : shipTo(o.customer), 'text')}<p class="small" id="iDist" role="status" style="margin:-6px 0 12px"></p>
   <div><b class="small">${L('Prepayment')}</b><div class="filters" style="margin-top:6px">${[...SHARES, ['own', 'Own amount']].map(([k, t]) => `<button class="chip" type="button" data-sh="${k}" aria-pressed="${k === share}">${L(t)}</button>`).join('')}<input id="iDep" type="number" min="0" step="0.01" placeholder="$" aria-label="${L('Own amount')}" value="${esc(share === 'own' ? old.deposit : '')}"${share === 'own' ? '' : ' hidden'}></div></div>
   <div class="row2">${inp('iDue', 'Pay before', old && old.due, 'date')}${inp('iNote', 'Note for the customer', old && old.note, 'text')}</div>
   <div class="isum" id="iSum" aria-live="polite"></div><span class="err" id="iErr" role="alert"></span><button class="btn" type="button" id="iOk">${L('Create invoice')}</button></div>`;
  const v = id => Number($(id).value) || 0, r2 = n => Math.round(n * 100) / 100;
  const read = () => $$('#iL .il').map(r => ({ name: r.querySelector('[data-f=name]').value.trim(), qty: r.querySelector('[data-f=qty]').value, price: r.querySelector('[data-f=price]').value }));
  const total = () => r2(read().reduce((a, l) => a + r2(l.qty * l.price), 0) + v('#iDel') - v('#iDis') + v('#iTax'));
  const dep = () => share === 'own' ? v('#iDep') : shareOf(total(), share);
  const sum = () => { $('#iSum').innerHTML = `<span>${L('Total')}: <b>${usd(total())}</b></span><span>${L('To pay now')}: <b>${usd(dep() || total())}</b></span>`; };
  $('#iAdr').onchange = async () => { const to = $('#iAdr').value.trim(), out = $('#iDist'); out.textContent = to ? L('Checking…') : ''; if (to) { const x = await checkDist(to); if ($('#iAdr') && $('#iAdr').value.trim() === to) out.textContent = x; } }; if ($('#iAdr').value) $('#iAdr').onchange();
  sum(); dm.oninput = sum; $('#iX').onclick = () => dm.close();
  $('#iAdd').onclick = () => { $('#iL').insertAdjacentHTML('beforeend', line({ name: '', qty: 1, price: '' })); sum(); };
  $('#iL').onclick = e => { if (e.target.closest('.q-x')) { e.target.closest('.il').remove(); sum(); } };
  $$('[data-sh]').forEach(b => b.onclick = () => { share = b.dataset.sh; $$('[data-sh]').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#iDep').hidden = share !== 'own'; if (share === 'own') $('#iDep').focus(); sum(); });
  const ok = $('#iOk');
  ok.onclick = async () => {
    const err = m => { $('#iErr').textContent = L(m); }, list = read(); err('');
    if (list.some(l => l.price === '')) return err('Enter a price in every line (0 if it is free).');
    if (share === 'own' && !(dep() > 0 && dep() <= total())) return err('The prepayment must be more than zero and not more than the total.');
    ok.disabled = true;
    try {
      await api(`/api/admin/orders/${o.id}/invoice`, { method: 'POST', body: { lines: list, delivery: v('#iDel'), discount: v('#iDis'), tax: v('#iTax'), deposit: dep(), address: $('#iAdr').value, due: $('#iDue').value, note: $('#iNote').value } });
      await refreshCounts(); dm.close(); redraw(); invoiceView(orderOf(o.id));
    } catch (x) { err(x.message); ok.disabled = false; }
  };
  if (!dm.open) dm.showModal();
}
function invoiceView(o) {
  const dm = $('#edm'), c = o.customer, e = encodeURIComponent, inv = o.invoice; dm.oninput = null;
  const text = quickText('invoice', o), subject = `FenceSets invoice ${inv.number}`;
  dm.innerHTML = `<div class="m-h"><h3>${L('Invoice')} ${esc(inv.number)}</h3><button class="btn sm ghost" type="button" id="rX">${L('Close')}</button></div>
   <iframe class="iv" title="${L('Invoice')} ${esc(inv.number)}" src="/invoice.html?preview=1#${esc(inv.token)}"></iframe>
   <div class="iv-f"><p class="small" id="rP" role="status">${D.customerMail ? `${L('The invoice goes to')}: <b>${esc(c.email)}</b>` : `${L('Gmail is not connected, so the email does not go by itself: Gmail opens with the text ready, press Send there.')} <a href="#crm">${L('Connect Gmail')}</a>`}</p>
   <div class="qk">${D.customerMail ? `<button class="btn" type="button" id="rE">${L('Send by email')}</button>` : `<a class="btn" id="rG" target="_blank" rel="noopener" href="https://mail.google.com/mail/?view=cm&fs=1&to=${e(c.email)}&su=${e(subject)}&body=${e(text)}">${L('Send by email')}</a>`}<button class="btn ghost" type="button" id="rI">${L('Edit')}</button><button class="btn ghost" type="button" id="rS">${L('Send by SMS')}</button><button class="btn ghost" type="button" id="rC">${L('Copy link')}</button></div></div>`;
  const f = $('#edm .iv');
  f.onload = () => { const d = f.contentDocument; new ResizeObserver(() => { f.style.height = d.documentElement.offsetHeight + 'px'; }).observe(d.documentElement); }; // the whole invoice, one scroll
  $('#rX').onclick = () => dm.close(); $('#rI').onclick = () => invoiceForm(o); $('#rS').onclick = () => composer(o, 'sms', 'invoice'); $('#rC').onclick = () => copyText(invUrl(o));
  const g = $('#rG'); if (g) g.onclick = () => { api(`/api/admin/orders/${o.id}/contact`, { method: 'POST', body: { via: 'email', text: subject + '\n' + text } }).then(refreshCounts).catch(x => toast(L(x.message))); };
  const b = $('#rE'); if (b) b.onclick = async () => {
    b.disabled = true; let r; $('#rP').textContent = L('Sending…');
    try { r = await api(`/api/admin/orders/${o.id}/send`, { method: 'POST', body: {} }); } catch (x) { r = { mailError: x.message }; }
    const bad = !!r.mailError; $('#rP').textContent = bad ? mailText(r.mailError) : `✓ ${L('The invoice was sent to')} ${c.email}`;
    $('#rP').className = bad ? 'warn small' : 'note small'; b.textContent = L(bad ? 'Send by email' : 'Send again'); b.disabled = false; refreshCounts().catch(() => {});
  };
  if (!dm.open) dm.showModal(); dm.scrollTop = 0;
}

/* ---------- sections of the panel ---------- */
/* ---------- message texts ---------- */
const TXT = { // id: [name, when the customer gets it]
  confirm: ['Request received', 'Goes by itself right after the request.'], invoice_part: ['Invoice with a prepayment', 'Goes when you send an invoice with a prepayment.'], invoice_full: ['Invoice for the full amount', 'Goes when you send an invoice without a prepayment.'],
  deposit: ['Thank you for the prepayment', 'Goes when you mark the prepayment.'], balance: ['Invoice for the rest', 'Goes after delivery, when a part is still to be paid.'], paid: ['Thank you for the payment', 'Goes when everything is delivered and paid.'], paid_early: ['Paid in full before delivery', 'Goes when the customer paid everything before delivery.'],
  hello: ['First message', 'A ready text for the SMS and Email buttons.'], missed: ['No answer yet', 'A ready text for the SMS and Email buttons.'], invoice: ['Invoice link', 'A ready text for sending the invoice link.'], pay: ['Payment reminder', 'A ready text for the SMS and Email buttons.'], delivery: ['Delivery day', 'A ready text for the SMS and Email buttons.'],
  page: ['Invoice page', 'Texts on the invoice itself. They change on all invoices at once.'],
};
const TXT_G = [['email', 'Emails to customers'], ['quick', 'Quick SMS and email'], ['invoice', 'Invoice']];
const TXT_F = { subject: 'Email subject', title: 'Heading', text: 'Text', button: 'Button', after: 'Text under the table', final: 'Heading of the final invoice', payTitle: 'Heading above the ways to pay', noPay: 'When the ways to pay are not filled in', mention: 'Line under the ways to pay', thanks: 'When everything is paid', terms: 'Text at the bottom (warranty, returns and other terms)' };
const TXT_V = { name: 'Customer name', request: 'Request number', phone: 'Our phone', invoice: 'Invoice number', total: 'Total', due: 'To pay now', paid: 'Paid', balance: 'Balance after the prepayment', link: 'Invoice link' };
const TXT_LONG = ['text', 'after', 'noPay', 'mention', 'thanks', 'terms'];
const textNow = () => D.texts.find(t => t.id === OR.text);
const textChanged = t => { const d = OR.draft[t.id]; return !!d && Object.keys(d).some(k => d[k] !== t.fields[k]); };
let exampleNo = 0, exampleT;
async function showExample() {
  const t = textNow(), box = $('#tEx'), n = ++exampleNo; if (!t || !box) return;
  try {
    const r = await api('/api/admin/texts/example', { method: 'POST', body: { id: t.id, fields: { ...t.fields, ...OR.draft[t.id] } } });
    if (n !== exampleNo || !$('#tEx')) return;
    $('#tErr').textContent = '';
    if (r.html) {
      box.innerHTML = `<p class="small"><span class="mute">${L('Email subject')}:</span> <b>${esc(r.subject)}</b></p><iframe title="${L('Example')}" sandbox="allow-same-origin"></iframe>`;
      const f = box.querySelector('iframe'); f.onload = () => { f.style.height = f.contentDocument.documentElement.offsetHeight + 'px'; }; f.srcdoc = '<!DOCTYPE html><body style="margin:0">' + r.html;
    } else box.innerHTML = t.group === 'quick' ? `<div class="tx-sms">${esc(r.texts.text)}</div>` : facts(Object.keys(t.fields).map(k => [TXT_F[k], esc(r.texts[k] || '—')]));
  } catch (x) { if (n === exampleNo && $('#tErr')) $('#tErr').textContent = textError(x.message); }
}
const textError = m => { const i = m.indexOf(' {'); return i < 0 ? L(m) : `${L(m.slice(0, i))}${m.slice(i)}`; };

const CRM_SECTIONS = {
  texts: {
    title: 'Message texts', sub: 'What customers read in emails, SMS and invoices.', load: async () => { D.texts = (await api('/api/admin/texts')).texts; },
    draw() {
      const t = textNow(), v = { ...t.fields, ...OR.draft[t.id] }, dis = ME.owner ? '' : ' disabled';
      return `<div class="tx"><nav class="panel tx-l">${TXT_G.map(([g, n]) => `<b class="small mute">${L(n)}</b>${D.texts.filter(x => x.group === g).map(x => `<button type="button" data-tx="${x.id}" aria-pressed="${x.id === t.id}">${L(TXT[x.id][0])}${textChanged(x) ? ' <i>•</i>' : ''}</button>`).join('')}`).join('')}</nav>
       <div class="panel cf tx-e"><div><h3>${L(TXT[t.id][0])}</h3><p class="mute small">${L(TXT[t.id][1])}</p></div>
        ${t.group === 'invoice' ? `<p class="note small">${L('The text about how to pay (Zelle, check, bank transfer) is in')} <a href="#crm">${L('Invoices & email')}</a>.</p>` : ''}
        ${Object.keys(t.fields).map(k => `<label class="af">${L(TXT_F[k])}${TXT_LONG.includes(k) ? `<textarea data-tf="${k}" rows="${k === 'text' ? 6 : k === 'after' ? 6 : 3}" maxlength="3000"${dis}>${esc(v[k])}</textarea>` : `<input data-tf="${k}" maxlength="200" value="${esc(v[k])}"${dis}>`}</label>`).join('')}
        ${ME.owner ? `<div><b class="small">${L('Insert from the request')}</b><div class="filters" style="margin-top:6px">${t.vars.map(k => `<button class="chip" type="button" data-tv="${k}">${L(TXT_V[k])}</button>`).join('')}</div><p class="mute small">${L('Words in braces, like {name}, are replaced with the data of the customer. Customers are in the USA: write in English.')}</p></div>
        <span class="err" id="tErr" role="alert"></span><div class="qk"><button class="btn" type="button" id="tS">${L('Save')}</button><button class="btn ghost" type="button" id="tR">${L('Return the standard text')}</button></div>` : `<span class="err" id="tErr" role="alert"></span><p class="note small">${L('Only the owner can change this.')}</p>`}</div>
       <div class="panel tx-p"><h3>${L('Example')}</h3><p class="mute small">${L('This is how the customer sees it. The name and sums are invented.')}</p><div id="tEx"></div></div></div>`;
    },
    bind() {
      let last = $('[data-tf=text]') || $('[data-tf]'); last.setSelectionRange(last.value.length, last.value.length);
      const t = textNow(), keep = () => { OR.draft[t.id] = Object.fromEntries($$('[data-tf]').map(x => [x.dataset.tf, x.value])); clearTimeout(exampleT); exampleT = setTimeout(showExample, 350); };
      $$('[data-tf]').forEach(x => { x.onfocus = () => { last = x; }; x.oninput = () => { last = x; keep(); }; });
      $$('[data-tv]').forEach(b => b.onmousedown = e => e.preventDefault()); // the cursor stays in the field
      $$('[data-tv]').forEach(b => b.onclick = () => { const on = document.activeElement; if (on && on.dataset.tf) last = on; last.focus(); last.setRangeText(`{${b.dataset.tv}}`, last.selectionStart, last.selectionEnd, 'end'); keep(); });
      $$('[data-tx]').forEach(b => b.onclick = () => { clearTimeout(exampleT); OR.text = b.dataset.tx; redraw(); if (innerWidth <= 760) $('.tx-e').scrollIntoView(); });
      showExample(); if (!ME.owner) return;
      const s = $('#tS');
      s.onclick = async () => {
        s.disabled = true;
        try { D.texts = (await api('/api/admin/texts', { method: 'PUT', body: { id: t.id, fields: { ...t.fields, ...OR.draft[t.id] } } })).texts; delete OR.draft[t.id]; toast(L('Saved.')); if (cur === 'texts') redraw(); }
        catch (x) { $('#tErr').textContent = textError(x.message); s.disabled = false; }
      };
      $('#tR').onclick = () => { OR.draft[t.id] = { ...t.standard }; redraw(); toast(L('The standard text is back. Press Save.')); };
    },
  },
  client: {
    title: 'Customer', load: () => refreshCounts(),
    draw() {
      const o = D.orders && orderOf(OR.open), from = SECTIONS[OR.from];
      $('#sub').innerHTML = `<a href="#${OR.from}">← ${L(from.title)}</a>`;
      $$('[data-go]').forEach(b => b.setAttribute('aria-current', b.dataset.go === OR.from));
      return o ? clientPage(o) : `<p class="mute">${L('This request was not found.')}</p>`;
    },
    bind: () => bindRows(),
  },
  waiting: {
    title: 'Waiting over 1 hour', sub: 'Customers who wait for our answer. The longest wait is first.', crmList: true, load: () => refreshCounts(),
    draw() {
      const opts = [0, 1, 3, 5, 7];
      return `<div class="filters" style="margin-bottom:12px">${opts.map(d => `<button class="chip" type="button" data-wd="${d}" aria-pressed="${OR.days === d}">${d ? `${d}+ ${L('days')}` : L('Over 1 hour')} (${waiting(d).length})</button>`).join('')}<label class="wd">${L('From')} <input type="number" id="wD" min="1" max="365" value="${opts.includes(OR.days) ? '' : OR.days}" placeholder="…"> ${L('days')}</label></div>${rows(waiting(OR.days))}`;
    },
    bind() { bindRows(); $$('[data-wd]').forEach(b => b.onclick = () => { OR.days = +b.dataset.wd; redraw(); }); $('#wD').onchange = e => { OR.days = Math.max(0, Math.floor(+e.target.value || 0)); redraw(); }; },
  },
  orders: {
    title: 'All requests', sub: 'Quote requests from the website. Nothing is charged online.', crmList: true, load: () => refreshCounts(),
    draw() {
      const f = OR.filter, list = D.orders.filter(o => f === 'all' || (f === 'open' ? !['Delivered', 'Cancelled'].includes(o.status) : o.status === f));
      return `<div class="filters" style="margin-bottom:12px">${[['open', L('Open requests')], ['all', L('All')], ...D.statuses.map(s => [s, stName(s)])].map(([k, t]) => `<button class="chip" type="button" data-of="${esc(k)}" aria-pressed="${k === f}">${esc(t)}</button>`).join('')}</div>${rows(list)}`;
    },
    bind() { bindRows(); $$('[data-of]').forEach(b => b.onclick = () => { OR.filter = b.dataset.of; redraw(); }); },
  },
  ...Object.fromEntries(CRM_ST.slice(0, 5).map(([k, s, t]) => [k, {
    title: t, crmList: true, load: () => refreshCounts(), sub: { Callback: 'Customers to call or write back to.', Delivery: 'Orders on the way. The mark shows if they are paid.', Delivered: 'The mark shows who still has to pay.' }[s] || '',
    draw: () => { const p = ['Delivery', 'Delivered'].includes(s); return (p ? payFilter() : '') + rows(D.orders.filter(o => o.status === s && (!p || byPay(o)))); }, bind: bindRows,
  }])),
  crm: {
    title: 'Invoices & email', sub: 'Where new requests are sent and how customers pay.', load: async () => { D.crm = await api('/api/admin/crm'); },
    draw() {
      const s = D.crm, dis = ME.owner ? '' : ' disabled';
      const step = (n, x) => `<li>${L(x)}</li>`;
      return `<div class="duo"><div class="panel cf"><h3>${L('Email')}</h3><p class="${s.mail ? 'note' : 'warn'} small">${L(s.gmail ? 'Gmail is connected. Customers and you get emails by themselves.' : s.customerMail ? 'Email is connected.' : s.mail ? 'Only your own notifications work. Connect Gmail to write to customers.' : 'Gmail is not connected yet, so emails are not sent. Requests are saved here anyway.')}</p>
        <label class="af">${L('Send new requests to')}<input id="cE" type="email" maxlength="160" value="${esc(s.notify_email || s.notify_to)}"${dis}></label>
        ${ME.owner ? `<details class="gm"${s.gmail ? '' : ' open'}><summary>${L('How to connect Gmail')}</summary><ol>${step(1, 'Open script.google.com while signed in to the Gmail that should send the emails. Press "New project".')}${step(2, 'Delete everything there, paste the code below and save (Ctrl+S or ⌘S).')}${step(3, 'Press Deploy → New deployment → the gear → Web app.')}${step(4, 'Set "Execute as: Me" and "Who has access: Anyone". Press Deploy and allow access.')}${step(5, 'Copy the Web app URL, paste it below, save and send a test email.')}</ol>
        <div class="qk"><button class="btn sm ghost" type="button" id="cG">${L('Copy the code')}</button><a class="btn sm ghost" href="https://script.google.com/home" target="_blank" rel="noopener">${L('Open script.google.com')}</a></div><textarea rows="5" readonly class="mono small" aria-label="${L('Copy the code')}">${esc(s.gmail_script)}</textarea><p class="mute small">${L('Do not show this code to anyone: it has your private key.')}</p></details>
        <label class="af">${L('Web app URL')}<input id="cU" maxlength="400" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(s.gmail_url)}"></label>` : ''}</div>
        <div class="panel cf"><h3>${L('Payment')}</h3><h4>${L('Online payment')}</h4><p class="${s.online && !s.onlineTest ? 'note' : 'warn'} small">${L(s.onlineTest ? 'Stripe is in test mode: no real money is taken.' : s.online ? 'Stripe is connected. The invoice has a Pay button.' : 'Stripe is not connected yet: the STRIPE_SECRET_KEY key is missing in Railway. The invoice shows the text below instead of the Pay button.')}</p>
        <h4>${L('Other ways to pay')}</h4><p class="mute small">${L('Customers see this text on the invoice. For example: Zelle, check or bank transfer.')}</p><textarea id="cP" rows="4" maxlength="2000" aria-label="${L('Other ways to pay')}"${dis}>${esc(s.pay_info)}</textarea></div></div>
        ${ME.owner ? `<div class="qk" style="margin-top:14px"><button class="btn sm" type="button" id="cS">${L('Save')}</button><button class="btn sm ghost" type="button" id="cT">${L('Send a test email')}</button></div><p class="small" id="cR" role="status" hidden></p>` : `<p class="note small">${L('Only the owner can change this.')}</p>`}`;
    },
    bind() {
      if (!ME.owner) return;
      const save = async () => { D.crm = await api('/api/admin/crm', { method: 'PUT', body: { notify_email: $('#cE').value, pay_info: $('#cP').value, gmail_url: $('#cU').value.trim() } }); };
      $('#cS').onclick = async () => { try { await save(); toast(L('Saved.')); redraw(); } catch (x) { toast(L(x.message)); } };
      const say = (x, good) => { const p = $('#cR'); if (p) { p.hidden = false; p.className = (good ? 'note' : 'warn') + ' small'; p.textContent = x; } }; // stays on the screen
      $('#cT').onclick = async e => {
        const b = e.currentTarget; b.disabled = true; say(L('Sending…'), true);
        try { await save(); const r = await api('/api/admin/crm/test', { method: 'POST', body: {} }); redraw(); say(`✓ ${L('Test email sent to')} ${r.to}. ${L('Look in the inbox and in Spam.')}`, true); } catch (x) { say(mailText(x.message)); b.disabled = false; }
      };
      $('#cG').onclick = () => copyText(D.crm.gmail_script);
    },
  },
};

Object.assign(ADMIN_RU, {
  'Waiting over 1 hour': 'Ждут больше часа', 'All requests': 'Все заявки', 'New': 'Новый', 'Callback': 'Обратная связь', 'Awaiting payment': 'Ждём оплату', 'Delivery': 'На доставку', 'Delivered': 'Доставлено', 'Cancelled': 'Отказ', 'Invoices & email': 'Инвойсы и email',
  'New request from the website': 'Новая заявка с сайта', 'd': 'дн.', 'h': 'ч', 'min': 'мин', 'pcs': 'шт.', 'days': 'дней', 'From': 'От', 'Over 1 hour': 'Больше часа', 'See the message': 'Смотрите сообщение',
  'Paid': 'Оплачено', 'Prepaid': 'Предоплата', 'Not paid': 'Не оплачено', 'Paid in full': 'Оплачено полностью', 'Not paid in full': 'Не оплачено полностью', 'Payment': 'Оплата', 'Waiting': 'Ждёт', 'Last contact': 'Последний контакт',
  'Call': 'Позвонить', 'SMS': 'SMS', 'Email': 'Email', 'Invoice': 'Инвойс', 'Prepayment': 'Предоплата', 'Send by SMS': 'Отправить по SMS', 'Send by email': 'Отправить на email', 'Open': 'Открыть', 'Copy link': 'Копировать ссылку', 'Make a new one': 'Сделать новый', 'Make an invoice': 'Сделать инвойс',
  'Note': 'Заметка', 'For the team only (e.g. asked to call on Friday)': 'Только для команды (например: просил позвонить в пятницу)', 'Save note': 'Сохранить заметку', 'Write a note first.': 'Сначала напишите заметку.', 'The call is in the history.': 'Звонок записан в историю.', 'Saved in the history.': 'Записано в историю.', 'Email sent.': 'Письмо отправлено.',
  'How much did the customer pay, $?': 'Сколько клиент заплатил, $?', 'Enter the amount as a number.': 'Введите сумму числом.', 'Copied.': 'Скопировано.', 'Copy:': 'Скопируйте:',
  'First message': 'Первое сообщение', 'No answer yet': 'Не дозвонились', 'Payment reminder': 'Напомнить об оплате', 'Close': 'Закрыть', 'Subject': 'Тема', 'Message': 'Сообщение', 'Send': 'Отправить', 'Open in Gmail': 'Открыть в Gmail', 'Open in the mail app': 'Открыть в почте', 'Open in Messages': 'Открыть в Сообщениях', 'Copy text': 'Копировать текст',
  'Your app opens with the text ready. Press Send there.': 'Откроется ваше приложение с готовым текстом. Нажмите там «Отправить».',
  'The invoice does not say how to pay yet. Add it in "Invoices & email".': 'В инвойсе пока не написано, как платить. Добавьте это в разделе «Инвойсы и email».', 'The earlier invoice stops working when you create a new one.': 'Когда вы создадите новый инвойс, старый перестанет работать.',
  'Product or service': 'Товар или услуга', 'Quantity': 'Кол-во', 'Price': 'Цена', 'Add line': 'Добавить строку', 'Delivery, $': 'Доставка, $', 'Discount, $': 'Скидка, $', 'Tax, $': 'Налог, $', 'Delivery address': 'Адрес доставки', 'To pay now': 'Оплатить сейчас', 'Full amount': 'Всю сумму', 'Own amount': 'Своя сумма', 'Pay before': 'Оплатить до', 'Note for the customer': 'Заметка для клиента', 'Create invoice': 'Создать инвойс', 'Total': 'Итого',
  'Enter a price in every line (0 if it is free).': 'Укажите цену в каждой строке (0, если бесплатно).', 'The prepayment must be more than zero and not more than the total.': 'Предоплата должна быть больше нуля и не больше итога.', 'Every invoice line needs a name.': 'У каждой строки должно быть название.', 'The invoice total must be more than zero.': 'Итог инвойса должен быть больше нуля.', 'Add at least one line to the invoice.': 'Добавьте хотя бы одну строку.',
  'Invoice is ready': 'Инвойс готов', 'Send it to the customer': 'Отправьте клиенту', 'Customers who wait for our answer. The longest wait is first.': 'Клиенты, которые ждут нашего ответа. Сверху те, кто ждёт дольше всех.', 'Customers to call or write back to.': 'Клиенты, которым нужно перезвонить или написать.', 'Orders on the way. The mark shows if they are paid.': 'Заказы на доставке. Метка показывает, оплачен ли заказ.', 'The mark shows who still has to pay.': 'Метка показывает, кто ещё должен оплатить.',
  'Where new requests are sent and how customers pay.': 'Куда приходят новые заявки и как клиенты платят.', 'Email about new requests': 'Письма о новых заявках', 'Email is connected.': 'Почта подключена.', 'Email is not connected yet: the RESEND_API_KEY key is missing in Railway. Requests are saved here anyway.': 'Почта ещё не подключена: в Railway нет ключа RESEND_API_KEY. Заявки всё равно сохраняются здесь.', 'Send to': 'Куда отправлять', 'How to pay': 'Как оплатить',
  'Customers see this text on the invoice. For example: Zelle, check or bank transfer.': 'Этот текст клиент видит в инвойсе. Например: Zelle, чек или банковский перевод.', 'Send a test email': 'Отправить тестовое письмо', 'Test email sent to': 'Тестовое письмо отправлено на', 'Only the owner can change this.': 'Это может менять только владелец.', 'Saved.': 'Сохранено.', 'Please enter a valid email.': 'Введите правильный email.', 'Email is not connected yet.': 'Почта ещё не подключена.',
  'There is no price yet. Open the invoice and enter the products and prices.': 'Цены пока нет. Откройте инвойс и впишите товары и цены.', 'Free up to 100 miles. Farther: enter the price.': 'До 100 миль бесплатно. Дальше: впишите цену.', 'Send the invoice': 'Отправить инвойс', 'Edit': 'Редактировать', 'Only create': 'Только создать',
  'The invoice was sent to the customer.': 'Инвойс отправлен клиенту.', 'Saved, but the email was not sent': 'Сохранено, но письмо не отправлено', 'Saved. The email was sent to the customer.': 'Сохранено. Письмо отправлено клиенту.',
  'The order is finished?': 'Заказ завершён?', 'The customer gets a thank-you email.': 'Клиент получит письмо с благодарностью.', 'The customer gets the invoice for the rest of the amount.': 'Клиент получит инвойс на остаток суммы.', 'Yes, send the email': 'Да, отправить письмо', 'Only change the status': 'Только сменить статус', 'The money has arrived?': 'Деньги пришли?', 'Only mark as paid': 'Только отметить оплату',
  'Gmail is connected. Customers and you get emails by themselves.': 'Gmail подключён. Письма вам и клиентам уходят сами.', 'Only your own notifications work. Connect Gmail to write to customers.': 'Работают только уведомления вам. Чтобы писать клиентам, подключите Gmail.', 'Gmail is not connected yet, so emails are not sent. Requests are saved here anyway.': 'Gmail ещё не подключён, поэтому письма не уходят. Заявки всё равно сохраняются здесь.',
  'Send new requests to': 'Куда присылать новые заявки', 'How to connect Gmail': 'Как подключить Gmail', 'Open script.google.com while signed in to the Gmail that should send the emails. Press "New project".': 'Войдите в тот Gmail, с которого должны уходить письма, и откройте script.google.com. Нажмите «Новый проект» (New project).', 'Delete everything there, paste the code below and save (Ctrl+S or ⌘S).': 'Удалите всё, что там есть, вставьте код ниже и сохраните (⌘S или Ctrl+S).', 'Press Deploy → New deployment → the gear → Web app.': 'Нажмите «Начать развертывание» (Deploy) → «Новое развертывание» (New deployment) → шестерёнку → «Веб-приложение» (Web app).', 'Set "Execute as: Me" and "Who has access: Anyone". Press Deploy and allow access.': 'Выберите запуск «От моего имени» (Me) и доступ «Все» (Anyone). Нажмите Deploy и разрешите доступ.', 'Copy the Web app URL, paste it below, save and send a test email.': 'Скопируйте URL веб-приложения, вставьте его ниже, сохраните и отправьте тестовое письмо.',
  'Copy the code': 'Скопировать код', 'Open script.google.com': 'Открыть script.google.com', 'Do not show this code to anyone: it has your private key.': 'Никому не показывайте этот код: в нём ваш личный ключ.', 'Web app URL': 'URL веб-приложения', 'Online payment': 'Оплата онлайн', 'Stripe is in test mode: no real money is taken.': 'Stripe в тестовом режиме: настоящие деньги не списываются.', 'Stripe is connected. The invoice has a Pay button.': 'Stripe подключён. В инвойсе есть кнопка оплаты.', 'Stripe is not connected yet: the STRIPE_SECRET_KEY key is missing in Railway. The invoice shows the text below instead of the Pay button.': 'Stripe ещё не подключён: в Railway нет ключа STRIPE_SECRET_KEY. Вместо кнопки оплаты клиент видит в инвойсе текст ниже.', 'Other ways to pay': 'Другие способы оплаты',
  'Gmail did not answer. Check the script: access must be "Anyone".': 'Gmail не ответил. Проверьте скрипт: доступ должен быть «Все» (Anyone).', 'Make an invoice first.': 'Сначала сделайте инвойс.', 'The customer email looks wrong.': 'Похоже, в email клиента ошибка.', 'This invoice is already paid.': 'Этот инвойс уже оплачен.', 'The Gmail link must look like https://script.google.com/macros/s/…/exec': 'Ссылка Gmail должна выглядеть так: https://script.google.com/macros/s/…/exec', 'Email to customers is not connected yet.': 'Письма клиентам ещё не подключены.',
  'Items and invoice': 'Товары и инвойс', 'Requests of the customer': 'Заявки клиента', 'Product': 'Товар', 'Color': 'Цвет', 'Documents and photos': 'Документы и фото', 'Nothing here yet. The invoice and yard photos will be here.': 'Пока пусто. Здесь будут инвойс и фото двора.', 'Contacts': 'Контакты', 'Phone': 'Телефон', 'Copy': 'Копировать', 'Order': 'Заказ', 'Left to pay': 'Осталось оплатить', 'Not yet': 'Ещё не было', 'This request was not found.': 'Заявка не найдена.', 'Customer': 'Клиент',
  'Open the invoice': 'Открыть инвойс', 'Products and prices are already filled in. Check them, add the prepayment and create the invoice.': 'Товары и цены уже заполнены. Проверьте, укажите предоплату и создайте инвойс.', 'Delivery is free up to 100 miles. Farther: enter the price.': 'Доставка до 100 миль бесплатно. Дальше: впишите цену.',
  'The invoice goes to': 'Инвойс уйдёт на почту', 'Gmail is not connected, so the email does not go by itself: Gmail opens with the text ready, press Send there.': 'Gmail не подключён, поэтому письмо само не уходит: откроется Gmail с готовым текстом, нажмите там «Отправить».', 'Connect Gmail': 'Подключить Gmail', 'Sending…': 'Отправляем…', 'The email was not sent': 'Письмо не отправлено', 'The invoice was sent to': 'Инвойс отправлен на', 'Send again': 'Отправить ещё раз',
  'Message texts': 'Тексты сообщений', 'What customers read in emails, SMS and invoices.': 'Что клиенты читают в письмах, SMS и инвойсах.', 'Emails to customers': 'Письма клиентам', 'Quick SMS and email': 'Быстрые SMS и email', 'Example': 'Пример',
  'Request received': 'Заявка получена', 'Goes by itself right after the request.': 'Уходит само сразу после заявки.', 'Invoice with a prepayment': 'Инвойс с предоплатой', 'Goes when you send an invoice with a prepayment.': 'Уходит, когда вы отправляете инвойс с предоплатой.', 'Invoice for the full amount': 'Инвойс на всю сумму', 'Goes when you send an invoice without a prepayment.': 'Уходит, когда вы отправляете инвойс без предоплаты.',
  'Thank you for the prepayment': 'Спасибо за предоплату', 'Goes when you mark the prepayment.': 'Уходит, когда вы отмечаете предоплату.', 'Invoice for the rest': 'Инвойс на остаток', 'Goes after delivery, when a part is still to be paid.': 'Уходит после доставки, если осталось доплатить.', 'Thank you for the payment': 'Спасибо за оплату', 'Goes when everything is delivered and paid.': 'Уходит, когда всё доставлено и оплачено.', 'Paid in full before delivery': 'Оплачено всё до доставки', 'Goes when the customer paid everything before delivery.': 'Уходит, когда клиент оплатил всё ещё до доставки.',
  'A ready text for the SMS and Email buttons.': 'Готовый текст для кнопок SMS и Email.', 'Invoice link': 'Ссылка на инвойс', 'A ready text for sending the invoice link.': 'Готовый текст, чтобы отправить ссылку на инвойс.', 'Delivery day': 'День доставки', 'Invoice page': 'Страница инвойса', 'Texts on the invoice itself. They change on all invoices at once.': 'Тексты в самом инвойсе. Меняются сразу во всех инвойсах.',
  'Email subject': 'Тема письма', 'Heading': 'Заголовок', 'Text': 'Текст', 'Button': 'Кнопка', 'Text under the table': 'Текст под таблицей', 'Heading of the final invoice': 'Заголовок инвойса на остаток', 'Heading above the ways to pay': 'Заголовок над способами оплаты', 'When the ways to pay are not filled in': 'Если способы оплаты не заполнены', 'Line under the ways to pay': 'Строка под способами оплаты', 'When everything is paid': 'Когда всё оплачено', 'Text at the bottom (warranty, returns and other terms)': 'Текст внизу (гарантия, возврат и другие условия)',
  'Customer name': 'Имя клиента', 'Request number': 'Номер заявки', 'Our phone': 'Наш телефон', 'Invoice number': 'Номер инвойса', 'Balance after the prepayment': 'Остаток после предоплаты', 'Insert from the request': 'Вставить из заявки', 'Words in braces, like {name}, are replaced with the data of the customer. Customers are in the USA: write in English.': 'Слова в скобках, например {name}, заменяются данными клиента. Клиенты в США, поэтому пишите на английском.',
  'Return the standard text': 'Вернуть стандартный текст', 'The standard text is back. Press Save.': 'Стандартный текст возвращён. Нажмите «Сохранить».', 'This is how the customer sees it. The name and sums are invented.': 'Так это увидит клиент. Имя и суммы выдуманы.', 'The text about how to pay (Zelle, check, bank transfer) is in': 'Текст о том, как платить (Zelle, чек, перевод), находится в разделе',
  'This field cannot be empty.': 'Это поле не может быть пустым.', 'This text is too long.': 'Этот текст слишком длинный.', 'This word in braces does not work here:': 'Это слово в скобках здесь не работает:',
  'Look in the inbox and in Spam.': 'Посмотрите во «Входящих» и в «Спаме».', 'Google did not answer in 30 seconds. Please try again.': 'Google не ответил за 30 секунд. Попробуйте ещё раз.', 'The code in the Google script is not the code from this page. Copy the code again, save it there and make a new deployment.': 'Код в скрипте Google не совпадает с кодом на этой странице. Скопируйте код заново, сохраните его там и сделайте новое развертывание.',
  'The deployed script is empty or old. Save the code in Google and make a new deployment.': 'Развёрнут пустой или старый скрипт. Сохраните код в Google и сделайте новое развертывание.', 'Google does not let the website in. In the deployment set "Who has access: Anyone".': 'Google не пускает сайт. В развертывании выберите «У кого есть доступ»: «Все».', 'Google does not find this script. Copy the Web app URL from the deployment again.': 'Google не находит этот скрипт. Скопируйте URL веб-приложения из развертывания заново.',
  'Fix': 'Исправить', 'The correct email of the customer:': 'Правильный email клиента:', 'The email is fixed. Letters will go to the new address.': 'Email исправлен. Письма будут уходить на новый адрес.',
  'Open the map': 'Открыть на карте', 'Distance': 'Расстояние', 'Check 100 miles': 'Проверить 100 миль', 'Checking…': 'Проверяю…', 'about': 'около', 'miles in a straight line': 'миль по прямой', 'by the full address': 'по полному адресу', 'by ZIP code only': 'только по ZIP',
  'Free delivery': 'Доставка бесплатно', 'Over 100 miles, the customer pays for delivery': 'Больше 100 миль, доставку платит клиент', 'ZIP code not found, check the map': 'ZIP не найден, проверьте по карте', 'Add the ZIP code at the end of the address.': 'Добавьте ZIP в конец адреса.', '90° corners': 'Углы 90°', 'Calculated as': 'Считал как', 'Homeowner': 'Домовладелец',
});

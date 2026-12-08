/* Shared: header, footer, cart, API, prices. Requires catalog.js + data.js. */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function track(event, data = {}) { (window.dataLayer = window.dataLayer || []).push({ event, ...data }); }

function toast(msg, link) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = esc(msg) + (link ? ` <a href="${link[1]}">${esc(link[0])}</a>` : '');
  t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 4500);
}

/* ---------- API ---------- */
async function api(path, opts = {}) {
  const r = await fetch(CONFIG.api + path, { credentials: 'include', ...opts,
    headers: { Accept: 'application/json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  let data = {}; try { data = await r.json(); } catch (e) { }
  if (!r.ok) throw Object.assign(new Error(data.error || `Request failed (${r.status})`), { status: r.status });
  return data;
}

/* ---------- prices: retail only if approved by the owner; contractor prices only for approved contractors ---------- */
const Prices = {
  data: null,
  async load() {
    if (this.data) return this.data;
    try { this.data = await api('/api/prices'); } catch (e) { this.data = { retail: {}, basis: 'retail', offline: true }; }
    return this.data;
  },
  of(sku) {
    const d = this.data || {};
    if (d.contractor && d.contractor[sku] != null) return { value: d.contractor[sku], kind: 'contractor' };
    if (d.retail && d.retail[sku] != null) return { value: d.retail[sku], kind: 'retail' };
    return null;
  },
  label(sku, unit = '') {
    const p = this.of(sku);
    if (!p) return `<span class="price-q">Request a Quote</span>`;
    return `${usd(p.value)}${unit ? ` <small>${unit}</small>` : ''}${p.kind === 'contractor' ? ' <span class="tag">Contractor price</span>' : ''}`;
  },
};

/* ---------- cart (browser only; prices are re-checked by the server) ---------- */
const CART_KEY = 'fs_cart_v2';
const Cart = {
  get() { try { return (JSON.parse(localStorage.getItem(CART_KEY)) || []).filter(x => ITEM(x.sku)); } catch (e) { return []; } },
  save(c) { localStorage.setItem(CART_KEY, JSON.stringify(c)); this.badge(); },
  add(sku, qty, color) {
    const c = this.get(), it = ITEM(sku); if (!it) return;
    color = it.colorRequired ? color : null;
    const ex = c.find(x => x.sku === sku && (x.color || null) === color);
    if (ex) ex.qty = Math.min(9999, ex.qty + qty); else c.push({ sku, qty, color });
    this.save(c); track('add_to_cart', { sku, qty, color });
  },
  set(i, qty) { const c = this.get(); if (!c[i]) return; c[i].qty = Math.max(1, Math.min(9999, Math.floor(qty) || 1)); this.save(c); },
  remove(i) { const c = this.get(); c.splice(i, 1); this.save(c); },
  clear() { this.save([]); },
  count() { return this.get().reduce((a, x) => a + x.qty, 0); },
  badge() { $$('.cart-n').forEach(e => { const n = this.count(); e.textContent = n; e.hidden = !n; }); },
};

/* ---------- header & footer ---------- */
const LOGO = '<a class="brand" href="index.html" aria-label="FenceSets home"><img src="img/logo.svg" alt=""><span class="bt">Fence<em>Sets</em></span></a>';
const CART_ICON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L22 7H6"/></svg>';
function renderChrome(active) {
  const nav = [['shop.html', 'Shop', 'shop'], ['contractors.html', 'Contractors', 'contractors'], ['support.html', 'Support', 'support'], ['account.html', 'Account', 'account']];
  const h = $('#hdr');
  if (h) h.innerHTML = `<div class="wrap hbar">${LOGO}
  <nav class="nav" aria-label="Main">${nav.map(([u, t, k]) => `<a href="${u}"${k === active ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
  <a class="cartbtn" href="cart.html" aria-label="Cart"${active === 'cart' ? ' aria-current="page"' : ''}>${CART_ICON}<span class="cart-n" hidden>0</span></a></div>`;
  const f = $('#ftr');
  if (f) f.innerHTML = `<div class="wrap fgrid">
  <div>${LOGO}<p class="mute small" style="margin-top:12px">Complete composite fence kits.<br>One kit = one 6-foot section.</p>
   <p class="small" style="margin-top:12px"><a href="tel:${CONFIG.tel}">${CONFIG.phone}</a><br><a href="mailto:${CONFIG.email}">${CONFIG.email}</a></p></div>
  <div><h4>Shop</h4>${CATALOG.categories.map(c => `<a href="shop.html?cat=${c.id}">${c.name}</a>`).join('')}<a href="gates.html">Fence Gates</a><a href="calculator.html">Fence Calculator</a></div>
  <div><h4>Contractors</h4><a href="contractors.html">Contractor Program</a><a href="contractors.html#apply">Apply</a><a href="account.html">Contractor Sign In</a><a href="${CONFIG.catalogPdf}" target="_blank" rel="noopener">Catalog (PDF)</a></div>
  <div><h4>Support</h4><a href="support.html#install">Installation</a><a href="support.html#shipping">Shipping</a><a href="support.html#warranty">Warranty</a><a href="support.html#returns">Returns</a><a href="support.html#faq">FAQ</a><a href="support.html#contact">Contact Us</a></div>
 </div><div class="wrap fbot small mute">© ${new Date().getFullYear()} FenceSets · a brand of United Source Group LLC · ${CONFIG.address}</div>`;
  Cart.badge();
}

/* ---------- color picker (exactly the four official board colors) ---------- */
const COLOR_NOTE = 'Printed colors are a guide. Ask for a sample board.';
const swatches = (sel, name = 'color') => `<div class="sw" role="radiogroup" aria-label="Board color">${CATALOG.colors.map(c =>
  `<label class="swc" title="${c.name}"><input type="radio" name="${name}" value="${c.name}"${sel === c.name ? ' checked' : ''}><i style="background:${c.hex} url(${c.swatch}) center/cover"></i><span>${c.name}</span></label>`).join('')}</div>`;
const dots = () => `<div class="dots" aria-label="4 board colors">${CATALOG.colors.map(c => `<i style="background:${c.hex}" title="${c.name}"></i>`).join('')}</div>`;

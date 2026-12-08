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

/* ---------- quote: one product straight to the request form (no cart) ---------- */
function goQuote(sku, qty, color, note) {
  const q = new URLSearchParams({ sku, qty: String(qty || 1) });
  if (color) q.set("color", color);
  if (note) q.set("note", note);
  track("start_quote", { sku, qty, color });
  location.href = "quote.html?" + q;
}

/* ---------- header & footer ---------- */
const LOGO = '<a class="brand" href="index.html" aria-label="FenceSets home"><img src="img/logo.svg" alt=""><span class="bt">Fence<em>Sets</em></span></a>';
function renderChrome(active) {
  const nav = [['index.html', 'Home', 'home'], ['diy.html', 'DIY', 'diy'], ['contractors.html', 'Contractors', 'contractors'], ['support.html', 'Support', 'support']];
  const h = $('#hdr');
  if (h) h.innerHTML = `<div class="wrap hbar">${LOGO}
  <nav class="nav" aria-label="Main">${nav.map(([u, t, k]) => `<a href="${u}"${k === active ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
  <a class="btn sm qbtn" href="quote.html"${active === 'quote' ? ' aria-current="page"' : ''}>Get Quote</a></div>`;
  const f = $('#ftr');
  if (f) f.innerHTML = `<div class="wrap fgrid">
  <div>${LOGO}<p class="mute small" style="margin-top:12px">Complete composite fence kits.<br>One kit = one 6-foot section.</p>
   <p class="small" style="margin-top:12px"><a href="tel:${CONFIG.tel}">${CONFIG.phone}</a><br><a href="mailto:${CONFIG.email}">${CONFIG.email}</a></p></div>
  <div><h4>Shop</h4><a href="diy.html">DIY</a><a href="shop.html">All Fence Kits</a>${CATALOG.categories.map(c => `<a href="shop.html?cat=${c.id}">${c.name}</a>`).join('')}<a href="gates.html">Fence Gates</a><a href="calculator.html">Fence Calculator</a><a href="quote.html">Get a Quote</a></div>
  <div><h4>Contractors</h4><a href="contractors.html">Contractor Program</a><a href="contractors.html#apply">Apply</a><a href="${CONFIG.catalogPdf}" target="_blank" rel="noopener">Catalog (PDF)</a></div>
  <div><h4>Support</h4><a href="support.html#install">Installation</a><a href="support.html#shipping">Shipping</a><a href="support.html#warranty">Warranty</a><a href="support.html#returns">Returns</a><a href="support.html#faq">FAQ</a><a href="support.html#contact">Contact Us</a></div>
 </div><div class="wrap fbot small mute">© ${new Date().getFullYear()} FenceSets · a brand of United Source Group LLC · ${CONFIG.address}</div>`;
}

/* ---------- color picker (exactly the four official board colors) ---------- */
const COLOR_NOTE = 'Printed colors are a guide. Ask for a sample board.';
const swatches = (sel, name = 'color') => `<div class="sw" role="radiogroup" aria-label="Board color">${CATALOG.colors.map(c =>
  `<label class="swc" title="${c.name}"><input type="radio" name="${name}" value="${c.name}"${sel === c.name ? ' checked' : ''}><i style="background:${c.hex} url(${c.swatch}) center/cover"></i><span>${c.name}</span></label>`).join('')}</div>`;
const dots = () => `<div class="dots" aria-label="4 board colors">${CATALOG.colors.map(c => `<i style="background:${c.hex}" title="${c.name}"></i>`).join('')}</div>`;

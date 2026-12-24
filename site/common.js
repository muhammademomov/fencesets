/* Shared: header, footer, API, prices, content helpers. Requires catalog.js, content.js, data.js. */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function track(event, data = {}) { (window.dataLayer = window.dataLayer || []).push({ event, ...data }); if (window.gtag) { gtag('event', event, data); if (event === 'quote_request') gtag('event', 'generate_lead'); } }

function toast(msg, link) {
  let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = esc(msg) + (link ? ` <a href="${link[1]}">${esc(link[0])}</a>` : '');
  t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 4500);
}

/* ---------- API ---------- */
async function api(path, opts = {}) {
  const r = await fetch(CONFIG.api + path, { credentials: 'include', ...opts,
    headers: { Accept: 'application/json', ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(path.startsWith('/api/admin/') ? { 'X-FS-Admin': '1' } : {}), ...(opts.headers || {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined });
  let data = {}; try { data = await r.json(); } catch (e) { }
  if (!r.ok) throw Object.assign(new Error(data.error || `Request failed (${r.status})`), { status: r.status, data });
  return data;
}

/* ---------- prices: retail only if approved by the owner; contractor prices only for approved contractors ---------- */
const Prices = {
  // The server puts the public prices into the page itself (FS_RETAIL), so they are there from the first moment, also for search engines.
  data: window.FS_RETAIL ? { retail: window.FS_RETAIL, basis: 'retail' } : null, asked: false,
  async load() {
    if (this.data && this.asked) return this.data;
    try { this.data = await api('/api/prices'); } catch (e) { this.data = this.data || { retail: {}, basis: 'retail', offline: true }; }
    this.asked = true; return this.data;
  },
  of(sku) {
    const d = this.data || {};
    if (d.contractor && d.contractor[sku] != null) return { value: d.contractor[sku], kind: 'contractor' };
    if (d.retail && d.retail[sku] != null) return { value: d.retail[sku], kind: 'retail' };
    return null;
  },
  label(sku, unit = '') {
    const p = this.of(sku);
    if (!p) return `<span class="price-q">${esc(T('price.quote') || 'Request a Quote')}</span>`;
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

/* ---------- fence calculator: shared by the home page, the calculator and the quote form ---------- */
const sectionWidth = () => +(CONTENT.calculator || {}).sectionWidth || 6;
// Sections for a length in feet, with the extra for cuts from the admin panel. The small number removes rounding noise (60 ft × 1.1 must stay 66).
const kitsFor = ft => ft > 0 ? Math.ceil(ft * (1 + (+(CONTENT.calculator || {}).extraPercent || 0) / 100) / sectionWidth() - 1e-6) : 0;
// The calculation goes from page to page inside this browser tab, not in the address.
const Spec = {
  load() { try { const x = JSON.parse(sessionStorage.getItem('fs-spec')); return x && typeof x === 'object' ? x : null; } catch (e) { return null; } },
  save(x) { try { sessionStorage.setItem('fs-spec', JSON.stringify(x)); return true; } catch (e) { return false; } },
  clear() { try { sessionStorage.removeItem('fs-spec'); } catch (e) { } },
};
// ZIP → { status: 'free' | 'quoted' | 'unknown', miles? }; null when the server cannot be reached
const Delivery = {
  seen: {},
  async check(zip) {
    if (!/^\d{5}/.test(zip || '')) return null; const z = zip.slice(0, 5);
    if (!this.seen[z]) try { this.seen[z] = await api('/api/delivery?zip=' + z); } catch (e) { return null; }
    return this.seen[z];
  },
  // the same by the full address; the answer has by: 'address' or, when the address was not found, by: 'zip'
  key: (zip, adr) => adr + '|' + String(zip || '').slice(0, 5),
  async checkAddress(zip, adr) {
    if (!adr || !/^\d{5}/.test(zip || '')) return null; const k = this.key(zip, adr);
    if (!this.seen[k]) try { this.seen[k] = await api('/api/delivery', { method: 'POST', body: { zip, address: adr } }); } catch (e) { return null; }
    return this.seen[k];
  },
  of(zip, adr) { return (adr && this.seen[this.key(zip, adr)]) || this.seen[String(zip || '').slice(0, 5)] || null; },
  far(zip, adr) { const d = this.of(zip, adr); return d && d.status !== 'unknown' ? d.status === 'quoted' : null; }, // over 100 miles? null = not known
};

/* ---------- content helpers ---------- */
// Files that were replaced under the same name (new logo, December 2026): "?v=2" makes browsers drop the old copy.
const fresh = u => /^(img\/logo\.svg|img\/video-poster\.jpg|install-guide\.mp4|fencesets-catalog-2026\.pdf)$/.test(u) ? u + '?v=2' : u;
const unfresh = u => u === './' ? 'index.html' : String(u || '').replace(/\?v=2$/, '');
// Safe links: relative pages, #anchors, http(s), mailto, tel. Anything else becomes "#".
// The home page has one address, "/": links to index.html are written as "./".
const href = u => { u = String(u || '').trim(); if (u === 'index.html') return './'; return /^(https?:\/\/|mailto:|tel:|#|[\w./-]+(\?[\w=&%.-]*)?(#[\w-]*)?$)/i.test(u) && !/^javascript:/i.test(u) ? esc(fresh(u)) : '#'; };
const src = u => { u = String(u || '').trim(); return /^(https:\/\/|\/?[\w./-]+$)/i.test(u) ? esc(fresh(u)) : ''; };
// Minimal formatting for editable text: **bold**, [link](url), line breaks, "- " lists and "1. " lists.
function md(s, inline) {
  const fmt = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t2, u) => `<a href="${href(u.replace(/&amp;/g, '&'))}">${t2}</a>`);
  if (inline) return fmt(s).replace(/\n/g, '<br>');
  return String(s || '').split(/\n\s*\n/).map(p => {
    const lines = p.split('\n').filter(l => l.trim());
    if (lines.length && lines.every(l => /^\s*- /.test(l))) return `<ul>${lines.map(l => `<li>${fmt(l.replace(/^\s*- /, ''))}</li>`).join('')}</ul>`;
    if (lines.length && lines.every(l => /^\s*\d+\. /.test(l))) return `<ol>${lines.map(l => `<li>${fmt(l.replace(/^\s*\d+\. /, ''))}</li>`).join('')}</ol>`;
    return `<p>${lines.map(fmt).join('<br>')}</p>`;
  }).join('');
}
const T = k => (CONTENT.texts || {})[k] ?? '';
const textHtml = v => md(v, true).replace(/<a href/g, '<a class="link" href');
/* ---------- theme (Site settings → Colors and fonts) ----------
   CONTENT.site.theme = { primary, accent, text, muted, bg, card, dark, btnBg, btnText: '#rrggbb', btnShape, font, headFont }. Empty = the original look.
   Block and element colors are '#rrggbb' or a theme color '@name' (it follows the theme). */
const THEME_DEF = { primary: '#1f6b4f', accent: '#7fdcb4', text: '#1c2220', muted: '#5d6964', bg: '#f6f7f5', card: '#ffffff', dark: '#1c2220' };
const THEME_VAR = { primary: '--acc', accent: '--mint', text: '--ink0', muted: '--mute0', bg: '--bg', card: '--card', dark: '--dark' };
const FONTS = { Onest: '400;500;600;700;800', Inter: '400;500;600;700;800', Manrope: '400;500;600;700;800', Montserrat: '400;500;600;700;800', Poppins: '400;500;600;700;800', Roboto: '400;500;600;700;800', 'Open Sans': '400;500;600;700;800',
  Lato: '400;700;900', Nunito: '400;500;600;700;800', Oswald: '400;500;600;700', 'Playfair Display': '400;500;600;700;800', Merriweather: '400;500;600;700;800' };
const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const themeHex = (k, t = (CONTENT.site || {}).theme || {}) => isHex(t[k]) ? t[k] : THEME_DEF[k];
const colorCss = v => isHex(v) ? v : typeof v === 'string' && Object.hasOwn(THEME_VAR, v.slice(1)) && v[0] === '@' ? `var(--t-${v.slice(1)})` : '';
const colorHex = v => isHex(v) ? v : colorCss(v) ? themeHex(v.slice(1)) : '';
const isDark = v => { const h = colorHex(v); if (!h) return false; const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b < .2; };
const readable = bg => isDark(bg) ? '#ffffff' : '#0b1712'; // text color that can be read on this background
function applyTheme() {
  const t = (CONTENT.site || {}).theme || {}, v = [], has = k => isHex(t[k]), mix = (c, p, w) => `color-mix(in srgb,${c} ${p}%,${w})`;
  for (const [k, name] of Object.entries(THEME_VAR)) if (has(k)) v.push(`${name}:${t[k]}`);
  if (has('primary')) v.push(`--acc2:${mix(t.primary, 84, '#000')}`, `--soft:${mix(t.primary, 10, 'var(--card)')}`, `--softb:${mix(t.primary, 24, 'var(--card)')}`, `--btnt:${readable(t.primary)}`, `--acct:${readable(t.primary)}`);
  if (has('card')) v.push(`--hdr:${mix(t.card, 92, 'transparent')}`);
  if (has('card') || has('text')) v.push(`--line:${mix('var(--ink0)', 12, 'var(--card)')}`);
  if (has('btnBg')) v.push(`--btn:${t.btnBg}`, `--btn2:${mix(t.btnBg, 84, '#000')}`, `--btnt:${readable(t.btnBg)}`);
  if (has('btnText')) v.push(`--btnt:${t.btnText}`);
  if (['0', '6', '99'].includes(t.btnShape)) v.push(`--br:${t.btnShape}px`, `--brs:${t.btnShape}px`);
  const want = [];
  for (const [k, name] of [['font', '--f'], ['headFont', '--fh']]) if (Object.hasOwn(FONTS, t[k] || '')) { v.push(`${name}:"${t[k]}",Onest,system-ui,sans-serif`); if (t[k] !== 'Onest') want.push(t[k]); }
  for (const f of new Set(want)) if (!document.querySelector(`link[data-font="${f}"]`)) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.font = f; l.href = `https://fonts.googleapis.com/css2?family=${f.replace(/ /g, '+')}:wght@${FONTS[f]}&display=swap`; document.head.appendChild(l);
  }
  let st = document.getElementById('theme'); if (!st) { st = document.createElement('style'); st.id = 'theme'; document.head.appendChild(st); }
  st.textContent = v.length ? `:root{${v.join(';')}}` : '';
}
if (!/admin(\.html)?$/.test(location.pathname)) applyTheme(); // the admin panel itself keeps its own look

// Live preview from the admin panel: it sends the draft content to this page in an iframe.
// The visual block editor (drag handles) is loaded only inside the admin preview, on the Pages tab.
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
let edLoading = null;
function editorTools(edit) {
  if (window.FSED) return FSED.refresh(edit);
  if (!edit || !document.body.dataset.page) return;
  if (!edLoading) edLoading = (window.Sortable ? Promise.resolve() : loadScript('vendor/Sortable.min.js')).then(() => loadScript('editor-frame.js'));
  edLoading.then(() => FSED.refresh(edit)).catch(() => {});
}
function previewListener(redraw) {
  if (window.parent === window) return;
  window.addEventListener('message', e => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'fs-preview') return;
    Object.assign(CONTENT, e.data.content || {});
    if (e.data.catalog) Object.assign(CATALOG, e.data.catalog);
    Object.assign(CONFIG, { phone: CONTENT.site.phone, tel: String(CONTENT.site.phone || '').replace(/\D/g, ''), email: CONTENT.site.email, address: CONTENT.site.address, catalogPdf: CONTENT.site.catalogPdf });
    redraw();
    editorTools(e.data.edit);
    if (e.data.focus != null) { const el = document.querySelector(`[data-b="${e.data.focus}"]`); if (el) el.scrollIntoView({ block: 'start' }); }
  });
  // Click-to-edit: in the admin preview a click does not follow links; it tells the admin what was clicked.
  const st = document.createElement('style');
  st.textContent = '.fs-hov{outline:2px solid #1f6b4f!important;outline-offset:2px;cursor:pointer!important}[data-b]:hover{box-shadow:inset 0 0 0 2px rgba(31,107,79,.25)}';
  document.head.appendChild(st);
  let hov = null;
  const target = t => t.closest('img,video,h1,h2,h3,h4,p,li,summary,a,button,b,span,label,small') || t;
  document.addEventListener('mouseover', e => { if (hov) hov.classList.remove('fs-hov'); hov = null; if (e.target.closest('.fs-bt,#fs-eb')) return; hov = target(e.target); hov.classList.add('fs-hov'); });
  document.addEventListener('click', e => {
    const bar = e.target.closest('.fs-bt');
    if (bar) { e.preventDefault(); e.stopPropagation(); return window.parent.postMessage({ type: 'fs-select', block: +bar.parentElement.dataset.b }, location.origin); }
    const el = target(e.target); if (el.closest('details') && el.tagName === 'SUMMARY') { e.preventDefault(); el.parentElement.open = !el.parentElement.open; }
    e.preventDefault(); e.stopPropagation();
    const r = document.caretRangeFromPoint && document.caretRangeFromPoint(e.clientX, e.clientY), node = r && r.startContainer.nodeType === 3 ? r.startContainer.textContent.trim() : '';
    const b = el.closest('[data-b]'), media = el.closest('img,video') || (el.querySelector && el.querySelector(':scope > img'));
    window.parent.postMessage({ type: 'fs-pick', t: (el.closest('[data-t]') || { dataset: {} }).dataset.t || null, el: (el.closest('[data-e]') || { dataset: {} }).dataset.e || null, page: location.pathname.split('/').pop() || 'index.html', block: b ? +b.dataset.b : null, area: el.closest('#hdr,#ftr') ? 'site' : null,
      text: String(el.innerText || el.textContent || '').trim().slice(0, 600), node: node.slice(0, 600), src: media ? unfresh(media.getAttribute('src') || (media.querySelector('source') || {}).getAttribute?.('src')) : '',
      href: unfresh((el.closest('a') || { getAttribute: () => '' }).getAttribute('href')) }, location.origin);
  }, true);
  window.parent.postMessage({ type: 'fs-preview-ready' }, location.origin);
}

/* ---------- icons of the phone menu (a bar at the bottom); an unknown page gets the last one ---------- */
const NAV_ICONS = [
  [/^index\.html/, '<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'],
  [/^diy\.html/, '<path d="M14.5 6.5a4 4 0 0 1 5-1.2l-2.6 2.6 1.2 1.2 2.6-2.6a4 4 0 0 1-5.4 5L8.500 18.300a1.900 1.900 0 0 1-2.800-2.800l6.800-6.800a4 4 0 0 1 2-2.200z"/>'],
  [/^contractors\.html/, '<path d="M3 17h18v2H3zM5 17v-2a7 7 0 0 1 14 0v2M10 8.300V5h4v3.300M10 8.300V12M14 8.300V12"/>'],
  [/^work\.html/, '<path d="M4 6h16v12H4zM10 9.500v5l4-2.500z"/>'],
  [/^support\.html/, '<path d="M4 5h16v11h-8l-4 4v-4H4zM8 9h8M8 12h5"/>'],
  [/^(shop|gates|product)\.html/, '<path d="M5 20V7l2-2 2 2v13M10.500 20V7l1.500-2 1.500 2v13M15 20V7l2-2 2 2v13M3 10h18M3 16h18"/>'],
  [/^calculator\.html/, '<path d="M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>'],
  [/./, '<path d="M5 6h14M5 12h14M5 18h14"/>'],
];
const navIcon = u => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_ICONS.find(([r]) => r.test(u || '-'))[1]}</svg>`;

// The copy of the site on GitHub Pages stays out of Google, so that only www.fencesets.com is found.
if (/\.github\.io$/.test(location.hostname || '')) { const m = document.createElement('meta'); m.name = 'robots'; m.content = 'noindex'; document.head.appendChild(m); }

/* ---------- header & footer (from CONTENT.site) ---------- */
function renderChrome(active) {
  applyTheme();
  const S = CONTENT.site, page = location.pathname.split('/').pop() || 'index.html';
  const LOGO = `<a class="brand" href="./" aria-label="${esc(S.brandName)} home"><img src="${src(S.logo)}" alt=""><span class="bt">${S.brandName === 'FenceSets' ? 'Fence<em>Sets</em>' : esc(S.brandName)}</span></a>`;
  const h = $('#hdr');
  if (h) h.innerHTML = `<div class="wrap hbar">${LOGO}
  <nav class="nav" aria-label="Main">${(S.nav || []).map(n => `<a href="${href(n.href)}"${n.href === page || n.href.replace('.html', '') === active ? ' aria-current="page"' : ''}>${navIcon(n.href)}${esc(n.label)}</a>`).join('')}</nav>
  ${S.quoteButton && S.quoteButton.label ? `<a class="btn sm qbtn" href="${href(S.quoteButton.href)}"${active === 'quote' ? ' aria-current="page"' : ''}>${esc(S.quoteButton.label)}</a>` : ''}</div>`;
  const f = $('#ftr');
  if (f) f.innerHTML = `<div class="wrap fgrid">
  <div>${LOGO}<p class="mute small" style="margin-top:12px">${md(S.footerAbout, true)}</p>
   <p class="small" style="margin-top:12px"><a href="tel:${CONFIG.tel}">${esc(CONFIG.phone)}</a><br><a href="mailto:${esc(CONFIG.email)}">${esc(CONFIG.email)}</a></p></div>
  ${(S.footerColumns || []).map(col => `<div><h4>${esc(col.title)}</h4>${(col.links || []).map(l => `<a href="${href(l.href)}"${/\.pdf$/i.test(l.href) ? ' target="_blank" rel="noopener"' : ''}>${esc(l.label)}</a>`).join('')}</div>`).join('')}
 </div><div class="wrap fbot small mute">© ${new Date().getFullYear()} ${esc(S.footerLegal)} · ${esc(CONFIG.address)} · <a href="privacy.html">Privacy Policy</a></div>`;
  // Texts of the fixed pages (work, shop, guide, quote...): <el data-t="key">. No own text = the one in the HTML; an emptied text is not shown.
  $$('[data-t]').forEach(el => { const v = (CONTENT.texts || {})[el.dataset.t]; if (v == null) return; el.innerHTML = textHtml(v); (el.tagName === 'SUMMARY' ? el.parentElement : el).hidden = !v; });
  // In the admin preview these pages follow the draft too (pages built from blocks do it in blocks.js).
  if (window.parent !== window && !document.body.dataset.page && !renderChrome.live) { renderChrome.live = true; setTimeout(() => previewListener(() => { renderChrome(active); if (window.redrawPage) window.redrawPage(); })); }
}

/* ---------- color picker (exactly the four official board colors) ---------- */
const COLOR_NOTE = CONTENT.site.colorNote || '';
const swatches = (sel, name = 'color') => `<div class="sw" role="radiogroup" aria-label="Board color">${CATALOG.colors.map(c =>
  `<label class="swc" title="${c.name}"><input type="radio" name="${name}" value="${c.name}"${sel === c.name ? ' checked' : ''}><i style="background:${c.hex} url(${c.swatch}) center/cover"></i><span>${c.name}</span></label>`).join('')}</div>`;
const styleOptions = () => CATALOG.categories.map(c => `<optgroup label="${esc(c.name)}">${CATALOG.styles.filter(s => s.category === c.id).map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</optgroup>`).join('');
const dots = () => `<div class="dots" aria-label="4 board colors">${CATALOG.colors.map(c => `<i style="background:${c.hex}" title="${c.name}"></i>`).join('')}</div>`;

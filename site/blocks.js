/* Page blocks. Home, DIY, Contractors and Support are built from CONTENT.pages[page].blocks,
   which the owner edits in the admin panel (texts, images, buttons, order, show/hide).
   Requires catalog.js, content.js, data.js, common.js. */

const BLOCK = {};
const BLOCK_INIT = {};
// Spacing: first block gets top space; tinted blocks get a background; others sit close to the block above unless "spaced".
const secStyle = b => b._first && b.type !== 'hero' ? 'padding-top:36px'
  : b.background ? 'background:var(--card);border-top:1px solid var(--line);border-bottom:1px solid var(--line)'
  : b.spaced || b.type === 'hero' || b.type === 'install' ? '' : 'padding-top:0';

/* Own style of a block (b.look) and of an element (e.look); only known values reach the page.
   block:   { bg, color: color, bgImage, shade: 0–90, pt, pb: none|s|m|l|xl, align: left|center|right, full }
   element: { color, color2, bg: color, size: px, weight, align, radius: px, width: %, ratio, btn: s|l } */
const PADS = { none: '0', s: 'clamp(16px,3vw,28px)', m: 'clamp(32px,5vw,56px)', l: 'clamp(48px,7vw,88px)', xl: 'clamp(64px,10vw,140px)' };
const boxed = b => b.type === 'band' || b.type === 'contact' || (b.type === 'text' && !!b.card); // the block is a panel: its background belongs to the panel
const lookOf = x => x.look && typeof x.look === 'object' ? x.look : {};
const num = (v, lo, hi) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
const bgUrl = u => { u = src(u); return u && !/[\s'"()\\&]/.test(u) ? u : ''; };
function blockLook(b) {
  const k = lookOf(b), img = bgUrl(k.bgImage), bg = colorCss(k.bg), shade = num(k.shade, 0, 90) ?? 40, fill = [], cls = [];
  if (bg) fill.push(`background:${bg}`);
  if (img) fill.push(`background:linear-gradient(rgba(0,0,0,${shade / 100}),rgba(0,0,0,${shade / 100})),url(${img}) center/cover`);
  // Text color: chosen, or picked so that it can be read on the new background.
  const dark = img ? shade >= 30 : bg ? isDark(k.bg) : null, usual = b.type === 'band';
  const color = colorCss(k.color) || (dark === null || dark === usual ? '' : dark ? '#ffffff' : 'var(--ink0)'), light = colorCss(k.color) ? !isDark(k.color) : dark;
  const out = [];
  if (color) { out.push(`--ink:${color}`, `--mute:color-mix(in srgb,${color} 78%,transparent)`, 'color:var(--ink)'); cls.push('tx'); if (light) cls.push('lt'); }
  if (fill.length && !boxed(b) && !PADS[k.pt]) out.push(`padding-top:${PADS.l}`);
  if (PADS[k.pt]) out.push(`padding-top:${PADS[k.pt]}`);
  if (PADS[k.pb]) out.push(`padding-bottom:${PADS[k.pb]}`);
  if (['left', 'center', 'right'].includes(k.align)) cls.push('al-' + k.align[0]);
  if (k.full) cls.push('fw');
  return { section: [...(boxed(b) ? [] : fill), ...out].join(';'), box: boxed(b) ? fill.join(';') : '', cls: cls.join(' ') };
}
const sec = (b, inner, extra = '') => {
  const k = blockLook(b), cls = [extra, k.cls].filter(Boolean).join(' '), st = [secStyle(b), k.section].filter(Boolean).join(';');
  return `<section${b.anchor ? ` id="${esc(b.anchor)}"` : ''}${cls ? ` class="${cls}"` : ''}${st ? ` style="${st}"` : ''}>${inner}</section>`;
};
const TEXT_KINDS = ['label', 'title', 'subtitle', 'text', 'link', 'list', 'badges', 'address'];
function elemLook(e) { // CSS of one element
  const k = lookOf(e), out = [], color = colorCss(k.color), bg = colorCss(k.bg), px = num(k.size, 10, 140), radius = num(k.radius, 0, 99), w = num(k.width, 10, 100);
  if (TEXT_KINDS.includes(e.kind)) {
    if (color) out.push(`color:${color}`, `--mute:${color}`); if (color && e.kind === 'link') out.push(`--acc:${color}`);
    if (px) out.push(`font-size:${px <= 20 ? px + 'px' : `clamp(${Math.max(18, Math.round(px * .6))}px,${+(px / 12.8).toFixed(2)}vw,${px}px)`}`); // large sizes shrink on phones
    if ([400, 500, 600, 700, 800].includes(k.weight)) out.push(`font-weight:${k.weight}`);
    if (['left', 'center', 'right'].includes(k.align)) { out.push(`text-align:${k.align}`, `justify-content:${{ left: 'flex-start', center: 'center', right: 'flex-end' }[k.align]}`); if (k.align !== 'left') out.push('max-width:none'); }
  } else if (GROUP[e.kind] === 'cta') {
    const ghost = e.style === 'outline' || e.kind === 'email';
    if (bg) out.push(ghost ? `--card:${bg}` : `--btn:${bg};--btn2:color-mix(in srgb,${bg} 84%,#000)`);
    if (color || bg) out.push(`color:${color || readable(k.bg)}`); if (ghost && color) out.push(`border-color:${color}`);
    if (radius != null) out.push(`border-radius:${radius}px`);
  } else if (e.kind === 'card' || e.kind === 'choice') {
    const c = color || (bg ? (isDark(k.bg) ? '#ffffff' : 'var(--ink0)') : '');
    if (bg) out.push(`background:${bg}`, 'border-color:transparent'); if (c) out.push(`--ink:${c}`, `--mute:color-mix(in srgb,${c} 78%,transparent)`, 'color:var(--ink)'); if (c && (color || isDark(k.bg))) out.push(`--acc:${c}`);
    if (radius != null) out.push(`border-radius:${radius}px`);
  } else if (e.kind === 'image') {
    if (radius != null) out.push(`border-radius:${radius}px`);
    if (w) out.push(`width:${w}%`); if (w && w < 100) out.push('margin-left:auto', 'margin-right:auto');
    if (k.ratio === 'auto') out.push('aspect-ratio:auto', 'height:auto'); else if (/^(16\/9|3\/2|4\/3|1\/1|3\/4)$/.test(k.ratio)) out.push(`aspect-ratio:${k.ratio}`, 'object-fit:cover');
  }
  return out.join(';');
}
// Adds CSS to the first tag of a piece of HTML.
const addStyle = (html, css) => css ? html.replace(/^<(\w+)([^>]*)>/, (m, tag, at) => / style="/.test(at) ? `<${tag}${at.replace(/ style="([^"]*)"/, (x, old) => ` style="${old.replace(/;$/, '')};${css}"`)}>` : `<${tag}${at} style="${css}">`) : html;
const btns = (list, cls = 'cta') => (list || []).filter(x => x && x.label).length
  ? `<div class="${cls}">${list.filter(x => x && x.label).map(x => `<a class="btn${x.style === 'outline' ? ' ghost' : ''}" href="${href(x.href)}"${/\.pdf$/i.test(x.href || '') ? ' target="_blank" rel="noopener"' : ''}>${esc(x.label)}</a>`).join('')}</div>` : '';
const head = b => (b.title || b.text || b.linkLabel)
  ? `<div class="sec-h"><div>${b.eyebrow ? `<div class="eyebrow">${esc(b.eyebrow)}</div>` : ''}${b.title ? `<h2>${esc(b.title)}</h2>` : ''}${b.text ? `<p>${md(b.text, true)}</p>` : ''}</div>${b.linkLabel ? `<a class="link" href="${href(b.linkHref)}"${/\.pdf$/i.test(b.linkHref || '') ? ' target="_blank" rel="noopener"' : ''}>${esc(b.linkLabel)}</a>` : ''}</div>` : '';

/* ---------- element blocks ----------
   hero, cards, band, imageText, text, buttons and contact are built from elements:
   b.cols = [[{ kind, … }, …], …] — one or two columns, elements top to bottom. b.type is the look.
   Neighbouring buttons, choice cards and cards share one row (a "group"). data-e="column.index" marks each element for the admin preview. */
const pdf = u => /\.pdf$/i.test(u || '') ? ' target="_blank" rel="noopener"' : '';
const GROUP = { button: 'cta', call: 'cta', email: 'cta', choice: 'paths', card: 'cards' };
const btnSize = e => ({ s: ' b-s', l: ' b-l' })[lookOf(e).btn] || '';
const EL = {
  label: (e, b, at) => e.text ? `<div class="eyebrow"${at}${b.type === 'band' ? ' style="color:var(--mint)"' : ''}>${esc(e.text)}</div>` : '',
  title(e, b, at, c) {
    const tag = b.type === 'hero' && c.firstTitle ? 'h1' : b.type === 'imageText' || b.type === 'contact' ? 'h3' : 'h2';
    return e.text || e.accent ? `<${tag}${at}${b.type === 'text' ? ` style="font-size:${b.card ? 24 : 32}px"` : ''}>${esc(e.text)}${e.accent ? ` <span class="acc"${colorCss(lookOf(e).color2) ? ` style="color:${colorCss(lookOf(e).color2)}"` : ''}>${esc(e.accent)}</span>` : ''}</${tag}>` : '';
  },
  subtitle: (e, b, at) => e.text ? `<p class="sub"${at}>${esc(e.text)}</p>` : '',
  text(e, b, at, c) {
    if (!e.text) return '';
    if (b.type === 'text') return `<div class="mute rich"${at} style="margin-top:12px">${md(e.text)}</div>`;
    const t = md(e.text, true);
    if (c.head) return `<p${at}>${t}</p>`;
    if (b.type === 'hero') return `<p class="desc"${at}${c.hasLabel ? ' style="margin-top:16px"' : ''}>${t}</p>`;
    if (b.type === 'band') return `<p${at} style="margin-top:12px">${t}</p>`;
    if (b.type === 'contact') return `<p class="small mute"${at} style="margin:6px 0 0">${t}</p>`;
    return `<p class="mute"${at} style="margin-top:8px">${t}</p>`;
  },
  link: (e, b, at, c) => { if (!e.text) return ''; const a = `<a class="link"${c.head ? at : ''} href="${href(e.href)}"${pdf(e.href)}>${esc(e.text)}</a>`; return c.head ? a : `<p${at} style="margin:12px 0 0">${a}</p>`; },
  image: (e, b, at) => !e.src ? '' : b.type === 'hero' ? `<img class="hero-img"${at} src="${src(e.src)}" alt="${esc(e.alt || '')}" fetchpriority="high">`
    : `<img${at} src="${src(e.src)}" alt="${esc(e.alt || '')}" class="card" style="padding:12px;background:#fff;width:100%" loading="lazy">`,
  button: (e, b, at) => e.label ? `<a class="btn${e.style === 'outline' ? ' ghost' : ''}${btnSize(e)}"${at} href="${href(e.href)}"${pdf(e.href)}>${esc(e.label)}</a>` : '',
  call: (e, b, at) => `<a class="btn${btnSize(e)}"${at} href="tel:${CONFIG.tel}">${esc(e.label || 'Call')} ${esc(CONFIG.phone)}</a>`,
  email: (e, b, at) => `<a class="btn ghost${btnSize(e)}"${at} href="mailto:${esc(CONFIG.email)}">${esc(e.label || 'Email us')}</a>`,
  choice: (e, b, at) => `<a class="card${e.style === 'tinted' ? ' pro' : ''}"${at} href="${href(e.href)}"><span class="eyebrow">${esc(e.eyebrow)}</span><b>${esc(e.title)}</b><span class="go">${esc(e.link)}</span></a>`,
  card: (e, b, at) => b.variant === 'info'
    ? `<div class="card pad"${at}${e.anchor ? ` id="${esc(e.anchor)}"` : ''}>${e.title ? `<h2 style="font-size:24px">${esc(e.title)}</h2>` : ''}<p class="mute" style="margin-top:10px">${md(e.text, true)}</p></div>`
    : `<div class="card"${at}${e.anchor ? ` id="${esc(e.anchor)}"` : ''}>${b.variant === 'steps' ? `<h3>${esc(e.title)}</h3>` : `<b>${esc(e.title)}</b>`}<p>${md(e.text, true)}</p></div>`,
  badges: (e, b, at) => (e.items || []).length ? `<div class="badges"${at}>${e.items.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : '',
  list: (e, b, at) => (e.items || []).length ? `<ul${at}${b.type === 'band' ? '' : ' class="mute"'}>${e.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '',
  address: (e, b, at) => `<p class="mute"${at} style="margin:6px 0 0">${esc(CONFIG.address)}</p>`,
};
// Phone order: elements may carry 'mo' (a number). If any element of a block has it, phones show the block as one list in that order.
// An element without its own number stays after the element before it. Groups and the section heading move as one piece.
const phoneOrder = b => { const all = b.cols.flat(); if (!all.some(e => Number.isInteger(e.mo))) return null; let last = 0; return new Map(all.map(e => [e, last = Number.isInteger(e.mo) ? e.mo : last])); };
const withOrder = (html, n) => addStyle(html, `--mo:${n}`);
const HEAD_KINDS = ['label', 'title', 'text', 'link'];
function column(b, c, order) { // HTML of one column
  const hasLabel = b.cols.flat().some(e => e.kind === 'label' && e.text && !e.hidden);
  const list = b.cols[c].map((e, i) => ({ e, at: ` data-e="${c}.${i}"` })).filter(x => !x.e.hidden && EL[x.e.kind]);
  let out = '', i = 0, firstTitle = b.cols.findIndex(x => x.some(e => e.kind === 'title' && !e.hidden)) === c;
  const one = (x, ctx = {}) => { let h = EL[x.e.kind](x.e, b, x.at, { hasLabel, firstTitle, ...ctx }); if (x.e.kind === 'title') firstTitle = false; if (h && x.e.look) h = addStyle(h, elemLook(x.e)); if (order && h) h = withOrder(h, order.get(x.e)); return h; };
  const min = xs => Math.min(...xs.map(x => order.get(x.e))), unit = (h, xs) => order && h ? withOrder(h, min(xs)) : h;
  const run = test => { const r = []; while (i < list.length && test(list[i].e)) r.push(list[i++]); return r; };
  if (b.type === 'cards') { // section heading: label, title and text on the left, link on the right
    const h = run(e => HEAD_KINDS.includes(e.kind)), links = h.filter(x => x.e.kind === 'link');
    if (h.length) out += unit(`<div class="sec-h"><div>${h.filter(x => x.e.kind !== 'link').map(x => one(x, { head: true })).join('')}</div>${links.map(x => one(x, { head: true })).join('')}</div>`, h);
  }
  while (i < list.length) {
    const g = GROUP[list[i].e.kind]; if (!g) { out += one(list[i++]); continue; }
    const first = !out, xs = run(e => GROUP[e.kind] === g), html = xs.map(x => one(x)).join(''), at = ` data-g="${g}"`; if (!html) continue;
    if (g === 'cta') out += unit(`<div class="cta"${at}${b.type === 'contact' ? ` style="margin:${first ? 0 : '12px 0 0'}"` : ''}>${html}</div>`, xs);
    else if (g === 'paths') out += unit(`<div class="paths"${at}>${html}</div>`, xs);
    else out += unit(`<div class="${{ 2: 'g2', 3: 'g3', 4: 'g4' }[b.columns] || 'g3'} ${{ steps: 'how', info: '' }[b.variant] ?? 'why'}"${at}${b.type === 'cards' ? '' : ' style="margin-top:20px"'}>${html}</div>`, xs);
  }
  return out;
}
const only = (b, c, kind) => { const l = b.cols[c].filter(e => !e.hidden); return l.length > 0 && l.every(e => e.kind === kind); };
// The box that holds the columns: cw-* = column widths, one = the other column is empty, mo = own order on phones.
function box(b, cls, style = '') {
  const order = phoneOrder(b), cols = b.cols.map((_, c) => column(b, c, order)); style = [style, blockLook(b).box].filter(Boolean).join(';'); if (boxed(b)) cls += ' bx';
  return `<div class="${cls}${b.split === '3-2' ? ' cw-32' : b.split === '2-3' ? ' cw-23' : ''}${cols.length === 2 && cols.some(x => !x) ? ' one' : ''}${order ? ' mo' : ''}"${style ? ` style="${style}"` : ''}>${
    cols.map((h, c) => `<div class="col${only(b, c, 'image') ? ' col-img' : ''}" data-c="${c}">${h}</div>`).join('')}</div>`;
}

BLOCK.hero = b => sec(b, box(b, 'wrap hero-g'), 'hero');
BLOCK.cards = b => sec(b, box(b, 'wrap'));
BLOCK.band = b => sec(b, `<div class="wrap">${box(b, 'band')}</div>`);
BLOCK.imageText = b => sec(b, box(b, 'wrap g2', 'align-items:center'));
BLOCK.text = b => sec(b, b.card ? `<div class="wrap"${b.narrow ? ' style="max-width:820px"' : ''}>${box(b, 'card pad')}</div>` : box(b, 'wrap', b.narrow ? 'max-width:820px' : ''));
BLOCK.buttons = b => sec(b, box(b, 'wrap'));
BLOCK.contact = b => sec(b, `<div class="wrap">${box(b, 'card pad contact-row')}</div>`);

/* ---------- widget blocks (filled from the catalog and other sections) ---------- */
BLOCK.categories = b => {
  const cats = CATALOG.categories.filter(c => CATALOG.styles.some(s => s.category === c.id));
  return sec(b, `<div class="wrap">${head(b)}<div class="g4">${cats.map(c => {
    const list = CATALOG.styles.filter(s => s.category === c.id), img = c.image || list[0].photo;
    return `<a class="card tile" href="shop.html?cat=${c.id}"><img src="${src(img)}" alt="${esc(c.name)} fence" loading="lazy"><div class="b"><h3>${esc(c.name)}</h3><p>${list.map(s => esc(s.name)).join(' · ')}</p><span class="small mute">${list.length} style${list.length > 1 ? 's' : ''} →</span></div></a>`;
  }).join('')}</div></div>`);
};

BLOCK.faq = b => {
  const list = b.limit ? CONTENT.faq.slice(0, b.limit) : CONTENT.faq;
  return sec(b, `<div class="wrap" style="max-width:820px">${head(b)}<div class="faq">${list.map(x => `<details><summary>${esc(x.q)}</summary><p>${md(x.a, true)}</p>${x.note ? `<p class="fine">${md(x.note, true)}</p>` : ''}</details>`).join('')}</div></div>`);
};

// The cheapest priced size of a style: shown as the price, the other heights are chosen on the product page.
const lowest = s => {
  const priced = s.variants.map(v => ({ v, p: Prices.of(v.sku) })).filter(x => x.p).sort((a, b) => a.p.value - b.p.value);
  return priced.length ? { value: priced[0].p.value, height: priced[0].v.height, more: priced.length > 1 } : null;
};
const styleChips = cat => [['all', 'All styles'], ...CATALOG.categories.filter(c => CATALOG.styles.some(s => s.category === c.id)).map(c => [c.id, c.name])].map(([k, t]) => `<button class="chip" type="button" data-c="${k}" aria-pressed="${k === cat}">${esc(t)}</button>`).join('');
const styleCards = (b, cat) => CATALOG.styles.filter(s => cat === 'all' || s.category === cat).map(s => {
  const low = lowest(s);
  return `<div class="card pcard"><a class="pc" href="product.html?style=${s.id}"><img src="${src(s.photo)}" alt="${esc(s.name)} composite fence" loading="lazy"><div class="b">
       <div class="meta">${esc((CATEGORY(s.category) || {}).name || '')} · ${b.showSkus ? s.variants.map(v => v.sku).join(' · ') : s.variants.map(v => v.height + "'").join(' · ') + ' H'}</div><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p>
       ${b.showPrice ? `${dots()}<div class="price">${low ? `${usd(low.value)}<small>${low.height}' tall × 6' section kit${low.more ? ' · more heights inside' : ''}</small>` : `<span class="price-q">${esc(T('price.quote'))}</span><small>${esc(T('price.quoteHint'))}</small>`}</div>` : ''}</div></a><a class="btn sm ghost calc-l" href="calculator.html?style=${s.id}" aria-label="Calculate a fence in ${esc(s.name)}">Calculate this style</a></div>`;
}).join('');
BLOCK.products = b => sec(b, `<div class="wrap">${head(b)}
 ${b.filters ? `<div class="filters" role="group" aria-label="Filter by category" data-filters>${styleChips('all')}</div>` : ''}
 <div class="${b.columns === 4 ? 'g4' : 'g3'}" data-grid>${styleCards(b, 'all')}</div>
 ${b.showGates ? `<a class="card gate-promo" href="gates.html">
  <img src="img/cat/gate-double.jpg" alt="12 foot double gate in a composite fence" loading="lazy">
  <div><span class="eyebrow">Fence Gates</span><h2>Matching gates</h2><p class="mute">4' and 6' single gates and a 12' double gate. Matte black aluminum frame with composite, tongue-and-groove or Euro slat infill.</p><span class="link">Shop Fence Gates →</span></div>
 </a>` : ''}
</div>`);
BLOCK_INIT.products = (el, b) => {
  let cat = 'all';
  const chips = () => { const f = el.querySelector('[data-filters]'); if (f) f.innerHTML = styleChips(cat); };
  const grid = () => { el.querySelector('[data-grid]').innerHTML = styleCards(b, cat); };
  el.addEventListener('click', e => { const c = e.target.closest('[data-c]'); if (c) { cat = c.dataset.c; chips(); grid(); track('filter', { cat }); } });
  if (b.showPrice) Prices.load().then(grid);
};

// Price list: every style with its price, the gates below. A click opens the product page with all sizes.
const priceCards = () => CATALOG.styles.map(s => {
  const low = lowest(s);
  return `<a class="card prow" href="product.html?style=${s.id}"><img src="${src(s.photo)}" alt="${esc(s.name)} composite fence" fetchpriority="low"><div><h3>${esc(s.name)}</h3>${low ? `<div class="price">${usd(low.value)}<small>${low.height}' tall × 6' kit</small></div>` : `<span class="price-q">${esc(T('price.quote'))}</span>`}</div></a>`;
}).join('');
const gateLow = () => {
  const p = CATALOG.gates.kits.flatMap(k => k.options.map(o => ({ k, p: Prices.of(o.sku) }))).filter(x => x.p).sort((a, b) => a.p.value - b.p.value)[0];
  return p ? `${usd(p.p.value)} <small>${esc(p.k.name)} kit</small>` : esc(T('price.quote'));
};
BLOCK.prices = b => sec(b, `<div class="wrap">${head(b)}
 <div class="plist" data-plist>${priceCards()}</div>
 <a class="card gline" href="gates.html"><span><b>Matching gates</b> <span class="mute">frame, hardware and infill</span></span><span class="price" data-gate>${gateLow()}</span><span class="link">Shop Gates →</span></a>
 ${b.note ? `<p class="small mute" style="margin-top:14px">${md(b.note, true)}</p>` : ''}
</div>`);
BLOCK_INIT.prices = el => Prices.load().then(() => { el.querySelector('[data-plist]').innerHTML = priceCards(); el.querySelector('[data-gate]').innerHTML = gateLow(); });

// Short fence calculator: the answers go to the full calculator page.
BLOCK.calculator = b => sec(b, `<div class="wrap"><div class="card pad">${head(b)}
 <form class="cw" data-cw novalidate>
  <label class="f">Fence length, ft<input name="len" type="number" inputmode="decimal" min="6" max="2000" step="any" placeholder="e.g. 100"></label>
  <label class="f">Height<select name="height"></select></label>
  <label class="f">Style<select name="style">${styleOptions()}</select></label>
  <label class="f">Board color<select name="color"><option value="">Choose</option>${CATALOG.colors.map(c => `<option>${esc(c.name)}</option>`).join('')}</select></label>
  <label class="f">ZIP code<input name="zip" inputmode="numeric" autocomplete="postal-code" maxlength="5" placeholder="e.g. 40299"></label>
  <button class="btn" type="submit">${esc(b.button || 'Calculate')}</button><span class="err" role="alert"></span>
 </form></div></div>`);
BLOCK_INIT.calculator = el => {
  const f = el.querySelector('[data-cw]'), er = f.querySelector('.err'), E = f.elements;
  const heights = () => { const old = +E.height.value || 6; E.height.innerHTML = STYLE(E.style.value).variants.map(v => `<option value="${v.height}"${v.height === old ? ' selected' : ''}>${v.height}' tall</option>`).join(''); };
  heights(); E.style.onchange = heights;
  f.addEventListener('input', () => { if (!f.dataset.on) { f.dataset.on = 1; track('calc_started', { place: 'home' }); } });
  f.onsubmit = e => {
    e.preventDefault(); er.textContent = ''; const len = Number(E.len.value), zip = E.zip.value.trim();
    if (!(len >= 6 && len <= 2000)) { er.textContent = 'Enter a fence length from 6 to 2000 feet.'; E.len.focus(); return; }
    if (zip && !/^\d{5}$/.test(zip)) { er.textContent = 'Enter a 5-digit ZIP code.'; E.zip.focus(); return; }
    Spec.save({ style: E.style.value, height: +E.height.value, color: E.color.value, length_ft: len, zip });
    location.href = 'calculator.html';
  };
};

// Side-by-side: a typical plain plastic fence and a FenceSets kit.
const VINYL = `<svg viewBox="0 0 400 300" role="img" aria-label="Drawing of a plain white plastic fence"><rect width="400" height="300" fill="#dfe7ee"/><rect y="230" width="400" height="70" fill="#b9c7a5"/>
${[0, 1].map(i => `<g transform="translate(${30 + i * 180} 0)"><rect x="6" y="62" width="168" height="180" fill="#f7f7f2" stroke="#d2d2c8"/>${[0, 1, 2, 3, 4, 5].map(k => `<line x1="${34 + k * 28}" y1="62" x2="${34 + k * 28}" y2="242" stroke="#e1e1d8"/>`).join('')}<rect x="6" y="62" width="168" height="10" fill="#ecece4"/><rect x="6" y="232" width="168" height="10" fill="#ecece4"/></g>`).join('')}
${[0, 1, 2].map(i => `<g transform="translate(${20 + i * 180} 0)"><rect width="20" height="196" y="48" fill="#fbfbf7" stroke="#cfcfc4"/><path d="M-2 48h24l-12-12z" fill="#f1f1ea" stroke="#cfcfc4"/></g>`).join('')}
<path d="M70 120l14 40M120 90l6 30M260 150l18 30" stroke="#c9c39e" stroke-width="3" opacity=".55"/></svg>`;
BLOCK.compare = b => sec(b, `<div class="wrap">${head(b)}
 <div class="cmp">
  <div class="card cmp-side bad"><div class="cmp-img">${b.leftImage ? `<img src="${src(b.leftImage)}" alt="${esc(b.leftTitle || '')}" loading="lazy">` : VINYL}</div><div class="pad"><h3>${esc(b.leftTitle || '')}</h3><ul class="cmp-l">${(b.leftItems || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
  <div class="cmp-arrow" aria-hidden="true"><span>→</span></div>
  <div class="card cmp-side good"><div class="cmp-img">${b.rightImage ? `<img src="${src(b.rightImage)}" alt="${esc(b.rightTitle || '')}" loading="lazy">` : ''}<span class="cmp-tag">↑ Higher quality</span><span class="cmp-tag t2">↓ Direct price</span></div><div class="pad"><h3>${esc(b.rightTitle || '')}</h3><ul class="cmp-l">${(b.rightItems || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
 </div>
 ${btns(b.buttons)}
</div>`);

BLOCK.install = b => {
  const I = CONTENT.install, step = (s, n) => `<div class="card step"><img src="${src(s.image)}" alt="Composite fence installation, step ${n}" loading="lazy"><p><b>${n}</b>${md(s.text, true)}</p></div>`;
  return sec(b, `<div class="wrap">${head(b)}
  ${b.showVideo && I.video ? `<div class="vid" style="max-width:860px"><video controls playsinline preload="metadata"${I.poster ? ` poster="${src(I.poster)}"` : ''}><source src="${src(I.video)}" type="video/mp4"></video></div>` : ''}
  ${b.showSteps ? `<div class="steps three">${I.steps.map((s, i) => step(s, i + 1)).join('')}</div>` : ''}
  ${b.showConcrete && (I.concreteSteps || []).length ? `<h3 style="margin-top:28px">${esc(I.concreteTitle || '')}</h3><div class="steps three">${I.concreteSteps.map((s, i) => step(s, i + 1)).join('')}</div>` : ''}
  ${I.warning ? `<div class="warn small" style="margin-top:18px">${md(I.warning, true)}</div>` : ''}
  ${btns(b.buttons)}
 </div>`);
};

BLOCK.contractorForm = b => sec(b, `<div class="wrap" style="max-width:820px"><div class="card pad">
 <h2>${esc(b.title)}</h2>${b.text ? `<p class="mute" style="margin:8px 0 20px">${md(b.text, true)}</p>` : ''}
 <form class="form" data-app novalidate>
  <label class="f full">Company name *<input name="company" autocomplete="organization" required></label>
  <label class="f">First name *<input name="first_name" autocomplete="given-name" required></label>
  <label class="f">Last name *<input name="last_name" autocomplete="family-name" required></label>
  <label class="f">Business email *<input name="email" type="email" autocomplete="email" required></label>
  <label class="f">Phone *<input name="phone" type="tel" autocomplete="tel" required></label>
  <label class="f full">Business address *<input name="address" autocomplete="street-address" required placeholder="Street, city, state, ZIP"></label>
  <label class="f">EIN *<input name="ein" inputmode="numeric" required placeholder="12-3456789"></label>
  <label class="f">Business type *<select name="business_type" required><option value="">Select…</option>${(b.businessTypes || []).map(t => `<option>${esc(t)}</option>`).join('')}</select></label>
  <label class="f full">Website (optional)<input name="website" type="url" placeholder="https://"></label>
  <div class="full"><button class="btn" type="submit">Submit Application</button> <span class="err" role="alert"></span></div>
 </form><div data-ok hidden></div>
</div></div>`);
BLOCK_INIT.contractorForm = (el, b) => {
  const f = el.querySelector('[data-app]');
  f.onsubmit = async e => {
    e.preventDefault(); const er = f.querySelector('.err'), v = n => f[n].value.trim(); er.textContent = '';
    const miss = ['company', 'first_name', 'last_name', 'email', 'phone', 'address', 'ein', 'business_type'].find(n => !v(n));
    if (miss) { er.textContent = 'Please fill in all required fields.'; f[miss].focus(); return; }
    if (!/^\S+@\S+\.\S+$/.test(v('email'))) { er.textContent = 'Please enter a valid email.'; f.email.focus(); return; }
    if (v('phone').replace(/\D/g, '').length < 10) { er.textContent = 'Please enter a phone number with at least 10 digits.'; f.phone.focus(); return; }
    if (!/^\d{2}-?\d{7}$/.test(v('ein'))) { er.textContent = 'EIN should be 9 digits, e.g. 12-3456789.'; f.ein.focus(); return; }
    const sb = f.querySelector('[type=submit]'); sb.disabled = true;
    try {
      await api('/api/auth/register', { method: 'POST', body: Object.fromEntries(new FormData(f)) });
      track('contractor_apply'); f.hidden = true; const ok = el.querySelector('[data-ok]'); ok.hidden = false;
      ok.innerHTML = `<div class="note">${md(b.successText || 'Application received.', true)}</div>`;
    } catch (x) { er.innerHTML = x.status && x.status < 500 && x.status !== 404 && x.status !== 405 ? esc(x.message) : `Applications are not connected online yet. Please call <a href="tel:${CONFIG.tel}">${esc(CONFIG.phone)}</a>.`; }
    finally { sb.disabled = false; }
  };
};

/* Renders CONTENT.pages[key] into <main id="page">. */
function renderPage(key) {
  const page = CONTENT.pages[key]; if (!page) return;
  if (page.title) document.title = page.title;
  if (page.description) { let m = document.querySelector('meta[name=description]'); if (!m) { m = document.createElement('meta'); m.name = 'description'; document.head.appendChild(m); } m.content = page.description; }
  const main = $('#page');
  const firstShown = page.blocks.findIndex(b => !b.hidden && BLOCK[b.type]);
  page.blocks.forEach((b, i) => Object.defineProperty(b, '_first', { value: i === firstShown, configurable: true, enumerable: false }));
  main.innerHTML = page.blocks.map((b, i) => b.hidden || !BLOCK[b.type] ? '' : `<div data-b="${i}">${BLOCK[b.type](b)}</div>`).join('');
  if (!/<h1\b/.test(main.innerHTML)) main.innerHTML = main.innerHTML.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/, '<h1 class="as-h2"$1>$2</h1>'); // every page has one main heading
  $$('#page [data-b]').forEach(el => { const b = page.blocks[+el.dataset.b]; if (BLOCK_INIT[b.type]) BLOCK_INIT[b.type](el, b); });
  if (location.hash && !renderPage.scrolled) { renderPage.scrolled = true; const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 0); }
}
function blockPage(key, active) {
  document.body.dataset.page = key;
  const draw = () => { renderChrome(active); renderPage(key); };
  draw(); previewListener(draw);
}

/* Page blocks. Home, DIY, Contractors and Support are built from CONTENT.pages[page].blocks,
   which the owner edits in the admin panel (texts, images, buttons, order, show/hide).
   Requires catalog.js, content.js, data.js, common.js. */

const BLOCK = {};
const BLOCK_INIT = {};
// Spacing: first block gets top space; tinted blocks get a background; others sit close to the block above unless "spaced".
const secStyle = b => b._first && b.type !== 'hero' ? ' style="padding-top:36px"'
  : b.background ? ' style="background:var(--card);border-top:1px solid var(--line);border-bottom:1px solid var(--line)"'
  : b.spaced || b.type === 'hero' || b.type === 'install' ? '' : ' style="padding-top:0"';
const sec = (b, inner, extra = '') => `<section${b.anchor ? ` id="${esc(b.anchor)}"` : ''}${extra}${secStyle(b)}>${inner}</section>`;
const btns = (list, cls = 'cta') => (list || []).filter(x => x && x.label).length
  ? `<div class="${cls}">${list.filter(x => x && x.label).map(x => `<a class="btn${x.style === 'outline' ? ' ghost' : ''}" href="${href(x.href)}"${/\.pdf$/i.test(x.href || '') ? ' target="_blank" rel="noopener"' : ''}>${esc(x.label)}</a>`).join('')}</div>` : '';
const head = b => (b.title || b.text || b.linkLabel)
  ? `<div class="sec-h"><div>${b.eyebrow ? `<div class="eyebrow">${esc(b.eyebrow)}</div>` : ''}${b.title ? `<h2>${esc(b.title)}</h2>` : ''}${b.text ? `<p>${md(b.text, true)}</p>` : ''}</div>${b.linkLabel ? `<a class="link" href="${href(b.linkHref)}"${/\.pdf$/i.test(b.linkHref || '') ? ' target="_blank" rel="noopener"' : ''}>${esc(b.linkLabel)}</a>` : ''}</div>` : '';

BLOCK.hero = b => sec(b, `<div class="wrap hero-g${b.imageSide === 'left' ? ' hero-left' : ''}${b.imageSize ? ' hs-' + esc(b.imageSize) : ''}">
 <div>
  ${b.eyebrow ? `<div class="eyebrow">${esc(b.eyebrow)}</div>` : ''}
  <h1>${esc(b.title)}${b.accent ? ` <span class="acc">${esc(b.accent)}</span>` : ''}</h1>
  ${b.subtitle ? `<p class="sub">${esc(b.subtitle)}</p>` : ''}
  ${b.text ? `<p class="desc"${b.eyebrow ? ' style="margin-top:16px"' : ''}>${md(b.text, true)}</p>` : ''}
  ${(b.paths || []).length ? `<div class="paths">${b.paths.map(p => `<a class="card${p.style === 'tinted' ? ' pro' : ''}" href="${href(p.href)}"><span class="eyebrow">${esc(p.eyebrow)}</span><b>${esc(p.title)}</b><span class="go">${esc(p.link)}</span></a>`).join('')}</div>` : ''}
  ${btns(b.buttons)}
  ${(b.badges || []).length ? `<div class="badges">${b.badges.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
 </div>
 ${b.image ? `<img class="hero-img" src="${src(b.image)}" alt="${esc(b.imageAlt || '')}" fetchpriority="high">` : ''}
</div>`, ' class="hero"');

BLOCK.categories = b => {
  const cats = CATALOG.categories.filter(c => CATALOG.styles.some(s => s.category === c.id));
  return sec(b, `<div class="wrap">${head(b)}<div class="g4">${cats.map(c => {
    const list = CATALOG.styles.filter(s => s.category === c.id), img = c.image || list[0].photo;
    return `<a class="card tile" href="shop.html?cat=${c.id}"><img src="${src(img)}" alt="${esc(c.name)} fence" loading="lazy"><div class="b"><h3>${esc(c.name)}</h3><p>${list.map(s => esc(s.name)).join(' · ')}</p><span class="small mute">${list.length} style${list.length > 1 ? 's' : ''} →</span></div></a>`;
  }).join('')}</div></div>`);
};

BLOCK.cards = b => {
  const cols = { 2: 'g2', 3: 'g3', 4: 'g4' }[b.columns] || 'g3';
  const item = x => b.variant === 'info'
    ? `<div class="card pad"${x.anchor ? ` id="${esc(x.anchor)}"` : ''}>${x.title ? `<h2 style="font-size:24px">${esc(x.title)}</h2>` : ''}<p class="mute" style="margin-top:10px">${md(x.text, true)}</p></div>`
    : b.variant === 'steps' ? `<div class="card"><h3>${esc(x.title)}</h3><p>${md(x.text, true)}</p></div>`
    : `<div class="card"><b>${esc(x.title)}</b><p>${md(x.text, true)}</p></div>`;
  const cls = b.variant === 'steps' ? 'how' : b.variant === 'info' ? '' : 'why';
  return sec(b, `<div class="wrap">${head(b)}<div class="${cols} ${cls}">${(b.items || []).map(item).join('')}</div>${btns(b.buttons)}</div>`);
};

BLOCK.band = b => sec(b, `<div class="wrap"><div class="band">
 <div>${b.eyebrow ? `<div class="eyebrow" style="color:var(--mint)">${esc(b.eyebrow)}</div>` : ''}<h2>${esc(b.title)}</h2>
  ${b.text ? `<p style="margin-top:12px">${md(b.text, true)}</p>` : ''}
  ${b.button && b.button.label ? `<a class="btn" href="${href(b.button.href)}" style="margin-top:12px">${esc(b.button.label)}</a>` : ''}</div>
 ${(b.items || []).length ? `<ul>${b.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<div></div>'}
</div></div>`);

BLOCK.faq = b => {
  const list = b.limit ? CONTENT.faq.slice(0, b.limit) : CONTENT.faq;
  return sec(b, `<div class="wrap" style="max-width:820px">${head(b)}<div class="faq">${list.map(x => `<details><summary>${esc(x.q)}</summary><p>${md(x.a, true)}</p></details>`).join('')}</div></div>`);
};

BLOCK.contact = b => sec(b, `<div class="wrap"><div class="card pad contact-row">
 <div><h3>${esc(b.title)}</h3>${b.showAddress ? `<p class="mute" style="margin:6px 0 0">${esc(CONFIG.address)}</p>` : ''}${b.text ? `<p class="small mute" style="margin:6px 0 0">${md(b.text, true)}</p>` : ''}</div>
 <div class="cta" style="margin:0"><a class="btn" href="tel:${CONFIG.tel}">Call ${esc(CONFIG.phone)}</a><a class="btn ghost" href="mailto:${esc(CONFIG.email)}">Email us</a></div>
</div></div>`);

BLOCK.products = b => sec(b, `<div class="wrap">${head(b)}
 ${b.filters ? `<div class="filters" role="group" aria-label="Filter by category" data-filters></div>` : ''}
 <div class="${b.columns === 4 ? 'g4' : 'g3'}" data-grid></div>
 ${b.showGates ? `<a class="card gate-promo" href="gates.html">
  <img src="img/cat/gate-double.jpg" alt="12 foot double gate in a composite fence" loading="lazy">
  <div><span class="eyebrow">Fence Gates</span><h2>Matching gates</h2><p class="mute">4' and 6' single gates and a 12' double gate. Matte black aluminum frame with composite, tongue-and-groove or Euro slat infill.</p><span class="link">Shop Fence Gates →</span></div>
 </a>` : ''}
</div>`);
BLOCK_INIT.products = (el, b) => {
  let cat = 'all';
  const chips = () => { const f = el.querySelector('[data-filters]'); if (f) f.innerHTML = [['all', 'All styles'], ...CATALOG.categories.filter(c => CATALOG.styles.some(s => s.category === c.id)).map(c => [c.id, c.name])].map(([k, t]) => `<button class="chip" type="button" data-c="${k}" aria-pressed="${k === cat}">${esc(t)}</button>`).join(''); };
  const grid = () => {
    el.querySelector('[data-grid]').innerHTML = CATALOG.styles.filter(s => cat === 'all' || s.category === cat).map(s => {
      const prices = s.variants.map(v => Prices.of(v.sku)).filter(Boolean).map(p => p.value);
      return `<a class="card pcard" href="product.html?style=${s.id}"><img src="${src(s.photo)}" alt="${esc(s.name)} composite fence" loading="lazy"><div class="b">
       <div class="meta">${esc((CATEGORY(s.category) || {}).name || '')} · ${b.showSkus ? s.variants.map(v => v.sku).join(' · ') : s.variants.map(v => v.height + "'").join(' · ') + ' H'}</div><h3>${esc(s.name)}</h3><p>${esc(s.description)}</p>
       ${b.showPrice ? `${dots()}<div class="price">${prices.length ? `From ${usd(Math.min(...prices))}<small>per 6' section kit</small>` : `<span class="price-q">${esc(T('price.quote'))}</span><small>${esc(T('price.quoteHint'))}</small>`}</div>` : ''}</div></a>`;
    }).join('');
  };
  el.addEventListener('click', e => { const c = e.target.closest('[data-c]'); if (c) { cat = c.dataset.c; chips(); grid(); track('filter', { cat }); } });
  chips(); grid();
  if (b.showPrice) Prices.load().then(grid);
};

BLOCK.install = b => {
  const I = CONTENT.install, step = (s, n) => `<div class="card step"><img src="${src(s.image)}" alt="" loading="lazy"><p><b>${n}</b>${md(s.text, true)}</p></div>`;
  return sec(b, `<div class="wrap">${head(b)}
  ${b.showVideo && I.video ? `<div class="vid" style="max-width:860px"><video controls playsinline preload="metadata"${I.poster ? ` poster="${src(I.poster)}"` : ''}><source src="${src(I.video)}" type="video/mp4"></video></div>` : ''}
  ${b.showSteps ? `<div class="steps three">${I.steps.map((s, i) => step(s, i + 1)).join('')}</div>` : ''}
  ${b.showConcrete && (I.concreteSteps || []).length ? `<h3 style="margin-top:28px">${esc(I.concreteTitle || '')}</h3><div class="steps three">${I.concreteSteps.map((s, i) => step(s, i + 1)).join('')}</div>` : ''}
  ${I.warning ? `<div class="warn small" style="margin-top:18px">${md(I.warning, true)}</div>` : ''}
  ${btns(b.buttons)}
 </div>`);
};

BLOCK.imageText = b => sec(b, `<div class="wrap g2${b.reverse ? ' it-rev' : ''}${b.imageSize ? ' it-' + esc(b.imageSize) : ''}" style="align-items:center">
 ${b.image ? `<img src="${src(b.image)}" alt="${esc(b.imageAlt || '')}" class="card" style="padding:12px;background:#fff;width:100%${b.reverse ? ';order:2' : ''}" loading="lazy">` : ''}
 <div>${b.title ? `<h3>${esc(b.title)}</h3>` : ''}${b.text ? `<p class="mute" style="margin-top:8px">${md(b.text, true)}</p>` : ''}${btns(b.buttons)}</div>
</div>`);

BLOCK.text = b => {
  const body = `${b.title ? `<h2 style="font-size:${b.card ? 24 : 32}px">${esc(b.title)}</h2>` : ''}<div class="mute rich" style="margin-top:12px">${md(b.text)}</div>${btns(b.buttons)}`;
  return sec(b, `<div class="wrap"${b.narrow ? ' style="max-width:820px"' : ''}>${b.card ? `<div class="card pad">${body}</div>` : body}</div>`);
};

BLOCK.buttons = b => sec(b, `<div class="wrap">${b.title ? `<h2>${esc(b.title)}</h2>` : ''}${btns(b.buttons)}</div>`);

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
  $$('#page [data-b]').forEach(el => { const b = page.blocks[+el.dataset.b]; if (BLOCK_INIT[b.type]) BLOCK_INIT[b.type](el, b); });
  if (location.hash && !renderPage.scrolled) { renderPage.scrolled = true; const t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(() => t.scrollIntoView(), 0); }
}
function blockPage(key, active) {
  document.body.dataset.page = key;
  const draw = () => { renderChrome(active); renderPage(key); };
  draw(); previewListener(draw);
}

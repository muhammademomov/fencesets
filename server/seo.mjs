/* Search engines and AI assistants (GPTBot, ClaudeBot, PerplexityBot…) mostly do not run JavaScript, and the pages of this site
   are drawn by JavaScript. So the server draws each public page once itself — it runs the page's own scripts in a small
   stand-in for the browser (no network, no files) — and sends the finished HTML. The browser then draws the same page again.
   Also here: title, description, canonical address, social preview, structured data (JSON-LD), sitemap.xml, robots.txt, llms.txt. */
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plain = s => String(s ?? '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1').replace(/\s*\n\s*/g, ' ').trim();
const jsonLd = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
// A phone such as (111) 111-1111 is a stand-in, not a number: it is not given to search engines.
export const realPhone = p => { const d = String(p || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) && !/^(\d)\1+$/.test(d) ? `+1-${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : ''; };

/* States with a page of their own: fence-kits-<id>.html */
export const STATE_PAGES = [['new-york', 'New York'], ['washington', 'Washington'], ['alabama', 'Alabama'], ['virginia', 'Virginia'], ['florida', 'Florida'], ['indiana', 'Indiana'], ['ohio', 'Ohio'], ['tennessee', 'Tennessee'], ['texas', 'Texas'], ['north-carolina', 'North Carolina']].map(([id, name]) => ({ page: `fence-kits-${id}.html`, name }));
export const PUBLIC_PAGES = ['index.html', 'diy.html', 'shop.html', 'product.html', 'gates.html', 'guide.html', 'composite-fence-cost.html', 'composite-vs-vinyl-fence.html', 'fence-louisville-ky.html', 'fence-delivery-by-state.html', ...STATE_PAGES.map(s => s.page), 'fence-faq.html', 'calculator.html', 'contractors.html', 'work.html', 'support.html', 'quote.html', 'privacy.html'];
const PAGE_OF = { 'index.html': 'home', 'diy.html': 'diy', 'contractors.html': 'contractors', 'support.html': 'support' };

/* Which page is asked for: only known styles, heights and categories count, everything else in the address is ignored. */
export function pageKey(page, q, catalog) {
  if (page === 'product.html') {
    const s = catalog.styles.find(s => s.id === q.get('style')); if (!s) return null;
    const h = s.variants.some(v => v.height === Number(q.get('h'))) ? Number(q.get('h')) : 0;
    return { page, style: s, search: `?style=${s.id}${h ? `&h=${h}` : ''}`, canonical: `product.html?style=${s.id}` };
  }
  if (page === 'shop.html') {
    const c = catalog.categories.find(c => c.id === q.get('cat') && catalog.styles.some(s => s.category === c.id));
    const search = c ? `?cat=${c.id}` : ''; return { page, category: c, search, canonical: 'shop.html' + search };
  }
  return { page, search: '', canonical: page === 'index.html' ? '' : page };
}

/* A stand-in for the browser's document: elements found by #id remember what the page's scripts put into them. */
function fakeBrowser(search, page) {
  const els = new Map();
  const make = () => {
    const o = { innerHTML: '', textContent: '', content: '', value: '', style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false } };
    return new Proxy(o, { get: (t, k) => k in t ? t[k] : typeof k === 'symbol' ? undefined : k === 'querySelector' || k === 'closest' ? () => null : k === 'querySelectorAll' ? () => [] : () => undefined });
  };
  const one = sel => { if (!els.has(sel)) els.set(sel, make()); return els.get(sel); };
  const document = { title: '', querySelector: one, querySelectorAll: () => [], getElementById: id => id === 'toast' ? null : one('#' + id),
    createElement: make, addEventListener() {}, head: make(), body: make() };
  const location = { pathname: '/' + page, search, hash: '', href: '', origin: '', replace() {} };
  const window = { addEventListener() {}, dataLayer: [] }; window.parent = window;
  return { els, document, ctx: { document, location, window, history: { replaceState() {} }, URLSearchParams, scrollY: 0, scrollTo() {}, setTimeout() {}, clearTimeout() {}, addEventListener() {}, console: { log() {}, error() {} } } };
}

function draw(site, html, key, generated, retail) {
  const b = fakeBrowser(key.search, key.page), ctx = vm.createContext(b.ctx), run = code => vm.runInContext(code, ctx, { timeout: 2000 });
  for (const [, attrs, inline] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const file = (attrs.match(/src="([\w.-]+\.js)/) || [])[1];
    run(file === 'catalog.js' || file === 'content.js' ? generated(file.slice(0, -3)) : file ? readFileSync(join(site, file), 'utf8') : inline);
    if (file === 'common.js') run(`Prices.data=${JSON.stringify({ retail, basis: 'retail' })};Prices.asked=true`); // public prices only
  }
  // Put the drawn pieces into the elements (empty, or with a plain default text); a piece may itself hold an empty element, so go round until nothing changes.
  const todo = new Map([...b.els].filter(([s, e]) => /^#[\w-]+$/.test(s) && s !== '#theme' && (e.innerHTML || e.textContent)));
  for (let i = 0; i < 4 && todo.size; i++) for (const [s, e] of todo)
    html = html.replace(new RegExp(`(<(\\w+)\\b[^>]*\\sid="${s.slice(1)}"[^>]*>)[^<]*(</\\2>)`), (m, a, t, z) => { todo.delete(s); return a + (e.innerHTML || esc(e.textContent)) + z; });
  const theme = (b.els.get('#theme') || {}).textContent;
  return { fmt: run('textHtml'), html: theme ? html.replace('</head>', () => `<style id="theme">${theme.replace(/</g, '')}</style>\n</head>`) : html, title: b.document.title, description: (b.els.get('meta[name=description]') || {}).content };
}

// "1746 Main St, Town, KY 40299" → the parts search engines ask for; any other form is sent as it is
const postal = a => { const m = String(a).match(/^(.+?),\s*([^,]+),\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)$/); return m ? { '@type': 'PostalAddress', streetAddress: m[1], addressLocality: m[2], addressRegion: m[3], postalCode: m[4], addressCountry: 'US' } : a; };

// First day on the site and length in seconds of our own videos; a video uploaded in the admin panel has the day of its file.
const VIDEOS = { 'install-guide.mp4': ['2026-12-16', 60], ...Object.fromEntries([28, 15, 16, 24, 29, 143, 44, 63, 21].map((s, i) => [`work/work-${i + 1}.mp4`, ['2026-12-18', s]])) };
// Guides: the day of the first publication
const GUIDES = { 'guide.html': '2026-12-14', 'composite-fence-cost.html': '2026-12-19', 'composite-vs-vinyl-fence.html': '2026-12-19' };
const HOME = { street: '1746 Watterson Trail', geo: [38.2186, -85.5558] }; // the same point the 100 miles are counted from
export const DAY = '@day-of-this-page'; // the server puts the day of the last change here

const unesc = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function structuredData(key, { base, content, catalog, retail, uploadDay = () => '' }, title, description, url, html = '', image = '') {
  const S = content.site, abs = u => new URL(u, base).href, phone = realPhone(S.phone), org = { '@id': base + '#organization' };
  const kits = catalog.styles.flatMap(s => s.variants.map(v => Number(retail[v.sku]))).filter(p => p > 0), usd = n => '$' + n.toFixed(2);
  const out = [{ '@type': S.address ? ['Organization', 'LocalBusiness'] : 'Organization', ...org, name: S.brandName, url: base, logo: abs('img/logo.png'), image: abs('img/logo.png'), description: plain(S.footerAbout), email: S.email, ...(phone ? { telephone: phone } : {}),
    ...(S.address ? { address: postal(S.address) } : {}), areaServed: [{ '@type': 'City', name: 'Louisville, KY' }, { '@type': 'State', name: 'Kentucky' }, { '@type': 'Country', name: 'United States' }],
    ...(String(S.address).startsWith(HOME.street) ? { geo: { '@type': 'GeoCoordinates', latitude: HOME.geo[0], longitude: HOME.geo[1] } } : {}),
    ...(S.address && kits.length ? { priceRange: `${usd(Math.min(...kits))} - ${usd(Math.max(...kits))} per 6 ft fence section` } : {}),
    contactPoint: { '@type': 'ContactPoint', contactType: 'sales', email: S.email, ...(phone ? { telephone: phone } : {}), areaServed: 'US', url: abs('quote.html') },
    ...(content.faq.some(x => /\breturn/i.test(x.q)) ? { hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', merchantReturnLink: abs('support.html#faq') } } : {}) },
  { '@type': 'WebSite', '@id': base + '#website', url: base, name: S.brandName, ...(S.brandName === 'FenceSets' ? { alternateName: ['Fence Sets', 'fencesets.com'] } : {}), inLanguage: 'en-US', publisher: org },
  { '@type': 'WebPage', '@id': url + '#webpage', url, name: title, description, inLanguage: 'en-US', dateModified: DAY, isPartOf: { '@id': base + '#website' }, ...(image ? { primaryImageOfPage: { '@type': 'ImageObject', url: image } } : {}) }];
  const crumbs = list => out.push({ '@type': 'BreadcrumbList', itemListElement: [['Home', ''], ...list].map(([name, u], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(u || '/') })) });
  const list = styles => out.push({ '@type': 'ItemList', itemListElement: styles.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: `${s.name} Fence Kit`, url: abs('product.html?style=' + s.id) })) });
  const video = (file, poster, name, description) => { const [day, sec] = VIDEOS[file] || [uploadDay(file)]; if (day) out.push({ '@type': 'VideoObject', name, description, thumbnailUrl: abs(poster), contentUrl: abs(file), uploadDate: day + 'T00:00:00-05:00', ...(sec ? { duration: `PT${sec}S` } : {}), publisher: org }); };
  if (key.style) {
    const s = key.style, cat = catalog.categories.find(c => c.id === s.category) || { name: '' }, priced = s.variants.filter(v => retail[v.sku] != null), prices = priced.map(v => retail[v.sku]);
    out.push({ '@type': 'Product', '@id': url + '#product', name: `${s.name} Composite Fence Kit`, description: plain(s.description), image: [...new Set([s.photo, ...s.variants.map(v => v.photo)].filter(Boolean))].map(abs),
      url, brand: { '@type': 'Brand', name: S.brandName }, category: `${cat.name} fence`, material: 'Co-extruded WPC composite boards, aluminum posts and rails', color: catalog.colors.map(c => c.name).join(', '), sku: s.variants.at(-1).sku,
      size: s.variants.map(v => `${v.height} ft tall x ${v.width || 6} ft wide`), width: { '@type': 'QuantitativeValue', value: s.variants[0].width || 6, unitCode: 'FOT' },
      additionalProperty: [['Section width', `${s.variants[0].width || 6} ft`], ['Available heights', s.variants.map(v => v.height + ' ft').join(', ')], ['Fence type', cat.name], ['Posts and rails', 'Matte black aluminum']].map(([name, value]) => ({ '@type': 'PropertyValue', name, value })),
      ...(prices.length ? { offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: Math.min(...prices).toFixed(2), highPrice: Math.max(...prices).toFixed(2), offerCount: prices.length,
        offers: priced.map(v => ({ '@type': 'Offer', sku: v.sku, name: `${v.height} ft tall x ${v.width || 6} ft wide section kit`, price: Number(retail[v.sku]).toFixed(2), priceCurrency: 'USD', url: `${url}&h=${v.height}` })) } } : {}) });
    crumbs([['Fence Kits', 'shop.html'], [cat.name, 'shop.html?cat=' + s.category], [s.name, key.canonical]]);
  } else if (key.page === 'shop.html') {
    list(catalog.styles.filter(s => !key.category || s.category === key.category.id));
    crumbs([['Fence Kits', 'shop.html'], ...(key.category ? [[key.category.name, key.canonical]] : [])]);
  } else if (key.page === 'index.html') { const shown = catalog.styles.filter(s => html.includes(`href="product.html?style=${s.id}"`)); if (shown.length) list(shown);
  } else { const s = STATE_PAGES.find(s => s.page === key.page); crumbs(s ? [['Fence Delivery by State', 'fence-delivery-by-state.html'], [s.name, key.canonical]] : [[title.split(/ [|—] /)[0], key.canonical]]); }
  if (key.page === 'support.html' && content.faq.length) out.push({ '@type': 'FAQPage', mainEntity: content.faq.map(x => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: plain(x.note ? `${x.a} ${x.note}` : x.a) } })) });
  const own = STATE_PAGES.some(s => s.page === key.page), shown = s => key.page === 'fence-louisville-ky.html' || html.includes(`href="product.html?style=${s.id}"`); // the fences on the page with their prices
  if (own || key.page === 'fence-louisville-ky.html') out.push({ '@type': 'ItemList', name: 'Fence styles and prices', itemListElement: catalog.styles.filter(shown).map(s => [s, s.variants.map(v => retail[v.sku]).filter(p => p != null)]).filter(([, p]) => p.length).map(([s, p], i) => ({ '@type': 'ListItem', position: i + 1,
    item: { '@type': 'Product', name: `${s.name} Composite Fence Kit`, description: plain(s.description), url: abs('product.html?style=' + s.id), image: abs(s.photo), brand: { '@type': 'Brand', name: S.brandName },
      offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: Math.min(...p).toFixed(2), highPrice: Math.max(...p).toFixed(2), offerCount: p.length } } })) });
  const asked = own || ['index.html', 'fence-faq.html'].includes(key.page) ? [...html.matchAll(/<details><summary\b[^>]*>(.+?)<\/summary><p\b[^>]*>(.+?)<\/p><\/details>/g)].map(([, q, a]) => ({ '@type': 'Question', name: unesc(q), acceptedAnswer: { '@type': 'Answer', text: unesc(a.replace(/<[^>]+>/g, '')) } })) : []; // the questions that are visible on the page
  if (asked.length) out.push({ '@type': 'FAQPage', mainEntity: asked });
  if (key.page === 'work.html') for (const w of content.site.work || []) if (!w.hidden && w.video && w.poster && w.title) video(w.video, w.poster, w.title, `${w.title}. Composite fence installation video by ${S.brandName}.`);
  const I = content.install || {};
  if (I.video && I.poster && /<div class="vid"[^>]*><video/.test(html)) video(I.video, I.poster, 'How to install a composite fence', plain(`Installation video of a ${S.brandName} composite fence kit. ${(I.steps || []).map((s, i) => `${i + 1}. ${s.text}`).join(' ')}`).slice(0, 900));
  if (GUIDES[key.page]) out.push({ '@type': 'Article', '@id': url + '#article', headline: unesc((html.match(/<h1\b[^>]*>(.*?)<\/h1>/s) || ['', title])[1].replace(/<[^>]+>/g, '')).trim(), description, ...(image ? { image } : {}), datePublished: GUIDES[key.page] + 'T00:00:00-05:00', dateModified: DAY + 'T00:00:00-05:00', inLanguage: 'en-US',
    author: { '@type': 'Organization', name: S.brandName, url: base }, publisher: org, mainEntityOfPage: { '@id': url + '#webpage' } });
  if (key.page === 'gates.html') out.push({ '@type': 'ItemList', name: 'Fence gate kits and prices', itemListElement: catalog.gates.kits.map(g => [g, g.options.map(o => Number(retail[o.sku])).filter(p => p > 0)]).filter(([, p]) => p.length).map(([g, p], i) => ({ '@type': 'ListItem', position: i + 1,
    item: { '@type': 'Product', name: `${g.name} Kit`, description: plain(`${g.size}. ${g.use}`), url: abs('gates.html#' + g.id), image: abs(g.photo), brand: { '@type': 'Brand', name: S.brandName }, material: 'Matte black aluminum frame',
      offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: Math.min(...p).toFixed(2), highPrice: Math.max(...p).toFixed(2), offerCount: p.length } } })) });
  return { '@context': 'https://schema.org', '@graph': out };
}

/* The pages with fixed layout and every text on them that the admin panel can change. The texts are marked in the HTML with data-t="page.number":
   the number is the name of the owner's own version, so never renumber or reuse it; a new text gets the next free number. */
export const TEXT_PAGES = [['work', 'Our Work'], ['shop', 'All Fence Kits'], ['gates', 'Fence Gates'], ['calculator', 'Fence Calculator'], ['quote', 'Get a Quote'], ['fence-faq', 'Fence FAQ'], ['guide', 'Buying Guide'],
  ['composite-fence-cost', 'Composite Fence Cost'], ['composite-vs-vinyl-fence', 'Composite vs. Vinyl'], ['fence-louisville-ky', 'Fence Louisville, KY'], ['fence-delivery-by-state', 'Fence Delivery by State'], ...STATE_PAGES.map(s => [s.page.slice(0, -5), 'Fence Kits: ' + s.name]), ['privacy', 'Privacy Policy']];
export function pageTexts(site, standard = {}) {
  const md = h => unesc(h.replace(/<b>(.*?)<\/b>/g, '**$1**').replace(/<a [^>]*?href="([^"]*)"[^>]*>(.*?)<\/a>/g, '[$2]($1)').replace(/<[^>]+>/g, '')).trim();
  return TEXT_PAGES.map(([id, name]) => {
    const html = readFileSync(join(site, id + '.html'), 'utf8'), item = (k, tag, v) => ({ k, tag, text: standard[k] ?? md(v) });
    return { id, name, page: id + '.html', items: [...html.matchAll(/<(\w+)\b[^>]*\sdata-t="([\w.-]+)"[^>]*>([\s\S]*?)<\/\1>/g)].map(([, tag, k, v]) => item(k, tag.toLowerCase(), v)),
      google: [item(id + '.google-title', 'gtitle', html.match(/<title>([\s\S]*?)<\/title>/)[1]), item(id + '.google-text', 'gtext', html.match(/<meta name="description" content="([^"]*)">/)[1])] };
  });
}

/* data: { base, site, content, catalog, retail, generated(name) } → finished HTML */
export function renderPublicPage(key, data) {
  let html = readFileSync(join(data.site, key.page), 'utf8'), title = '', description = '', fmt = v => esc(plain(v));
  const tag = /<title>([\s\S]*?)<\/title>/, meta = /<meta name="description" content="([^"]*)">/, pg = data.content.pages[PAGE_OF[key.page]] || {};
  const fallback = { title: (html.match(tag) || [])[1] || '', description: (html.match(meta) || [])[1] || '' };
  try { const d = draw(data.site, html, key, data.generated, data.retail); html = d.html; fmt = d.fmt; title = d.title; description = d.description; }
  catch (e) { console.error(`Page ${key.page}${key.search} could not be drawn on the server: ${e.message}`); } // the browser still draws it
  const own = data.content.texts || {};
  // texts edited in the admin panel (<h1 data-t="shop.title">…); an emptied text is not shown
  html = html.replace(/(<(\w+)\b[^>]*\sdata-t="([\w.-]+)"[^>]*)>([\s\S]*?)(<\/\2>)/g, (m, a, t, k, old, z) => { const v = own[k]; return v == null || (key.category && /^shop\.(title|intro)$/.test(k)) ? m : `${a}${v ? '' : ' hidden'}>${fmt(v)}${z}`; });
  const id = key.page.slice(0, -5), mine = k => key.category ? '' : own[`${id}.${k}`];
  title = mine('google-title') || title || pg.title || unesc(fallback.title); description = mine('google-text') || description || pg.description || unesc(fallback.description);
  const url = data.base + key.canonical, hero = data.content.pages.home?.blocks?.flatMap(b => b.cols ? b.cols.flat() : []).find(e => e.kind === 'image' && e.src)?.src;
  const first = STATE_PAGES.some(s => s.page === key.page) || key.page === 'fence-louisville-ky.html' ? data.catalog.styles.find(s => s.id === (html.match(/<a class="card" href="product\.html\?style=([\w-]+)"/) || [])[1]) // the first fence on the page
    : key.category && data.catalog.styles.find(s => s.category === key.category.id);
  const photo = key.style || first, image = new URL(photo?.photo || (key.page === 'gates.html' && data.catalog.gates.kits.at(-1)?.photo) || hero || 'img/logo.png', data.base).href;
  const og = { 'og:type': key.style ? 'product' : 'website', 'og:site_name': data.content.site.brandName, 'og:locale': 'en_US', 'og:title': title, 'og:description': description, 'og:url': url, 'og:image': image, 'og:image:alt': photo ? `${photo.name} composite fence` : `Composite fence by ${data.content.site.brandName}` };
  const head = `<link rel="canonical" href="${esc(url)}">\n<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">\n`
    + Object.entries(og).map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('\n') + `\n<meta name="twitter:card" content="summary_large_image">\n`
    + jsonLd(structuredData(key, data, title, description, url, html, image)) + '\n';
  const prices = `<script>window.FS_RETAIL=${JSON.stringify(data.retail).replace(/</g, '\\u003c')}</script>\n`; // see Prices in common.js
  html = html.replace('<script src="catalog.js">', m => prices + m).replace('<link rel="preconnect" href="https://fonts.googleapis.com">', m => m + '\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>');
  return html.replace(tag, () => `<title>${esc(title)}</title>`).replace(meta, () => `<meta name="description" content="${esc(description)}">`).replace('</head>', () => head + '</head>');
}

export const listed = catalog => [...PUBLIC_PAGES.filter(p => p !== 'product.html').map(p => p === 'index.html' ? '' : p),
  ...catalog.categories.filter(c => catalog.styles.some(s => s.category === c.id)).map(c => 'shop.html?cat=' + c.id), ...catalog.styles.map(s => 'product.html?style=' + s.id)];
export const sitemap = ({ base, catalog, content, day, page }) => {
  const photos = u => { // photos for Google Images
    const s = catalog.styles.find(s => u === 'product.html?style=' + s.id), c = u.match(/^shop\.html(?:\?cat=(.+))?$/);
    const list = s ? [s.photo, ...s.variants.map(v => v.photo)] : c ? catalog.styles.filter(s => !c[1] || s.category === c[1]).map(s => s.photo) : u === 'gates.html' ? catalog.gates.kits.map(g => g.photo) : u === 'work.html' ? (content.site.work || []).filter(w => !w.hidden).map(w => w.poster) : [];
    const drawn = [...((page && page(u)) || '').replace(/<script[\s\S]*?<\/script>/g, '').matchAll(/<img\b[^>]*\ssrc="([^"]+\.(?:jpe?g|png|webp|avif))"/g)].map(m => m[1]);
    return [...new Set([...list, ...drawn].filter(Boolean))].map(p => `<image:image><image:loc>${esc(new URL(p, base).href)}</image:loc></image:image>`).join('');
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${listed(catalog).map(u => `<url><loc>${esc(base + u)}</loc>${day ? `<lastmod>${day(u)}</lastmod>` : ''}${photos(u)}</url>`).join('\n')}\n</urlset>\n`;
};
export const robots = ({ base }) => `# Search engines and AI assistants are welcome.\nUser-agent: *\nAllow: /\nDisallow: /api/\nAllow: /api/prices\n\nSitemap: ${base}sitemap.xml\n`;

/* llms.txt: the site in plain text for AI assistants. */
export function llms({ base, content, catalog, retail }) {
  const S = content.site, phone = realPhone(S.phone), usd = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), link = (t, u) => `[${t}](${base}${u})`;
  const styles = catalog.styles.map(s => {
    const p = s.variants.filter(v => retail[v.sku] != null).map(v => `${v.height} ft tall ${usd(retail[v.sku])}`), c = catalog.categories.find(c => c.id === s.category);
    return `- ${link(`${s.name} Fence Kit`, 'product.html?style=' + s.id)}: ${c ? c.name + '. ' : ''}${plain(s.description)}${p.length ? ` Price per 6 ft wide section: ${p.join(', ')}.` : ''}`;
  });
  const six = catalog.styles.flatMap(s => s.variants.filter(v => v.height === 6 && retail[v.sku] != null).map(v => retail[v.sku] / (v.width || 6))), perFoot = six.length ? `${usd(Math.min(...six))} to ${usd(Math.max(...six))}` : '';
  return `# ${S.brandName}

> ${plain(content.pages.home?.description)}

${S.brandName} sells composite fence kits in the United States${S.address ? ` (${S.address})` : ''}. One kit is one complete fence section, 6 feet wide: composite boards, aluminum post, rails and cap. Orders start with a quote request; the team confirms availability, price and delivery before payment. Third-party carriers deliver your order. Delivery is free within 100 miles of Jeffersontown, Kentucky. Over 100 miles, the customer pays for delivery, and we tell you the cost before you pay.

## Fence kits

${styles.join('\n')}

${perFoot ? `Price per linear foot, 6 ft tall: ${perFoot}, materials only. Installation and delivery over 100 miles are extra.\n\n` : ''}Board colors: ${catalog.colors.map(c => c.name).join(', ')}. Posts, rails and caps are matte black aluminum.

## Gates

${catalog.gates.kits.map(g => `- ${link(g.name, 'gates.html#' + g.id)}: ${g.size}. ${plain(g.use)}`).join('\n')}

## Guides and tools

- ${link('Composite fence buying guide', 'guide.html')}: style, height, number of kits, price per section
- ${link('Composite fence cost per foot', 'composite-fence-cost.html')}: price per linear foot by height and style, totals for 50 to 200 ft
- ${link('Composite vs. vinyl fence', 'composite-vs-vinyl-fence.html')}: look, strength, upkeep, repair and cost
- ${link('Fence kits in Louisville, KY', 'fence-louisville-ky.html')}: local supplier in Jeffersontown, Kentucky, free delivery within 100 miles
- ${link('Fence delivery by state', 'fence-delivery-by-state.html')}: delivery to all 50 states, distances to large cities and local tips for every state
${STATE_PAGES.map(s => `- ${link(`Fence kits in ${s.name}`, s.page)}: styles and prices, delivery distances, local fence rules and weather tips`).join('\n')}
- ${link('Fence FAQ', 'fence-faq.html')}: cost, privacy, DIY installation, posts, composite panels, gates and delivery
- ${link('Fence calculator', 'calculator.html')}: how many 6 ft sections a fence needs
- ${link('DIY', 'diy.html')} and ${link('installation and support', 'support.html')}
- ${link('Contractor program', 'contractors.html')}
- ${link('Our work', 'work.html')}: videos of installed composite fences
- ${link('Get a quote', 'quote.html')}

## Questions and answers

${content.faq.map(x => `### ${plain(x.q)}\n\n${plain(x.note ? `${x.a} ${x.note}` : x.a)}`).join('\n\n')}

## Contact

${[phone && `Phone: ${phone}`, S.email && `Email: ${S.email}`, S.address && `Address: ${S.address}`].filter(Boolean).join('\n')}
`;
}

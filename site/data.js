/* FenceSets — site config and catalog helpers.
   Product data lives in catalog.js (generated from catalog/catalog.json).
   Prices are never stored in the site: they come from the server (/api/prices). */
const CONFIG = {
  phone: '(502) 919-7005', tel: '5029197005',
  email: 'info@UnitedSourceGroupllc.com',
  address: '1746 Watterson Trail, Jeffersontown, KY 40299',
  api: '',                 // same origin; set to the server URL if the site is hosted elsewhere
  warranty: '',            // not documented in the official catalog — fill in when the owner confirms
  catalogPdf: 'fencesets-catalog-2026.pdf',
};

const STYLE = id => CATALOG.styles.find(s => s.id === id);
const CATEGORY = id => CATALOG.categories.find(c => c.id === id);
const COLOR = name => CATALOG.colors.find(c => c.name === name);
const COMPONENT = sku => CATALOG.components.find(c => c.sku === sku);
const GATE = id => CATALOG.gates.kits.find(g => g.id === id);
const INFILL = id => CATALOG.gates.infills.find(i => i.id === id);
const usd = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/* Any SKU → display info for cart and order lines. */
function ITEM(sku) {
  for (const s of CATALOG.styles) {
    const v = s.variants.find(v => v.sku === sku);
    if (v) return { sku, kind: 'kit', name: `${s.name} Fence Kit`, detail: `${v.height}' H × 6' W section`, img: v.photo, colorRequired: true, url: `product.html?style=${s.id}&h=${v.height}` };
  }
  for (const g of CATALOG.gates.kits) {
    const o = g.options.find(o => o.sku === sku);
    if (o) return { sku, kind: 'gate', name: `${g.name} Kit`, detail: `${g.size} · ${INFILL(o.infill).name}`, img: g.photo, colorRequired: o.infill === 'composite', url: `gates.html#${g.id}` };
  }
  const f = CATALOG.gates.frames.find(f => f.sku === sku);
  if (f) return { sku, kind: 'gate-frame', name: f.name, detail: `${f.size} · frame only (posts & infill not included)`, img: 'img/cat/gate-frame.jpg', colorRequired: false, url: 'gates.html' };
  const c = COMPONENT(sku);
  if (c) return { sku, kind: 'part', name: c.name, detail: c.unit === 'each' ? 'Component' : `Component · ${c.unit}`, img: sku === 'USGF109' ? 'img/cat/parts-grid.jpg' : 'img/cat/parts-diagram.jpg', colorRequired: sku === 'USGF109', url: 'shop.html#parts' };
  return null;
}

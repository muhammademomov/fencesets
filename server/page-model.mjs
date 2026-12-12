/* Page model: a page is a list of blocks. Two sorts of block:
   - element blocks (hero, cards, band, imageText, text, buttons, contact):
       { type, ...look settings, split?: '3-2' | '2-3', cols: [[element, …], [element, …]] }
     'type' is the look, 'cols' holds one or two columns of elements, top to bottom.
       element = { kind, ...its own fields, hidden?, mo? (place on phones) }
   - widget blocks (categories, products, faq, install, contractorForm): fixed fields, filled from other sections.
   migratePages() turns the older format (fixed fields in every block) into this one. It is safe to run twice. */

const S = v => typeof v === 'string' ? v : '';
const A = v => Array.isArray(v) ? v : [];
const strs = v => A(v).filter(x => typeof x === 'string');
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
// Element with its empty fields left out.
const el = (kind, f = {}) => ({ kind, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v != null && v !== false)) });
const button = x => el('button', { label: S(x.label), href: S(x.href), style: x.style === 'outline' ? 'outline' : '' });
const buttons = list => A(list).filter(x => isObj(x) && x.label).map(button);
const label = b => b.eyebrow ? [el('label', { text: S(b.eyebrow) })] : [];
const title = b => b.title || b.accent ? [el('title', { text: S(b.title), accent: S(b.accent) })] : [];
const text = b => b.text ? [el('text', { text: S(b.text) })] : [];
const image = b => b.image ? [el('image', { src: S(b.image), alt: S(b.imageAlt) })] : [];
// Column widths from the old "image size"; imageFirst = the picture is in the left column.
const split = (size, imageFirst) => ({ small: imageFirst ? '2-3' : '3-2', large: imageFirst ? '3-2' : '2-3' }[size]);

const TO_COLS = {
  hero(b) {
    const words = [...label(b), ...title(b), ...(b.subtitle ? [el('subtitle', { text: S(b.subtitle) })] : []), ...text(b),
      ...A(b.paths).filter(isObj).map(p => el('choice', { eyebrow: S(p.eyebrow), title: S(p.title), link: S(p.link), href: S(p.href), style: p.style === 'tinted' ? 'tinted' : '' })),
      ...buttons(b.buttons), ...(strs(b.badges).length ? [el('badges', { items: strs(b.badges) })] : [])];
    const left = b.imageSide === 'left';
    return { split: split(b.imageSize, left), cols: left ? [image(b), words] : [words, image(b)] };
  },
  cards: b => ({ cols: [[...label(b), ...title(b), ...text(b), ...(b.linkLabel ? [el('link', { text: S(b.linkLabel), href: S(b.linkHref) })] : []),
    ...A(b.items).filter(isObj).map(x => el('card', { title: S(x.title), text: S(x.text), anchor: S(x.anchor) })), ...buttons(b.buttons)]] }),
  band: b => ({ cols: [[...label(b), ...title(b), ...text(b), ...(isObj(b.button) && b.button.label ? [el('button', { label: S(b.button.label), href: S(b.button.href) })] : [])],
    strs(b.items).length ? [el('list', { items: strs(b.items) })] : []] }),
  imageText(b) {
    const words = [...title(b), ...text(b), ...buttons(b.buttons)];
    return { split: split(b.imageSize, !b.reverse), cols: b.reverse ? [words, image(b)] : [image(b), words] };
  },
  text: b => ({ cols: [[...title(b), ...text(b), ...buttons(b.buttons)]] }),
  buttons: b => ({ cols: [[...title(b), ...buttons(b.buttons)]] }),
  contact: b => ({ cols: [[...title(b), ...(b.showAddress ? [el('address')] : []), ...text(b)], [el('call', { label: 'Call' }), el('email', { label: 'Email us' })]] }),
};
const KEEP = ['type', 'hidden', 'anchor', 'spaced', 'background', 'variant', 'columns', 'card', 'narrow']; // look settings that stay on the block

export function migrateBlock(b) {
  if (!isObj(b) || b.cols || !Object.hasOwn(TO_COLS, b.type)) return b;
  const out = {}; for (const k of KEEP) if (b[k] !== undefined) out[k] = b[k];
  const { split: w, cols } = TO_COLS[b.type](b);
  return { ...out, ...(w ? { split: w } : {}), cols };
}
export function migratePages(v) {
  if (!isObj(v)) return v;
  return Object.fromEntries(Object.entries(v).map(([k, pg]) => [k, isObj(pg) && Array.isArray(pg.blocks) ? { ...pg, blocks: pg.blocks.map(migrateBlock) } : pg]));
}

// Text fields of every element kind; 'items' is a list of strings.
export const ELEMENT_FIELDS = {
  label: ['text'], title: ['text', 'accent'], subtitle: ['text'], text: ['text'], link: ['text', 'href'], image: ['src', 'alt'],
  button: ['label', 'href', 'style'], choice: ['eyebrow', 'title', 'link', 'href', 'style'], card: ['title', 'text', 'anchor'],
  badges: ['items'], list: ['items'], address: [], call: ['label'], email: ['label'],
};
/* Returns an error text, or '' when the pages are fine. */
export function pagesError(v) {
  if (!isObj(v)) return 'Invalid content.';
  for (const [k, pg] of Object.entries(v)) {
    if (!/^[a-z0-9-]{1,40}$/.test(k) || !isObj(pg) || !Array.isArray(pg.blocks)) return 'Invalid page.';
    for (const b of pg.blocks) {
      if (!isObj(b) || typeof b.type !== 'string') return 'Each block needs a type.';
      if (b.cols === undefined) continue;
      if (!Object.hasOwn(TO_COLS, b.type)) return `Block "${b.type}" cannot hold elements.`;
      if (!Array.isArray(b.cols) || b.cols.length < 1 || b.cols.length > 2 || !b.cols.every(Array.isArray)) return 'A block needs one or two columns.';
      if (b.split != null && !['', '3-2', '2-3'].includes(b.split)) return 'Invalid column widths.';
      for (const e of b.cols.flat()) {
        if (!isObj(e) || typeof e.kind !== 'string' || !Object.hasOwn(ELEMENT_FIELDS, e.kind)) return `Unknown element: ${isObj(e) ? String(e.kind).slice(0, 40) : typeof e}.`;
        if (e.mo !== undefined && !(Number.isInteger(e.mo) && e.mo >= 0 && e.mo < 1000)) return 'Invalid phone order.';
        for (const f of ELEMENT_FIELDS[e.kind]) {
          if (e[f] == null) continue;
          if (f === 'items' ? !Array.isArray(e[f]) || e[f].some(x => typeof x !== 'string') : typeof e[f] !== 'string') return `Invalid value in "${e.kind}".`;
        }
      }
    }
  }
  return '';
}

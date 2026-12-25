/* FenceSets admin panel: orders, contractors, block-based page editor with live preview, products,
   prices, FAQ, installation, calculator, site settings, media library, team and history.
   English by default; Russian via the switch in the sidebar (admin-i18n.js). */
'use strict';
let LANG = localStorage.getItem('fs-admin-lang') || 'en';
const L = s => (LANG === 'ru' && ADMIN_RU[s]) || s;
const clone = o => JSON.parse(JSON.stringify(o));
const get = (o, p) => p.reduce((a, k) => (a == null ? a : a[k]), o);
const setAt = (o, p, v) => { let a = o; for (let i = 0; i < p.length - 1; i++) { if (a[p[i]] == null) a[p[i]] = typeof p[i + 1] === 'number' ? [] : {}; a = a[p[i]]; } a[p[p.length - 1]] = v; };
const when = t => t ? new Date(t).toLocaleString(LANG === 'ru' ? 'ru-RU' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '';
const kb = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB';
const money = v => (v == null ? '—' : usd(v));
const KEY_NAMES = { site: 'Site settings', pages: 'Pages', faq: 'FAQ', install: 'Installation', calculator: 'Calculator', texts: 'Page texts', catalog: 'Products' };

let PT = []; // fixed pages and their texts: [{ id, name, page, items: [{ k, tag, text }], google }]
let ME = null, C = null, C0 = null, STATE = {}, D = {}, MEDIA = [];
const dirty = new Set();
let cur = 'orders';

/* ---------- boot & sign-in ---------- */
async function boot() {
  try { ME = (await api('/api/admin/me')).user; }
  catch (e) { return e.status === 401 || e.status === 403 ? loginView(e.status === 403) : offline(); }
  const r = await api('/api/admin/content'); C = r.content; C0 = clone(C); STATE = r.state; PT = r.pageTexts;
  cur = sectionOf(location.hash) || 'orders';
  shell(); go(cur);
  refreshCounts();
}
function offline() {
  $('#app').innerHTML = `<div class="login"><div class="card pad"><h1 style="font-size:26px">FenceSets admin</h1><p class="err" style="margin-top:12px">${L('The server is not reachable. The admin panel needs the FenceSets server running.')}</p></div></div>`;
}
function loginView(notTeam) {
  $('#app').innerHTML = `<div class="login"><div class="card pad">
   <div style="display:flex;justify-content:space-between;align-items:center"><h1 style="font-size:26px">${L('Team sign in')}</h1>${langSwitch()}</div>
   ${notTeam ? `<p class="warn small" style="margin-top:12px">${L('This account has no admin access.')}</p>` : ''}
   <form class="fs" id="lf" style="margin-top:16px" novalidate>
    <label class="af">${L('Email')}<input name="email" type="email" autocomplete="username" required></label>
    <label class="af">${L('Password')}<input name="password" type="password" autocomplete="current-password" required></label>
    <button class="btn" type="submit">${L('Sign in')}</button><span class="err" role="alert"></span>
   </form></div></div>`;
  bindLang();
  $('#lf').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    try { await api('/api/auth/login', { method: 'POST', body: { email: f.email.value, password: f.password.value } }); boot(); }
    catch (x) { f.querySelector('.err').textContent = x.message; }
  };
}
const langSwitch = () => `<span class="lang" role="group" aria-label="Language"><button type="button" data-lang="en" aria-pressed="${LANG === 'en'}">EN</button><button type="button" data-lang="ru" aria-pressed="${LANG === 'ru'}">RU</button></span>`;
function bindLang() { $$('[data-lang]').forEach(b => b.onclick = () => { LANG = b.dataset.lang; localStorage.setItem('fs-admin-lang', LANG); ME && C ? (shell(), go(cur)) : boot(); }); }

/* ---------- shell ---------- */
const NAV = [
  ['Sales', [...CRM_NAV, ['stats', 'Statistics']]],
  ['Website', [['pages', 'Pages'], ['products', 'Products'], ['prices', 'Prices'], ['work', 'Our Work'], ['faq', 'FAQ'], ['install', 'Installation'], ['calculator', 'Calculator'], ['settings', 'Site settings'], ['media', 'Media library']]],
  ['Account', [['team', 'Team'], ['history', 'History'], ['help', 'Help'], ['checks', 'Data checks']]],
];
function shell() {
  document.documentElement.lang = LANG;
  $('#app').innerHTML = `<div class="ad"><aside class="ad-side">
   <a class="brand" href="index.html" target="_blank" rel="noopener"><img src="img/logo.svg?v=3" alt=""><span>FenceSets</span></a><button class="mnu" type="button" id="mnu" aria-expanded="false" aria-controls="adNav"><b aria-hidden="true">☰</b> ${L('Menu')}<span class="cnt red" id="n-menu" hidden></span></button>
   <div class="ad-nav" id="adNav">${NAV.map(([g, items]) => `<div class="grp">${L(g)}</div>${items.map(([k, t]) => `<button class="nv" data-go="${k}" aria-current="${k === cur}">${L(t)}<span class="cnt" id="n-${k}" hidden></span></button>`).join('')}`).join('')}
   <div class="foot">${langSwitch()}<span>${esc(ME.name || ME.email)}<br><span style="opacity:.7">${ME.owner ? L('Owner') : L('Staff')}</span></span><a href="index.html" target="_blank" rel="noopener">${L('Open website')}</a><button type="button" id="out">${L('Sign out')}</button></div></div>
  </aside><div class="ad-main"><div class="ad-top"><div><h1 id="ttl"></h1><div class="sub" id="sub"></div></div><div class="savebar" id="savebar"></div></div><div id="pane"></div></div></div>`;
  bindLang();
  $$('[data-go]').forEach(b => b.onclick = () => { menu(false); go(b.dataset.go); });
  $('#mnu').onclick = () => menu(!$('.ad-side').classList.contains('open'));
  $('#out').onclick = async () => { if (dirty.size && !await saveAllDrafts() && !confirm(L('You have unsaved changes. Sign out anyway?'))) return; dirty.clear(); await api('/api/auth/logout', { method: 'POST' }); location.reload(); };
  showCounts();
}
// On a phone the list of sections opens with the button "Menu".
function menu(open) { const s = $('.ad-side'); if (!s) return; s.classList.toggle('open', open); $('#mnu').setAttribute('aria-expanded', open); if (open) $('.ad-nav').scrollTop = 0; }
document.addEventListener('click', e => { if (!e.target.closest('.ad-side')) menu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('.ad-side.open')) { menu(false); $('#mnu').focus(); } });
function go(k) {
  cur = k; history.replaceState(null, '', '#' + (k === 'client' ? 'client-' + OR.open : k));
  $$('[data-go]').forEach(b => b.setAttribute('aria-current', b.dataset.go === (k === 'ptexts' ? 'pages' : k)));
  const S = SECTIONS[k], sd = $('.ad-side'), on = sd.querySelector('[data-go][aria-current=true]');
  if (on && on.offsetParent && (on.offsetTop < sd.scrollTop || on.offsetTop + on.offsetHeight > sd.scrollTop + sd.clientHeight)) sd.scrollTop = on.offsetTop - sd.clientHeight / 2;
  scrollTo({ top: 0, behavior: 'instant' });
  $('#ttl').textContent = L(S.title); $('#sub').textContent = S.sub ? L(S.sub) : '';
  PV.url = ''; PV.frame = null;
  const pane = $('#pane');
  if (S.preview) {
    pane.innerHTML = `<div class="edp${S.wide ? ' wide' : ''}"><div id="ed"></div>${previewBox()}</div>`;
    if (S.wide) pane.querySelector('.edp').insertAdjacentHTML('afterbegin', '<div id="ed0"></div>');
    bindPreview();
  } else pane.innerHTML = '<div id="ed"></div>';
  savebar();
  if (S.load) $('#ed').innerHTML = `<p class="mute ad-loading">${L('Loading…')}</p>`;
  Promise.resolve(S.load && S.load()).then(() => { if (cur === k) redraw(); }).catch(x => { $('#ed').innerHTML = `<p class="err">${esc(x.message)}</p>`; });
}
function redraw() {
  const S = SECTIONS[cur], ed = $('#ed'), y = scrollY;
  if (S.side) $('#ed0').innerHTML = S.side();
  ed.innerHTML = S.draw();
  const dm = $('#edm'); if (dm.open) { if (S.modal) { const st = dm.scrollTop; dm.innerHTML = S.modal(); dm.scrollTop = st; } else dm.close(); }
  if (S.bind) S.bind();
  if (S.preview) setPreview(S.preview());
  scrollTo(0, y);
}
/* ---------- drafts ----------
   C = what is on the screen, C0 = what the server has (the draft, or the published version when there is no draft).
   Changes go to the draft by themselves; the website changes only with "Publish". */
const SV = { busy: false, pub: false, err: '', conflict: null, t: 0, run: null };
const draftKeys = () => [...new Set([...Object.keys(STATE).filter(k => STATE[k].draft), ...dirty])];
function savebar() {
  const sb = $('#savebar'); if (!sb) return;
  if (!$('#publish')) { // built once, so a button is never replaced in the middle of a click
    sb.innerHTML = `<span class="ur"><button class="ib" type="button" id="undo" title="${L('Undo')} (Ctrl+Z)" aria-label="${L('Undo')}">↶</button><button class="ib" type="button" id="redo" title="${L('Redo')} (Ctrl+Shift+Z)" aria-label="${L('Redo')}">↷</button></span>
     <span id="svText" role="status"></span><button class="btn sm ghost" type="button" id="svTheirs">${L('Open the other version')}</button><button class="btn sm ghost" type="button" id="svMine">${L('Keep mine')}</button>
     <button class="btn sm ghost" type="button" id="discard">${L('Discard draft')}</button><button class="btn sm" type="button" id="publish">${L('Publish')}</button>`;
    $('#undo').onclick = () => stepHistory(false); $('#redo').onclick = () => stepHistory(true);
    $('#discard').onclick = discardDrafts; $('#publish').onclick = publish;
    $('#svMine').onclick = () => { delete STATE[SV.conflict.key].rev; SV.conflict = null; saveDrafts(); };
    $('#svTheirs').onclick = async () => { const k = SV.conflict.key; try { const r = await api('/api/admin/content'); SV.conflict = null; STATE[k] = r.state[k]; applyServer(k, r.content[k]); redraw(); } catch (x) { toast(L(x.message)); } };
  }
  const keys = draftKeys(), names = keys.map(k => L(KEY_NAMES[k])).join(', '), x = SV.conflict, at = keys.map(k => STATE[k].draft && STATE[k].draft.at).filter(Boolean).sort().pop();
  sb.hidden = !keys.length && !x && !SV.err && !['pages', 'ptexts', 'work', 'faq', 'install', 'calculator', 'settings', 'products'].includes(cur); // sections without a draft do not need it
  $('#undo').disabled = !UNDO.length; $('#redo').disabled = !REDO.length;
  const tx = $('#svText'); tx.className = x || SV.err ? 'sverr' : keys.length ? 'dirty' : 'small mute';
  tx.textContent = x ? `${L(KEY_NAMES[x.key])}: ${L('changed in another window')}${x.by ? ` (${x.by})` : ''}`
    : SV.err ? `${L('The draft is not saved')}: ${SV.err}`
    : keys.length ? `● ${L('Draft')}: ${names} · ${dirty.size ? L('Saving…') : `${L('saved')} ${at ? new Date(at).toLocaleTimeString(LANG === 'ru' ? 'ru-RU' : 'en-US', { hour: '2-digit', minute: '2-digit' }) : ''}`}`
    : L('All changes are published');
  $('#svTheirs').hidden = $('#svMine').hidden = !x;
  $('#discard').hidden = $('#publish').hidden = !keys.length || !!x;
  $('#discard').disabled = $('#publish').disabled = SV.pub; $('#publish').textContent = L(SV.pub ? 'Publishing…' : 'Publish');
  shopBar();
}
function scheduleSave(ms = 1200) { clearTimeout(SV.t); SV.t = setTimeout(saveDrafts, ms); }
// Sends every changed section to its draft. Returns true when nothing is left unsaved.
function saveDrafts() {
  clearTimeout(SV.t);
  return SV.run || (SV.run = (async () => {
    await null; // SV.run must be set before this ends, even when there is nothing to send
    let err = '';
    for (const k of [...dirty]) {
      if (SV.conflict && SV.conflict.key === k) continue;
      const s = snap(k);
      if (s === JSON.stringify(C0[k])) { dirty.delete(k); continue; }
      try {
        const r = await api('/api/admin/content/' + k, { method: 'PUT', body: { value: JSON.parse(s), rev: STATE[k].rev } });
        C0[k] = JSON.parse(s); STATE[k] = { rev: r.rev, draft: r.draft };
        if (snap(k) === s) dirty.delete(k); // otherwise it was changed again while saving
      } catch (x) {
        if (x.status === 409) SV.conflict = x.data; else { err = L(x.message); if (!x.status || x.status >= 500) scheduleSave(8000); }
      }
    }
    SV.err = err; SV.run = null;
    if (!err && !SV.conflict && dirty.size) scheduleSave();
    savebar(); return !dirty.size;
  })());
}
async function saveAllDrafts() { if (SV.run) await SV.run; while (dirty.size) { await saveDrafts(); if (SV.err || SV.conflict) return false; } return true; }
async function publish() {
  if (SV.pub) return; SV.pub = true; savebar();
  try {
    if (await saveAllDrafts() && draftKeys().length) {
      const r = await api('/api/admin/publish', { method: 'POST', body: { revs: Object.fromEntries(Object.entries(STATE).map(([k, v]) => [k, v.rev])) } });
      STATE = r.state; toast(L('Published. The website is updated.')); setTimeout(flushPrices);
      if (PV.frame) { PV.ready = false; PV.frame.src = PV.url.split('#')[0]; } // reload the preview from the published version
      if (cur === 'history') { await SECTIONS.history.load(); redraw(); }
    }
  } catch (x) {
    if (x.status !== 409) toast(L(x.message));
    else try { // someone else changed a draft: show it first, publish on the next press
      const r = await api('/api/admin/content');
      for (const k of Object.keys(STATE)) if (STATE[k].rev !== r.state[k].rev && !dirty.has(k)) { STATE[k] = r.state[k]; applyServer(k, r.content[k]); }
      redraw(); toast(L('Another person changed the draft. Check it and press Publish again.'));
    } catch (y) { toast(L(y.message)); }
  }
  SV.pub = false; savebar();
}
async function discardDrafts() {
  const keys = draftKeys();
  if (!confirm(`${L('Discard the draft and go back to what is on the website?')}\n\n${keys.map(k => `${L(KEY_NAMES[k])}${STATE[k].draft && STATE[k].draft.by !== ME.email ? ` (${STATE[k].draft.by})` : ''}`).join('\n')}`)) return;
  clearTimeout(SV.t); if (SV.run) await SV.run; clearTimeout(SV.t);
  try { for (const k of keys) { const r = await api(`/api/admin/content/${k}?rev=${encodeURIComponent(STATE[k].rev)}`, { method: 'DELETE' }); STATE[k] = { rev: r.rev, draft: r.draft }; applyServer(k, r.value); } }
  catch (x) { if (x.status === 409) SV.conflict = x.data; else toast(L(x.message)); }
  SV.err = ''; redraw(); savebar();
}
// The server's value replaces the one on the screen. It is an undo step, so nothing is lost.
function applyServer(k, value) {
  const old = snap(k); C[k] = value; C0[k] = clone(value); dirty.delete(k);
  if (snap(k) !== old) { UNDO.push({ k, s: old }); REDO.length = 0; }
  SNAP[k] = snap(k); LASTREC = {}; clampSel(); savebar();
}
function clampSel() {
  PG.sel = Math.max(0, Math.min(PG.sel, C.pages[PG.page].blocks.length - 1));
  if (C.catalog.styles.length) PR.sel = Math.min(PR.sel, C.catalog.styles.length - 1);
}
function touch(key) { record(key, TYPING); dirty.add(key); if (!SV.run) SV.err = ''; scheduleSave(); savebar(); schedulePreview(); }

/* ---------- undo / redo: snapshots of the changed content key ---------- */
const UNDO = [], REDO = [], SNAP = {}; let TYPING = false, LASTREC = {};
const snap = k => JSON.stringify(C[k]);
function record(k, typing) {
  const now = snap(k), prev = SNAP[k] ?? JSON.stringify(C0[k]);
  if (now === prev) return;
  const merge = typing && LASTREC.typing && LASTREC.k === k && Date.now() - LASTREC.t < 1200 && UNDO.length; // one undo step per burst of typing
  if (!merge) { UNDO.push({ k, s: prev }); if (UNDO.length > 300) UNDO.shift(); }
  REDO.length = 0; SNAP[k] = now; LASTREC = { k, t: Date.now(), typing: !!typing };
}
function stepHistory(redo) {
  const [from, to] = redo ? [REDO, UNDO] : [UNDO, REDO], e = from.pop();
  if (!e) return toast(L(redo ? 'Nothing to redo' : 'Nothing to undo'));
  to.push({ k: e.k, s: snap(e.k) });
  C[e.k] = JSON.parse(e.s); SNAP[e.k] = e.s; LASTREC = {};
  if (e.s === JSON.stringify(C0[e.k])) dirty.delete(e.k); else dirty.add(e.k);
  scheduleSave(); clampSel(); savebar(); redraw(); schedulePreview();
}
document.addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || !ME) return;
  const k = e.key.toLowerCase();
  if (k === 'z' || k === 'y') { e.preventDefault(); stepHistory(k === 'y' || e.shiftKey); }
});
window.addEventListener('beforeunload', e => { if (dirty.size) { saveDrafts(); e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.hidden && dirty.size) saveDrafts(); });

/* ---------- live preview ---------- */
const PV = { frame: null, ready: false, url: '', focus: null, device: localStorage.getItem('fs-admin-dev') || 'desktop', wide: localStorage.getItem('fs-admin-wide') === '1' };
const PV_W = 1000; // the computer view is at least this wide; it is shrunk to fit
const previewBox = () => `<div class="pv hide-m"><div class="pv-bar"><span>${L('Live preview')}<span class="pv-hint" id="pvHint"></span></span>
 <button type="button" id="pvWide" aria-pressed="${PV.wide}" title="${L('More room for the preview')}">⤢ ${L('Wide')}</button> <button type="button" data-dev="desktop" aria-pressed="${PV.device === 'desktop'}">${L('Desktop')}</button><button type="button" data-dev="mobile" aria-pressed="${PV.device === 'mobile'}">${L('Phone')}</button><a id="pvOpen" target="_blank" rel="noopener">${L('Open')} ↗</a></div>
 <div class="pv-box ${PV.device}"><iframe title="Preview"></iframe></div></div>`;
function fitPreview() {
  const box = $('.pv-box'), f = PV.frame; if (!box || !f || !box.clientWidth) return;
  const k = PV.device === 'desktop' ? Math.min(1, box.clientWidth / PV_W) : 1;
  Object.assign(f.style, k < 1 ? { width: PV_W + 'px', height: box.clientHeight / k + 'px', transform: `scale(${k})` } : { width: '', height: '', transform: '' });
  box.classList.toggle('shrunk', k < 1);
  $('#pvHint').textContent = L(cur !== 'pages' ? 'Click any text or picture to edit it' : PV.device === 'mobile' ? 'Dragging here changes the order on phones only' : 'Click to edit, drag to move');
}
function bindPreview() {
  PV.frame = $('.pv iframe'); PV.ready = false;
  $$('[data-dev]').forEach(b => b.onclick = () => { PV.device = b.dataset.dev; localStorage.setItem('fs-admin-dev', PV.device); $('.pv-box').className = 'pv-box ' + PV.device; $$('[data-dev]').forEach(x => x.setAttribute('aria-pressed', x === b)); fitPreview(); pushPreview(); });
  const wide = () => { $('.edp').classList.toggle('big', PV.wide); $('#pvWide').setAttribute('aria-pressed', PV.wide); };
  $('#pvWide').onclick = () => { PV.wide = !PV.wide; localStorage.setItem('fs-admin-wide', PV.wide ? '1' : '0'); wide(); }; wide();
  new ResizeObserver(fitPreview).observe($('.pv-box')); fitPreview();
}
function setPreview(url) {
  if (!PV.frame || !url) return;
  $('#pvOpen').href = url;
  if (PV.url !== url) { PV.url = url; PV.ready = false; PV.at = url.split('#')[1] || ''; PV.frame.src = url.split('#')[0]; } else pushPreview();
}
function publicCatalog(c) {
  return { ...c, colors: c.colors.filter(x => !x.hidden), styles: c.styles.filter(s => !s.hidden).map(s => ({ ...s, variants: s.variants.filter(v => !v.hidden) })).filter(s => s.variants.length), gates: { ...c.gates, kits: c.gates.kits.filter(k => !k.hidden).map(k => ({ ...k, options: (k.options || []).filter(o => !o.hidden) })).filter(k => k.options.length) } };
}
function pushPreview() {
  if (!PV.ready || !PV.frame || !PV.frame.contentWindow) return;
  const { catalog, ...content } = C;
  content.texts = { ...Object.fromEntries(PT.flatMap(p => p.items).map(x => [x.k, x.text])), ...C.texts };
  PV.frame.contentWindow.postMessage({ type: 'fs-preview', content: clone(content), catalog: publicCatalog(catalog), focus: PV.focus,
    edit: cur === 'pages' ? { names: Object.fromEntries(Object.entries(BLOCKS).map(([k, x]) => [k, L(x.name)])), sel: PG.sel, phone: PV.device === 'mobile', kinds: Object.fromEntries(Object.entries(KINDS).map(([k, x]) => [k, L(x.name)])),
      labels: { drag: L('Drag to move'), drop: L('Drop the block here'), group: L('Group'), groupT: L('Drag the whole group'), dup: L('Duplicate'), hide: L('Hide'), del: L('Delete'), no: L('cannot be placed here'), noPhone: L('on the phone: only inside its own block') } } : null }, location.origin);
  PV.focus = null;
}
let pvT; const schedulePreview = () => { clearTimeout(pvT); pvT = setTimeout(pushPreview, 250); };
window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || e.data.type !== 'fs-preview-ready' || !PV.frame || e.source !== PV.frame.contentWindow) return;
  PV.ready = true; pushPreview();
  const at = PV.at, w = PV.frame.contentWindow; PV.at = '';
  if (at) setTimeout(() => { const el = w.document && w.document.getElementById(at); if (el) w.scrollTo(0, el.getBoundingClientRect().top + w.scrollY - 80); }, 400); // inside the frame only
});

/* ---------- form builder ---------- */
// Field: {k, label, type: text|area|num|check|select|image|video|file|link|strings|list|obj|color, opts, fields, item, title, hint}
const LINKS = ['index.html', 'guide.html', 'composite-fence-cost.html', 'composite-vs-vinyl-fence.html', 'fence-louisville-ky.html', 'fence-delivery-by-state.html', 'fence-kits-new-york.html', 'fence-kits-washington.html', 'fence-kits-alabama.html', 'fence-kits-virginia.html', 'fence-kits-florida.html', 'fence-kits-indiana.html', 'fence-kits-ohio.html', 'fence-kits-tennessee.html', 'fence-kits-texas.html', 'fence-kits-north-carolina.html', 'privacy.html', 'fence-faq.html', 'diy.html', 'contractors.html', 'work.html', 'support.html', 'shop.html', 'gates.html', 'calculator.html', 'quote.html', 'diy.html#shop', 'diy.html#install', 'contractors.html#apply', 'support.html#faq', 'support.html#shipping', 'support.html#warranty', 'support.html#returns', 'fencesets-catalog-2026.pdf'];
const dp = p => `data-p="${esc(JSON.stringify(p))}"`;
const fields = (list, path) => `<div class="fs">${list.map(f => field(f, path)).join('')}</div>`;
function field(f, path) {
  const p = [...path, f.k], v = get(C, p), lab = `${L(f.label)}${f.hint ? ` <span class="hint">${L(f.hint)}</span>` : ''}`;
  switch (f.type || 'text') {
    case 'text': return `<label class="af">${lab}<input ${dp(p)} value="${esc(v ?? '')}"${f.ph ? ` placeholder="${esc(L(f.ph))}"` : ''}></label>`;
    case 'area': return `<label class="af">${lab}<textarea ${dp(p)} rows="${f.rows || 3}">${esc(v ?? '')}</textarea>${f.noMd ? '' : `<span class="hint">${L('Formatting: **bold**, [link text](page.html), empty line = new paragraph, "- " = list')}</span>`}</label>`;
    case 'num': return `<label class="af">${lab}<input type="number" step="${f.step || 'any'}" ${f.min != null ? `min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}" data-clamp` : ''}${f.ph ? ` placeholder="${esc(L(f.ph))}"` : ''} ${dp(p)} data-num value="${v ?? ''}"></label>`;
    case 'color': return `<label class="af">${lab}<span class="sl"><input type="color" ${dp(p)} value="${esc(v || '#000000')}" style="width:60px;padding:2px"><code>${esc(v || '')}</code></span></label>`;
    case 'hue': { // color: theme colors (they follow the theme) + any own color; empty = automatic
      const own = isHex(v) ? v : '', shown = v ? colorHex(v) : f.def || '';
      return `<div class="af hue">${lab}<div class="hues">${f.hexOnly ? '' : `<button class="hu none" type="button" data-hue="" ${dp(p)} aria-pressed="${!v}" title="${L('Automatic')}" aria-label="${L('Automatic')}"></button>${[...Object.keys(THEME_VAR).map(k => ['@' + k, HUE_NAMES[k]]), ['#ffffff', 'White']].map(([k, t]) => `<button class="hu" type="button" data-hue="${k}" ${dp(p)} aria-pressed="${v === k}" title="${L(t)}" aria-label="${L(t)}" style="background:${themedHex(k)}"></button>`).join('')}`}
       <input type="color" ${dp(p)} value="${esc(themedHex(v) || shown || '#ffffff')}" aria-label="${L('Own color')}"><input class="hex" data-hex ${dp(p)} value="${esc(own)}" placeholder="${esc(f.hexOnly ? shown : '#')}" maxlength="7" spellcheck="false" aria-label="HEX">${f.hexOnly && v ? `<button class="mini" type="button" data-hue="" ${dp(p)}>${L('Reset')}</button>` : ''}</div></div>`; }
    case 'check': return `<label class="af chk"><input type="checkbox" ${dp(p)} data-bool${v ? ' checked' : ''}>${lab}</label>`;
    case 'select': { const opts = typeof f.opts === 'function' ? f.opts() : f.opts;
      const cv = f.bool ? (v ? '1' : '') : v;
      return `<label class="af">${lab}<select ${dp(p)}${f.num ? ' data-num' : ''}${f.bool ? ' data-sbool' : ''}>${opts.map(([val, t]) => `<option value="${esc(val)}"${String(val) === String(cv ?? '') ? ' selected' : ''}>${esc(L(t))}</option>`).join('')}</select></label>`; }
    case 'link': return `<label class="af">${lab}<input ${dp(p)} value="${esc(v ?? '')}" list="links" placeholder="page.html, #anchor, https://…"></label>`;
    case 'image': case 'video': case 'file': {
      const th = f.type === 'image' && v ? `style="background-image:url('${src(v)}')"` : '';
      return `<div class="af">${lab}<div class="media-f"><span class="th" ${th}>${f.type !== 'image' && v ? '<b style="font-size:10px;display:grid;place-items:center;height:100%">' + (f.type === 'video' ? 'MP4' : 'PDF') + '</b>' : ''}</span><input ${dp(p)} value="${esc(v ?? '')}" aria-label="${esc(L(f.label))}"><button class="btn sm ghost" type="button" data-pick="${f.type}" ${dp(p)}>${L('Choose')}</button></div></div>`; }
    case 'strings': { const a = Array.isArray(v) ? v : [];
      return `<div class="af">${lab}<div class="lst">${a.map((x, i) => `<div class="sl"><input ${dp([...p, i])} value="${esc(x)}">${moveBtns(p, i, a.length)}</div>`).join('')}</div><button class="addb" type="button" data-act="add" ${dp(p)} data-new='""'>+ ${L('Add')}</button></div>`; }
    case 'obj': return `<fieldset class="obj"><legend>${lab}</legend>${fields(f.fields, p)}</fieldset>`;
    case 'list': { const a = Array.isArray(v) ? v : [];
      return `<div class="af">${lab}<div class="lst">${a.map((x, i) => {
        const id = JSON.stringify([...p, i]), open = OPEN.has(id);
        return `<div class="li${open ? '' : ' closed'}"><header data-tog="${esc(id)}" draggable="true" data-dl="${esc(JSON.stringify(p))}" data-di="${i}"><b class="grip" aria-hidden="true">⠿</b><span>${i + 1}. ${esc((f.title ? f.title(x) : x.title || x.label || x.q || x.name) || L('Item'))}</span>${moveBtns(p, i, a.length)}</header>${open ? fields(f.fields, [...p, i]) : ''}</div>`;
      }).join('')}</div><button class="addb" type="button" data-act="add" ${dp(p)} data-new="${esc(JSON.stringify(f.item || {}))}">+ ${L(f.addLabel || 'Add item')}</button></div>`; }
  }
  return '';
}
const OPEN = new Set();
// Style and theme keep only what was chosen: an empty value means "automatic", so its key goes away.
function pruneLook(p) {
  const n = p.findIndex((k, i) => (k === 'look' && p[0] === 'pages') || (k === 'theme' && i === 1 && p[0] === 'site')); if (n < 0) return;
  const at = p.slice(0, n + 1), o = get(C, at); if (!o) { const up = get(C, p.slice(0, n)); if (up) delete up[p[n]]; return; }
  for (const k of Object.keys(o)) if (o[k] === '' || o[k] == null || o[k] === false) delete o[k];
  if (!Object.keys(o).length) delete get(C, p.slice(0, n))[p[n]];
}
const HUE_NAMES = { primary: 'Main color', accent: 'Accent', text: 'Text', muted: 'Secondary text', bg: 'Page background', card: 'Cards and header', dark: 'Dark band' };
const themedHex = v => isHex(v) ? v : typeof v === 'string' && v[0] === '@' ? themeHex(v.slice(1), C.site.theme || {}) : '';
// "Style" sections stay open or closed while editing.
const LOOK_OPEN = { block: false, elem: false };
document.addEventListener('toggle', e => { if (e.target.dataset && e.target.dataset.look) LOOK_OPEN[e.target.dataset.look] = e.target.open; }, true);
const lookBox = (kind, title, list, path) => list.length ? `<details class="look" data-look="${kind}"${LOOK_OPEN[kind] ? ' open' : ''}><summary>${L(title)}${get(C, [...path, 'look']) ? ' <i aria-hidden="true">●</i>' : ''}</summary>${fields(list, [...path, 'look'])}
  ${get(C, [...path, 'look']) ? `<button class="mini" type="button" data-hue="" ${dp([...path, 'look'])} style="margin-top:10px">${L('Remove own style')}</button>` : ''}</details>` : '';
const moveBtns = (p, i, n) => `<button class="ib" type="button" title="${L('Move up')}" aria-label="${L('Move up')}" data-act="up" ${dp(p)} data-i="${i}"${i === 0 ? ' disabled' : ''}>↑</button><button class="ib" type="button" title="${L('Move down')}" aria-label="${L('Move down')}" data-act="down" ${dp(p)} data-i="${i}"${i === n - 1 ? ' disabled' : ''}>↓</button><button class="ib del" type="button" title="${L('Delete')}" aria-label="${L('Delete')}" data-act="del" ${dp(p)} data-i="${i}">✕</button>`;

// One set of delegated handlers for every form in #pane.
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset || !el.dataset.p || !el.closest('#pane,#edm')) return;
  const p = JSON.parse(el.dataset.p);
  let v = el.dataset.bool !== undefined ? el.checked : el.value;
  if (el.dataset.num !== undefined) { v = el.value === '' ? null : Number(el.value); if (v != null && el.dataset.clamp !== undefined && (v < +el.min || v > +el.max)) return el.classList.add('bad'); el.classList.remove('bad'); }
  if (el.dataset.sbool !== undefined) v = el.value === '1';
  if (el.dataset.hex !== undefined) { // typed HEX: used once it is a full color
    v = v.trim().toLowerCase(); if (v && v[0] !== '#') v = '#' + v; if (/^#[0-9a-f]{3}$/.test(v)) v = '#' + [...v.slice(1)].map(x => x + x).join('');
    el.classList.toggle('bad', !!v && !isHex(v)); if (v && !isHex(v)) return;
    const pick = el.parentElement.querySelector('[type=color]'); if (v) pick.value = v;
  }
  setAt(C, p, v); pruneLook(p);
  if (el.type === 'color') { const n = el.nextElementSibling; if (n.dataset.hex !== undefined) { n.value = v; n.classList.remove('bad'); } else n.textContent = v; }
  if (el.closest('.hue')) el.closest('.hue').querySelectorAll('.hu').forEach(x => x.setAttribute('aria-pressed', x.dataset.hue === (get(C, p) || '')));
  if (el.closest('.media-f')) { const th = el.closest('.media-f').querySelector('.th'); if (th && !el.closest('[data-kind=video]')) th.style.backgroundImage = `url('${src(v)}')`; }
  TYPING = true; touch(p[0]); TYPING = false;
  const S = SECTIONS[cur]; if (S.onInput) S.onInput(p);
});

document.addEventListener('click', e => {
  if (!e.target.closest || !e.target.closest('#pane,#edm')) return;
  const hu = e.target.closest('[data-hue]');
  if (hu) { const p = JSON.parse(hu.dataset.p); setAt(C, p, hu.dataset.hue); pruneLook(p); touch(p[0]); return redraw(); }
  const tog = e.target.closest('[data-tog]');
  if (tog && !e.target.closest('button')) { const id = tog.dataset.tog; OPEN.has(id) ? OPEN.delete(id) : OPEN.add(id); return redraw(); }
  const pk = e.target.closest('[data-pick]');
  if (pk) return openPicker(pk.dataset.pick, url => { const p = JSON.parse(pk.dataset.p); setAt(C, p, url); pruneLook(p); touch(p[0]); redraw(); });
  const b = e.target.closest('[data-act]'); if (!b) return;
  const p = JSON.parse(b.dataset.p), a = get(C, p) || [], i = +b.dataset.i;
  if (!Array.isArray(get(C, p))) setAt(C, p, a);
  const act = b.dataset.act;
  if (act === 'add') { a.push(JSON.parse(b.dataset.new)); OPEN.add(JSON.stringify([...p, a.length - 1])); }
  if (act === 'del') { if (!confirm(L('Delete this item?'))) return; a.splice(i, 1); OPEN.clear(); }
  if (act === 'up' && i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; OPEN.clear(); }
  if (act === 'down' && i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; OPEN.clear(); }
  if (/^(e|img)/.test(act)) { // page elements: p = [pages, page, blocks, n, cols, column]
    const bl = get(C, p.slice(0, 4)), c = p[5], e = a[i], openAt = (cc, k) => { OPEN.clear(); OPEN.add(JSON.stringify([...p.slice(0, 5), cc, k])); };
    if (act === 'ehide') { if (e.hidden) delete e.hidden; else e.hidden = true; }
    if (act === 'edup') { a.splice(i + 1, 0, clone(e)); openAt(c, i + 1); }
    if (act === 'ecol') { a.splice(i, 1); bl.cols[1 - c].push(e); openAt(1 - c, bl.cols[1 - c].length - 1); }
    if (act === 'imgsize') setImgSize(bl, c, b.dataset.v);
    if (act === 'imgside') { if (+b.dataset.v === c) return; swapCols(bl); openAt(1 - c, i); }
  }
  touch(p[0]); redraw();
});

// Swap the two columns; each column keeps its width.
function swapCols(bl) { bl.cols.reverse(); if (bl.split) bl.split = bl.split === '3-2' ? '2-3' : '3-2'; }

/* ---------- media picker ---------- */
async function loadMedia() { MEDIA = (await api('/api/admin/media')).media; }
function siteImages() { // images already used on the site (catalog photos etc.)
  const out = new Set(), walk = v => { if (typeof v === 'string') { if (/\.(jpe?g|png|webp|gif|svg)$/i.test(v) && !/^uploads\//.test(v)) out.add(v); } else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(C); return [...out];
}
/* quick "on the website / hidden" switches for a list (products, sizes, gates, videos) */
const visRow = (path, list, name, at = 0) => `<div class="vis-row">${list.map((x, i) => `<button class="vis${x.hidden ? ' off' : ''}" type="button" data-vis='${esc(JSON.stringify(path))}' data-vi="${i + at}" aria-pressed="${!x.hidden}" title="${L(x.hidden ? 'Hidden. Click to show on the website' : 'On the website. Click to hide')}"><i aria-hidden="true">${x.hidden ? '○' : '●'}</i>${esc(name(x))}</button>`).join('')}</div>`;
function bindVis() {
  $$('[data-vis]').forEach(b => b.onclick = e => {
    e.stopPropagation(); const p = JSON.parse(b.dataset.vis), x = get(C, p)[+b.dataset.vi];
    if (x.hidden) delete x.hidden; else x.hidden = true;
    touch(p[0]); redraw();
    toast(L(x.hidden ? 'Hidden from the website. Press "Publish" at the top.' : 'Shown on the website again. Press "Publish" at the top.'));
  });
}
const kindOf = m => /^image/.test(m) ? 'image' : /^video/.test(m) ? 'video' : 'file';
async function openPicker(kind, done) {
  const dlg = $('#picker');
  try { await loadMedia(); } catch (x) { return toast(x.message); }
  const draw = () => {
    const mine = MEDIA.filter(m => kindOf(m.mime) === kind), site = kind === 'image' ? siteImages() : kind === 'video' ? ['install-guide.mp4', ...((C.site.work || []).map(w => w.video).filter(Boolean))] : ['fencesets-catalog-2026.pdf'];
    const tile = (url, name, isImg) => `<div class="mi"><button class="pick" type="button" data-url="${esc(url)}">${isImg ? `<img class="pv-t" src="${src(url)}" alt="" loading="lazy">` : `<span class="pv-t">${kind === 'video' ? 'MP4' : 'PDF'}</span>`}<div class="b"><span title="${esc(name)}">${esc(name)}</span></div></button></div>`;
    dlg.innerHTML = `<div class="ph-h"><h2>${L(kind === 'image' ? 'Choose an image' : kind === 'video' ? 'Choose a video' : 'Choose a file')}</h2>
     <label class="btn sm">${L('Upload new')}<input type="file" id="pkUp" accept="${kind === 'image' ? 'image/jpeg,image/png,image/webp,image/gif' : kind === 'video' ? 'video/mp4' : 'application/pdf'}" hidden multiple></label>
     <button class="btn sm ghost" type="button" id="pkX">${L('Close')}</button></div>
     <div class="ph-b"><h3 style="font-size:15px;margin:0 0 10px">${L('Uploaded files')}</h3>${mine.length ? `<div class="grid-s">${mine.map(m => tile(m.url, m.name, kind === 'image')).join('')}</div>` : `<p class="mute small">${L('Nothing uploaded yet.')}</p>`}
     <h3 style="font-size:15px;margin:18px 0 10px">${L('Files already on the site')}</h3><div class="grid-s">${site.map(u => tile(u, u.split('/').pop(), kind === 'image')).join('')}</div></div>`;
    $('#pkX').onclick = () => dlg.close();
    dlg.querySelectorAll('[data-url]').forEach(b => b.onclick = () => { dlg.close(); done(b.dataset.url); });
    $('#pkUp').onchange = async e => { const up = await uploadFiles(e.target.files); if (up.length === 1) { dlg.close(); done(up[0].url); } else draw(); };
  };
  draw(); dlg.showModal();
}
async function uploadFiles(files) {
  const out = [];
  for (const f of files) {
    toast(L('Uploading…') + ' ' + f.name);
    try {
      const r = await fetch('/api/admin/media?name=' + encodeURIComponent(f.name), { method: 'POST', credentials: 'include', headers: { 'Content-Type': f.type, 'X-FS-Admin': '1' }, body: f });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Upload failed');
      MEDIA.unshift(d.media); out.push(d.media);
    } catch (x) { toast(f.name + ': ' + x.message); }
  }
  if (out.length) toast(L('Uploaded') + ': ' + out.length);
  return out;
}

/* ---------- block schemas ---------- */
const BTN = { k: 'buttons', label: 'Buttons', type: 'list', addLabel: 'Add button', item: { label: 'Get Quote', href: 'quote.html' },
  fields: [{ k: 'label', label: 'Button text' }, { k: 'href', label: 'Link', type: 'link' }, { k: 'style', label: 'Style', type: 'select', opts: [['', 'Green (main)'], ['outline', 'White with border']] }] };
const HEAD = [{ k: 'eyebrow', label: 'Small label above the title' }, { k: 'title', label: 'Title' }, { k: 'text', label: 'Text under the title', type: 'area', rows: 2 }, { k: 'linkLabel', label: 'Link on the right: text' }, { k: 'linkHref', label: 'Link on the right: address', type: 'link' }];
const COMMON = [{ k: 'anchor', label: 'Anchor', hint: '(for links like page.html#anchor)' }, { k: 'spaced', label: 'Extra space above', type: 'check' }, { k: 'background', label: 'White background band', type: 'check' }];
const SPLIT = { k: 'split', label: 'Column widths', type: 'select', opts: [['', 'Equal'], ['3-2', 'Left wider'], ['2-3', 'Right wider']] };
const BLOCKS = {
  hero: { name: 'Top banner', fields: [SPLIT],
    item: { type: 'hero', cols: [[{ kind: 'title', text: 'New headline' }, { kind: 'button', label: 'Get Quote', href: 'quote.html' }], []] } },
  categories: { name: 'Style tiles', note: 'Shows one tile per product category from Products.', fields: HEAD, item: { type: 'categories', title: 'Shop by Style' } },
  cards: { name: 'Cards', fields: [{ k: 'variant', label: 'Card look', type: 'select', opts: [['why', 'Benefits'], ['steps', 'Steps'], ['info', 'Info blocks']] }, { k: 'columns', label: 'Cards in a row', type: 'select', num: true, opts: [[2, '2'], [3, '3'], [4, '4']] }],
    item: { type: 'cards', variant: 'why', columns: 3, cols: [[{ kind: 'title', text: 'New section' }, { kind: 'card', title: 'Title', text: 'Text' }]] } },
  band: { name: 'Dark band', fields: [SPLIT], item: { type: 'band', cols: [[{ kind: 'title', text: 'Headline' }], []] } },
  faq: { name: 'FAQ', note: 'Questions are edited in the FAQ section.', fields: [...HEAD, { k: 'limit', label: 'How many questions to show (empty = all)', type: 'num', min: 0, step: 1 }], item: { type: 'faq', title: 'Questions & Answers', limit: 4 } },
  contact: { name: 'Contact bar', note: 'Phone, email and address come from Site settings.', fields: [],
    item: { type: 'contact', cols: [[{ kind: 'title', text: 'Questions? Talk to our team.' }, { kind: 'address' }], [{ kind: 'call', label: 'Call' }, { kind: 'email', label: 'Email us' }]] } },
  products: { name: 'Product grid', note: 'Products come from the Products section.', fields: [...HEAD, { k: 'filters', label: 'Category filter buttons', type: 'check' }, { k: 'showPrice', label: 'Show price or "Request a Quote"', type: 'check' }, { k: 'showSkus', label: 'Show SKUs instead of heights', type: 'check' }, { k: 'showGates', label: 'Show the gates card below', type: 'check' }, { k: 'columns', label: 'Columns', type: 'select', num: true, opts: [[3, '3'], [4, '4']] }],
    item: { type: 'products', title: 'Fence Kits', filters: true, showPrice: true, columns: 3 } },
  prices: { name: 'Price list', note: 'Prices come from the Prices section. A click opens the product with all sizes.', fields: [...HEAD, { k: 'note', label: 'Small text under the list', type: 'area', rows: 2 }],
    item: { type: 'prices', title: 'Our Prices, Upfront' } },
  calculator: { name: 'Short calculator', note: 'Prices and styles come from the Prices and Products sections. The button opens the full calculator.', fields: [...HEAD, { k: 'button', label: 'Button text' }],
    item: { type: 'calculator', title: 'How Much Fence Do You Need?', button: 'Calculate' } },
  compare: { name: 'Comparison', fields: [...HEAD, { k: 'leftTitle', label: 'Left side: title' }, { k: 'leftImage', label: 'Left side: photo (empty = drawing)', type: 'image' }, { k: 'leftItems', label: 'Left side: points', type: 'strings' },
    { k: 'rightTitle', label: 'Right side: title' }, { k: 'rightImage', label: 'Right side: photo', type: 'image' }, { k: 'rightItems', label: 'Right side: points', type: 'strings' }, BTN],
    item: { type: 'compare', title: 'Comparison', leftTitle: 'Others', leftItems: ['Point'], rightTitle: 'FenceSets', rightItems: ['Point'] } },
  install: { name: 'Installation', note: 'The video and steps are edited in the Installation section.', fields: [...HEAD, { k: 'showVideo', label: 'Show video', type: 'check' }, { k: 'showSteps', label: 'Show steps', type: 'check' }, { k: 'showConcrete', label: 'Show concrete-mount steps', type: 'check' }, BTN],
    item: { type: 'install', title: 'Installation', showVideo: true, showSteps: true } },
  imageText: { name: 'Image + text', fields: [SPLIT], item: { type: 'imageText', cols: [[{ kind: 'image', src: '', alt: '' }], [{ kind: 'title', text: 'Title' }, { kind: 'text', text: 'Text' }]] } },
  text: { name: 'Text', fields: [{ k: 'card', label: 'In a white card', type: 'check' }, { k: 'narrow', label: 'Narrow column', type: 'check' }], item: { type: 'text', narrow: true, cols: [[{ kind: 'title', text: 'Title' }, { kind: 'text', text: 'Text' }]] } },
  buttons: { name: 'Buttons', fields: [], item: { type: 'buttons', cols: [[{ kind: 'button', label: 'Get Quote', href: 'quote.html' }]] } },
  contractorForm: { name: 'Contractor application form', note: 'Applications arrive in Contractors.', fields: [{ k: 'title', label: 'Title' }, { k: 'text', label: 'Text', type: 'area', rows: 2 }, { k: 'successText', label: 'Message after sending', type: 'area', rows: 2 }, { k: 'businessTypes', label: 'Business types', type: 'strings' }],
    item: { type: 'contractorForm', title: 'Apply for a contractor account', text: '', successText: 'Application received. Our team will contact you.', businessTypes: ['Fence contractor', 'General contractor', 'Landscaper', 'Builder', 'Other'] } },
};

/* ---------- elements: the parts of a block (block.cols = one or two columns of { kind, … }) ---------- */
const E_STYLE = BTN.fields[2];
const KINDS = {
  label: { name: 'Small label', fields: [{ k: 'text', label: 'Text' }], item: { text: 'Label' } },
  title: { name: 'Title', fields: [{ k: 'text', label: 'Title' }, { k: 'accent', label: 'Title, green part' }], item: { text: 'Title' } },
  subtitle: { name: 'Subtitle', fields: [{ k: 'text', label: 'Text' }], item: { text: 'Subtitle' } },
  text: { name: 'Text', fields: [{ k: 'text', label: 'Text', type: 'area', rows: 5 }], item: { text: 'Text' } },
  image: { name: 'Image', fields: [{ k: 'src', label: 'Image', type: 'image' }, { k: 'alt', label: 'Image description (for Google and screen readers)' }], item: { src: '', alt: '' } },
  button: { name: 'Button', fields: [{ k: 'label', label: 'Button text' }, { k: 'href', label: 'Link', type: 'link' }, E_STYLE], item: { label: 'Get Quote', href: 'quote.html' } },
  link: { name: 'Text link', fields: [{ k: 'text', label: 'Link text' }, { k: 'href', label: 'Link', type: 'link' }], item: { text: 'Learn more →', href: 'index.html' } },
  choice: { name: 'Choice card', fields: [{ k: 'eyebrow', label: 'Small label' }, { k: 'title', label: 'Title' }, { k: 'link', label: 'Link text' }, { k: 'href', label: 'Link', type: 'link' }, { k: 'style', label: 'Style', type: 'select', opts: [['', 'White'], ['tinted', 'Green tint']] }], item: { eyebrow: 'For', title: 'Title', link: 'Open →', href: 'diy.html' } },
  card: { name: 'Card', fields: [{ k: 'title', label: 'Title' }, { k: 'text', label: 'Text', type: 'area' }, { k: 'anchor', label: 'Anchor' }], item: { title: 'Title', text: 'Text' } },
  badges: { name: 'Badges', fields: [{ k: 'items', label: 'Badges', type: 'strings' }], item: { items: ['Badge'] } },
  list: { name: 'List', fields: [{ k: 'items', label: 'List', type: 'strings' }], item: { items: ['Item'] } },
  address: { name: 'Address', note: 'The address comes from Site settings.', fields: [], item: {} },
  call: { name: 'Phone button', note: 'The phone number comes from Site settings.', fields: [{ k: 'label', label: 'Text before the number' }], item: { label: 'Call' } },
  email: { name: 'Email button', note: 'The email comes from Site settings.', fields: [{ k: 'label', label: 'Button text' }], item: { label: 'Email us' } },
};
// Style fields
const O_AL = [['', 'Automatic'], ['left', 'Left'], ['center', 'Center'], ['right', 'Right']], O_PAD = [['', 'Automatic'], ['none', 'None'], ['s', 'Small'], ['m', 'Medium'], ['l', 'Large'], ['xl', 'Extra large']];
const F_COLOR = { k: 'color', label: 'Text color', type: 'hue' }, F_BG = { k: 'bg', label: 'Background', type: 'hue' }, F_RADIUS = { k: 'radius', label: 'Rounded corners, px', type: 'num', min: 0, max: 99, ph: 'Automatic' };
const LOOK_BLOCK = [F_BG, { k: 'bgImage', label: 'Background picture', type: 'image' }, { k: 'shade', label: 'Darken the picture, %', type: 'num', min: 0, max: 90, ph: '40' }, F_COLOR,
  { k: 'pt', label: 'Space above', type: 'select', opts: O_PAD }, { k: 'pb', label: 'Space below', type: 'select', opts: O_PAD }, { k: 'align', label: 'Alignment', type: 'select', opts: O_AL }, { k: 'full', label: 'Full width of the screen', type: 'check' }];
const LOOK_TEXT = [F_COLOR, { k: 'size', label: 'Text size, px', type: 'num', min: 10, max: 140, ph: 'Automatic', hint: '(large text gets smaller on phones)' }, { k: 'weight', label: 'Thickness', type: 'select', num: true, opts: [['', 'Automatic'], [400, 'Normal'], [500, 'Medium'], [600, 'Semi-bold'], [700, 'Bold'], [800, 'Extra bold']] }, { k: 'align', label: 'Alignment', type: 'select', opts: O_AL }];
const LOOK_BTN = [{ ...F_BG, label: 'Button color' }, F_COLOR, { k: 'btn', label: 'Button size', type: 'select', opts: [['', 'Medium'], ['s', 'Small'], ['l', 'Large']] }, F_RADIUS];
const LOOK_CARD = [F_BG, F_COLOR, F_RADIUS];
const LOOK_IMG = [{ k: 'width', label: 'Width, % of the column', type: 'num', min: 10, max: 100, ph: '100' }, { k: 'ratio', label: 'Shape', type: 'select', opts: [['', 'Automatic'], ['auto', 'As in the file'], ['16/9', '16:9'], ['3/2', '3:2'], ['4/3', '4:3'], ['1/1', 'Square'], ['3/4', '3:4 (tall)']] }, F_RADIUS];
const LOOK_OF = { image: LOOK_IMG, button: LOOK_BTN, call: LOOK_BTN, email: LOOK_BTN, card: LOOK_CARD, choice: LOOK_CARD, title: [F_COLOR, { k: 'color2', label: 'Color of the green part', type: 'hue' }, ...LOOK_TEXT.slice(1)] };
const elemText = e => e.title || [e.text, e.accent].filter(Boolean).join(' ') || e.label || (e.items || []).join(' · ') || (e.src || '').split('/').pop() || '';
const blockText = b => { if (!b.cols) return b.title || '—'; const l = b.cols.flat(), e = l.find(x => x.kind === 'title') || l.find(x => elemText(x)); return (e && elemText(e)) || '—'; };
// Picture size and side are column settings: the picture's column is wider / narrower, left / right.
const imgSize = (b, c) => !b.split ? '' : (b.split === '3-2') === (c === 0) ? 'large' : 'small';
const setImgSize = (b, c, z) => { if (z) b.split = (z === 'large') === (c === 0) ? '3-2' : '2-3'; else delete b.split; };
function elemRow(b, base, c, i) {
  const e = b.cols[c][i], K = KINDS[e.kind] || { name: e.kind, fields: [] }, list = [...base, 'cols', c], id = JSON.stringify([...list, i]), open = OPEN.has(id), two = b.cols.length === 2;
  const ab = (act, t, extra = '') => `<button class="mini" type="button" data-act="${act}" ${dp(list)} data-i="${i}"${extra}>${L(t)}</button>`;
  const body = () => `${K.note ? `<p class="note small" style="margin:0 0 10px">${L(K.note)}</p>` : ''}${fields(K.fields, [...list, i])}
    ${e.kind === 'image' && two ? `<div class="af" style="margin-top:10px">${L('Image size')}<div class="minis">${[['small', 'Small'], ['', 'Medium'], ['large', 'Large']].map(([z, t]) => ab('imgsize', t, ` data-v="${z}" aria-pressed="${imgSize(b, c) === z}"`)).join('')}</div></div>
     <div class="af" style="margin-top:10px">${L('Image side')}<div class="minis">${[[0, 'Left'], [1, 'Right']].map(([k, t]) => ab('imgside', t, ` data-v="${k}" aria-pressed="${c === k}"`)).join('')}</div></div>` : ''}
    ${lookBox('elem', 'Style', LOOK_OF[e.kind] || LOOK_TEXT, [...list, i])}
    <div class="minis" style="margin-top:12px">${ab('ehide', e.hidden ? 'Show' : 'Hide')}${ab('edup', 'Duplicate')}${two ? ab('ecol', c === 0 ? 'Move to the right column' : 'Move to the left column') : ''}</div>`;
  return `<div class="li${open ? '' : ' closed'}${e.hidden ? ' off' : ''}"><header data-tog="${esc(id)}"><b class="grip" aria-hidden="true">⠿</b><span><small class="ek">${L(K.name)}</small><span class="ex">${esc(elemText(e) || '—')}</span></span>${moveBtns(list, i, b.cols[c].length)}</header>${open ? body() : ''}</div>`;
}
function elemPanel(b, base) {
  const two = b.cols.length === 2;
  return b.cols.map((col, c) => `<div class="af ecol"><b>${L(!two ? 'Elements' : c === 0 ? 'Left column' : 'Right column')}</b><div class="lst els" data-c="${c}">${col.map((_, i) => elemRow(b, base, c, i)).join('') || `<p class="mute small" style="margin:0">${L('Empty column')}</p>`}</div>
    <select class="adde" data-adde="${c}" aria-label="${L('Add an element')}"><option value="">+ ${L('Add an element')}</option>${Object.entries(KINDS).map(([k, x]) => `<option value="${k}">${esc(L(x.name))}</option>`).join('')}</select></div>`).join('')
    + (two ? `<button class="addb" type="button" id="swapCols">⇄ ${L('Swap the columns')}</button>` : '')
    + (b.cols.flat().some(e => e.mo != null) ? `<p class="note small" style="margin:12px 0 0">${L('This block has its own order on phones.')} <button class="mini" type="button" id="moReset">${L('Same order as on the computer')}</button></p>` : '');
}
const PAGES = [['home', 'Home', 'index.html'], ['diy', 'DIY', 'diy.html'], ['contractors', 'Contractors', 'contractors.html'], ['support', 'Support', 'support.html']];

/* ---------- texts of the fixed pages (Our Work, FAQ, guides…) ---------- */
const TP = { page: 'work' };
const pageTabs = on => `<div class="subtabs">${PAGES.map(([k, t]) => `<button class="chip" type="button" data-page="${k}" aria-pressed="${k === on}">${L(t)}</button>`).join('')}</div><select class="adde" id="tpage" aria-label="${L('Other pages')}" style="margin:0 0 12px"><option value="">${L('Other pages')}…</option>${PT.map(p => `<option value="${p.id}"${p.id === on ? ' selected' : ''}>${L(p.name)}</option>`).join('')}</select>`;
function bindPageTabs() {
  $$('[data-page]').forEach(b => b.onclick = () => { PG.page = b.dataset.page; PG.sel = 0; OPEN.clear(); cur === 'pages' ? redraw() : go('pages'); });
  $('#tpage').onchange = e => { if (!e.target.value) return; TP.page = e.target.value; cur === 'ptexts' ? redraw() : go('ptexts'); scrollTo(0, 0); };
}
const PT_TAG = { h1: 'Title', h2: 'Heading', h3: 'Heading', li: 'List item', td: 'Table cell', th: 'Table cell', summary: 'Question', a: 'Button', button: 'Button', gtitle: 'Browser tab title', gtext: 'Google description' };
function textField(x, prev) {
  const v = C.texts[x.k], now = v ?? x.text, label = x.tag === 'p' && prev && prev.tag === 'summary' ? 'Answer' : PT_TAG[x.tag] || 'Text';
  return `<label class="af"><span class="af-l">${L(label)} <button class="mini" type="button" data-tback="${esc(x.k)}"${v == null || v === x.text ? ' hidden' : ''}>${L('Original text')}</button></span><textarea ${dp(['texts', x.k])} style="min-height:0" rows="${Math.min(8, Math.max(1, Math.ceil(now.length / 60)))}">${esc(now)}</textarea></label>`;
}
function textPanels(id) {
  const p = PT.find(x => x.id === id), groups = [];
  p.items.forEach((x, i) => { if (!groups.length || x.tag === 'h2') groups.push([]); groups.at(-1).push(textField(x, p.items[i - 1])); });
  return `<p class="note small" style="margin:0 0 12px">${L('Click a text in the preview to find it here. An empty field hides the text. Prices, products and tables with prices are filled in automatically.')}<br>${L('Formatting: **bold**, [link text](page.html)')}</p>
    ${groups.map(g => `<div class="panel"><div class="fs">${g.join('')}</div></div>`).join('')}
    <div class="panel"><h3>${L('Page in Google')}</h3><div class="fs">${p.google.map(x => textField(x)).join('')}</div></div>`;
}
function bindTexts() { $$('[data-tback]').forEach(b => b.onclick = e => { e.preventDefault(); const k = b.dataset.tback, std = PT.flatMap(p => p.items).find(x => x.k === k); if (/\.(\d+|google-\w+)$/.test(k)) delete C.texts[k]; else C.texts[k] = std.text; touch('texts'); redraw(); }); }
function textTyped(p) { if (p[0] !== 'texts') return; const x = PT.flatMap(q => [...q.items, ...q.google]).find(x => x.k === p[1]), b = $(`[data-tback="${p[1]}"]`); if (x && b) b.hidden = C.texts[x.k] === x.text; }

/* ---------- sections ---------- */
const PG = { page: 'home', sel: 0 };
const SECTIONS = {
  stats: STATS,
  /* ----- pages: block editor ----- */
  pages: {
    title: 'Pages', sub: 'Change texts, images and buttons, move blocks, hide or add them. The preview updates as you type.', preview: () => PAGES.find(x => x[0] === PG.page)[2], wide: true,
    side() {
      const blocks = C.pages[PG.page].blocks;
      return `${pageTabs(PG.page)}
      <div class="blist">${blocks.map((b, i) => `<div class="brow${b.hidden ? ' off' : ''}" data-sel="${i}" aria-current="${i === PG.sel}" tabindex="0" role="button"><b class="grip" title="${L('Drag to move')}" aria-hidden="true">⠿</b>
        <div class="bt"><b>${L((BLOCKS[b.type] || {}).name || b.type)}</b><span>${esc(blockText(b))}</span></div>
        <button class="ib" type="button" data-bk="hide" data-i="${i}" title="${L(b.hidden ? 'Show' : 'Hide')}" aria-label="${L(b.hidden ? 'Show' : 'Hide')}">${b.hidden ? '◌' : '◉'}</button>
        <button class="ib" type="button" data-bk="up" data-i="${i}" aria-label="${L('Move up')}" title="${L('Move up')}"${i === 0 ? ' disabled' : ''}>↑</button>
        <button class="ib" type="button" data-bk="down" data-i="${i}" aria-label="${L('Move down')}" title="${L('Move down')}"${i === blocks.length - 1 ? ' disabled' : ''}>↓</button>
        <button class="ib" type="button" data-bk="dup" data-i="${i}" aria-label="${L('Duplicate')}" title="${L('Duplicate')}">⧉</button>
        <button class="ib del" type="button" data-bk="del" data-i="${i}" aria-label="${L('Delete')}" title="${L('Delete')}">✕</button></div>`).join('')}</div>
      <div class="panel" style="margin-top:12px;padding:12px"><b class="small">${L('Add a block')}</b>
       <p class="small mute" style="margin:2px 0 8px">${L('Drag into the list or the preview, or click to add below the selected block.')}</p>
       <div class="pal">${Object.entries(BLOCKS).map(([k, x]) => `<button class="pal-i" type="button" data-t="${k}">+ ${esc(L(x.name))}</button>`).join('')}</div></div>
      <button class="btn sm ghost pvtoggle" type="button" id="pvT" style="margin-top:10px;width:100%">${L('Show preview')}</button>`;
    },
    draw() {
      const pg = C.pages[PG.page], b = pg.blocks[PG.sel];
      const meta = `<div class="panel"><h3>${L('Page in Google')}</h3>${fields([{ k: 'title', label: 'Browser tab title' }, { k: 'description', label: 'Google description', type: 'area', rows: 2, noMd: true }], ['pages', PG.page])}</div>`;
      if (!b) return `<div class="panel"><p class="mute">${L('This page has no blocks. Add one on the left.')}</p></div>` + meta;
      const S = BLOCKS[b.type] || { name: b.type, fields: [] };
      return `<div class="panel"><h3>${L(S.name)}${b.hidden ? ` <span class="badge">${L('Hidden')}</span>` : ''}</h3>${S.note ? `<p class="note small" style="margin:-4px 0 12px">${L(S.note)}</p>` : ''}
        ${b.cols ? elemPanel(b, ['pages', PG.page, 'blocks', PG.sel]) : ''}
        ${S.fields.length ? fields(S.fields, ['pages', PG.page, 'blocks', PG.sel]) : ''}
        ${lookBox('block', 'Block style', LOOK_BLOCK, ['pages', PG.page, 'blocks', PG.sel])}
        <details style="margin-top:14px"><summary class="small" style="cursor:pointer;font-weight:700">${L('Spacing and anchor')}</summary><div style="margin-top:10px">${fields(COMMON, ['pages', PG.page, 'blocks', PG.sel])}</div></details></div>${meta}`;
    },
    bind() {
      const blocks = () => C.pages[PG.page].blocks;
      bindPageTabs();
      $$('[data-sel]').forEach(r => { const pick = () => { PG.sel = +r.dataset.sel; OPEN.clear(); PV.focus = PG.sel; redraw(); }; r.onclick = e => { if (!e.target.closest('button')) pick(); }; r.onkeydown = e => { if (e.key === 'Enter' && e.target === r) pick(); }; });
      $$('[data-bk]').forEach(btn => btn.onclick = () => {
        const a = blocks(), i = +btn.dataset.i, k = btn.dataset.bk;
        if (k === 'hide') a[i].hidden = !a[i].hidden || undefined;
        if (k === 'up' && i > 0) { [a[i - 1], a[i]] = [a[i], a[i - 1]]; PG.sel = i - 1; }
        if (k === 'down' && i < a.length - 1) { [a[i + 1], a[i]] = [a[i], a[i + 1]]; PG.sel = i + 1; }
        if (k === 'dup') { a.splice(i + 1, 0, clone(a[i])); PG.sel = i + 1; }
        if (k === 'del') { if (!confirm(L('Delete this block?'))) return; a.splice(i, 1); PG.sel = Math.max(0, Math.min(PG.sel, a.length - 1)); }
        if (a[i] && a[i].hidden === undefined) delete a[i].hidden;
        PV.focus = PG.sel; OPEN.clear(); touch('pages'); redraw();
      });
      $$('[data-adde]').forEach(x => x.onchange = () => {
        const K = KINDS[x.value], c = +x.dataset.adde, col = blocks()[PG.sel].cols[c]; if (!K) return;
        col.push({ kind: x.value, ...clone(K.item) }); OPEN.clear(); OPEN.add(JSON.stringify(['pages', PG.page, 'blocks', PG.sel, 'cols', c, col.length - 1])); touch('pages'); redraw();
      });
      $$('.els').forEach(l => Sortable.create(l, { group: 'els', draggable: '.li', handle: 'header', filter: 'button', preventOnFilter: false, animation: 150, ghostClass: 'blk-ghost',
        onEnd: ev => { const c = +ev.from.dataset.c, to = +ev.to.dataset.c, i = ev.oldDraggableIndex, n = ev.newDraggableIndex; moveEl({ b: PG.sel, c, i }, 1, { b: PG.sel, c: to, i: c === to && n > i ? n + 1 : n }); } }));
      const mr = $('#moReset'); if (mr) mr.onclick = () => { blocks()[PG.sel].cols.flat().forEach(e => { delete e.mo; }); touch('pages'); redraw(); };
      const sw = $('#swapCols'); if (sw) sw.onclick = () => { swapCols(blocks()[PG.sel]); OPEN.clear(); touch('pages'); redraw(); };
      $$('.pal-i').forEach(b => b.onclick = () => addBlockAt(b.dataset.t, Math.min(PG.sel + 1, blocks().length)));
      Sortable.create($('.pal'), { group: { name: 'blk', pull: 'clone', put: false }, sort: false, animation: 150,
        setData: (dt, el) => { dt.setData('application/x-fs-block', el.dataset.t); dt.setData('text/plain', ''); },
        onStart: ev => dropLayer(ev.item.dataset.t), onEnd: () => dropLayer(null) });
      Sortable.create($('.blist'), { group: { name: 'blk', pull: false, put: true }, handle: '.grip', animation: 150, ghostClass: 'blk-ghost',
        onEnd: ev => { if (ev.from === ev.to && ev.oldIndex !== ev.newIndex) moveBlock(ev.oldIndex, ev.newIndex); },
        onAdd: ev => { const t = ev.item.dataset.t; ev.item.parentNode.removeChild(ev.item); addBlockAt(t, ev.newIndex); } });
      $('#pvT').onclick = () => { const pv = $('.pv'); pv.classList.toggle('hide-m'); $('#pvT').textContent = L(pv.classList.contains('hide-m') ? 'Show preview' : 'Hide preview'); };
    },
    onInput(p) { // keep the block list and the element headers in step with typing
      if (p[2] !== 'blocks') return;
      const r = $(`[data-sel="${p[3]}"] .bt span`); if (r) r.textContent = blockText(get(C, p.slice(0, 4)));
      if (p[4] === 'cols') { const id = JSON.stringify(p.slice(0, 7)), h = $$('[data-tog]').find(x => x.dataset.tog === id); if (h) h.querySelector('.ex').textContent = elemText(get(C, p.slice(0, 7))) || '—'; }
    },
  },

  ptexts: {
    title: 'Pages', sub: 'Texts of this page. The preview updates as you type.', preview: () => PT.find(p => p.id === TP.page).page,
    draw: () => pageTabs(TP.page) + (TP.page === 'work' ? `<p class="small" style="margin:0 0 12px"><a href="#work">${L('Videos of this page')} →</a></p>` : '') + textPanels(TP.page),
    bind() { bindPageTabs(); bindTexts(); }, onInput: textTyped,
  },

  /* ----- FAQ ----- */
  work: {
    title: 'Our Work', sub: 'Videos and texts of the Our Work page. Hide a video you do not like, change the order or add a new one from the Media library.', preview: () => 'work.html',
    draw: () => { const w = C.site.work || (C.site.work = []); return `<h2 class="ad-h">${L('Texts of the page')}</h2>${textPanels('work')}<h2 class="ad-h">${L('Videos')}</h2><div class="panel"><h3>${L('On the website')}</h3>${w.length ? visRow(['site', 'work'], w, x => x.title || x.video) : `<p class="mute small">${L('No videos yet.')}</p>`}</div>
      <div class="panel">${field({ k: 'work', label: 'Videos', type: 'list', addLabel: 'Add video', item: { title: 'New video', video: '', poster: '', wide: false }, title: x => (x.title || x.video || '') + (x.hidden ? ' (' + L('Hidden') + ')' : ''),
        fields: [{ k: 'title', label: 'Caption' }, { k: 'video', label: 'Video (MP4)', type: 'video' }, { k: 'poster', label: 'Cover picture', type: 'image' }, { k: 'wide', label: 'Wide (landscape) video', type: 'check' }, { k: 'hidden', label: 'Hide from the website', type: 'check' }] }, ['site'])}</div>`; },
    bind: () => { bindVis(); bindTexts(); }, onInput: textTyped,
  },
  faq: {
    title: 'FAQ', sub: 'Questions and answers. They show on Support and (first few) on Home.', preview: () => 'support.html#faq',
    draw: () => `<div class="panel">${field({ k: 'faq', label: 'Questions', type: 'list', addLabel: 'Add question', item: { q: 'New question?', a: 'Answer.' }, title: x => x.q, fields: [{ k: 'q', label: 'Question' }, { k: 'a', label: 'Answer', type: 'area', rows: 4 }, { k: 'note', label: 'Small print under the answer', type: 'area', rows: 2 }] }, [])}</div>`,
  },

  /* ----- installation ----- */
  install: {
    title: 'Installation', sub: 'Installation video and step-by-step instructions (DIY and Support pages).', preview: () => 'diy.html#install',
    draw: () => {
      const step = { type: 'list', addLabel: 'Add step', item: { image: '', text: 'Step text' }, title: x => (x.text || '').replace(/\*\*/g, '').slice(0, 60), fields: [{ k: 'image', label: 'Picture', type: 'image' }, { k: 'text', label: 'Text', type: 'area' }] };
      return `<div class="panel"><h3>${L('Video')}</h3>${fields([{ k: 'video', label: 'Video file (MP4)', type: 'video' }, { k: 'poster', label: 'Cover picture', type: 'image' }], ['install'])}</div>
      <div class="panel"><h3>${L('Steps')}</h3>${field({ ...step, k: 'steps', label: '' }, ['install'])}</div>
      <div class="panel"><h3>${L('Concrete mount (Support page)')}</h3>${fields([{ k: 'concreteTitle', label: 'Title' }, { ...step, k: 'concreteSteps', label: 'Steps' }], ['install'])}</div>
      <div class="panel">${fields([{ k: 'warning', label: 'Warning under the steps', type: 'area' }], ['install'])}</div>`;
    },
  },

  /* ----- calculator ----- */
  calculator: {
    title: 'Calculator', sub: 'How the fence calculator counts kits, and its texts.',
    draw: () => {
      const c = C.calculator, w = +c.sectionWidth || 6, x = +c.extraPercent || 0, ex = 100, kits = Math.ceil(ex * (1 + x / 100) / w);
      return `<div class="panel two-f"><h3>${L('Calculation method')}</h3>${fields([{ k: 'sectionWidth', label: 'Section width, feet', type: 'num', min: 1, step: 0.5 }, { k: 'extraPercent', label: 'Extra for cuts and spares, %', type: 'num', min: 0, step: 1 }], ['calculator'])}
       <p class="note small" style="margin-top:12px" id="calcEx">${L('Formula')}: ${L('kits')} = ⌈ ${L('length')} × (1 + ${x}%) ÷ ${w} ⌉. ${L('Example')}: ${ex} ft → <b>${kits}</b> ${L('kits')}.</p></div>
      <div class="panel two-f one-hint"><h3>${L('Texts')}</h3>${fields([{ k: 'title', label: 'Title' }, { k: 'intro', label: 'Intro', type: 'area', rows: 2 }, { k: 'customMessage', label: 'Message for corners, gates and several sides', type: 'area', rows: 2 }, { k: 'customHelp', label: 'Text after this message', type: 'area', rows: 2 }, { k: 'endPostNote', label: 'Note about end posts', type: 'area', rows: 2 }], ['calculator'])}
       <p class="small" style="margin-top:12px"><a href="calculator.html" target="_blank" rel="noopener">${L('Open the calculator')} ↗</a> <span class="mute">${L('(shows the published version)')}</span></p></div>`;
    },
    onInput(p) { if (p[1] === 'sectionWidth' || p[1] === 'extraPercent') { const c = C.calculator, w = +c.sectionWidth || 6, x = +c.extraPercent || 0; $('#calcEx').innerHTML = `${L('Formula')}: ${L('kits')} = ⌈ ${L('length')} × (1 + ${x}%) ÷ ${w} ⌉. ${L('Example')}: 100 ft → <b>${Math.ceil(100 * (1 + x / 100) / w)}</b> ${L('kits')}.`; } },
  },

  /* ----- site settings ----- */
  settings: {
    title: 'Site settings', sub: 'Colors and fonts, contacts, menu, footer and short page texts.', preview: () => 'index.html',
    onInput(p) { // the button color follows the main color until it is set
      if (p[1] !== 'theme' || p[2] !== 'primary' || (C.site.theme || {}).btnBg) return;
      const el = $$('input.hex').find(x => x.dataset.p === JSON.stringify(['site', 'theme', 'btnBg'])), h = themeHex('primary', C.site.theme || {}); if (el) { el.placeholder = h; el.previousElementSibling.value = h; }
    },
    draw: () => {
      const LINK = [{ k: 'label', label: 'Text' }, { k: 'href', label: 'Link', type: 'link' }];
      const TX = { 'shop.title': 'Shop page: title', 'shop.intro': 'Shop page: intro', 'gates.title': 'Gates page: title', 'gates.intro': 'Gates page: intro', 'gates.postsWarning': 'Gates page: posts warning', 'quote.title': 'Quote form: title', 'quote.intro': 'Quote form: intro', 'quote.thanks': 'Quote form: after sending', 'price.quote': 'Price label when no price', 'price.quoteHint': 'Hint under that label' };
      const HU = (k, label) => ({ k, label, type: 'hue', hexOnly: true, def: THEME_DEF[k] || (k === 'btnBg' ? themeHex('primary', C.site.theme || {}) : '#ffffff') });
      const FN = [['', 'Automatic'], ...Object.keys(FONTS).map(f => [f, f])];
      return `<div class="subtabs">${['Colors and fonts', 'Contacts', 'Brand', 'Top menu', 'Footer', 'Short page texts'].map((t, i) => `<button class="chip" type="button" data-jump="${i}">${L(t)}</button>`).join('')}</div><div class="panel"><h3>${L('Colors and fonts')}</h3><p class="mute small" style="margin:-4px 0 12px">${L('These apply to the whole website. Empty = the original look.')}</p>
       <div class="hgrid">${fields([HU('primary', 'Main color'), HU('accent', 'Accent'), HU('text', 'Text'), HU('muted', 'Secondary text'), HU('bg', 'Page background'), HU('card', 'Cards and header'), HU('dark', 'Dark band'), HU('btnBg', 'Button color'), HU('btnText', 'Button text'),
        { k: 'btnShape', label: 'Button shape', type: 'select', opts: [['', 'Rounded (original)'], ['0', 'Square corners'], ['6', 'Slightly rounded'], ['99', 'Pill']] }, { k: 'font', label: 'Text font', type: 'select', opts: FN }, { k: 'headFont', label: 'Heading font', type: 'select', opts: FN }], ['site', 'theme'])}</div>
       ${C.site.theme ? `<button class="mini" type="button" data-hue="" ${dp(['site', 'theme'])} style="margin-top:12px">${L('Back to the original colors and fonts')}</button>` : ''}</div>
      <div class="panel"><h3>${L('Contacts')}</h3>${fields([{ k: 'phone', label: 'Phone' }, { k: 'email', label: 'Email' }, { k: 'address', label: 'Address' }], ['site'])}</div>
      <div class="panel"><h3>${L('Brand')}</h3>${fields([{ k: 'brandName', label: 'Company name' }, { k: 'logo', label: 'Logo', type: 'image' }, { k: 'catalogPdf', label: 'Catalog PDF', type: 'file' }, { k: 'colorNote', label: 'Note about colors' }], ['site'])}</div>
      <div class="panel"><h3>${L('Top menu')}</h3>${field({ k: 'nav', label: '', type: 'list', addLabel: 'Add menu link', item: { label: 'Page', href: 'index.html' }, fields: LINK }, ['site'])}
       <div style="margin-top:12px">${field({ k: 'quoteButton', label: 'Button on the right', type: 'obj', fields: LINK }, ['site'])}</div></div>
      <div class="panel"><h3>${L('Footer')}</h3>${fields([{ k: 'footerAbout', label: 'About text', type: 'area', rows: 2 }, { k: 'footerLegal', label: 'Company name after ©' },
        { k: 'footerColumns', label: 'Link columns', type: 'list', addLabel: 'Add column', item: { title: 'Column', links: [] }, fields: [{ k: 'title', label: 'Column title' }, { k: 'links', label: 'Links', type: 'list', addLabel: 'Add link', item: { label: 'Page', href: 'index.html' }, fields: LINK }] }], ['site'])}</div>
      <div class="panel"><h3>${L('Short page texts')}</h3>${fields(Object.keys(TX).map(k => ({ k, label: TX[k] || k, type: 'area', rows: 2 })), ['texts'])}</div>`;
    },
    bind: () => $$('[data-jump]').forEach(b => b.onclick = () => $$('#ed>.panel')[b.dataset.jump].scrollIntoView({ behavior: 'instant' })),
  },

  /* ----- products (catalog) ----- */
  products: {
    title: 'Products', sub: 'What you sell now: colors, fences, gates and videos. Show, hide or add in one place.',
    load: async () => { try { const p = await api('/api/admin/prices'); D.prices = p.prices; } catch (x) { D.prices = D.prices || []; } },
    draw() {
      const c = C.catalog, t = PR.tab;
      const tabs = `<div class="subtabs"><button class="chip" type="button" data-pt="all" aria-pressed="${t === 'all'}">${L('Everything on one page')}</button><span class="q-more">${L('Details')}:</span>${[['styles', 'Fence styles'], ['gates', 'Gates'], ['colors', 'Colors'], ['categories', 'Categories'], ['parts', 'Parts']].map(([k, x]) => `<button class="chip" type="button" data-pt="${k}" aria-pressed="${k === t}">${L(x)}</button>`).join('')}</div>`;
      if (t === 'all') return tabs + shopView();
      if (t === 'styles') {
        const i = PR.sel, s = c.styles[i];
        return tabs + `<p class="note small" style="margin:0 0 12px">${L('Out of stock or do not like it? Press "Hide from the website" under the product. It stays here, and you can show it again at any time.')}</p><div class="grid-s">${c.styles.map((s, j) => `<div class="sc${s.hidden ? ' off' : ''}" data-ps="${j}" aria-current="${j === i}" tabindex="0" role="button" draggable="true" data-dl='["catalog","styles"]' data-di="${j}">${s.hidden ? `<span class="badge">${L('Hidden')}</span>` : s.variants.every(v => v.hidden) ? `<span class="badge">${L('All sizes hidden')}</span>` : ''}${s.photo ? `<img src="${src(s.photo)}" alt="" loading="lazy">` : '<div class="ph"></div>'}<div class="b"><b>${esc(s.name)}</b>${esc((c.categories.find(x => x.id === s.category) || {}).name || '')} · ${s.variants.length} ${L('sizes')}</div><button class="vis sc-vis${s.hidden ? ' off' : ''}" type="button" data-vis='["catalog","styles"]' data-vi="${j}">${L(s.hidden ? 'Show on the website' : 'Hide from the website')}</button></div>`).join('')}
          <button class="sc" type="button" id="addStyle" style="display:grid;place-items:center;font:inherit;font-weight:800;color:var(--acc);min-height:160px">+ ${L('Add style')}</button></div>
`;
      }
      if (t === 'gates') return tabs + `<div class="panel"><h3>${L('On the website')}</h3>${c.gates.kits.map((k, i) => `<div class="gv"><b>${esc(k.name)}</b>${visRow(['catalog', 'gates', 'kits'], [k], () => L(k.hidden ? 'Whole gate hidden' : 'Whole gate'), i)}${visRow(['catalog', 'gates', 'kits', i, 'options'], k.options || [], o => o.label || o.infill)}</div>`).join('')}<p class="note small" style="margin:10px 0 0">${L('Click an infill to hide it for this gate. Click again to show it.')}</p></div><div class="panel">${field({ k: 'kits', label: 'Gate kits', type: 'list', addLabel: 'Add gate kit', item: { id: 'gate-new', name: 'New gate', size: '', use: '', photo: '', options: [] }, title: x => x.name + (x.hidden ? ' (' + L('Hidden') + ')' : ''),
          fields: [{ k: 'name', label: 'Name' }, { k: 'size', label: 'Size' }, { k: 'use', label: 'Use', type: 'area', rows: 2, noMd: true }, { k: 'photo', label: 'Photo', type: 'image' }, { k: 'hidden', label: 'Hide from the website', type: 'check' },
            { k: 'options', label: 'Infill options', type: 'list', addLabel: 'Add option', item: { infill: 'composite', sku: '', label: '' }, title: x => `${x.label || x.infill} — ${x.sku}${x.hidden ? ' (' + L('Hidden') + ')' : ''}`, fields: [{ k: 'label', label: 'Name' }, { k: 'sku', label: 'SKU' }, { k: 'infill', label: 'Infill type', type: 'select', opts: () => (c.gates.infills || []).map(x => [x.id, x.name || x.id]) }, { k: 'hidden', label: 'Hide from the website', type: 'check' }] }] }, ['catalog', 'gates'])}</div>
        <div class="panel">${field({ k: 'frames', label: 'Frame-only kits', type: 'list', addLabel: 'Add frame kit', item: { sku: '', name: '', size: '' }, fields: [{ k: 'name', label: 'Name' }, { k: 'size', label: 'Size' }, { k: 'sku', label: 'SKU' }] }, ['catalog', 'gates'])}</div>`;
      if (t === 'colors') return tabs + `<div class="warn small" style="margin-bottom:12px">${L('Customers choose one of these colors in a request. Only change them if the official color list changes.')}</div><div class="panel">${field({ k: 'colors', label: 'Board colors', type: 'list', addLabel: 'Add color', item: { id: 'new', name: 'New color', hex: '#777777', swatch: '' }, fields: [{ k: 'name', label: 'Name' }, { k: 'hex', label: 'Color', type: 'color' }, { k: 'swatch', label: 'Sample photo', type: 'image' }] }, ['catalog'])}</div>`;
      if (t === 'categories') return tabs + `<div class="panel">${field({ k: 'categories', label: 'Categories', type: 'list', addLabel: 'Add category', item: { id: 'new', name: 'New category' }, fields: [{ k: 'name', label: 'Name' }, { k: 'id', label: 'Web address name', hint: '(shop.html?cat=…)' }, { k: 'image', label: 'Tile photo', hint: '(empty = first style photo)', type: 'image' }] }, ['catalog'])}</div>`;
      return tabs + `<div class="panel">${field({ k: 'components', label: 'Parts sold separately', type: 'list', addLabel: 'Add part', item: { sku: '', name: '', unit: 'each' }, title: x => `${x.sku} — ${x.name}`, fields: [{ k: 'name', label: 'Name' }, { k: 'sku', label: 'SKU' }, { k: 'unit', label: 'Unit' }] }, ['catalog'])}</div>`;
    },
    modal() {
      const c = C.catalog, i = PR.sel, s = c.styles[i];
      if (!s || PR.tab !== 'styles') return '';
      return `<div class="m-h"><h3>${esc(s.name)}</h3>
            <button class="btn sm ghost" type="button" data-smove="-1"${i === 0 ? ' disabled' : ''}>← ${L('Move')}</button><button class="btn sm ghost" type="button" data-smove="1"${i === c.styles.length - 1 ? ' disabled' : ''}>${L('Move')} →</button>
            <a class="btn sm ghost" href="product.html?style=${esc(s.id)}" target="_blank" rel="noopener">${L('Open')} ↗</a><button class="btn sm ghost" type="button" id="delStyle" style="color:#b3261e">${L('Delete')}</button><button class="btn sm" type="button" id="mDone">${L('Done')}</button></div><div class="m-b">
            <div class="row2">${fields([{ k: 'name', label: 'Name' }, { k: 'category', label: 'Category', type: 'select', opts: () => c.categories.map(x => [x.id, x.name]) }, { k: 'hidden', label: 'Hide from the website', type: 'check' }], ['catalog', 'styles', i])}
             ${fields([{ k: 'id', label: 'Web address name', hint: '(product.html?style=…)' }, { k: 'code', label: 'Code' }, { k: 'photoColor', label: 'Color in the main photo', type: 'select', opts: () => [['', '—'], ...c.colors.map(x => [x.name, x.name])] }], ['catalog', 'styles', i])}</div>
            <div style="margin-top:12px">${fields([{ k: 'photo', label: 'Main photo', type: 'image' }, { k: 'description', label: 'Description', type: 'area', noMd: true }], ['catalog', 'styles', i])}</div>
            <div class="af" style="margin-top:12px"><span>${L('Sizes on the website')}</span>${visRow(['catalog', 'styles', i, 'variants'], s.variants, v => `${v.height || '?'}' ${L('tall')}`)}</div>
            <div style="margin-top:12px">${field({ k: 'variants', label: 'Sizes (one kit = one 6\' section)', type: 'list', addLabel: 'Add size', item: { sku: '', height: 6, width: 6, boards: 0, photo: '', components: [] },
              title: v => `${v.height || '?'}' × ${v.width || 6}' — ${v.sku || L('no SKU')}${v.hidden ? ' (' + L('Hidden') + ')' : ''}`,
              fields: [{ k: 'sku', label: 'SKU' }, { k: 'height', label: 'Height, ft', type: 'num', min: 1, step: 1 }, { k: 'width', label: 'Width, ft', type: 'num', min: 1, step: 0.5 }, { k: 'boards', label: 'Boards in kit', type: 'num', min: 0, step: 1 }, { k: 'photo', label: 'Photo', type: 'image' }, { k: 'hidden', label: 'Hide this size', type: 'check' },
                { k: 'components', label: 'What is in the kit', type: 'list', addLabel: 'Add part', item: { name: '', qty: 1 }, title: x => `${x.qty ?? ''} × ${x.name || ''}`, fields: [{ k: 'name', label: 'Part' }, { k: 'sku', label: 'SKU' }, { k: 'qty', label: 'Quantity', type: 'num', min: 0 }] }] }, ['catalog', 'styles', i])}</div><p class="small mute" style="margin:14px 0 0">${L('Changes show on the website after "Publish" at the top.')}</p></div>`;
    },
    bind() {
      const c = C.catalog;
      const dm = $('#edm');
      if (PR.modal && PR.tab === 'styles' && c.styles[PR.sel]) { if (!dm.open) { dm.innerHTML = SECTIONS.products.modal(); dm.showModal(); } }
      dm.onclose = () => { PR.modal = false; if (!dm.open) dm.innerHTML = ''; }; // the next window may already be open
      bindVis();
      const md0 = $('#mDone'); if (md0) md0.onclick = () => dm.close();
      $$('[data-pt]').forEach(b => b.onclick = () => { PR.tab = b.dataset.pt; OPEN.clear(); redraw(); });
      if (PR.tab === 'all') bindShop();
      $$('[data-ps]').forEach(b => { const pick = () => { PR.sel = +b.dataset.ps; PR.modal = true; OPEN.clear(); redraw(); }; b.onclick = pick; b.onkeydown = e => e.key === 'Enter' && pick(); });
      const add = $('#addStyle'); if (add) add.onclick = () => {
        let n = 1; while (c.styles.some(s => s.id === 'new-style-' + n)) n++;
        c.styles.push({ id: 'new-style-' + n, name: 'New Style', code: '', category: c.categories[0].id, description: '', photo: '', photoColor: '', hidden: true, variants: [{ sku: '', height: 6, width: 6, boards: 0, photo: '', components: [] }] });
        PR.sel = c.styles.length - 1; PR.modal = true; touch('catalog'); redraw(); toast(L('New style added as hidden. Fill in the SKU and photo, then untick "Hide".'));
      };
      const del = $('#delStyle'); if (del) del.onclick = () => { if (!confirm(L('Delete this style and all its sizes? Tip: "Hide from the website" keeps it for later.'))) return; c.styles.splice(PR.sel, 1); PR.sel = 0; PR.modal = false; $('#edm').close(); touch('catalog'); redraw(); };
      $$('[data-smove]').forEach(b => b.onclick = () => { const i = PR.sel, j = i + +b.dataset.smove; [c.styles[i], c.styles[j]] = [c.styles[j], c.styles[i]]; PR.sel = j; touch('catalog'); redraw(); });
    },
    onInput(p) { if (p[1] === 'styles' && p.length === 4 && p[3] === 'name') { const el = $(`[data-ps="${p[2]}"] b`); if (el) el.textContent = get(C, p); } },
  },

  /* ----- requests, waiting customers, invoices: admin-crm.js ----- */
  ...CRM_SECTIONS,
  contractors: {
    title: 'Contractors', sub: 'Contractor applications. Approved contractors see contractor prices.',
    load: refreshCounts,
    draw: () => D.contractors.length ? `<div class="card"><div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>${L('Company')}</th><th>${L('Contact')}</th><th>${L('Business')}</th><th>${L('Applied')}</th><th>${L('Status')}</th><th></th></tr></thead><tbody>${D.contractors.map(c => `<tr>
      <td><b>${esc(c.company)}</b><div class="small mute">${esc(c.address)}</div></td><td>${esc(c.first_name)} ${esc(c.last_name)}<div class="small"><a href="mailto:${esc(c.email)}">${esc(c.email)}</a><br><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></div></td>
      <td>${esc(c.business_type)}<div class="small mute">EIN ${esc(c.ein)}${c.website ? `<br>${esc(c.website)}` : ''}</div></td><td>${when(c.created_at)}</td><td><span class="st st-${esc(c.status)}">${esc(L(c.status))}</span></td>
      <td class="ta-r nowrap">${c.status !== 'approved' ? `<button class="btn sm" type="button" data-c="${c.id}" data-s="approved">${L('Approve')}</button>` : ''} ${c.status !== 'rejected' ? `<button class="btn sm ghost" type="button" data-c="${c.id}" data-s="rejected">${L('Reject')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>
      <p class="small mute" style="margin-top:10px">${L('Check the EIN and business details before approving.')}</p>` : emptyBox('No applications yet.'),
    bind() { $$('[data-c]').forEach(b => b.onclick = async () => { if (!confirm(L(b.dataset.s === 'approved' ? 'Approve this contractor?' : 'Reject this contractor?'))) return; try { await api('/api/admin/contractors/' + b.dataset.c, { method: 'PATCH', body: { status: b.dataset.s } }); toast(L('Saved.')); await refreshCounts(); redraw(); } catch (x) { toast(x.message); } }); },
  },
  prices: {
    title: 'Prices', sub: 'Contractor prices come from the official 2026 price list. Homeowners see a price only if you enter a retail price.',
    load: async () => { const p = await api('/api/admin/prices'); D.prices = p.prices; D.flags = p.flags; D.priceList = p.priceList; },
    draw() {
      const q = (PRQ.q || '').toLowerCase(), list = D.prices.filter(p => !q || (p.name + ' ' + p.sku).toLowerCase().includes(q));
      const pl = D.priceList || {}, plBox = `<div class="panel pr-top"><div class="pr-l"><p class="${pl.count ? 'pr-ok' : 'warn small'}">${pl.count ? '✓ ' : ''}${pl.count ? `${L('Official price list loaded')}: <b>${pl.count}</b> ${L('prices')}.` : `<b>${L('The official price list is not loaded.')}</b> ${L('Contractor prices are empty until the owner uploads the file catalog.json.')}`}</p><p class="mute small">${L('Without a retail price the website shows "Request a Quote". Contractor prices are visible only to approved contractors.')}</p></div>
        ${ME.owner ? `<label class="btn sm ghost">${L(pl.count ? 'Replace price list' : 'Upload price list (catalog.json)')}<input type="file" id="plUp" accept="application/json,.json" hidden></label>` : ''}</div>`;
      return plBox + `<div class="card pr"><div class="pr-q"><input id="pq" type="search" placeholder="${L('Search by name or SKU')}" aria-label="${L('Search by name or SKU')}" value="${esc(PRQ.q || '')}"><span class="mute small">${list.length} ${L('of')} ${D.prices.length}</span></div>
      <div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>${L('Product')}</th><th>SKU</th><th class="ta-r">${L('Price list')}</th><th>${L('Contractor price')}</th><th>${L('Retail price (public)')}</th><th></th></tr></thead><tbody>${list.map(p => `<tr>
       <td><b>${esc(p.name)}</b></td><td class="mono" data-l="SKU">${esc(p.sku)}</td><td class="ta-r" data-l="${L('Price list')}">${money(p.source)}</td>
       <td data-l="${L('Contractor price')}"><input class="pin" type="number" step="0.01" min="0" value="${p.contractor ?? ''}" data-k="contractor" data-sku="${esc(p.sku)}" aria-label="${L('Contractor price')} ${esc(p.sku)}"${p.contractor !== p.source ? ' style="border-color:#e0a200"' : ''}></td>
       <td data-l="${L('Retail price (public)')}"><input class="pin" type="number" step="0.01" min="0" value="${p.retail ?? ''}" placeholder="${L('Quote')}" data-k="retail" data-sku="${esc(p.sku)}" aria-label="${L('Retail price (public)')} ${esc(p.sku)}"></td>
       <td class="ta-r"><button class="btn sm ghost" type="button" data-save="${esc(p.sku)}">${L('Save')}</button></td></tr>`).join('')}</tbody></table></div>${list.length ? '' : `<p class="mute pr-0">${L('Nothing found.')}</p>`}</div>`;
    },
    bind() {
      const pu = $('#plUp'); if (pu) pu.onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        try { const catalog = JSON.parse(await f.text()); const r = await api('/api/admin/price-list', { method: 'PUT', body: { catalog } }); toast(L('Price list uploaded') + ': ' + r.priceList.count); await SECTIONS.prices.load(); redraw(); }
        catch (x) { toast(x instanceof SyntaxError ? L('This file is not the FenceSets price list (catalog.json).') : x.message); }
      };
      $('#pq').oninput = e => { PRQ.q = e.target.value; const pos = e.target.selectionStart; redraw(); const n = $('#pq'); n.focus(); n.setSelectionRange(pos, pos); };
      $$('[data-save]').forEach(b => b.onclick = async () => {
        const sku = b.dataset.save, v = k => document.querySelector(`[data-sku="${CSS.escape(sku)}"][data-k="${k}"]`).value;
        try { await api('/api/admin/prices', { method: 'PUT', body: { sku, contractor: v('contractor'), retail: v('retail') } }); toast(L('Price saved') + ': ' + sku); await SECTIONS.prices.load(); redraw(); } catch (x) { toast(x.message); }
      });
    },
  },
  media: {
    title: 'Media library', sub: 'Upload photos (JPG, PNG, WEBP), videos (MP4) and PDFs, then choose them in any image field.',
    load: loadMedia,
    draw: () => `<label class="drop" id="drop"><b>${L('Drop files here or click to upload')}</b><span class="small">${L('Photos up to 15 MB, videos up to 80 MB, PDF up to 30 MB')}</span><input type="file" id="upl" multiple accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,application/pdf" hidden></label>
     ${MEDIA.length ? `<h2 class="ad-h">${L('Files')} <small>${MEDIA.length}</small></h2>` : ''}<div class="grid-s">${MEDIA.map(m => `<div class="mi">${kindOf(m.mime) === 'image' ? `<img class="pv-t" src="${src(m.url)}" alt="" loading="lazy">` : `<span class="pv-t">${kindOf(m.mime) === 'video' ? 'MP4' : 'PDF'}</span>`}
      <div class="b"><span title="${esc(m.name)}"><b>${esc(m.name)}</b></span><span class="mute">${kb(m.size)} · ${when(m.at)}</span><code style="font-size:11px;word-break:break-all">${esc(m.url)}</code>
      <span><button class="btn sm ghost" type="button" data-copy="${esc(m.url)}">${L('Copy link')}</button> <button class="ib del" type="button" data-mdel="${m.id}" aria-label="${L('Delete')}" title="${L('Delete')}">✕</button></span></div></div>`).join('')}</div>${MEDIA.length ? '' : emptyBox('Nothing uploaded yet.')}`,
    bind() {
      const drop = $('#drop'), up = async files => { await uploadFiles(files); redraw(); };
      $('#upl').onchange = e => up(e.target.files);
      drop.ondragover = e => { e.preventDefault(); drop.classList.add('on'); }; drop.ondragleave = () => drop.classList.remove('on');
      drop.ondrop = e => { e.preventDefault(); drop.classList.remove('on'); up(e.dataTransfer.files); };
      $$('[data-copy]').forEach(b => b.onclick = () => { navigator.clipboard.writeText(b.dataset.copy); toast(L('Link copied. Paste it into any image field.')); });
      $$('[data-mdel]').forEach(b => b.onclick = async () => {
        const m = MEDIA.find(x => x.id === +b.dataset.mdel);
        if ((m.used || JSON.stringify(C).includes(m.url)) && !confirm(L('This file is used on the website. Delete anyway?'))) return;
        if (!confirm(L('Delete this file?'))) return;
        try { await api('/api/admin/media/' + m.id, { method: 'DELETE' }); await loadMedia(); redraw(); } catch (x) { toast(x.message); }
      });
    },
  },
  team: {
    title: 'Team', sub: 'Who can sign in to this admin panel.',
    load: async () => { D.team = ME.owner ? (await api('/api/admin/team')).team : []; },
    draw: () => `${ME.owner ? `<div class="panel"><h3>${L('Team members')}</h3><div class="tbl-wrap"><table class="tbl stack"><thead><tr><th>${L('Name')}</th><th>${L('Email')}</th><th>${L('Role')}</th><th>${L('Status')}</th><th></th></tr></thead><tbody>${D.team.map(u => `<tr>
       <td><b>${esc(u.name || '—')}</b></td><td data-l="${L('Email')}">${esc(u.email)}</td><td data-l="${L('Role')}">${L(u.role === 'admin' ? 'Owner' : 'Staff')}</td><td data-l="${L('Status')}">${u.status === 'disabled' ? `<span class="badge">${L('Turned off')}</span>` : L('Active')}</td>
       <td class="ta-r nowrap">${u.role === 'staff' ? `<button class="btn sm ghost" type="button" data-tp="${u.id}">${L('New password')}</button> <button class="btn sm ghost" type="button" data-ta="${u.id}" data-on="${u.status === 'disabled'}">${L(u.status === 'disabled' ? 'Turn on' : 'Turn off')}</button> <button class="ib del" type="button" data-td="${u.id}" aria-label="${L('Delete')}" title="${L('Delete')}">✕</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div><div class="duo">
      <div class="panel"><h3>${L('Add a staff member')}</h3><form class="fs" id="tf" novalidate><label class="af">${L('Name')}<input name="name"></label><label class="af">${L('Email')}<input name="email" type="email" autocomplete="off"></label>
       <label class="af">${L('Password (min 8 characters)')}<input name="password" type="text" autocomplete="new-password"></label><div><button class="btn sm" type="submit">${L('Add')}</button></div></form>
      <p class="small mute" style="margin:12px 0 0">${L('Staff can do everything except manage the team. Every change is recorded in History with their email.')}</p></div>` : `<p class="note small" style="margin-top:0">${L('Only the owner can add or remove team members.')}</p><div class="duo">`}
      <div class="panel"><h3>${L('My password')}</h3><form class="fs" id="pf" novalidate><label class="af">${L('Current password')}<input name="current" type="password" autocomplete="current-password"></label><label class="af">${L('New password (min 8 characters)')}<input name="next" type="password" autocomplete="new-password"></label><div><button class="btn sm" type="submit">${L('Change password')}</button></div></form></div></div>`,
    bind() {
      const tf = $('#tf'); if (tf) tf.onsubmit = async e => { e.preventDefault(); try { await api('/api/admin/team', { method: 'POST', body: Object.fromEntries(new FormData(tf)) }); toast(L('Staff member added. Give them the email and password.')); await SECTIONS.team.load(); redraw(); } catch (x) { toast(x.message); } };
      $$('[data-tp]').forEach(b => b.onclick = async () => { const pw = prompt(L('New password (min 8 characters)')); if (!pw) return; try { await api('/api/admin/team/' + b.dataset.tp, { method: 'PATCH', body: { password: pw } }); toast(L('Password changed.')); } catch (x) { toast(x.message); } });
      $$('[data-ta]').forEach(b => b.onclick = async () => { try { await api('/api/admin/team/' + b.dataset.ta, { method: 'PATCH', body: { active: b.dataset.on === 'true' } }); await SECTIONS.team.load(); redraw(); } catch (x) { toast(x.message); } });
      $$('[data-td]').forEach(b => b.onclick = async () => { if (!confirm(L('Remove this staff member?'))) return; try { await api('/api/admin/team/' + b.dataset.td, { method: 'DELETE' }); await SECTIONS.team.load(); redraw(); } catch (x) { toast(x.message); } });
      $('#pf').onsubmit = async e => { e.preventDefault(); const f = e.target; try { await api('/api/auth/password', { method: 'POST', body: { current: f.current.value, next: f.next.value } }); f.reset(); toast(L('Password changed.')); } catch (x) { toast(x.message); } };
    },
  },
  history: {
    title: 'History', sub: 'Who changed what, and earlier versions you can bring back.',
    load: async () => { const [a, h] = await Promise.all([api('/api/admin/activity'), api('/api/admin/history' + (HI.key ? '?key=' + HI.key : ''))]); D.activity = a.activity; D.history = h.history; },
    draw: () => {
      const cut = (k, list) => HI.all[k] ? list : list.slice(0, 12);
      const more = (k, list) => list.length > 12 ? `<button class="st-more" type="button" data-hall="${k}">${L(HI.all[k] ? 'Show less' : 'Show all')} (${list.length})</button>` : '';
      const what = a => `${LANG === 'ru' ? L(a.action) : ACTION_EN[a.action] || a.action} ${a.action === 'crm.text' ? '' : L(KEY_NAMES[a.detail] || a.detail || '').replace(/→ (.+)$/, (m, x) => '→ ' + stName(x)).replace(/ · (paid|deposit|unpaid)$/, (m, x) => ' · ' + L({ paid: 'Paid', deposit: 'Prepaid', unpaid: 'Not paid' }[x]))}`;
      return `<div class="duo"><div class="panel"><div class="ph"><h3>${L('Saved versions')}</h3><select id="hk" aria-label="${L('Section')}"><option value="">${L('All sections')}</option>${Object.entries(KEY_NAMES).map(([k, t]) => `<option value="${k}"${k === HI.key ? ' selected' : ''}>${L(t)}</option>`).join('')}</select></div>
      ${D.history.length ? `<ul class="hl">${cut('v', D.history).map(h => `<li><div><b>${L(KEY_NAMES[h.key] || h.key)}</b><small>${esc(/^Restored/.test(h.note || '') && LANG === 'ru' ? 'Возвращена версия от ' + h.note.slice(22) : L(h.note || ''))}${h.note ? ' · ' : ''}${when(h.at)}${h.by ? ' · ' + esc(h.by) : ''}</small></div><button class="btn sm ghost" type="button" data-hr="${h.id}">${L('Restore')}</button></li>`).join('')}</ul>${more('v', D.history)}` : `<p class="mute small">${L('No saved versions yet. The site uses the original content.')}</p>`}
      ${HI.key ? `<div style="margin-top:14px"><button class="btn sm ghost" type="button" id="hreset">${L('Reset this section to the original')}</button></div>` : ''}</div>
     <div class="panel"><div class="ph"><h3>${L('Activity')}</h3></div>${D.activity.length ? `<ul class="hl">${cut('a', D.activity).map(a => `<li><div><b>${esc(what(a))}</b><small>${when(a.at)}${a.by ? ' · ' + esc(a.by) : ''}</small></div></li>`).join('')}</ul>${more('a', D.activity)}` : `<p class="mute small">${L('Nothing yet.')}</p>`}</div></div>`;
    },
    bind() {
      $$('[data-hall]').forEach(b => b.onclick = () => { HI.all[b.dataset.hall] = !HI.all[b.dataset.hall]; redraw(); });
      $('#hk').onchange = async e => { HI.key = e.target.value; await SECTIONS.history.load(); redraw(); };
      $$('[data-hr]').forEach(b => b.onclick = async () => {
        const h = D.history.find(x => x.id === +b.dataset.hr);
        if (!confirm(L(draftKeys().includes(h.key) ? 'This section has a draft. The version will replace it. Continue?' : 'Bring back this version? It opens as a draft, the website changes after "Publish".'))) return;
        if (SV.run) await SV.run;
        try { const r = await api(`/api/admin/history/${h.id}/restore`, { method: 'POST' }); STATE[r.key] = { rev: r.rev, draft: r.draft }; applyServer(r.key, r.value); toast(L(r.draft ? 'The version is in the draft. Check it and press Publish.' : 'This version is already on the website.')); await SECTIONS.history.load(); redraw(); } catch (x) { toast(x.message); }
      });
      const rs = $('#hreset'); if (rs) rs.onclick = async () => {
        if (!confirm(L('Reset this section to the original content? It opens as a draft, the website changes after "Publish".'))) return;
        if (SV.run) await SV.run;
        try { const r = await api(`/api/admin/content/${HI.key}?original=1`, { method: 'DELETE' }); STATE[r.key] = { rev: r.rev, draft: r.draft }; applyServer(r.key, r.value); toast(L(r.draft ? 'The original is in the draft. Check it and press Publish.' : 'This version is already on the website.')); await SECTIONS.history.load(); redraw(); } catch (x) { toast(x.message); }
      };
    },
  },
  help: {
    title: 'Help', sub: 'How the admin panel works.',
    draw: () => `<div class="cols">${L(HELP_TEXT).split(/\n\n(?=\*\*)/).map(x => { const [, t, b] = x.match(/^\*\*(.+?)\*\*\n([\s\S]*)$/); return `<div class="panel"><h3>${esc(t)}</h3><div class="rich">${md(b.replace(/([^\n])\n(?=- )/, '$1\n\n'))}</div></div>`; }).join('')}</div>`,
  },
  checks: {
    title: 'Data checks', sub: 'Notes from checking the official PDFs.',
    load: async () => { if (!D.flags) await SECTIONS.prices.load(); },
    draw: () => `<div class="panel">${(D.flags || []).length ? `<p class="mute small" style="margin:0 0 12px">${L('All 30 kit totals match their component lists. These items need the owner\'s review:')}</p><ul class="flags">${flagGroups(D.flags).map(([t, skus]) => `<li>${esc(t)}${skus.length ? `<span>${skus.map(s => `<code>${esc(s)}</code>`).join('')}</span>` : ''}</li>`).join('')}</ul>` : `<p class="mute small" style="margin:0">${L('Nothing needs the owner\'s review right now.')}</p>`}</div>`,
  },
};
// The same note for several SKUs is one line with the SKUs under it.
function flagGroups(list) {
  const g = new Map();
  for (const f of list) { const m = f.match(/^(FS-[A-Z]+-[\d.]+): (.+)$/), t = flagText(m ? m[2] : f); g.set(t, [...(g.get(t) || []), ...(m ? [m[1]] : [])]); }
  return [...g];
}
const flagText = t => LANG !== 'ru' ? t : t.replace(/^"(.+)" \((\$[\d.]+)\) has no SKU in the itemized component list\.$/, 'У детали «$1» ($2) нет артикула в списке деталей.')
  .replace(/^"(.+)" qty (\d+) listed at (\$[\d.]+), but (.+)\. Kit total uses the listed \$[\d.]+\.$/, 'У детали «$1» ($2 шт.) указана цена $3, хотя $4. В цене комплекта стоит $3.');
const emptyBox = t => `<div class="empty">${L(t)}</div>`;
const PR = { tab: 'all', sel: 0, modal: false }, PRQ = { q: '' }, HI = { key: '', all: {} };

document.body.insertAdjacentHTML('beforeend', `<datalist id="links">${LINKS.map(l => `<option value="${l}">`).join('')}</datalist>`);
boot();

/* ---------- drag and drop: blocks, products, list items ---------- */
let DRAG = null;
document.addEventListener('dragstart', e => { const h = e.target.closest && e.target.closest('[data-dl]'); if (!h) return; DRAG = { list: h.dataset.dl, i: +h.dataset.di }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); h.classList.add('dragging'); });
document.addEventListener('dragend', () => { DRAG = null; $$('.dragging,.drag-over').forEach(x => x.classList.remove('dragging', 'drag-over')); });
document.addEventListener('dragover', e => { const t = DRAG && e.target.closest && e.target.closest('[data-dl]'); if (!t || t.dataset.dl !== DRAG.list) return; e.preventDefault(); $$('.drag-over').forEach(x => x !== t && x.classList.remove('drag-over')); t.classList.add('drag-over'); });
document.addEventListener('drop', e => {
  const t = DRAG && e.target.closest && e.target.closest('[data-dl]'); if (!t || t.dataset.dl !== DRAG.list) return; e.preventDefault();
  const p = JSON.parse(DRAG.list), a = get(C, p), from = DRAG.i, to = +t.dataset.di; DRAG = null;
  if (from === to || !Array.isArray(a)) return;
  const [x] = a.splice(from, 1); a.splice(to, 0, x); OPEN.clear();
  if (p[2] === 'blocks' && p.length === 3) { PG.sel = to; PV.focus = to; } if (p[1] === 'styles' && p.length === 2) PR.sel = to;
  touch(p[0]); redraw();
});

/* ---------- click in the preview → open that field ---------- */
const plain = s => String(s ?? '').replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim().toLowerCase();
function strings(o, path, out = []) {
  if (typeof o === 'string') out.push([path, o]);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) strings(v, [...path, Array.isArray(o) ? +k : k], out);
  return out;
}
const HIDDEN_KEYS = /^(type|kind|split|anchor|style|variant|id|code|sku|href|linkHref|category|infill|hex|unit|photoColor)$/;
function bestMatch(list, msg) {
  let best = null, score = 0;
  const texts = [plain(msg.node), plain(msg.text)].filter(Boolean);
  for (const [p, v] of list) {
    if (HIDDEN_KEYS.test(String(p[p.length - 1])) || p.includes('look') || p[1] === 'theme') continue;
    let s = 0;
    if (msg.src && v === msg.src) s = 2000;
    else {
      const pv = plain(v); if (!pv) continue;
      texts.forEach((t, n) => {
        const w = n === 0 ? 1 : 0; // the exact clicked words count a bit more than the whole element
        if (pv === t) s = Math.max(s, 900 + w * 50);
        else if (pv.length >= 3 && t.includes(pv)) s = Math.max(s, 100 + pv.length + w * 20);
        else if (t.length >= 3 && pv.includes(t)) s = Math.max(s, 50 + t.length + w * 20);
      });
    }
    if (s > score) { score = s; best = p; }
  }
  return { path: best, score };
}
const SECTION_OF = { site: 'settings', texts: 'settings', faq: 'faq', install: 'install', catalog: 'products', pages: 'pages', calculator: 'calculator' };
function onPick(msg) {
  if (msg.t) return focusField(['texts', msg.t]);
  let hit = { score: 0 };
  // Which page the preview shows (any tab): its blocks are searched first, so a click on Settings or FAQ still finds page texts.
  const pageKey = cur === 'pages' ? PG.page : (PAGES.find(x => x[2] === msg.page) || [])[0];
  const inBlock = msg.block != null && !msg.area && pageKey && get(C, ['pages', pageKey, 'blocks', msg.block]);
  if (inBlock && msg.el && inBlock.cols) { // the preview says which element was clicked ("column.index")
    const [c, i] = msg.el.split('.').map(Number), base = ['pages', pageKey, 'blocks', msg.block, 'cols', c, i], e = get(C, base);
    const h = e ? bestMatch(strings(e, base), msg) : hit; if (h.path) return focusField(h.path);
  }
  if (inBlock) { const base = ['pages', pageKey, 'blocks', msg.block]; hit = bestMatch(strings(get(C, base), base), msg); }
  if (hit.score < 900) for (const key of msg.area ? ['site'] : ['faq', 'install', 'site', 'texts', 'catalog', 'calculator']) {
    const h = bestMatch(strings(C[key], [key]), msg); if (h.score > hit.score) hit = h;
  }
  if (hit.path) return focusField(hit.path);
  if (inBlock) { // built automatically (e.g. product cards): open the block itself on the Pages tab
    PG.page = pageKey; PG.sel = msg.block; OPEN.clear();
    if (cur !== 'pages') go('pages'); else redraw();
    return toast(L('This part is built automatically. Click its text or picture.'));
  }
  toast(L('This text is edited on the Pages tab.'), [L('Open Pages'), '#pages']);
}
function focusField(p) {
  let section = SECTION_OF[p[0]]; const tp = p[0] === 'texts' && PT.find(x => x.items.some(i => i.k === p[1]));
  if (tp) { section = cur === 'work' && tp.id === 'work' ? 'work' : 'ptexts'; TP.page = tp.id; }
  OPEN.clear();
  for (let i = 1; i < p.length; i++) if (Array.isArray(get(C, p.slice(0, i))) && i < p.length - 1) OPEN.add(JSON.stringify(p.slice(0, i + 1)));
  if (section === 'pages') { PG.page = p[1]; PG.sel = p[3]; }
  if (section === 'products') { const k = p[1]; PR.tab = k === 'styles' ? 'styles' : k === 'gates' ? 'gates' : k === 'colors' ? 'colors' : k === 'categories' ? 'categories' : 'parts'; if (k === 'styles') { PR.sel = p[2]; PR.modal = true; } }
  if (cur !== section) go(section); else redraw();
  const want = JSON.stringify(p); let n = 0;
  const tryFocus = () => {
    const el = [...document.querySelectorAll('[data-p]')].find(x => x.dataset.p === want && x.tagName !== 'BUTTON');
    if (!el) { if (n++ < 20) setTimeout(tryFocus, 100); return; }
    const box = el.closest('.af') || el; box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); el.focus({ preventScroll: true });
  };
  setTimeout(tryFocus, 60);
}
window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || e.data.type !== 'fs-pick' || !PV.frame || e.source !== PV.frame.contentWindow) return;
  onPick(e.data);
});

document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('#toast a[href^="#"]'); if (!a) return; e.preventDefault(); const k = a.getAttribute('href').slice(1); if (SECTIONS[k]) go(k); });

/* ---------- block moves (left list, preview) ---------- */
function moveBlock(from, to) { // to = final index
  const a = C.pages[PG.page].blocks; if (!a[from] || from === to) return;
  const [x] = a.splice(from, 1); to = Math.max(0, Math.min(to, a.length)); a.splice(to, 0, x);
  PG.sel = to; PV.focus = null; OPEN.clear(); touch('pages'); redraw();
}
function addBlockAt(type, at) {
  if (!BLOCKS[type]) return;
  const a = C.pages[PG.page].blocks; at = Math.max(0, Math.min(at, a.length));
  a.splice(at, 0, clone(BLOCKS[type].item)); PG.sel = at; PV.focus = at; OPEN.clear(); touch('pages'); redraw();
  toast(L('Block added') + ': ' + L(BLOCKS[type].name));
}
/* ---------- element moves ---------- */
// Move n neighbouring elements starting at from {b, c, i} in front of to {b, c, i} (block, column, index; the index is counted before the move).
function moveEl(from, n, to) {
  const bl = C.pages[PG.page].blocks, src = bl[from.b] && bl[from.b].cols && bl[from.b].cols[from.c], dst = bl[to.b] && bl[to.b].cols && bl[to.b].cols[to.c];
  if (!src || !dst || !src[from.i] || !(n >= 1) || from.i + n > src.length || !(to.i >= 0)) return redraw(); // not a valid place: nothing changes
  if (src === dst && to.i >= from.i && to.i <= from.i + n) return redraw();
  const xs = src.splice(from.i, n), at = src === dst && to.i > from.i ? to.i - n : to.i;
  if (from.b !== to.b) xs.forEach(e => { delete e.mo; }); // the phone order belongs to the old block
  dst.splice(Math.min(at, dst.length), 0, ...xs);
  PG.sel = to.b; PV.focus = null; OPEN.clear(); touch('pages'); redraw();
}
// Elements of a block in the order phones show them, as "column.index".
function phoneList(b) {
  const all = b.cols.flatMap((col, c) => col.map((e, i) => ({ k: `${c}.${i}`, c, e })));
  if (all.some(x => x.e.mo != null)) { let last = 0; all.forEach(x => { x.o = last = x.e.mo ?? last; }); }
  else { const pic = b.cols.map(col => { const l = col.filter(e => !e.hidden); return l.length > 0 && l.every(e => e.kind === 'image'); }); all.forEach(x => { x.o = b.type === 'hero' && pic[x.c] ? 0 : 1; }); } // Top banner: the picture column comes first
  return all.sort((x, y) => x.o - y.o);
}
function movePhone(b, keys, before) {
  if (!b || !b.cols) return;
  const all = phoneList(b), mine = keys.map(k => all.find(x => x.k === k)), rest = all.filter(x => !mine.includes(x));
  const at = before == null ? rest.length : rest.findIndex(x => x.k === before); if (mine.some(x => !x) || at < 0) return;
  rest.splice(at, 0, ...mine); rest.forEach((x, n) => { x.e.mo = n; });
  PV.focus = null; touch('pages'); redraw();
}
function elemAction(act, f) {
  const b = C.pages[PG.page].blocks[f.b], col = b.cols[f.c], e = col[f.i];
  if (act === 'dup') col.splice(f.i + 1, 0, clone(e));
  if (act === 'hide') e.hidden = true;
  if (act === 'del') col.splice(f.i, 1);
  PG.sel = f.b; PV.focus = null; OPEN.clear(); touch('pages'); redraw();
  if (act === 'hide') toast(L('Hidden. To show it again, open it in the list of elements.'));
  if (act === 'del') toast(L('Deleted. ↶ brings it back.'));
}
// messages from the preview editor (editor-frame.js): 'before' = index of the block it was dropped above, null = at the end
window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || !PV.frame || e.source !== PV.frame.contentWindow) return;
  const m = e.data;
  if (m.type === 'fs-key') return stepHistory(m.redo);
  if (cur !== 'pages') return;
  const n = C.pages[PG.page].blocks.length, before = m.before == null ? n : +m.before;
  if (m.type === 'fs-move') moveBlock(+m.from, before > +m.from ? before - 1 : before);
  if (m.type === 'fs-add') addBlockAt(m.blockType, before);
  if (m.type === 'fs-emove' || m.type === 'fs-eact') { // the preview must be talking about the element we have
    const e = get(C, ['pages', PG.page, 'blocks', m.from.b, 'cols', m.from.c, m.from.i]); if (!e || e.kind !== m.from.kind) return pushPreview();
    if (m.type === 'fs-emove') moveEl(m.from, m.n, m.to); else elemAction(m.act, m.from);
  }
  if (m.type === 'fs-pmove') { PG.sel = m.b; movePhone(C.pages[PG.page].blocks[m.b], m.keys, m.before); }
  if (m.type === 'fs-select' && C.pages[PG.page].blocks[+m.block]) { PG.sel = +m.block; OPEN.clear(); redraw(); }
});

// While a block type is dragged from the palette, a transparent layer over the preview takes the drop
// (drag events do not reliably cross into an iframe). The preview draws the blue line.
function dropLayer(type) {
  $$('.pv-drop').forEach(x => x.parentNode.removeChild(x));
  const fw = PV.frame && PV.frame.contentWindow, box = $('.pv-box');
  if (fw && fw.FSED) fw.FSED.hideLine();
  if (!type || !box || !fw || !fw.FSED) return;
  const lay = document.createElement('div'); lay.className = 'pv-drop'; box.appendChild(lay);
  const yIn = e => { const r = PV.frame.getBoundingClientRect(); return (e.clientY - r.top) * fw.innerHeight / r.height; };
  lay.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; lay._before = fw.FSED.showLine(yIn(e)); });
  lay.addEventListener('dragleave', () => fw.FSED.hideLine());
  lay.addEventListener('drop', e => {
    e.preventDefault(); const before = fw.FSED.showLine(yIn(e)); fw.FSED.hideLine();
    const n = C.pages[PG.page].blocks.length; addBlockAt(type, before == null ? n : before);
  });
}

/* ---------- Products → "Everything on one page": what is sold now, in one place ----------
   Colors, fence styles × heights, gates × infills and the Our Work videos. One click shows or hides,
   "+" adds a size, an infill, a color, a style or a gate, ✏️ opens a short card. Prices are saved at once;
   a price for something new waits until "Save to the website" (the server learns new items only then). */
const QD = { open: null, extraH: [], pend: {} };
const PRICE = () => Object.fromEntries((D.prices || []).map(p => [p.sku, p]));
const slug = (t, taken) => { let b = String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'item', s = b, n = 2; while (taken.includes(s)) s = `${b}-${n++}`; return s; };
const allSkus = () => { const c = C.catalog; return [...c.styles.flatMap(s => s.variants.map(v => v.sku)), ...c.gates.kits.flatMap(k => (k.options || []).map(o => o.sku)), ...c.gates.frames.map(f => f.sku), ...c.components.map(x => x.sku)]; };
const newSku = base => { const t = allSkus(); let s = ('FS-' + base).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 36), r = s, n = 2; while (t.includes(r)) r = `${s}-${n++}`; return r; };
const ft = h => `${String(h).replace(/\.0+$/, '')}'`;
const heightsAll = () => [...new Set([...C.catalog.styles.flatMap(s => s.variants.map(v => +v.height)), ...QD.extraH])].filter(h => h > 0).sort((a, b) => a - b);
const priceOf = sku => { const p = PRICE()[sku]; return QD.pend[sku] != null ? QD.pend[sku] : p ? p.retail : null; };
const priceTag = sku => { const v = priceOf(sku); return v == null || v === '' ? `<small class="q-np">${L('no price')}</small>` : `<small>${usd(+v)}</small>`; };
const sw = (on, attrs, label) => `<button class="q-sw${on ? ' on' : ''}" type="button" ${attrs} role="switch" aria-checked="${on}" aria-label="${esc(label)}"><i></i><span>${L(on ? 'On the website' : 'Hidden')}</span></button>`;

function shopView() {
  const c = C.catalog, H = heightsAll(), inf = c.gates.infills || [], work = C.site.work || [];
  const colorChips = c.colors.map((x, i) => `<div class="q-color${x.hidden ? ' off' : ''}"><button type="button" class="q-dot" data-qcol="${i}" title="${L(x.hidden ? 'Hidden. Click to show' : 'Click to hide')}" style="background:${esc(x.hex || '#ccc')}${x.swatch ? `;background-image:url('${src(x.swatch)}')` : ''}"></button>
      <span>${esc(x.name)}</span><button type="button" class="q-ed" data-qedit="color:${i}" aria-label="${L('Edit')} ${esc(x.name)}">✏️</button></div>`).join('');
  const styleRows = c.styles.map((s, i) => `<tr class="${s.hidden ? 'off' : ''}">
      <th><button type="button" class="q-name" data-qedit="style:${i}">${s.photo ? `<img src="${src(s.photo)}" alt="" loading="lazy">` : '<span class="q-noimg"></span>'}<span><b>${esc(s.name)}</b><small>${esc((c.categories.find(x => x.id === s.category) || {}).name || '')}</small></span></button></th>
      <td>${sw(!s.hidden, `data-qstyle="${i}"`, s.name)}</td>
      ${H.map(h => { const j = s.variants.findIndex(v => +v.height === h), v = s.variants[j];
        return v ? `<td data-l="${ft(h)}"><button type="button" class="q-cell${v.hidden ? ' off' : ''}" data-qvar="${i}:${j}" title="${L(v.hidden ? 'Hidden. Click to show' : 'Click to hide')}"><b>${v.hidden ? '✕' : '✓'}</b>${priceTag(v.sku)}</button></td>`
          : `<td data-l="${ft(h)}"><button type="button" class="q-cell add" data-qaddvar="${i}:${h}" title="${L('Add this size')}">+</button></td>`; }).join('')}
      <td><button type="button" class="q-ed" data-qedit="style:${i}" aria-label="${L('Edit')} ${esc(s.name)}">✏️</button></td></tr>`).join('');
  const gateRows = c.gates.kits.map((k, i) => `<tr class="${k.hidden ? 'off' : ''}">
      <th><button type="button" class="q-name" data-qedit="gate:${i}">${k.photo ? `<img src="${src(k.photo)}" alt="" loading="lazy">` : '<span class="q-noimg"></span>'}<span><b>${esc(k.name)}</b><small>${esc(k.size || '')}</small></span></button></th>
      <td>${sw(!k.hidden, `data-qgate="${i}"`, k.name)}</td>
      ${inf.map(f => { const j = (k.options || []).findIndex(o => o.infill === f.id), o = k.options[j];
        return o ? `<td data-l="${esc(f.name)}"><button type="button" class="q-cell${o.hidden ? ' off' : ''}" data-qopt="${i}:${j}" title="${L(o.hidden ? 'Hidden. Click to show' : 'Click to hide')}"><b>${o.hidden ? '✕' : '✓'}</b>${priceTag(o.sku)}</button></td>`
          : `<td data-l="${esc(f.name)}"><button type="button" class="q-cell add" data-qaddopt="${i}:${esc(f.id)}" title="${L('Add this infill')}">+</button></td>`; }).join('')}
      <td><button type="button" class="q-ed" data-qedit="gate:${i}" aria-label="${L('Edit')} ${esc(k.name)}">✏️</button></td></tr>`).join('');
  const vids = work.map((w, i) => `<button type="button" class="q-vid${w.hidden ? ' off' : ''}" data-qvid="${i}" title="${L(w.hidden ? 'Hidden. Click to show' : 'Click to hide')}">${w.poster ? `<img src="${src(w.poster)}" alt="" loading="lazy">` : '<span class="q-noimg"></span>'}<b>${w.hidden ? '✕' : '✓'}</b><span>${esc(w.title || '')}</span></button>`).join('');
  return `<div class="q-wrap">
    <div class="q-help">${L('Click ✓ to hide what you do not have now, click ✕ to show it again. "+" adds a new size, infill, color or product. ✏️ opens the name, photo and prices.')}</div>
    <section class="q-card"><div class="q-h"><h3>${L('Board colors')}</h3><button type="button" class="btn sm ghost" data-qnew="color">+ ${L('New color')}</button></div><div class="q-colors">${colorChips}</div></section>
    <section class="q-card"><div class="q-h"><h3>${L('Fences')}</h3><span class="q-act"><button type="button" class="btn sm ghost" data-qnew="height">+ ${L('New height')}</button><button type="button" class="btn sm" data-qnew="style">+ ${L('New fence')}</button></span></div>
      <div class="q-tw"><table class="q-t"><thead><tr><th>${L('Fence')}</th><th></th>${H.map(h => `<th>${ft(h)} ${L('tall')}</th>`).join('')}<th></th></tr></thead><tbody>${styleRows}</tbody></table></div></section>
    <section class="q-card"><div class="q-h"><h3>${L('Gates')}</h3><span class="q-act"><button type="button" class="btn sm ghost" data-qnew="infill">+ ${L('New infill')}</button><button type="button" class="btn sm" data-qnew="gate">+ ${L('New gate')}</button></span></div>
      <div class="q-tw"><table class="q-t"><thead><tr><th>${L('Gate')}</th><th></th>${inf.map(f => `<th>${esc(f.name)}</th>`).join('')}<th></th></tr></thead><tbody>${gateRows}</tbody></table></div></section>
    <section class="q-card"><div class="q-h"><h3>${L('Our Work videos')}</h3><span class="q-act"><button type="button" class="btn sm ghost" data-go2="work">${L('Captions and order')} →</button><button type="button" class="btn sm" data-qnew="video">+ ${L('Add video')}</button></span></div><div class="q-vids">${vids || `<p class="mute small">${L('No videos yet.')}</p>`}</div></section>
    <div class="q-bar" id="qBar"></div></div>`;
}
function shopBar() {
  const b = $('#qBar'); if (!b) return;
  const n = draftKeys().length, pend = Object.keys(QD.pend).length;
  b.innerHTML = SV.pub ? `<span>${L('Saving to the website…')}</span>` : n || pend
    ? `<span>● ${L('There are changes that are not on the website yet')}</span><button type="button" class="btn" id="qSave">${L('Save to the website')}</button>`
    : `<span class="ok">✓ ${L('Everything is on the website')}</span>`;
  b.className = 'q-bar' + (n || pend ? ' due' : '');
  const s = $('#qSave'); if (s) s.onclick = async () => { await publish(); await flushPrices(); };
}
// New items get their price after they are published (before that the server does not know them)
async function flushPrices() {
  const list = Object.entries(QD.pend); if (!list.length || draftKeys().length) return shopBar();
  try { const p = await api('/api/admin/prices'); D.prices = p.prices; } catch (x) { return toast(L(x.message)); }
  for (const [sku, v] of list) if (PRICE()[sku]) { await savePrice(sku, v, true); delete QD.pend[sku]; }
  if (cur === 'products') redraw(); shopBar();
}
async function savePrice(sku, val, quiet) {
  const v = val === '' || val == null ? null : Math.round(+val * 100) / 100, row = PRICE()[sku];
  if (v != null && !(v >= 0 && v < 100000)) return toast(L('Invalid price.'));
  if (!row) { QD.pend[sku] = v; shopBar(); if (!quiet) toast(L('The price will be saved with "Save to the website".')); return; }
  try { const r = await api('/api/admin/prices', { method: 'PUT', body: { sku, retail: v, contractor: row.contractor } }); Object.assign(row, r.price || { retail: v }); if (!quiet) toast(L('Price saved. It is on the website now.')); }
  catch (x) { toast(L(x.message)); }
}
const changed = () => { touch('catalog'); redraw(); };
function bindShop() {
  const c = C.catalog, flip = x => { if (x.hidden) delete x.hidden; else x.hidden = true; return !x.hidden; };
  const said = on => toast(L(on ? 'Shown. Press "Save to the website" at the bottom.' : 'Hidden. Press "Save to the website" at the bottom.'));
  $$('[data-qstyle]').forEach(b => b.onclick = () => { said(flip(c.styles[+b.dataset.qstyle])); changed(); });
  $$('[data-qgate]').forEach(b => b.onclick = () => { said(flip(c.gates.kits[+b.dataset.qgate])); changed(); });
  $$('[data-qvar]').forEach(b => b.onclick = () => { const [i, j] = b.dataset.qvar.split(':').map(Number); said(flip(c.styles[i].variants[j])); changed(); });
  $$('[data-qopt]').forEach(b => b.onclick = () => { const [i, j] = b.dataset.qopt.split(':').map(Number); said(flip(c.gates.kits[i].options[j])); changed(); });
  $$('[data-qcol]').forEach(b => b.onclick = () => { const x = c.colors[+b.dataset.qcol]; if (!x.hidden && c.colors.filter(y => !y.hidden).length < 2) return toast(L('At least one color must stay on the website.')); said(flip(x)); changed(); });
  $$('[data-qvid]').forEach(b => b.onclick = () => { said(flip(C.site.work[+b.dataset.qvid])); touch('site'); redraw(); });
  $$('[data-qaddvar]').forEach(b => b.onclick = () => { const [i, h] = b.dataset.qaddvar.split(':').map(Number); addSize(i, h); changed(); openCard('style', i); });
  $$('[data-qaddopt]').forEach(b => b.onclick = () => { const [i, f] = b.dataset.qaddopt.split(':'); addInfill(+i, f); changed(); openCard('gate', +i); });
  $$('[data-qedit]').forEach(b => b.onclick = () => { const [t, i] = b.dataset.qedit.split(':'); openCard(t, +i); });
  $$('[data-go2]').forEach(b => b.onclick = () => go(b.dataset.go2));
  $$('[data-qnew]').forEach(b => b.onclick = () => newThing(b.dataset.qnew));
  shopBar();
}
function addSize(i, h) {
  const s = C.catalog.styles[i];
  s.variants.push({ sku: newSku(`${s.code || s.id.slice(0, 6)}-${String(h).replace('.', 'P')}`), height: h, width: 6, boards: 0, photo: '', components: [] });
  s.variants.sort((a, b) => a.height - b.height);
}
function addInfill(i, f) {
  const k = C.catalog.gates.kits[i], inf = (C.catalog.gates.infills || []).find(x => x.id === f) || { id: f, name: f };
  (k.options || (k.options = [])).push({ infill: f, sku: newSku(`${k.id.replace(/^gate-/, 'G')}-${f.slice(0, 6)}`), label: inf.name });
}
function newThing(t) {
  const c = C.catalog;
  if (t === 'height') { const h = parseFloat(String(prompt(L('New height in feet (for example 8):')) || '').replace(',', '.')); if (!(h > 0 && h < 30)) return; if (!heightsAll().includes(h)) QD.extraH.push(h); redraw(); return toast(L('A new column is added. Click "+" for the fences that have this height.')); }
  if (t === 'infill') { const n = (prompt(L('Name of the new gate infill:')) || '').trim(); if (!n) return; const inf = c.gates.infills || (c.gates.infills = []); inf.push({ id: slug(n, inf.map(x => x.id)), name: n, note: '' }); changed(); return toast(L('A new column is added. Click "+" for the gates that have it.')); }
  if (t === 'color') { c.colors.push({ id: slug('new-color', c.colors.map(x => x.id)), name: L('New color'), hex: '#8a6a4a', swatch: '' }); changed(); return openCard('color', c.colors.length - 1); }
  if (t === 'style') {
    const n = (prompt(L('Name of the new fence:')) || '').trim(); if (!n) return;
    const id = slug(n, c.styles.map(s => s.id)), code = (n.match(/\b[A-Za-z0-9]/g) || ['N']).join('').toUpperCase().slice(0, 4) + (c.styles.length + 1);
    const s = { id, name: n, code, category: c.categories[0].id, description: '', photo: '', photoColor: '', hidden: true, variants: [] }; c.styles.push(s);
    const i = c.styles.length - 1; for (const h of [4, 5, 6].filter(h => heightsAll().includes(h))) addSize(i, h);
    changed(); openCard('style', i); return toast(L('The new fence is hidden for now. Add a photo and prices, then switch it on.'));
  }
  if (t === 'gate') {
    const n = (prompt(L('Name of the new gate (for example 5\' Single Gate):')) || '').trim(); if (!n) return;
    c.gates.kits.push({ id: slug('gate-' + n, c.gates.kits.map(k => k.id)), name: n, size: '', use: '', photo: '', hidden: true, options: [] });
    const i = c.gates.kits.length - 1; addInfill(i, (c.gates.infills || [{ id: 'composite' }])[0].id);
    changed(); openCard('gate', i); return toast(L('The new gate is hidden for now. Add a photo and prices, then switch it on.'));
  }
  if (t === 'video') openPicker('video', url => { (C.site.work || (C.site.work = [])).push({ title: '', video: url, poster: '' }); touch('site'); redraw(); toast(L('Video added. Add a caption and a cover in "Captions and order".')); });
}

/* the short card (✏️): name, photo, prices, on/off, delete */
function qdlg() { let d = $('#qd'); if (!d) { d = document.createElement('dialog'); d.id = 'qd'; d.className = 'q-dlg'; document.body.append(d); d.onclose = () => { QD.open = null; d.innerHTML = ''; }; } return d; }
function openCard(t, i) { QD.open = { t, i }; const d = qdlg(); drawCard(); if (!d.open) d.showModal(); }
const inp = (k, v, label, type = 'text', extra = '') => `<label class="q-f"><span>${L(label)}</span>${type === 'area' ? `<textarea data-qf="${k}" rows="3">${esc(v || '')}</textarea>` : `<input type="${type}" data-qf="${k}" value="${esc(v ?? '')}"${extra}>`}</label>`;
const photoF = (k, v, label) => `<div class="q-f"><span>${L(label)}</span><div class="q-ph">${v ? `<img src="${src(v)}" alt="">` : '<span class="q-noimg"></span>'}<button type="button" class="btn sm ghost" data-qpick="${k}">${L(v ? 'Change photo' : 'Choose photo')}</button></div></div>`;
const money$ = (sku, n) => `<label class="q-price"><span>$</span><input type="number" min="0" step="0.01" inputmode="decimal" data-qprice="${esc(sku)}" value="${priceOf(sku) ?? ''}" placeholder="${L('price')}" aria-label="${L('Price')} ${esc(n)}"></label>`;
function drawCard() {
  const d = qdlg(), o = QD.open; if (!o) return; const c = C.catalog;
  let head = '', body = '', x;
  if (o.t === 'style') {
    x = c.styles[o.i];
    head = x.name;
    body = `${photoF('photo', x.photo, 'Photo')}${inp('name', x.name, 'Name')}
      <label class="q-f"><span>${L('Category')}</span><select data-qf="category">${c.categories.map(k => `<option value="${esc(k.id)}"${k.id === x.category ? ' selected' : ''}>${esc(k.name)}</option>`).join('')}</select></label>
      ${inp('description', x.description, 'Description', 'area')}
      <div class="q-f"><span>${L('Sizes and prices')}</span><div class="q-rows">${x.variants.map((v, j) => `<div class="q-row${v.hidden ? ' off' : ''}"><b>${ft(v.height)} ${L('tall')}</b>${money$(v.sku, v.height)}
        ${sw(!v.hidden, `data-qcv="${j}"`, ft(v.height))}<button type="button" class="q-x" data-qdel="variant:${j}" aria-label="${L('Delete')}">×</button></div>`).join('') || `<p class="mute small">${L('No sizes yet.')}</p>`}
        <div class="q-add">${heightsAll().filter(h => !x.variants.some(v => +v.height === h)).map(h => `<button type="button" class="btn sm ghost" data-qcadd="${h}">+ ${ft(h)}</button>`).join('')}</div></div></div>`;
  } else if (o.t === 'gate') {
    x = c.gates.kits[o.i]; const inf = c.gates.infills || [];
    head = x.name;
    body = `${photoF('photo', x.photo, 'Photo')}${inp('name', x.name, 'Name')}${inp('size', x.size, 'Size (for example 48" W × 72" H)')}${inp('use', x.use, 'Short description')}
      <div class="q-f"><span>${L('Infills and prices')}</span><div class="q-rows">${(x.options || []).map((p, j) => `<div class="q-row${p.hidden ? ' off' : ''}"><b>${esc((inf.find(f => f.id === p.infill) || {}).name || p.label)}</b>${money$(p.sku, p.label)}
        ${sw(!p.hidden, `data-qco="${j}"`, p.label)}<button type="button" class="q-x" data-qdel="option:${j}" aria-label="${L('Delete')}">×</button></div>`).join('')}
        <div class="q-add">${inf.filter(f => !(x.options || []).some(p => p.infill === f.id)).map(f => `<button type="button" class="btn sm ghost" data-qcaddo="${esc(f.id)}">+ ${esc(f.name)}</button>`).join('')}</div></div></div>`;
  } else {
    x = c.colors[o.i];
    head = x.name;
    body = `${inp('name', x.name, 'Name (as customers see it)')}<label class="q-f"><span>${L('Color')}</span><input type="color" data-qf="hex" value="${esc(x.hex || '#888888')}"></label>${photoF('swatch', x.swatch, 'Sample photo of the board')}`;
  }
  const hid = x.hidden;
  d.innerHTML = `<div class="q-dh"><h3>${esc(head || '—')}</h3><button type="button" class="ib" data-qclose aria-label="${L('Close')}">✕</button></div>
    <div class="q-db">${sw(!hid, 'data-qonoff', head)}${body}</div>
    <div class="q-df"><button type="button" class="btn sm ghost q-del" data-qdel="self">${L('Delete')}</button><span class="small mute">${L('Changes go to the website with "Save to the website".')}</span><button type="button" class="btn" data-qclose>${L('Done')}</button></div>`;
  const re = () => { touch('catalog'); redraw(); drawCard(); };
  $$('#qd [data-qclose]').forEach(b => b.onclick = () => d.close());
  $$('#qd [data-qf]').forEach(e => e.oninput = () => { x[e.dataset.qf] = e.value; touch('catalog'); if (e.dataset.qf === 'name') $('#qd h3').textContent = e.value; clearTimeout(QD.t); QD.t = setTimeout(redraw, 400); });
  $$('#qd [data-qpick]').forEach(b => b.onclick = () => openPicker('image', url => { x[b.dataset.qpick] = url; re(); }));
  $('#qd [data-qonoff]').onclick = () => { if (x.hidden) delete x.hidden; else x.hidden = true; re(); };
  $$('#qd [data-qcv]').forEach(b => b.onclick = () => { const v = x.variants[+b.dataset.qcv]; if (v.hidden) delete v.hidden; else v.hidden = true; re(); });
  $$('#qd [data-qco]').forEach(b => b.onclick = () => { const v = x.options[+b.dataset.qco]; if (v.hidden) delete v.hidden; else v.hidden = true; re(); });
  $$('#qd [data-qcadd]').forEach(b => b.onclick = () => { addSize(o.i, +b.dataset.qcadd); re(); });
  $$('#qd [data-qcaddo]').forEach(b => b.onclick = () => { addInfill(o.i, b.dataset.qcaddo); re(); });
  $$('#qd [data-qprice]').forEach(e => e.onchange = () => savePrice(e.dataset.qprice, e.value).then(() => cur === 'products' && redraw()));
  $$('#qd [data-qdel]').forEach(b => b.onclick = () => {
    const [w, j] = b.dataset.qdel.split(':');
    if (w === 'variant') { if (!confirm(L('Delete this size? To keep it for later, switch it off instead.'))) return; x.variants.splice(+j, 1); return re(); }
    if (w === 'option') { if (!confirm(L('Delete this infill from the gate? To keep it for later, switch it off instead.'))) return; x.options.splice(+j, 1); return re(); }
    const list = o.t === 'style' ? c.styles : o.t === 'gate' ? c.gates.kits : c.colors;
    if (o.t === 'color' && list.length < 2) return toast(L('At least one color must stay on the website.'));
    if (!confirm(L('Delete it completely? To keep it for later, switch it off instead.'))) return;
    list.splice(o.i, 1); d.close(); touch('catalog'); redraw();
  });
}

/* Visual editor inside the admin live preview (loaded only there, never on the public site).
   Hover a block → outline, drag handle and name. Drag the handle (SortableJS) to move the block;
   a blue line shows where it lands. Block types dragged from the admin's "Add a block" palette drop here too.
   The frame never changes content itself: it tells the admin (postMessage) and the admin re-renders. */
(function () {
  const FSED = window.FSED = { edit: null, sortable: null };
  const send = m => window.parent.postMessage(m, location.origin);
  const page = () => document.getElementById('page');
  const st = document.createElement('style');
  st.textContent = `
  .fs-ed [data-b]{position:relative}
  .fs-ed [data-b]:hover{outline:2px solid #2563eb;outline-offset:-2px;box-shadow:none!important}
  .fs-ed [data-b].fs-sel{outline:2px solid #2563eb;outline-offset:-2px}
  .fs-bt{zoom:var(--fs-z,1);position:sticky;top:calc(var(--fs-top,0px) / var(--fs-z,1) + 8px);margin:0 0 -28px 8px;height:28px;width:max-content;z-index:30;display:none;align-items:center;gap:6px;background:#2563eb;color:#fff;border-radius:8px;
    padding:4px 10px 4px 6px;font:600 12.5px/1.2 Onest,system-ui,sans-serif;box-shadow:0 4px 14px rgba(37,99,235,.35);cursor:grab;user-select:none}
  .fs-bt b{font-size:15px;line-height:1}
  .fs-ed [data-b]:hover>.fs-bt,.fs-ed [data-b].fs-sel>.fs-bt{display:inline-flex}
  .fs-ghost{height:6px!important;min-height:0!important;overflow:hidden!important;background:#2563eb!important;border-radius:3px;margin:6px 0;outline:0!important}
  .fs-ghost>*{display:none!important}
  .fs-chosen{opacity:.5}
  .fs-ed [data-e]{cursor:grab;-webkit-user-drag:none}
  .fs-ed [data-e].fs-cur{outline:2px solid #2563eb!important;outline-offset:2px}
  #fs-eb{zoom:var(--fs-z,1);position:fixed;z-index:70;display:none;align-items:stretch;background:#0f172a;color:#fff;border-radius:8px;overflow:hidden;font:600 12px/1 Onest,system-ui,sans-serif;box-shadow:0 4px 14px rgba(15,23,42,.35);user-select:none;-webkit-user-select:none}
  #fs-eb>*{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:5px;min-height:28px;padding:0 9px;cursor:pointer;white-space:nowrap}
  #fs-eb>[hidden]{display:none}
  #fs-eb .g{cursor:grab;touch-action:none;background:#2563eb}
  #fs-eb button:hover{background:#334155}#fs-eb button:focus-visible{outline:2px solid #fff;outline-offset:-3px}
  .fs-drag,.fs-drag *{cursor:grabbing!important;user-select:none!important;-webkit-user-select:none!important}
  .fs-src{opacity:.35!important}
  .fs-drag .fs-hov{outline:0!important}
  .fs-drag:not(.fs-phone) .one{grid-template-columns:repeat(2,minmax(0,1fr))!important}
  .fs-drag:not(.fs-phone) .col:empty{display:block;min-height:120px;outline:2px dashed #93b4f5;border-radius:12px;background:rgba(37,99,235,.06)}
  #fs-tip{zoom:var(--fs-z,1);position:fixed;z-index:80;display:none;pointer-events:none;background:#2563eb;color:#fff;font:600 12px Onest,system-ui,sans-serif;padding:6px 10px;border-radius:8px;box-shadow:0 6px 18px rgba(37,99,235,.35)}
  #fs-tip.no{background:#64748b}
  #fs-at{position:fixed;z-index:75;display:none;pointer-events:none;background:#2563eb;border-radius:4px;box-shadow:0 0 0 2px rgba(37,99,235,.2)}
  #fs-line{position:fixed;left:8px;right:8px;height:6px;border-radius:3px;background:#2563eb;z-index:60;pointer-events:none;display:none;box-shadow:0 0 0 3px rgba(37,99,235,.2)}
  #fs-line span{position:absolute;left:50%;top:-30px;transform:translateX(-50%);background:#2563eb;color:#fff;font:600 12px Onest,system-ui,sans-serif;padding:4px 10px;border-radius:7px;white-space:nowrap}`;
  document.head.appendChild(st);
  const line = document.createElement('div'); line.id = 'fs-line'; line.innerHTML = '<span></span>'; document.body.appendChild(line);

  // Add the handle bar (⠿ + block name) to every block; called after each render.
  FSED.refresh = edit => {
    FSED.edit = edit || null;
    document.documentElement.classList.toggle('fs-ed', !!edit);
    document.documentElement.classList.toggle('fs-phone', !!(edit && edit.phone));
    endDrag(); hideBar(); zoom();
    const hdr = document.getElementById('hdr'); // keep the handle below the site's sticky header
    document.documentElement.style.setProperty('--fs-top', (hdr && getComputedStyle(hdr).position === 'sticky' ? hdr.offsetHeight : 0) + 'px');
    const main = page(); if (!main) return;
    if (!edit) { if (FSED.sortable) { FSED.sortable.destroy(); FSED.sortable = null; } return; }
    const blocks = (CONTENT.pages[document.body.dataset.page] || {}).blocks || [];
    main.querySelectorAll(':scope > [data-b]').forEach(el => {
      const b = blocks[+el.dataset.b] || {};
      const bar = document.createElement('div'); bar.className = 'fs-bt'; bar.title = edit.labels.drag;
      bar.innerHTML = `<b aria-hidden="true">⠿</b>${esc(edit.names[b.type] || b.type || '')}`;
      el.prepend(bar);
      el.classList.toggle('fs-sel', +el.dataset.b === edit.sel);
    });
    if (!FSED.sortable) FSED.sortable = Sortable.create(main, {
      draggable: '[data-b]', handle: '.fs-bt', animation: 150, ghostClass: 'fs-ghost', chosenClass: 'fs-chosen',
      scroll: true, scrollSensitivity: 90, scrollSpeed: 14, // auto-scroll near the edges of the preview
      setData: (dt, el) => { const bar = el.querySelector('.fs-bt'); if (bar) dt.setDragImage(bar, 12, 12); },
      onEnd: ev => {
        if (ev.oldIndex === ev.newIndex) return;
        const next = ev.item.nextElementSibling;
        send({ type: 'fs-move', from: +ev.item.dataset.b, before: next && next.dataset.b != null ? +next.dataset.b : null });
      },
    });
  };

  // New block from the admin palette: native drag across the frame boundary.
  const isPal = e => e.dataTransfer && [...e.dataTransfer.types].includes('application/x-fs-block');
  function gap(y) { // which block the drop goes above (null = after the last one) and where to draw the line
    const els = [...page().querySelectorAll(':scope > [data-b]')];
    for (const el of els) { const r = el.getBoundingClientRect(); if (y < r.top + r.height / 2) return { before: +el.dataset.b, top: r.top }; }
    const last = els[els.length - 1]; return { before: null, top: last ? last.getBoundingClientRect().bottom : 80 };
  }
  // Show the blue line for a pointer at y (frame pixels); returns the block index it would land above.
  FSED.showLine = y => {
    const g = gap(y); line.style.top = Math.max(4, g.top - 3) + 'px'; line.style.display = 'block';
    line.firstChild.textContent = FSED.edit ? FSED.edit.labels.drop : '';
    if (y < 70) scrollBy({ top: -22, behavior: 'instant' }); else if (y > innerHeight - 70) scrollBy({ top: 22, behavior: 'instant' });
    return g.before;
  };
  const hide = FSED.hideLine = () => { line.style.display = 'none'; };
  document.addEventListener('dragover', e => {
    if (!FSED.edit || !isPal(e)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move'; FSED.showLine(e.clientY);
  });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) hide(); });
  document.addEventListener('dragend', hide);
  document.addEventListener('drop', e => {
    if (!FSED.edit || !isPal(e)) return;
    e.preventDefault(); hide();
    send({ type: 'fs-add', blockType: e.dataTransfer.getData('application/x-fs-block'), before: gap(e.clientY).before });
  });

  /* ---------- elements: drag inside a block, between columns and between blocks ----------
     Elements are laid out in groups (buttons in a row, cards in a grid), so the place is worked out from the content model:
     data-e="column.index" of the nearest element. The page itself stays still while dragging; a blue line shows the place. */
  const root = document.documentElement, mk = (id, html = '') => { const d = document.createElement('div'); d.id = id; d.innerHTML = html; document.body.appendChild(d); return d; };
  const bar = mk('fs-eb', '<span class="g" data-k="one"></span><span class="g" data-k="all"></span><button type="button" data-k="dup">⧉</button><button type="button" data-k="hide">◉</button><button type="button" data-k="del">✕</button>');
  const tip = mk('fs-tip'), at = mk('fs-at');
  const [gOne, gAll] = bar.children;
  // The desktop preview is shrunk to fit the admin: keep the tools readable.
  const zoom = () => { let z = 1; try { z = innerWidth / window.frameElement.getBoundingClientRect().width; } catch { /* not in the admin */ } root.style.setProperty('--fs-z', z > 1 && z < 6 ? z.toFixed(3) : 1); };
  const Z = () => parseFloat(root.style.getPropertyValue('--fs-z')) || 1;
  addEventListener('resize', zoom);
  const info = el => { // the element in the content model
    const b = +el.closest('[data-b]').dataset.b, [c, i] = el.dataset.e.split('.').map(Number), m = CONTENT.pages[document.body.dataset.page].blocks[b].cols[c][i];
    return { b, c, i, kind: m.kind };
  };
  const inGroup = el => { const g = el.parentElement; return g.dataset.g ? [...g.querySelectorAll(':scope>[data-e]')] : [el]; };
  const name = el => FSED.edit.kinds[info(el).kind] || '';
  let curEl = null, drag = null, wasDrag = false;
  function hideBar() { if (curEl) curEl.classList.remove('fs-cur'); curEl = null; bar.style.display = 'none'; }
  function showBar(el) {
    if (curEl !== el) { hideBar(); curEl = el; el.classList.add('fs-cur'); }
    const L = FSED.edit.labels, n = inGroup(el).length, z = Z();
    gOne.textContent = '⠿ ' + name(el); gOne.title = L.drag; gAll.textContent = `⠿ ${L.group} (${n})`; gAll.title = L.groupT; gAll.hidden = n < 2;
    for (const b of bar.querySelectorAll('button')) { b.title = L[b.dataset.k]; b.setAttribute('aria-label', L[b.dataset.k]); }
    bar.style.display = 'flex'; bar.style.left = bar.style.top = '0px';
    const r = el.getBoundingClientRect(), q = bar.getBoundingClientRect(), hdr = parseFloat(root.style.getPropertyValue('--fs-top')) || 0;
    const x = Math.max(4, Math.min(innerWidth - q.width - 4, r.right - q.width)); let y = r.top - q.height; if (y < hdr + 2) y = Math.max(hdr + 2, Math.min(r.top, innerHeight - q.height));
    bar.style.left = x / z + 'px'; bar.style.top = y / z + 'px';
  }
  document.addEventListener('mouseover', e => {
    if (!FSED.edit || drag || bar.contains(e.target)) return;
    const el = e.target.closest('[data-e]'); if (el) showBar(el); else hideBar();
  });
  document.addEventListener('mouseleave', () => { if (!drag) hideBar(); });
  addEventListener('scroll', () => { if (!drag) hideBar(); }, { passive: true });
  document.addEventListener('dragstart', e => { if (FSED.edit && e.target.nodeType === 1 && e.target.closest('[data-e]')) e.preventDefault(); });

  // Runs before the click-to-edit listener: toolbar buttons, and the click that ends a drag, are not edits.
  addEventListener('click', e => {
    if (wasDrag || bar.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
    if (wasDrag) { wasDrag = false; return; }
    const k = bar.contains(e.target) && e.target.closest('button'); if (!k || !curEl) return;
    const from = info(curEl); hideBar(); send({ type: 'fs-eact', act: k.dataset.k, from });
  }, true);

  document.addEventListener('pointerdown', e => {
    wasDrag = false; if (!FSED.edit || e.button || drag || !e.isPrimary) return;
    const grip = bar.contains(e.target) ? e.target.closest('.g') : null;
    const el = grip ? curEl : e.pointerType === 'mouse' && !bar.contains(e.target) ? e.target.closest('[data-e]') : null;
    if (!el) return;
    if (grip) e.preventDefault();
    drag = { el, els: grip && grip.dataset.k === 'all' ? inGroup(el) : [el], x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, to: null };
  });
  document.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.pointerType === 'mouse' && !e.buttons) return endDrag(); // the button was released outside the window
    drag.x = e.clientX; drag.y = e.clientY;
    if (!drag.on) {
      if (Math.hypot(drag.x - drag.x0, drag.y - drag.y0) < 6 * Z()) return;
      const el = drag.el, text = drag.els.length > 1 ? `${FSED.edit.labels.group} (${drag.els.length})` : name(el);
      hideBar(); drag.on = true; drag.text = text; root.classList.add('fs-drag'); drag.els.forEach(x => x.classList.add('fs-src'));
      try { root.setPointerCapture(drag.id); } catch { /* pointer already gone */ }
      const sel = getSelection(); if (sel) sel.removeAllRanges();
      drag.raf = requestAnimationFrame(tick);
    }
    place();
  });
  function tick() { // scroll while the pointer is near the top or bottom edge
    if (!drag || !drag.on) return;
    const edge = 60 * Z(), hdr = parseFloat(root.style.getPropertyValue('--fs-top')) || 0, y = drag.y;
    const d = y < hdr + edge ? -1 : y > innerHeight - edge ? 1 : 0;
    if (d) { scrollBy({ top: d * 12 * Z(), behavior: 'instant' }); place(); }
    drag.raf = requestAnimationFrame(tick);
  }
  function place() {
    const inside = drag.x >= 0 && drag.y >= 0 && drag.x <= innerWidth && drag.y <= innerHeight, z = Z();
    const t = drag.to = inside ? (FSED.edit.phone ? phoneSpot : spot)(drag.x, drag.y) : null;
    tip.className = t ? '' : 'no'; tip.textContent = t ? drag.text : `${drag.text} · ${FSED.edit.labels[FSED.edit.phone ? 'noPhone' : 'no']}`;
    tip.style.display = 'block'; tip.style.left = (drag.x + 14 * z) / z + 'px'; tip.style.top = (drag.y + 14 * z) / z + 'px';
    if (!t) { at.style.display = 'none'; return; }
    const w = 4 * z; at.style.display = 'block';
    Object.assign(at.style, t.v ? { left: t.x - w / 2 + 'px', top: t.y + 'px', width: w + 'px', height: t.len + 'px' } : { left: t.x + 'px', top: t.y - w / 2 + 'px', width: t.len + 'px', height: w + 'px' });
  }
  const R = el => el.getBoundingClientRect();
  const far = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
  const nearest = (list, x, y) => list.reduce((a, u) => { const d = far(R(u.el), x, y); return !a || d < a.d ? { ...u, d } : a; }, null);
  const blockAt = y => [...page().querySelectorAll(':scope>[data-b]')].find(el => { const r = R(el); return y >= r.top && y < r.bottom; });
  const edge = (r, after, v) => v ? { v, x: after ? r.right + 5 : r.left - 5, y: r.top, len: r.height } : { v, x: r.left, y: after ? r.bottom + 5 : r.top - 5, len: r.width };
  const GK = { button: 'cta', call: 'cta', email: 'cta', choice: 'paths', card: 'cards' };
  const acrossRow = g => { const s = getComputedStyle(g); return s.display === 'flex' || s.gridTemplateColumns.split(' ').length > 1; };
  function spot(x, y) { // computer view: { to: block, column, index } + the line
    const bl = blockAt(y), cols = bl ? [...bl.querySelectorAll('.col')] : []; if (!cols.length) return null;
    const b = +bl.dataset.b, col = nearest(cols.map(el => ({ el })), x, y).el, c = +col.dataset.c, kind = GK[info(drag.el).kind];
    const units = [];
    for (const el of col.querySelectorAll('[data-e]')) {
      const i = +el.dataset.e.split('.')[1], g = el.parentElement.dataset.g && el.parentElement;
      if (g && g.dataset.g !== kind) { const u = units.find(u => u.el === g); if (u) { u.a = Math.min(u.a, i); u.z = Math.max(u.z, i); } else units.push({ el: g, a: i, z: i }); }
      else units.push({ el, a: i, z: i, v: !!g && acrossRow(g) });
    }
    if (!units.length) { const r = R(col); return { to: { b, c, i: 0 }, v: false, x: r.left, y: r.top + r.height / 2, len: r.width }; }
    const u = nearest(units, x, y), r = R(u.el), after = u.v ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
    return { to: { b, c, i: after ? u.z + 1 : u.a }, ...edge(r, after, !!u.v) };
  }
  const keys = els => els.map(el => [R(el), el.dataset.e]).sort((a, b) => Math.abs(a[0].top - b[0].top) > 4 ? a[0].top - b[0].top : a[0].left - b[0].left).map(x => x[1]);
  function phoneSpot(x, y) { // phone view: a new place in the block's own phone order
    const bl = drag.el.closest('[data-b]'), r0 = R(bl); if (y < r0.top || y >= r0.bottom) return null;
    const top = el => { while (!el.parentElement.classList.contains('col')) el = el.parentElement; return el; };
    const units = [...new Set([...bl.querySelectorAll('[data-e]')].map(top))].map(el => ({ el, keys: keys(el.dataset.e ? [el] : [...el.querySelectorAll('[data-e]')]) })).sort((a, b) => R(a.el).top - R(b.el).top);
    const me = units.findIndex(u => u.el === top(drag.el)), own = units[me], next = n => units[n + 1] ? units[n + 1].keys[0] : null;
    if (own.el.dataset.g && !own.el.classList.contains('how') && drag.els.length === 1 && own.keys.length > 1 && far(R(own.el), x, y) === 0) { // inside its own group
      const u = nearest(own.keys.map(k => ({ el: own.el.querySelector(`[data-e="${k}"]`), k })), x, y), r = R(u.el); if (u.el === drag.el) return null;
      const v = own.keys.some(k => k !== u.k && Math.abs(R(own.el.querySelector(`[data-e="${k}"]`)).top - r.top) < 4), after = v ? x > r.left + r.width / 2 : y > r.top + r.height / 2;
      return { keys: [drag.el.dataset.e], before: after ? own.keys[own.keys.indexOf(u.k) + 1] || next(me) : u.k, ...edge(r, after, v) };
    }
    const u = nearest(units, x, y), n = units.findIndex(w => w.el === u.el), r = R(u.el), after = y > r.top + r.height / 2; if (n === me || n === me + (after ? -1 : 1)) return null;
    return { keys: own.keys, before: after ? next(n) : u.keys[0], ...edge(r, after, false) };
  }
  function endDrag() {
    if (!drag) return; const d = drag; drag = null; if (!d.on) return;
    cancelAnimationFrame(d.raf); root.classList.remove('fs-drag'); d.els.forEach(x => x.classList.remove('fs-src')); tip.style.display = at.style.display = 'none';
    try { root.releasePointerCapture(d.id); } catch { /* already released */ }
  }
  document.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; endDrag(); if (!d.on) return;
    wasDrag = true; setTimeout(() => { wasDrag = false; }, 50);
    if (!d.to) return; // dropped outside: nothing changes
    const from = info(d.els[0]);
    if (d.to.keys) return send({ type: 'fs-pmove', b: from.b, keys: d.to.keys, before: d.to.before });
    send({ type: 'fs-emove', from, n: info(d.els[d.els.length - 1]).i - from.i + 1, to: d.to.to });
  });
  document.addEventListener('pointercancel', () => endDrag());
  document.addEventListener('keydown', e => { if (e.key === 'Escape') endDrag(); });

  // Undo / redo also work while the preview has focus.
  document.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return;
    e.preventDefault(); send({ type: 'fs-key', redo: k === 'y' || e.shiftKey });
  });
})();

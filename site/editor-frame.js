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
  .fs-bt{position:sticky;top:calc(var(--fs-top,0px) + 8px);margin:0 0 -28px 8px;height:28px;width:max-content;z-index:30;display:none;align-items:center;gap:6px;background:#2563eb;color:#fff;border-radius:8px;
    padding:4px 10px 4px 6px;font:600 12.5px/1.2 Onest,system-ui,sans-serif;box-shadow:0 4px 14px rgba(37,99,235,.35);cursor:grab;user-select:none}
  .fs-bt b{font-size:15px;line-height:1}
  .fs-ed [data-b]:hover>.fs-bt,.fs-ed [data-b].fs-sel>.fs-bt{display:inline-flex}
  .fs-ghost{height:6px!important;min-height:0!important;overflow:hidden!important;background:#2563eb!important;border-radius:3px;margin:6px 0;outline:0!important}
  .fs-ghost>*{display:none!important}
  .fs-chosen{opacity:.5}
  #fs-line{position:fixed;left:8px;right:8px;height:6px;border-radius:3px;background:#2563eb;z-index:60;pointer-events:none;display:none;box-shadow:0 0 0 3px rgba(37,99,235,.2)}
  #fs-line span{position:absolute;left:50%;top:-30px;transform:translateX(-50%);background:#2563eb;color:#fff;font:600 12px Onest,system-ui,sans-serif;padding:4px 10px;border-radius:7px;white-space:nowrap}`;
  document.head.appendChild(st);
  const line = document.createElement('div'); line.id = 'fs-line'; line.innerHTML = '<span></span>'; document.body.appendChild(line);

  // Add the handle bar (⠿ + block name) to every block; called after each render.
  FSED.refresh = edit => {
    FSED.edit = edit || null;
    document.documentElement.classList.toggle('fs-ed', !!edit);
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

  // Undo / redo also work while the preview has focus.
  document.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
    const k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return;
    e.preventDefault(); send({ type: 'fs-key', redo: k === 'y' || e.shiftKey });
  });
})();

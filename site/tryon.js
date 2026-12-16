/* See Your Fence in Your Yard (try.html): the chosen fence is drawn over the phone camera or a yard photo.
   Everything happens on the visitor's device; photos are never sent to the server.
   1. fenceLayout / sectionArt draw one 6' section from the style's parts, with real see-through gaps.
   2. A view is four points on the photo (two posts, each with a base and a height). WebGL draws the sections between them in perspective. */
const FenceArt = typeof Path2D === 'undefined' ? null : (() => { // null on the server, where pages are only pre-drawn
  const PX = 14, POST = 4, CAP = 3, W = 72, BOARD = 5.9; // pixels per inch; sizes in inches
  const rail = h => ['rail', h], gap = h => ['gap', h], board = n => ['boards', n], rest = ['rest'];
  // Parts of every style from the top down, as on the product photos. "rest" fills the remaining height with boards.
  const LAYOUT = {
    'liberty-privacy': () => [rail(1.2), rest, rail(1.2)],
    'liberty-shadowline': () => [rail(1.2), board(1), ['spaced', 1.7], board(1), ['spaced', 1.7], board(1), ['spaced', 1.7], rest, rail(1.2)],
    'heritage-privacy': () => [rail(1.2), board(2), rail(1.3), rest, rail(1.2)],
    'heritage-semi-privacy': () => [rail(1.2), board(2), rail(1), gap(3.4), rail(1), rest, rail(1.2)],
    'horizon-semi-privacy': h => [rail(1.2), board(1), ...Array.from({ length: h - 3 }, () => [rail(1), gap(1.1), rail(1), board(2)]).flat(), rail(1), gap(1.1), rail(1), rest, rail(1.2)],
    'garden-trellis': () => [rail(2.2), gap(3), rail(1.3), gap(3), rail(1.3), gap(3), rail(1.3), gap(3), rail(1.2), rest, rail(1.2)],
    'fleur-lattice': () => [rail(1.2), ['lattice', 5.6], board(1), rail(1), ['lattice', 5.6], gap(1.4), rail(1.2), rest, rail(1.2)],
    'ripple-lattice': () => [rail(1.2), board(1), ['lattice', 6], rest, rail(1.2)],
    'metro-privacy': () => [rail(1.2), board(2), rail(1.3), board(1), rail(1.3), rest, rail(1.2)],
    'skyline-slat': h => { const n = { 4: 4, 5: 5, 6: 7 }[h] || h, g = (h * 12 - n * 7.2) / n; return Array.from({ length: n }, () => [['boards', 1, 7.2], gap(g)]).flat(); },
  };
  const random = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mix = (hex, k) => { const n = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return `rgb(${n.map(v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)).join(',')})`; };

  function boardArt(g, x, y, w, h, hex, seed) {
    const r = random(seed * 7919 + 13), light = parseInt(hex.slice(1, 3), 16) > 150;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.fillStyle = mix(hex, (r() - .5) * .09); g.fillRect(x, y, w, h);
    for (let i = 0; i < h * 1.3; i++) { // wood grain: long, slightly wavy streaks
      const yy = y + r() * h, x0 = x + r() * w * .9 - w * .15, len = w * (.1 + r() * .5), dark = r() < .62;
      g.strokeStyle = dark ? `rgba(0,0,0,${(light ? .05 : .1) + r() * (light ? .09 : .16)})` : `rgba(255,255,255,${.02 + r() * (light ? .3 : .07)})`; g.lineWidth = .6 + r() * 1.5;
      g.beginPath(); g.moveTo(x0, yy); g.bezierCurveTo(x0 + len * .3, yy + (r() - .5) * 7, x0 + len * .7, yy + (r() - .5) * 7, x0 + len, yy + (r() - .5) * 4); g.stroke();
    }
    const s = g.createLinearGradient(0, y, 0, y + h);
    s.addColorStop(0, 'rgba(255,255,255,.16)'); s.addColorStop(.08, 'rgba(255,255,255,.03)'); s.addColorStop(.8, 'rgba(0,0,0,0)'); s.addColorStop(.95, 'rgba(0,0,0,.14)'); s.addColorStop(1, `rgba(0,0,0,${light ? .42 : .6})`);
    g.fillStyle = s; g.fillRect(x, y, w, h); g.restore();
  }
  function metal(g, x, y, w, h, upright) {
    const s = upright ? g.createLinearGradient(x, 0, x + w, 0) : g.createLinearGradient(0, y, 0, y + h);
    s.addColorStop(0, '#3a3c3d'); s.addColorStop(.18, '#27292a'); s.addColorStop(.8, '#1b1c1d'); s.addColorStop(1, '#0d0e0e');
    g.fillStyle = s; g.fillRect(x, y, w, h);
  }
  const FLEUR = new Path2D('M0-50C9-38 14-27 11-15 9-7 5-1 4 6H-4C-5-1-9-7-11-15-14-27-9-38 0-50ZM7 5C10-8 20-22 33-20 44-18 46-4 37 2 33 4 29 1 31-3 33-8 28-11 23-7 18-3 16 3 16 8H7ZM-7 5C-10-8-20-22-33-20-44-18-46-4-37 2-33 4-29 1-31-3-33-8-28-11-23-7-18-3-16 3-16 8H-7ZM-17 12H17V18H-17ZM-5 22H5C6 32 12 36 18 40 10 42 4 42 0 50-4 42-10 42-18 40-12 36-6 32-5 22Z');
  function lattice(g, x, y, w, h) {
    metal(g, x, y, w, h); const n = 15, s = h * .8 / 100; g.save(); g.globalCompositeOperation = 'destination-out'; // the pattern is cut out: the yard shows through
    for (let i = 0; i < n; i++) { g.save(); g.translate(x + w * (i + .5) / n, y + h / 2); g.scale(s, s); g.fill(FLEUR); g.restore(); }
    g.restore();
  }
  /* One section: the left post and the panel, seen from the front; transparent where the fence is open. */
  function section(styleId, height, hex) {
    const H = height * 12, c = document.createElement('canvas'); c.width = W * PX; c.height = (H + CAP) * PX;
    const g = c.getContext('2d'), x = POST * PX, w = (W - POST) * PX;
    const parts = (LAYOUT[styleId] || LAYOUT['liberty-privacy'])(height), size = p => p[0] === 'boards' ? p[1] * (p[2] || BOARD) : p[0] === 'rest' ? 0 : p[1];
    const left = H - parts.reduce((a, p) => a + size(p), 0); let y = CAP * PX, seed = 1;
    for (const p of parts) {
      const t = p[0], h = (t === 'rest' ? left : size(p)) * PX;
      if (t === 'rail') metal(g, x, y, w, h);
      if (t === 'lattice') lattice(g, x, y, w, h);
      if (t === 'spaced') for (const k of [.3, .7]) metal(g, x + w * k - PX, y, 2 * PX, h);
      if (t === 'boards' || t === 'rest') { const n = t === 'rest' ? Math.max(1, Math.round(left / BOARD)) : p[1]; for (let i = 0; i < n; i++) boardArt(g, x, y + i * h / n, w, h / n, hex, seed++); }
      y += h;
    }
    // soft shadow of the post on the boards
    const sh = g.createLinearGradient(x, 0, x + 3 * PX, 0); sh.addColorStop(0, 'rgba(0,0,0,.4)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = sh; g.fillRect(x, 0, 3 * PX, c.height); g.globalCompositeOperation = 'source-over';
    metal(g, 0, 1.6 * PX, POST * PX, c.height, true);
    g.fillStyle = '#2e3031'; g.beginPath(); g.moveTo(0, 1.7 * PX); g.lineTo(PX * .7, .3 * PX); g.lineTo((POST - .7) * PX, .3 * PX); g.lineTo(POST * PX, 1.7 * PX); g.fill(); g.fillStyle = '#121313'; g.fillRect(0, 1.6 * PX, POST * PX, PX * .45);
    return c;
  }
  return { section, W, POST, CAP };
})();

/* The fence between two posts. view = { l: {x, y, h}, r: {x, y, h} }: base of the post and its height, as parts of the picture (0..1). */
const FenceView = FenceArt && (() => {
  // plane → picture: u along the fence (0..1), v up the post (0..1)
  function matrix({ l, r }) {
    const [x0, y0, x1, y1, x2, y2, x3, y3] = [l.x, l.y, r.x, r.y, r.x, r.y - r.h, l.x, l.y - l.h];
    const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, d = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d;
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  }
  const at = (m, u, v) => { const w = m[6] * u + m[7] * v + 1; return { x: (m[0] * u + m[1] * v + m[2]) / w, y: (m[3] * u + m[4] * v + m[5]) / w, w }; };
  const VS = 'attribute vec4 p;attribute vec2 t;varying vec2 q;void main(){q=t;gl_Position=p;}';
  const FS = 'precision mediump float;varying vec2 q;uniform sampler2D s;uniform float light;uniform float shade;void main(){if(shade>0.){float a=shade*(1.-q.y)*(1.-q.y);gl_FragColor=vec4(0.,0.,0.,a);}else{vec4 c=texture2D(s,q);gl_FragColor=vec4(min(c.rgb*light,c.aaa),c.a);}}';
  function create(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }); if (!gl) return null;
    const pr = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(pr, s); }
    gl.linkProgram(pr); gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const P = gl.getAttribLocation(pr, 'p'), T = gl.getAttribLocation(pr, 't'), L = gl.getUniformLocation(pr, 'light'), D = gl.getUniformLocation(pr, 'shade');
    gl.enableVertexAttribArray(P); gl.enableVertexAttribArray(T); gl.vertexAttribPointer(P, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(T, 2, gl.FLOAT, false, 24, 16);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const ext = gl.getExtension('EXT_texture_filter_anisotropic'); if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    let inches = 72;
    return {
      art(image, height) { inches = height * 12; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); },
      draw(view, sections, light) {
        const m = matrix(view), len = sections * FenceArt.W + FenceArt.POST, data = [], top = 1 + FenceArt.CAP / inches;
        const point = (X, v, s, t) => { const u = X / len, w = m[6] * u + m[7] * v + 1; data.push(2 * (m[0] * u + m[1] * v + m[2]) - w, w - 2 * (m[3] * u + m[4] * v + m[5]), 0, w, s, t); };
        const quad = (X0, X1, v0, v1, s0, s1) => { for (const [X, v, s, t] of [[X0, v0, s0, 1], [X1, v0, s1, 1], [X0, v1, s0, 0], [X0, v1, s0, 0], [X1, v0, s1, 1], [X1, v1, s1, 0]]) point(X, v, s, t); };
        quad(-3, len + 3, -7 / inches, .006, 0, 1); // contact shadow on the ground
        for (let i = 0; i < sections; i++) quad(i * FenceArt.W, (i + 1) * FenceArt.W, 0, top, 0, 1);
        quad(sections * FenceArt.W, len, 0, top, 0, FenceArt.POST / FenceArt.W);
        gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW); gl.uniform1f(L, light);
        gl.uniform1f(D, .5); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.uniform1f(D, 0); gl.drawArrays(gl.TRIANGLES, 6, data.length / 6 - 6);
      },
    };
  }
  return { create, matrix, at };
})();

function startTryOn() {
  const stage = $('#tStage'), gc = $('#tFence'), photo = $('#tPhoto'), video = $('#tVideo'), pg = photo.getContext('2d');
  const gl = FenceView.create(gc), q = new URLSearchParams(location.search);
  if (!gl) { $('#tMsg').textContent = 'This browser cannot show the preview. Please open this page in Safari or Chrome.'; return; }
  const S = { style: (STYLE(q.get('style')) || CATALOG.styles[0]).id, h: [4, 5, 6].includes(+q.get('h')) ? +q.get('h') : 6, color: COLOR(q.get('color')) ? q.get('color') : '', n: Math.max(1, Math.min(12, parseInt(q.get('n')) || 3)), light: 1, mode: 'sample', w: 1200, ht: 900 };
  if (!S.color) S.color = COLOR(STYLE(S.style).photoColor) ? STYLE(S.style).photoColor : CATALOG.colors[0].name;
  let view, stream = null, frame = 0;
  const style = () => STYLE(S.style), variant = () => style().variants.find(v => v.height === S.h) || style().variants[0];

  const draw = () => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; paint(); }); };
  function paint() {
    const k = Math.min(2, devicePixelRatio || 1), w = Math.round(stage.clientWidth * k), h = Math.round(stage.clientHeight * k);
    if (gc.width !== w || gc.height !== h) { gc.width = w; gc.height = h; }
    gl.draw(view, S.n, S.light);
    for (const [id, p, up] of [['lb', view.l, 0], ['lt', view.l, 1], ['rb', view.r, 0], ['rt', view.r, 1]]) { const e = $(`[data-p=${id}]`); e.style.left = p.x * 100 + '%'; e.style.top = (p.y - (up ? p.h : 0)) * 100 + '%'; }
  }
  const art = () => { gl.art(FenceArt.section(S.style, S.h, COLOR(S.color).hex), S.h); draw(); };
  // A fence in front of the viewer, slightly turned so that it looks natural
  function home() {
    const a = S.w / S.ht, width = a > 1 ? .8 : .88, real = (S.n * FenceArt.W + FenceArt.POST) / (S.h * 12), base = S.mode === 'sample' ? .84 : .74;
    const h = Math.min(.5, width * a / real), w = h * real / a;
    view = { l: { x: .5 - w / 2, y: base + h * .05, h: h * 1.08 }, r: { x: .5 + w / 2, y: base - h * .03, h: h * .92 } };
  }
  function shape(w, h) { S.w = w; S.ht = h; stage.style.setProperty('--a', w / h); }
  const limit = (v, a, b) => Math.min(b, Math.max(a, v));
  function keep(v) { // posts stay reachable, the left one on the left
    for (const p of [v.l, v.r]) { p.x = limit(p.x, .02, .98); p.y = limit(p.y, .08, .98); p.h = limit(p.h, .03, p.y - .02); }
    if (v.r.x - v.l.x < .05) v.r.x = v.l.x + .05 > .98 ? (v.l.x = .93, .98) : v.l.x + .05;
    return v;
  }
  const scaled = (v, k, c) => { const f = p => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k, h: p.h * k }); return { l: f(v.l), r: f(v.r) }; };

  // More sections: the fence continues along the same line, with the same perspective
  function setSections(n) {
    n = limit(n, 1, 12); if (n === S.n) return;
    const len = k => k * FenceArt.W + FenceArt.POST, m = FenceView.matrix(view), u = len(n) / len(S.n), b = FenceView.at(m, u, 0), t = FenceView.at(m, u, 1);
    if (b.w > .12 && t.w > .12 && b.y - t.y > .01) {
      let v = { l: { ...view.l }, r: { x: b.x, y: b.y, h: b.y - t.y } }; const wide = v.r.x - v.l.x, over = Math.max(v.r.x - .97, 0);
      if (over) { const k = Math.min(1, .94 / wide); v = scaled(v, k, v.l); const move = Math.max(0, v.r.x - .97); v.l.x -= move; v.r.x -= move; }
      view = keep(v);
    }
    S.n = n; info(); draw(); track('tryon_sections', { n });
  }
  function setHeight(h) { const k = h / S.h; view.l.h *= k; view.r.h *= k; S.h = h; keep(view); info(); art(); }

  /* ---------- dragging ---------- */
  const fingers = new Map(); let grip = null;
  const spot = e => { const b = stage.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }; };
  const snapshot = () => ({ l: { ...view.l }, r: { ...view.r } });
  const hold = part => { grip = { part, view: snapshot(), from: [...fingers.values()].map(p => ({ ...p })) }; };
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button:not([data-p])')) return;
    const h = e.target.closest('[data-p]'); fingers.set(e.pointerId, spot(e)); try { stage.setPointerCapture(e.pointerId); } catch (x) {}
    hold(h && fingers.size === 1 ? h.dataset.p : 'all'); if (!h) e.preventDefault();
  });
  stage.addEventListener('pointermove', e => {
    if (!fingers.has(e.pointerId) || !grip) return; fingers.set(e.pointerId, spot(e));
    const now = [...fingers.values()], a = grip.from, v = { l: { ...grip.view.l }, r: { ...grip.view.r } };
    if (now.length >= 2 && a.length >= 2) { // two fingers: size and place
      const d = (p, r) => Math.hypot((p.x - r.x) * S.w / S.ht, p.y - r.y), mid = (p, r) => ({ x: (p.x + r.x) / 2, y: (p.y + r.y) / 2 }), c0 = mid(a[0], a[1]), c1 = mid(now[0], now[1]);
      const z = scaled(v, limit(d(now[0], now[1]) / Math.max(.02, d(a[0], a[1])), .2, 5), c0); for (const p of [z.l, z.r]) { p.x += c1.x - c0.x; p.y += c1.y - c0.y; } view = keep(z);
    } else {
      const dx = now[0].x - a[0].x, dy = now[0].y - a[0].y, p = grip.part[0] === 'l' ? v.l : v.r;
      if (grip.part === 'all') { const mx = limit(dx, .02 - v.l.x, .98 - v.r.x), my = limit(dy, Math.max(v.l.h - v.l.y, v.r.h - v.r.y) + .02, .98 - Math.max(v.l.y, v.r.y)); for (const s of [v.l, v.r]) { s.x += mx; s.y += my; } view = v; }
      else { if (grip.part[1] === 't') p.h -= dy; else { p.x += dx; p.y += dy; } view = keep(v); }
    }
    draw();
  });
  const release = e => { if (!fingers.delete(e.pointerId)) return; fingers.size ? hold('all') : grip = null; };
  stage.addEventListener('pointerup', release); stage.addEventListener('pointercancel', release);
  stage.addEventListener('keydown', e => { // keyboard: arrows move the chosen point
    const h = e.target.closest('[data-p]'), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!h || !d) return; e.preventDefault();
    const p = view[h.dataset.p[0]], k = e.shiftKey ? .03 : .006; if (h.dataset.p[1] === 't') p.h -= d[1] * k; else { p.x += d[0] * k; p.y += d[1] * k; } keep(view); draw();
  });
  stage.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); view = keep(scaled(view, Math.exp(-e.deltaY * .01), spot(e))); draw(); }, { passive: false });

  /* ---------- background: sample yard, camera, photo ---------- */
  function sampleYard() {
    shape(1200, 900); photo.width = 1200; photo.height = 900; const g = pg, fill = (c, f) => { g.fillStyle = c; g.beginPath(); f(); g.fill(); };
    const sky = g.createLinearGradient(0, 0, 0, 520); sky.addColorStop(0, '#8fc1e6'); sky.addColorStop(1, '#e6f1f5'); g.fillStyle = sky; g.fillRect(0, 0, 1200, 900);
    for (const [x, y, r] of [[60, 420, 150], [230, 450, 110], [1010, 430, 130], [1160, 400, 160]]) fill('#6f9a6a', () => g.arc(x, y, r, 0, 7));
    fill('#e9e2d3', () => g.rect(380, 290, 480, 250)); fill('#5d5a58', () => { g.moveTo(340, 300); g.lineTo(480, 160); g.lineTo(760, 160); g.lineTo(900, 300); }); fill('#e9e2d3', () => { g.moveTo(530, 300); g.lineTo(620, 205); g.lineTo(710, 300); });
    for (const x of [430, 530, 750]) { fill('#fff', () => g.rect(x - 6, 344, 72, 92)); fill('#7e9aab', () => g.rect(x, 350, 60, 80)); fill('#fff', () => { g.rect(x + 28, 350, 4, 80); g.rect(x, 388, 60, 4); }); } fill('#1f6b4f', () => g.rect(648, 372, 62, 168));
    const lawn = g.createLinearGradient(0, 520, 0, 900); lawn.addColorStop(0, '#8fb873'); lawn.addColorStop(1, '#5f9350'); g.fillStyle = lawn; g.fillRect(0, 530, 1200, 370);
    let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 2600; i++) { const y = 535 + r() * 365, x = r() * 1200, k = (y - 480) / 420; g.strokeStyle = r() < .5 ? 'rgba(40,90,40,.22)' : 'rgba(200,225,140,.2)'; g.lineWidth = 1 + k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 6, y - 5 - 14 * k * r()); g.stroke(); }
    for (const [x, y, k] of [[320, 545, 34], [375, 552, 26], [890, 548, 36], [840, 555, 24]]) fill('#3f7347', () => g.arc(x, y - k * .6, k, 0, 7));
  }
  function stopCamera() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }
  function mode(m) {
    S.mode = m; stage.dataset.mode = m; $('#tShot').hidden = m !== 'live'; video.hidden = m !== 'live'; photo.hidden = m === 'live';
    $('#tMsg').textContent = { sample: 'This is a sample yard. Open the camera or choose a photo to see your own.', live: 'Stand back so you can see the ground. Point the camera at the fence line and press the round button.', photo: 'Drag the green points to the two ends of your fence line. Top points set the height.' }[m];
    $('#tCam').textContent = m === 'photo' ? 'Retake Photo' : 'Open Camera'; $('#tCam').hidden = m === 'live'; $('#tSaveBox').hidden = m !== 'photo';
  }
  const noCamera = text => { $('#tMsg').textContent = text; };
  async function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('#tFile').click(); return; } // some in-app browsers: the phone offers its own camera
    const b = $('#tCam'); b.disabled = true;
    try {
      stopCamera(); stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
      video.srcObject = stream; await video.play(); if (!video.videoWidth) await new Promise(r => video.addEventListener('loadedmetadata', r, { once: true }));
      shape(video.videoWidth, video.videoHeight); S.light = 1; $('#tLight').value = 100; mode('live'); home(); draw(); stage.scrollIntoView({ block: 'start', behavior: 'smooth' }); track('tryon_camera');
    } catch (x) {
      stopCamera(); if (S.mode === 'live') mode('sample');
      noCamera(x.name === 'NotAllowedError' ? 'The camera is blocked. Allow it in your browser settings, or choose a photo of your yard.' : 'We could not open the camera. Please choose a photo of your yard instead.');
    } finally { b.disabled = false; }
  }
  video.addEventListener('resize', () => { if (S.mode === 'live' && video.videoWidth) { shape(video.videoWidth, video.videoHeight); home(); draw(); } }); // the phone was turned
  function usePhoto(src, w, h, fresh) {
    const k = Math.min(1, 2000 / Math.max(w, h)); photo.width = Math.round(w * k); photo.height = Math.round(h * k); pg.drawImage(src, 0, 0, photo.width, photo.height);
    shape(photo.width, photo.height); tone(); mode('photo'); if (fresh) home(); draw();
  }
  function tone() { // a dark yard gets a darker fence; the slider corrects it
    const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(photo, 0, 0, 24, 24);
    const d = g.getImageData(0, 0, 24, 24).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
    S.light = limit(s / (d.length / 4) / 115, .55, 1.15); $('#tLight').value = Math.round(S.light * 100);
  }
  $('#tCam').onclick = openCamera;
  $('#tShot').onclick = () => { const w = video.videoWidth, h = video.videoHeight; if (!w) return; usePhoto(video, w, h, false); stopCamera(); track('tryon_photo', { from: 'camera' }); };
  $('#tPick').onclick = () => $('#tFile').click();
  $('#tFile').onchange = e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; const url = URL.createObjectURL(f), i = new Image();
    i.onload = () => { stopCamera(); usePhoto(i, i.naturalWidth, i.naturalHeight, true); URL.revokeObjectURL(url); track('tryon_photo', { from: 'file' }); };
    i.onerror = () => { URL.revokeObjectURL(url); toast('This file cannot be opened. Please choose a JPG or PNG photo.'); }; i.src = url;
  };
  addEventListener('pagehide', () => { if (S.mode === 'live') { stopCamera(); mode('sample'); sampleYard(); home(); draw(); } });

  /* ---------- choices ---------- */
  function info() {
    const p = Prices.of(variant().sku), n = S.n;
    $('#tPrice').innerHTML = p ? `${usd(p.value * n)}<small>${n} × ${usd(p.value)} per ${S.h}' tall section · ${n * 6} feet · before delivery</small>` : `<span class="price-q">${esc(T('price.quote'))}</span><small>${n} section${n > 1 ? 's' : ''} · ${n * 6} feet</small>`;
    $('#tN').textContent = n; $('#tFeet').textContent = `${n * 6} feet`; $('#tName').textContent = `${style().name}, ${S.h}' tall, ${S.color}`;
    $('#tMore').href = `product.html?style=${S.style}&h=${S.h}`;
    $$('#tStyles [data-s]').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === S.style)); $$('#tHeights [data-h]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.h === S.h));
  }
  $('#tColors').innerHTML = swatches(S.color);
  $('#tStyles').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; S.style = b.dataset.s; info(); art(); track('tryon_style', { style: S.style }); };
  $('#tHeights').onclick = e => { const b = e.target.closest('[data-h]'); if (b) setHeight(+b.dataset.h); };
  $('#tColors').onchange = e => { S.color = e.target.value; info(); art(); };
  $('#tMinus').onclick = () => setSections(S.n - 1); $('#tPlus').onclick = () => setSections(S.n + 1);
  $('#tLight').oninput = e => { S.light = e.target.value / 100; draw(); };
  $('#tReset').onclick = () => { home(); draw(); };
  $('#tQuote').onclick = () => goQuote(variant().sku, S.n, S.color);
  $('#tSave').onclick = async () => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = photo.width; c.height = photo.height; g.drawImage(photo, 0, 0);
    gc.width = c.width; gc.height = c.height; gl.draw(view, S.n, S.light); g.drawImage(gc, 0, 0); paint();
    const f = Math.max(16, Math.round(c.width * .022)), label = `${style().name} · ${S.h}' tall · ${S.color} · www.fencesets.com`; g.font = `600 ${f}px Onest, sans-serif`; const w = g.measureText(label).width;
    g.fillStyle = 'rgba(15,30,24,.72)'; g.fillRect(0, c.height - f * 2.1, w + f * 1.6, f * 2.1); g.fillStyle = '#fff'; g.fillText(label, f * .8, c.height - f * .75);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)), file = new File([blob], 'my-fence.jpg', { type: 'image/jpeg' }); track('tryon_save');
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (x) { if (x.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };

  sampleYard(); mode('sample'); home(); info(); art(); { const l = $('#tStyles'), b = l.querySelector('[aria-pressed=true]'); if (b) l.scrollLeft = b.offsetLeft - l.offsetLeft - 8; } new ResizeObserver(draw).observe(stage); Prices.load().then(info);
  gc.addEventListener('webglcontextlost', () => { $('#tMsg').textContent = 'The preview stopped. Please reload the page.'; });
}

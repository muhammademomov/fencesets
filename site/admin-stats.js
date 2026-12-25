/* "Statistics" in the admin panel: visitors (Google Analytics) and Google search (Search Console). Loaded before admin.js. */
'use strict';
try { localStorage.setItem('fs-team', '1'); } catch (e) { } // visits from this browser are ours: they are not counted
const ST = { pick: null, cal: null, set: null, rep: null, idx: null, busy: false, setup: false };
const ST_ERR = {
  'no-key': 'Not connected yet. Follow the steps below.', 'no-property': 'Enter the Property ID below.',
  'api-off': 'The service is off in Google Cloud. Turn it on (links below) and wait 5 minutes.', 'no-access': 'Google does not let us in: the connected account has no access. Connect the account that owns the statistics and check the Property ID.',
  'ended': 'Google ended the connection. Press "Connect Google" below once more.' };
const ST_BACK = { ok: 'Google is connected.', cancelled: 'Google was not connected: the permission was not given.', boxes: 'Google was not connected: tick both boxes (Analytics and Search Console) and try again.', late: 'The sign-in took too long. Press "Connect Google" once more.', secret: 'Google does not accept the Client ID or the Client secret. Copy them once more.', failed: 'Google did not answer. Try again in a minute.' };
const ST_EV = { quote_request: 'Quote requests sent', contractor_apply: 'Contractor applications', start_quote: 'Pressed a Quote button', calc_started: 'Opened the calculator', calc_calculated: 'Used the calculator', select_color: 'Chose a color', state_pick: 'Looked for their state', work_play: 'Watched a video of our work' };
const ST_CH = { 'Organic Search': 'Google and other search', 'Direct': 'Typed the address', 'Referral': 'Links on other websites', 'Organic Social': 'Social networks', 'Organic Video': 'Video websites', 'Paid Search': 'Search ads', 'Paid Social': 'Social ads', 'Email': 'Email', 'Unassigned': 'Unknown', 'AI Assistant': 'AI assistants' };
const ST_DEV = { mobile: 'Phone', desktop: 'Computer', tablet: 'Tablet', MOBILE: 'Phone', DESKTOP: 'Computer', TABLET: 'Tablet', iOS: 'iPhone, iPad (iOS)', Macintosh: 'Mac', '(direct)': 'Typed the address', '(not set)': 'Unknown', '': 'Unknown' };
const stNum = n => Number(n || 0).toLocaleString('en-US');
const stTime = n => `${Math.floor(n / 60)}:${String(Math.round(n) % 60).padStart(2, '0')}`;
const stLang = () => LANG === 'ru' ? 'ru-RU' : 'en-US', stAt = d => new Date(d + 'T12:00:00');
const stIso = t => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
const stAdd = (d, n) => { const t = stAt(d); t.setDate(t.getDate() + n); return stIso(t); };
const stDay = d => stAt(d).toLocaleDateString(stLang(), { day: 'numeric', month: 'short' });
const stSpan = (a, b, month = 'long') => new Intl.DateTimeFormat(stLang(), { day: 'numeric', month, year: 'numeric' }).formatRange(stAt(a), stAt(b)).replace(/\s*г\.$/, '');
const stLabel = k => L(ST_DEV[k] ?? k);
/* A card with one number: now, how it changed, and what it was in the same number of days before. */
function statsTile(name, now, was, fmt = stNum, lower) {
  const d = now - was, good = lower ? d < 0 : d > 0, p = was ? Math.abs(Math.round(d / was * 100)) : 0;
  return `<div class="st-t"><span>${L(name)}</span><b>${now || !lower ? fmt(now) : '—'}</b><small>${was ? `${p && (now || !lower) ? `<em class="${good ? 'up' : 'down'}">${d > 0 ? '↑' : '↓'} ${p}%</em> ` : ''}${L('before')}: ${fmt(was)}` : L('no earlier data')}</small></div>`;
}
/* A card with a list. The first lines are shown, the rest opens with a button. */
const stMore = (n, all) => n > all ? `<button type="button" class="st-more" data-more aria-expanded="false">${L('Show all')} (${n})</button>` : '';
const stCard = (title, unit, body, n = 0, cut = 5) => `<section class="st-k${n > cut ? ' cut' : ''}"><header><h4>${L(title)}</h4>${unit ? `<small>${L(unit)}</small>` : ''}</header>${body}${stMore(n, cut)}</section>`;
const stNone = () => `<p class="st-0">${L('No data yet.')}</p>`;
function statsTable(title, head, rows, cut = 8) {
  return stCard(title, '', rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${head.map((h, i) => `<th${i ? ' class="ta-r"' : ''}>${L(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r, n) => `<tr${n >= cut ? ' class="x"' : ''}>${r.map((c, i) => `<td${i ? ' class="ta-r"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : stNone(), rows.length, cut);
}
/* Names with a bar under each. all = the whole: then the share in % is shown too. "Unknown" goes last and is always seen. */
function statsBars(title, unit, rows, all) {
  const max = Math.max(1, ...rows.map(r => r[1])), un = L('Unknown'), list = [...rows.filter(r => r[0] !== un), ...rows.filter(r => r[0] === un)];
  return stCard(title, unit, list.length ? `<ol class="st-l">${list.map(([k, n], i) => `<li${i >= 5 && k !== un ? ' class="x"' : ''}><span>${esc(k)}</span><b>${stNum(n)}</b>${all ? `<small>${Math.round(n / all * 100)}%</small>` : ''}<i style="--w:${(n / max * 100).toFixed(1)}%"></i></li>`).join('')}</ol>` : stNone(), list.length);
}
/* Visitors by day: one column a day, the numbers on hover and in the table below. */
function statsDays(days) {
  const max = Math.max(...days.map(d => d[1])), raw = Math.max(1, max / 4), ten = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(x => x * ten).find(x => x >= raw), top = Math.max(1, Math.ceil(max / step)) * step;
  const lines = []; for (let v = top; v >= 0; v -= step) lines.push(v);
  return `<section class="st-k"><header><h4>${L('Visitors by day')}</h4></header><div class="st-c" aria-hidden="true"><div class="st-y">${lines.map(v => `<span style="bottom:${v / top * 100}%">${stNum(v)}</span>`).join('')}</div>
   <div class="st-p${days.length > 92 ? ' many' : ''}">${lines.map(v => `<hr style="bottom:${v / top * 100}%">`).join('')}${days.map((d, i) => `<div data-day="${i}"><i style="height:${d[1] / top * 100}%"></i></div>`).join('')}<p class="st-tip" hidden></p></div>
   <div class="st-x">${[...new Set([0, days.length >> 1, days.length - 1])].map(i => `<span>${stDay(days[i][0])}</span>`).join('')}</div></div>
   <details class="st-n"><summary>${L('Show as a table')}</summary><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${L('Day')}</th><th class="ta-r">${L('Visitors')}</th><th class="ta-r">${L('Visits')}</th></tr></thead><tbody>${[...days].reverse().map(d => `<tr><td>${stDay(d[0])}</td><td class="ta-r">${stNum(d[1])}</td><td class="ta-r">${stNum(d[2])}</td></tr>`).join('')}</tbody></table></div></details></section>`;
}
/* The calendar: the first press is the first day, the second press is the last day. Days that have not come yet are off. */
const stWeek = () => LANG === 'ru' ? 1 : 0; // Russia starts the week on Monday, the USA on Sunday
const stMonth = d => d.slice(0, 7) + '-01';
const stNext = (m, n) => { const t = stAt(m); t.setMonth(t.getMonth() + n); return stIso(t); };
function stQuick() {
  const t = ST.rep.today, m = stMonth(t), w = stAdd(t, -((stAt(t).getDay() - stWeek() + 7) % 7));
  return [['Today', t, t], ['Yesterday', stAdd(t, -1), stAdd(t, -1)], ['This week', w, t], ['This month', m, t], ['Last month', stNext(m, -1), stAdd(m, -1)], ['This year', t.slice(0, 4) + '-01-01', t]];
}
function stGrid(m) {
  const first = stAt(m), skip = (first.getDay() - stWeek() + 7) % 7, n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), { a, b } = ST.cal;
  const names = [...Array(7)].map((_, i) => new Date(2026, 1, 1 + stWeek() + i, 12).toLocaleDateString(stLang(), { weekday: 'short' })); // 1 February 2026 is a Sunday
  return `<div class="st-m"><h5>${first.toLocaleDateString(stLang(), { month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '')}</h5><div class="st-w7" aria-hidden="true">${names.map(x => `<span>${x}</span>`).join('')}</div><div class="st-d">${[...Array(n)].map((_, i) => {
    const d = stAdd(m, i), on = d === a || d === b;
    return `<button type="button" data-d="${d}"${i ? '' : ` style="grid-column-start:${skip + 1}"`}${d > ST.rep.today ? ' disabled' : ''} aria-pressed="${on}" aria-label="${stAt(d).toLocaleDateString(stLang(), { day: 'numeric', month: 'long', year: 'numeric' })}" class="${[b && d > a && d < b && 'in', d === a && 'a', d === (b || a) && 'b', d === ST.rep.today && 'now'].filter(Boolean).join(' ')}">${i + 1}</button>`;
  }).join('')}</div></div>`;
}
function stCal() {
  const c = ST.cal, last = stMonth(ST.rep.today);
  return `<div class="st-q">${stQuick().map(([k, a, b]) => `<button type="button" data-a="${a}" data-b="${b}" aria-pressed="${a === ST.rep.from && b === ST.rep.to}">${L(k)}</button>`).join('')}</div>
   <div class="st-cal"><button type="button" class="st-ar" data-m="-1" aria-label="${L('Earlier month')}">‹</button><button type="button" class="st-ar nx" data-m="1" aria-label="${L('Later month')}"${c.m >= last ? ' disabled' : ''}>›</button>${stGrid(stNext(c.m, -1))}${stGrid(c.m)}</div>
   <p class="st-hint" aria-live="polite">${c.b ? L('Press the first day, then the last day.') : `${stAt(c.a).toLocaleDateString(stLang(), { day: 'numeric', month: 'long' })}. ${L('Now press the last day.')}`}</p>`;
}
function statsBar() {
  const r = ST.rep;
  return `<div class="st-bar"><div class="st-pick"><button type="button" class="st-ar" data-move="-1" aria-label="${L('Earlier days')}">‹</button>
   <button type="button" class="st-date" id="stD" aria-expanded="false" aria-controls="stCal"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg><span>${stSpan(r.from, r.to)}</span></button>
   <button type="button" class="st-ar" data-move="1" aria-label="${L('Later days')}"${r.to >= r.today ? ' disabled' : ''}>›</button><div class="st-pop" id="stCal" role="dialog" aria-label="${L('Choose the days')}" hidden></div></div>
   <p class="mute small">${L('Compared with')}: ${stSpan(r.was.from, r.was.to)}</p></div>`;
}
const statsErr = e => `<p class="warn small">${L(ST_ERR[e] || e)}</p>`;
const stLink = (u, t) => `<a class="link" href="${u}" target="_blank" rel="noopener">${t}</a>`;
const stPart = (title, body, cls = '') => `<h3 class="st-h">${L(title)}</h3><div class="st-2 ${cls}">${body}</div>`;
function statsVisitors(ga) {
  const n = ga.now, b = ga.before, v = n[1], name = l => l.map(([k, x]) => [stLabel(k), x]);
  return `<div class="st-g"><div class="st-t live"><span>${L('On the website now')}</span><b>${stNum(ga.live)}</b><small>${L('in the last 30 minutes')}</small></div>${statsTile('Visitors', n[0], b[0])}${statsTile('New visitors', n[3], b[3])}${statsTile('Visits', v, b[1])}${statsTile('Pages viewed', n[2], b[2])}${statsTile('Average visit, minutes', n[4], b[4], stTime)}</div>
   ${statsDays(ga.days)}
   ${stPart('What they did on the website', statsBars('Actions', 'times', ga.events.filter(([, x], i) => x || i < 4).map(([k, x]) => [L(ST_EV[k]), x])) + statsBars('Fences they looked at', 'views', ga.products) + statsBars('Pages', 'views', ga.pages.map(([k, x]) => [k === '/' ? L('Home page') : k, x]), n[2]))}
   ${stPart('Where they came from', statsBars('Source', 'visits', ga.channels.map(([k, x]) => [L(ST_CH[k] || k), x]), v) + statsBars('Websites', 'visits', name(ga.sources), v) + statsBars('States and regions', 'visitors', name(ga.regions), n[0]) + statsBars('Cities', 'visitors', name(ga.cities), n[0]), 'two')}
   ${stPart('Devices', statsBars('Phone or computer', 'visits', name(ga.devices), v) + statsBars('System', 'visits', name(ga.systems), v) + statsBars('Browser', 'visits', name(ga.browsers), v))}
   <p class="mute small st-f">${L('Google adds the newest visits with a delay, sometimes up to a day. Visits from a browser where this panel was opened are not counted.')}</p>`;
}
function statsSearch(g) {
  const pos = n => n.toFixed(1), rows = l => l.map(([k, c, i, p]) => [k, stNum(i), stNum(c), pos(p)]), cols = ['Shown', 'Clicks', 'Position'], idx = ST.idx?.pages;
  return `<div class="st-g three">${statsTile('Shown in Google', g.now[1], g.before[1])}${statsTile('Clicks to the website', g.now[0], g.before[0])}${statsTile('Average position', g.now[2], g.before[2], pos, true)}</div>
   <div class="st-2 two">${statsTable('What people typed into Google', ['Search', ...cols], rows(g.queries))}${statsTable('Our pages in search', ['Page', ...cols], rows(g.pages.map(([k, ...x]) => [k === '/' ? L('Home page') : k, ...x])))}
   ${statsTable('Search from a phone or a computer', ['Device', ...cols], rows(g.devices.map(([k, ...x]) => [stLabel(k), ...x])))}
   ${idx ? statsTable('Is every page in Google?', ['Page', `${L('In Google')}: ${idx.filter(x => x[1]).length} / ${idx.length}`], [...idx].sort((x, y) => !!x[1] - !!y[1]).map(x => [x[0], (x[1] ? '✓ ' : '') + L(ST_ERR[x[2]] || x[2])]), 5) : stCard('Is every page in Google?', '', `<p class="st-0">${L('Google is asked about every page one by one, it takes up to a minute.')}</p><button type="button" class="btn sm ghost" id="stI"${ST.busy ? ' disabled' : ''}>${L(ST.busy ? 'Asking Google, up to a minute…' : 'Check all pages')}</button>`)}</div>
   <p class="mute small st-f">${L('Position 1 is the top of Google. Google adds data with a delay of 2 to 3 days.')} ${L('Google does not show very rare searches, so the list can be shorter than the totals above.')}</p>`;
}
function statsSetup(s) {
  const own = ME.owner, dis = own ? '' : ' disabled', ready = s.connected || s.account, open = ST.setup || !ready || !s.ga_id;
  return `<details class="panel gm"${open ? ' open' : ''} id="stS"><summary>${L('Connection to Google')}${s.connected ? ` · ${L('connected')} ✓` : ''}</summary>
   ${!own ? `<p class="note small">${L('Only the owner can change this.')}</p>` : s.connected ? `${[ST.rep.ga.error, ST.rep.search.error].includes('api-off') ? `<p>${L('Turn on both services in the same Google project, press Enable in each:')} ${stLink('https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com', 'Google Analytics Data API')}, ${stLink('https://console.cloud.google.com/apis/library/searchconsole.googleapis.com', 'Google Search Console API')}.</p>` : ''}<p class="qk"><button type="button" class="btn sm ghost" id="stO">${L('Disconnect Google')}</button></p>` : `<ol><li>${stLink('https://console.cloud.google.com/auth/overview/personal', L('Open this Google page'))} ${L('from the account that owns the statistics. Application type: Web application. In "Authorized redirect URIs" add this address:')} <b class="mono">${esc(s.back)}</b>. ${L('Agree to the rules and press Continue.')}</li>
   <li>${L('Copy the Client ID and the Client secret from Google into the fields below and press Save. Show the secret to nobody.')}</li>
   <li>${L('Turn on both services in the same Google project, press Enable in each:')} ${stLink('https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com', 'Google Analytics Data API')}, ${stLink('https://console.cloud.google.com/apis/library/searchconsole.googleapis.com', 'Google Search Console API')}.</li>
   <li>${L('Press "Connect Google", choose the same account and tick both boxes. We only read, nothing can be changed.')}</li></ol>
   <div class="row2"><label class="af">Client ID<input id="stC" maxlength="160" autocomplete="off" placeholder="…apps.googleusercontent.com" value="${esc(s.client_id)}"></label><label class="af">Client secret${s.client_id ? ` · ${L('saved')} ✓` : ''}<input id="stE" type="password" maxlength="120" autocomplete="off"></label></div>`}
   <div class="row2"><label class="af">${L('Measurement ID (the counter on the website)')}<input id="stG" maxlength="24" placeholder="G-XXXXXXXXXX" value="${esc(s.ga_id)}"${dis}></label><label class="af">${L('Property ID (only digits)')}<input id="stP" maxlength="15" inputmode="numeric" placeholder="123456789" value="${esc(s.ga_property)}"${dis}></label></div>
   ${own ? `<div class="qk"><button type="button" class="btn sm${s.client_id && !s.connected ? ' ghost' : ''}" id="stV">${L('Save')}</button>${s.client_id && !s.connected ? `<button type="button" class="btn sm" id="stN">${L('Connect Google')}</button>` : ''}</div>
   ${s.connected ? '' : `<details class="st-n"><summary>${L('Another way: a key file')}</summary><p class="small">${L('In 2026 Google often refuses new service accounts ("email not found"): this is a fault at Google. If it is fixed, give this email access:')} <b class="mono">${s.account ? esc(s.account) : L('it appears here after the upload')}</b>. ${stLink('https://analytics.google.com/', 'Google Analytics')}: ${L('Admin → Property access management → + → role Viewer.')} ${stLink('https://search.google.com/search-console/users', 'Search Console')}: ${L('Settings → Users and permissions → Add user → Full.')}</p>
   <label class="af">${L('Key file (.json)')}${s.account ? ` · ${L('uploaded')} ✓` : ''}<input type="file" id="stK" accept=".json,application/json"></label>${s.account ? `<p class="qk"><button type="button" class="btn sm ghost" id="stX">${L('Remove the key')}</button></p>` : ''}</details>`}` : ''}</details>`;
}
function statsDraw() {
  const s = ST.set, ga = ST.rep.ga, g = ST.rep.search;
  return `${statsBar()}
  <h3 class="st-h">${L('Visitors on the website')}</h3>${!s.ga_id ? `<p class="warn small">${L('The counter is not on the website yet: enter the Measurement ID below.')}</p>` : ''}${ga.error ? statsErr(ga.error) : statsVisitors(ga)}
  <h3 class="st-h">${L('Google search')}</h3>${g.error ? statsErr(g.error) : statsSearch(g)}
  ${statsSetup(s)}`;
}
async function statsLoad() {
  const q = new URLSearchParams(location.search).get('google'); // back from Google after "Connect Google"
  if (q) { history.replaceState(null, '', location.pathname + '#stats'); ST.setup = q !== 'ok'; if (ST_BACK[q]) toast(L(ST_BACK[q])); }
  [ST.set, ST.rep] = await Promise.all([api('/api/admin/stats'), api('/api/admin/stats/report' + (ST.pick ? '?' + new URLSearchParams(ST.pick) : ''))]);
}
const STATS = {
  title: 'Statistics', sub: 'Visitors from Google Analytics and searches from Google Search Console.', load: statsLoad, draw: statsDraw,
  bind() {
    const again = async f => { $('#ed').classList.add('st-w'); try { await f(); await statsLoad(); } catch (x) { toast(L(x.message)); } $('#ed')?.classList.remove('st-w'); if (cur === 'stats') redraw(); };
    const show = (from, to) => { ST.pick = { from, to }; close(); again(async () => { }); };
    const pop = $('#stCal'), btn = $('#stD'), out = e => { if (!pop.isConnected) return document.removeEventListener('pointerdown', out); if (!e.target.closest('.st-pick')) close(); };
    const close = back => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', out); if (back) btn.focus(); };
    const calendar = focus => {
      const r = ST.rep, c = ST.cal; pop.innerHTML = stCal(); if (focus) $('#stCal ' + focus)?.focus();
      $$('#stCal [data-m]').forEach(b => b.onclick = () => { c.m = stNext(c.m, +b.dataset.m); calendar(`[data-m="${b.dataset.m}"]`); });
      $$('#stCal [data-a]').forEach(b => b.onclick = () => show(b.dataset.a, b.dataset.b));
      $$('#stCal [data-d]').forEach(b => {
        b.onclick = () => {
          const d = b.dataset.d; if (c.b) { c.a = d; c.b = null; return calendar(`[data-d="${d}"]`); }
          const [from, to] = d < c.a ? [d, c.a] : [c.a, d]; if (stAdd(from, 365) < to) return toast(L('Choose one year or less.')); show(from, to);
        };
        b.onpointerenter = () => { if (!c.b) $$('#stCal [data-d]').forEach(x => x.classList.toggle('in', !x.disabled && (x.dataset.d > c.a ? x.dataset.d <= b.dataset.d : x.dataset.d < c.a && x.dataset.d >= b.dataset.d))); };
      });
    };
    btn.onclick = () => { if (!pop.hidden) return close(); ST.cal = { m: stMonth(ST.rep.to), a: ST.rep.from, b: ST.rep.to }; pop.hidden = false; btn.setAttribute('aria-expanded', 'true'); calendar(); document.addEventListener('pointerdown', out); };
    $('.st-pick').onkeydown = e => { if (e.key === 'Escape' && !pop.hidden) close(true); };
    $$('[data-move]').forEach(b => b.onclick = () => { const r = ST.rep, n = r.days * b.dataset.move, to = stAdd(r.to, n) > r.today ? r.today : stAdd(r.to, n); show(stAdd(to, 1 - r.days), to); });
    $$('[data-more]').forEach(b => b.onclick = () => { const open = b.parentElement.classList.toggle('cut') === false; b.setAttribute('aria-expanded', open); b.textContent = open ? L('Show less') : b.dataset.more; });
    $$('[data-more]').forEach(b => { b.dataset.more = b.textContent; });
    const plot = $('.st-p'); if (plot) {
      const tip = $('.st-tip'), days = ST.rep.ga.days, off = () => { tip.hidden = true; $$('.st-p .on').forEach(x => x.classList.remove('on')); };
      plot.onpointermove = plot.onpointerdown = e => {
        const r = plot.getBoundingClientRect(), i = Math.min(days.length - 1, Math.max(0, Math.floor((e.clientX - r.left) / r.width * days.length))), d = days[i], col = $(`[data-day="${i}"]`);
        off(); col.classList.add('on'); tip.hidden = false; tip.innerHTML = `<b>${stNum(d[1])}</b> ${L('visitors')}, ${stNum(d[2])} ${L('visits')}<br>${stDay(d[0])}`;
        tip.style.left = Math.min(Math.max(0, col.offsetLeft + col.offsetWidth / 2 - tip.offsetWidth / 2), r.width - tip.offsetWidth) + 'px';
      };
      plot.onpointerleave = off;
    }
    const i = $('#stI'); if (i) i.onclick = async () => { ST.busy = true; redraw(); try { ST.idx = await api('/api/admin/stats/index'); } catch (x) { toast(L(ST_ERR[x.message] || x.message)); } ST.busy = false; if (cur === 'stats') redraw(); };
    $('#stS').ontoggle = e => { if (e.target.id === 'stS') ST.setup = e.target.open; };
    const send = extra => again(async () => { ST.setup = true; await api('/api/admin/stats', { method: 'PUT', body: { ga_id: $('#stG').value, ga_property: $('#stP').value, ...extra } }); ST.idx = null; toast(L('Saved.')); });
    const v = $('#stV'); if (v) v.onclick = async () => { const f = $('#stK')?.files[0], b = $('#stC') ? { client_id: $('#stC').value, client_secret: $('#stE').value } : {}; if (f && f.size > 20000) return toast(L('This is not the key file. Choose the .json file that Google downloaded.')); send(f ? { ...b, key: await f.text() } : b); };
    const n = $('#stN'); if (n) n.onclick = async () => { n.disabled = true; try { location.href = (await api('/api/admin/stats/google', { method: 'POST', body: {} })).url; } catch (x) { toast(L(x.message)); n.disabled = false; } };
    const o = $('#stO'); if (o) o.onclick = () => { if (confirm(L('Disconnect Google? The statistics here will stop until you connect again.'))) send({ disconnect: true }); };
    const x = $('#stX'); if (x) x.onclick = () => { if (confirm(L('Remove the key? The statistics here will stop until you upload a new one.'))) send({ key: null }); };
  },
};
Object.assign(ADMIN_RU, {
  'Statistics': 'Статистика', 'Visitors from Google Analytics and searches from Google Search Console.': 'Посетители из Google Analytics и поиск из Google Search Console.',
  'Not connected yet. Follow the steps below.': 'Ещё не подключено. Сделайте шаги внизу.', 'Enter the Property ID below.': 'Впишите внизу Property ID.', 'The service is off in Google Cloud. Turn it on (links below) and wait 5 minutes.': 'Сервис выключен в Google Cloud. Включите его (ссылки внизу) и подождите 5 минут.', 'Google does not let us in: the connected account has no access. Connect the account that owns the statistics and check the Property ID.': 'Google не даёт доступ: у подключённого аккаунта нет прав. Подключите аккаунт, где находится статистика, и проверьте Property ID.',
  'Google ended the connection. Press "Connect Google" below once more.': 'Google закончил подключение. Нажмите внизу «Подключить Google» ещё раз.', 'Google is connected.': 'Google подключён.', 'Google was not connected: the permission was not given.': 'Google не подключён: разрешение не дано.', 'Google was not connected: tick both boxes (Analytics and Search Console) and try again.': 'Google не подключён: поставьте обе галочки (Analytics и Search Console) и повторите.', 'The sign-in took too long. Press "Connect Google" once more.': 'Вход занял слишком много времени. Нажмите «Подключить Google» ещё раз.', 'Google does not accept the Client ID or the Client secret. Copy them once more.': 'Google не принимает Client ID или Client secret. Скопируйте их ещё раз.',
  'The Client ID ends with .apps.googleusercontent.com.': 'Client ID заканчивается на .apps.googleusercontent.com.', 'The Client secret is not complete. Copy it once more.': 'Client secret неполный. Скопируйте его ещё раз.', 'Enter the Client secret too.': 'Впишите и Client secret.', 'Save the Client ID and the Client secret first.': 'Сначала сохраните Client ID и Client secret.',
  'On the website now': 'Сейчас на сайте', 'in the last 30 minutes': 'за последние 30 минут', 'New visitors': 'Новые посетители', 'Average visit, minutes': 'Средний визит, минут', 'Visitors by day': 'Посетители по дням', 'Show as a table': 'Показать таблицей', 'Day': 'День', 'visitors': 'посетителей', 'visits': 'визитов',
  'Show all': 'Показать все', 'Show less': 'Свернуть', 'Today': 'Сегодня', 'Yesterday': 'Вчера', 'This week': 'Эта неделя', 'This month': 'Этот месяц', 'Last month': 'Прошлый месяц', 'This year': 'Этот год', 'Earlier month': 'Месяц раньше', 'Later month': 'Месяц позже', 'Earlier days': 'Раньше', 'Later days': 'Позже', 'Choose the days': 'Выберите дни',
  'Press the first day, then the last day.': 'Нажмите первый день, потом последний.', 'Now press the last day.': 'Теперь нажмите последний день.', 'Compared with': 'Сравниваем с', 'Choose one year or less.': 'Выберите один год или меньше.', 'Choose the dates once more.': 'Выберите даты ещё раз.',
  'What they did on the website': 'Что делали на сайте', 'Actions': 'Действия', 'times': 'раз', 'views': 'просмотров', 'Fences they looked at': 'Какие заборы смотрели', 'Websites': 'С каких сайтов', 'Devices': 'Устройства', 'Google is asked about every page one by one, it takes up to a minute.': 'Спрашиваем Google про каждую страницу по очереди, это до одной минуты.',
  'Phone or computer': 'Телефон или компьютер', 'Device': 'Устройство', 'Phone': 'Телефон', 'Computer': 'Компьютер', 'Tablet': 'Планшет', 'What they were interested in': 'Какие заборы смотрели', 'Fence': 'Забор', 'From which websites': 'С каких сайтов', 'Website': 'Сайт', 'Cities': 'Города', 'City': 'Город', 'System': 'Система', 'Browser': 'Браузер', 'Video websites': 'Видеосайты',
  'Google adds the newest visits with a delay, sometimes up to a day. Visits from a browser where this panel was opened are not counted.': 'Самые новые визиты Google добавляет с задержкой, иногда до суток. Визиты из браузера, где открывали эту админку, не считаются.',
  'What people typed into Google': 'Что люди вводили в Google', 'Google does not show very rare searches, so the list can be shorter than the totals above.': 'Очень редкие запросы Google не показывает, поэтому список может быть короче, чем общие числа выше.', 'Search from a phone or a computer': 'Искали с телефона или компьютера',
  'Home page': 'Главная страница', 'Opened the calculator': 'Открыли калькулятор', 'Chose a color': 'Выбирали цвет', 'Looked for their state': 'Искали свой штат', 'Watched a video of our work': 'Смотрели видео наших работ',
  'connected': 'подключено', 'Connect Google': 'Подключить Google', 'Disconnect Google': 'Отключить Google', 'Disconnect Google? The statistics here will stop until you connect again.': 'Отключить Google? Статистика здесь не будет работать, пока вы не подключите его снова.', 'Another way: a key file': 'Другой способ: файл-ключ',
  'Open this Google page': 'Откройте эту страницу Google', 'from the account that owns the statistics. Application type: Web application. In "Authorized redirect URIs" add this address:': 'из аккаунта, где находится статистика. Application type: Web application. В «Authorized redirect URIs» добавьте этот адрес:', 'Agree to the rules and press Continue.': 'Согласитесь с правилами и нажмите Continue.', 'Copy the Client ID and the Client secret from Google into the fields below and press Save. Show the secret to nobody.': 'Скопируйте Client ID и Client secret из Google в поля внизу и нажмите «Сохранить». Secret никому не показывайте.', 'Press "Connect Google", choose the same account and tick both boxes. We only read, nothing can be changed.': 'Нажмите «Подключить Google», выберите тот же аккаунт и поставьте обе галочки. Мы только читаем, изменить ничего нельзя.',
  'In 2026 Google often refuses new service accounts ("email not found"): this is a fault at Google. If it is fixed, give this email access:': 'В 2026 году Google часто не принимает новые служебные аккаунты («email not found»): это сбой у Google. Если его исправят, дайте доступ этому email:',
  'Google did not answer. Try again in a minute.': 'Google не ответил. Попробуйте через минуту.', 'Google returned an error. Try again later.': 'Google вернул ошибку. Попробуйте позже.', 'Google does not accept the key file. Make a new key and upload it.': 'Google не принимает файл-ключ. Сделайте новый ключ и загрузите его.',
  'Quote requests sent': 'Отправили заявку', 'Contractor applications': 'Заявки подрядчиков', 'Pressed a Quote button': 'Нажали кнопку Quote', 'Used the calculator': 'Посчитали в калькуляторе',
  'Google and other search': 'Google и другой поиск', 'Typed the address': 'Прямой заход', 'Links on other websites': 'Ссылки с других сайтов', 'Social networks': 'Соцсети', 'Search ads': 'Реклама в поиске', 'Social ads': 'Реклама в соцсетях', 'Unknown': 'Неизвестно', 'AI assistants': 'ИИ-помощники',
  'before': 'раньше', 'no earlier data': 'раньше данных нет', 'No data yet.': 'Данных пока нет.', 'Visitors on the website': 'Посетители сайта', 'The counter is not on the website yet: enter the Measurement ID below.': 'Счётчика на сайте ещё нет: впишите внизу Measurement ID.',
  'Visitors': 'Посетители', 'Visits': 'Визиты', 'Pages viewed': 'Просмотры страниц', 'What visitors did': 'Что делали', 'Action': 'Действие', 'Times': 'Раз', 'Where they came from': 'Откуда пришли', 'Source': 'Источник', 'Page': 'Страница', 'Views': 'Просмотры', 'States and regions': 'Штаты и регионы', 'Region': 'Регион',
  'Google search': 'Поиск Google', 'Shown in Google': 'Показы в Google', 'Clicks to the website': 'Переходы на сайт', 'Average position': 'Средняя позиция', 'Position 1 is the top of Google. Google adds data with a delay of 2 to 3 days.': 'Позиция 1 это самый верх Google. Данные приходят с задержкой 2–3 дня.',
  'Search': 'Запрос', 'Shown': 'Показы', 'Clicks': 'Переходы', 'Position': 'Позиция', 'Our pages in search': 'Наши страницы в поиске', 'Is every page in Google?': 'Все ли страницы есть в Google?', 'In Google': 'Есть в Google', 'Google says': 'Ответ Google', 'Check all pages': 'Проверить все страницы', 'Asking Google, up to a minute…': 'Спрашиваю Google, до минуты…',
  'Submitted and indexed': 'В поиске', 'Indexed, not submitted in sitemap': 'В поиске', 'Crawled - currently not indexed': 'Google видел, но пока не добавил', 'Discovered - currently not indexed': 'Google знает, но ещё не смотрел', 'URL is unknown to Google': 'Google ещё не знает эту страницу',
  'Connection to Google': 'Подключение к Google', 'Turn on both services in the same Google project, press Enable in each:': 'Включите оба сервиса в том же проекте Google, в каждом нажмите Enable:',
  'it appears here after the upload': 'появится здесь после загрузки файла', 'Admin → Property access management → + → role Viewer.': 'Admin → Property access management → + → роль Viewer.', 'Settings → Users and permissions → Add user → Full.': 'Settings → Users and permissions → Add user → Full.',
  'Measurement ID (the counter on the website)': 'Measurement ID (счётчик на сайте)', 'Property ID (only digits)': 'Property ID (только цифры)', 'Key file (.json)': 'Файл-ключ (.json)', 'uploaded': 'загружен', 'Remove the key': 'Удалить ключ', 'Remove the key? The statistics here will stop until you upload a new one.': 'Удалить ключ? Статистика здесь не будет работать, пока вы не загрузите новый.',
  'This is not the key file. Choose the .json file that Google downloaded.': 'Это не файл-ключ. Выберите файл .json, который скачал Google.', 'The Measurement ID looks like G-XXXXXXXXXX.': 'Measurement ID выглядит так: G-XXXXXXXXXX.', 'The Property ID has only digits.': 'В Property ID только цифры.', 'Only the owner can change this.': 'Менять это может только владелец.',
});

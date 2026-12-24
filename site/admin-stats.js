/* "Statistics" in the admin panel: visitors (Google Analytics) and Google search (Search Console). Loaded before admin.js. */
'use strict';
try { localStorage.setItem('fs-team', '1'); } catch (e) { } // visits from this browser are ours: they are not counted
const ST = { days: 28, set: null, rep: null, idx: null, busy: false, setup: false };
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
const stDay = d => new Date(d + 'T12:00:00').toLocaleDateString(LANG === 'ru' ? 'ru-RU' : 'en-US', { day: 'numeric', month: 'short' });
const stLabel = k => L(ST_DEV[k] ?? k);
function statsTile(name, now, was, fmt = stNum, lower) {
  const d = now - was, good = lower ? d < 0 : d > 0;
  return `<div class="st-t"><span>${L(name)}</span><b>${now || !lower ? fmt(now) : '—'}</b><small class="${d && was ? (good ? 'up' : 'down') : ''}">${was ? `${L('before')}: ${fmt(was)}` : L('no earlier data')}</small></div>`;
}
const statsTable = (head, rows) => rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${head.map((h, i) => `<th${i ? ' class="ta-r"' : ''}>${L(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${i ? ' class="ta-r"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="mute small">${L('No data yet.')}</p>`;
/* A list with a bar under each name. all = the whole: then the share in % is shown too. */
function statsBars(title, head, rows, all) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return `<div><h4>${L(title)}</h4>${rows.length ? `<div class="tbl-wrap"><table class="tbl st-l"><thead><tr><th>${L(head[0])}</th><th class="ta-r">${L(head[1])}</th>${all ? '<th class="ta-r">%</th>' : ''}</tr></thead><tbody>${rows.map(([k, n]) => `<tr><td>${esc(k)}${n ? `<i style="width:${(n / max * 100).toFixed(1)}%"></i>` : ''}</td><td class="ta-r">${stNum(n)}</td>${all ? `<td class="ta-r">${Math.round(n / all * 100)}%</td>` : ''}</tr>`).join('')}</tbody></table></div>` : `<p class="mute small">${L('No data yet.')}</p>`}</div>`;
}
/* Visitors by day: one column a day, the numbers on hover and in the table below. */
function statsDays(days) {
  const max = Math.max(...days.map(d => d[1])), raw = Math.max(1, max / 4), ten = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].map(x => x * ten).find(x => x >= raw), top = Math.max(1, Math.ceil(max / step)) * step;
  const lines = []; for (let v = top; v >= 0; v -= step) lines.push(v);
  return `<h4>${L('Visitors by day')}</h4><div class="st-c" aria-hidden="true"><div class="st-y">${lines.map(v => `<span style="bottom:${v / top * 100}%">${stNum(v)}</span>`).join('')}</div>
   <div class="st-p">${lines.map(v => `<hr style="bottom:${v / top * 100}%">`).join('')}${days.map((d, i) => `<div data-day="${i}"><i style="height:${d[1] / top * 100}%"></i></div>`).join('')}<p class="st-tip" hidden></p></div>
   <div class="st-x">${[0, days.length >> 1, days.length - 1].map(i => `<span>${stDay(days[i][0])}</span>`).join('')}</div></div>
   <details class="st-n"><summary>${L('Show as a table')}</summary>${statsTable(['Day', 'Visitors', 'Visits'], [...days].reverse().map(d => [stDay(d[0]), stNum(d[1]), stNum(d[2])]))}</details>`;
}
const statsErr = e => `<p class="warn small">${L(ST_ERR[e] || e)}</p>`;
const stLink = (u, t) => `<a class="link" href="${u}" target="_blank" rel="noopener">${t}</a>`;
function statsVisitors(ga) {
  const n = ga.now, b = ga.before, v = n[1];
  return `<div class="st-g"><div class="st-t"><span>${L('On the website now')}</span><b>${stNum(ga.live)}</b><small>${L('in the last 30 minutes')}</small></div>${statsTile('Visitors', n[0], b[0])}${statsTile('New visitors', n[3], b[3])}${statsTile('Visits', v, b[1])}${statsTile('Pages viewed', n[2], b[2])}${statsTile('Average visit, minutes', n[4], b[4], stTime)}</div>
   ${statsDays(ga.days)}
   <div class="st-2">${statsBars('Phone or computer', ['Device', 'Visits'], ga.devices.map(([k, x]) => [stLabel(k), x]), v)}${statsBars('What they were interested in', ['Fence', 'Views'], ga.products)}
   ${statsBars('What visitors did', ['Action', 'Times'], ga.events.filter(([, x], i) => x || i < 4).map(([k, x]) => [L(ST_EV[k]), x]))}${statsBars('Pages', ['Page', 'Views'], ga.pages.map(([k, x]) => [k === '/' ? L('Home page') : k, x]), n[2])}
   ${statsBars('Where they came from', ['Source', 'Visits'], ga.channels.map(([k, x]) => [L(ST_CH[k] || k), x]), v)}${statsBars('From which websites', ['Website', 'Visits'], ga.sources.map(([k, x]) => [stLabel(k), x]), v)}
   ${statsBars('States and regions', ['Region', 'Visitors'], ga.regions.map(([k, x]) => [stLabel(k), x]), n[0])}${statsBars('Cities', ['City', 'Visitors'], ga.cities.map(([k, x]) => [stLabel(k), x]), n[0])}
   ${statsBars('System', ['System', 'Visits'], ga.systems.map(([k, x]) => [stLabel(k), x]), v)}${statsBars('Browser', ['Browser', 'Visits'], ga.browsers.map(([k, x]) => [stLabel(k), x]), v)}</div>
   <p class="mute small">${L('Google adds the newest visits with a delay, sometimes up to a day. Visits from a browser where this panel was opened are not counted.')}</p>`;
}
function statsSearch(g) {
  const pos = n => n.toFixed(1), rows = l => l.map(([k, c, i, p]) => [k, stNum(i), stNum(c), pos(p)]);
  return `<div class="st-g">${statsTile('Shown in Google', g.now[1], g.before[1])}${statsTile('Clicks to the website', g.now[0], g.before[0])}${statsTile('Average position', g.now[2], g.before[2], pos, true)}</div>
   <p class="mute small">${L('Position 1 is the top of Google. Google adds data with a delay of 2 to 3 days.')}</p>
   <h4>${L('What people typed into Google')}</h4>${statsTable(['Search', 'Shown', 'Clicks', 'Position'], rows(g.queries))}
   <p class="mute small">${L('Google does not show very rare searches, so the list can be shorter than the totals above.')}</p>
   <h4>${L('Search from a phone or a computer')}</h4>${statsTable(['Device', 'Shown', 'Clicks', 'Position'], rows(g.devices.map(([k, ...x]) => [stLabel(k), ...x])))}
   <h4>${L('Our pages in search')}</h4>${statsTable(['Page', 'Shown', 'Clicks', 'Position'], rows(g.pages))}
   <h4>${L('Is every page in Google?')}</h4>${ST.idx ? `<p class="note small">${L('In Google')}: ${ST.idx.pages.filter(x => x[1]).length} / ${ST.idx.pages.length}</p>${statsTable(['Page', 'In Google', 'Google says'], ST.idx.pages.map(x => [x[0], x[1] ? '✓' : x[1] === null ? '?' : '—', L(ST_ERR[x[2]] || x[2])]))}` : `<button type="button" class="btn sm ghost" id="stI"${ST.busy ? ' disabled' : ''}>${L(ST.busy ? 'Asking Google, up to a minute…' : 'Check all pages')}</button>`}`;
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
  return `<div class="qk" style="margin:0 0 14px">${[7, 28, 90].map(d => `<button type="button" class="chip" data-sd="${d}" aria-pressed="${d === ST.days}">${d} ${L('days')}</button>`).join('')}</div>
  <div class="panel"><h3>${L('Visitors on the website')}</h3>${!s.ga_id ? `<p class="warn small">${L('The counter is not on the website yet: enter the Measurement ID below.')}</p>` : ''}${ga.error ? statsErr(ga.error) : statsVisitors(ga)}</div>
  <div class="panel"><h3>${L('Google search')}</h3>${g.error ? statsErr(g.error) : statsSearch(g)}</div>
  ${statsSetup(s)}`;
}
async function statsLoad() {
  const q = new URLSearchParams(location.search).get('google'); // back from Google after "Connect Google"
  if (q) { history.replaceState(null, '', location.pathname + '#stats'); ST.setup = q !== 'ok'; if (ST_BACK[q]) toast(L(ST_BACK[q])); }
  [ST.set, ST.rep] = await Promise.all([api('/api/admin/stats'), api('/api/admin/stats/report?days=' + ST.days)]);
}
const STATS = {
  title: 'Statistics', sub: 'Visitors from Google Analytics and searches from Google Search Console.', load: statsLoad, draw: statsDraw,
  bind() {
    const again = async f => { $('#ed').classList.add('st-w'); try { await f(); await statsLoad(); } catch (x) { toast(L(x.message)); } $('#ed')?.classList.remove('st-w'); if (cur === 'stats') redraw(); };
    $$('[data-sd]').forEach(b => b.onclick = () => { ST.days = +b.dataset.sd; $$('[data-sd]').forEach(x => x.setAttribute('aria-pressed', x === b)); again(async () => { }); });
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

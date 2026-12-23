/* "Statistics" in the admin panel: visitors (Google Analytics) and Google search (Search Console). Loaded before admin.js. */
'use strict';
try { localStorage.setItem('fs-team', '1'); } catch (e) { } // visits from this browser are ours: they are not counted
const ST = { days: 28, set: null, rep: null, idx: null, busy: false, setup: false };
const ST_ERR = {
  'no-key': 'Not connected yet. Follow the steps below.', 'no-property': 'Enter the Property ID below.',
  'api-off': 'The service is off in Google Cloud. Turn it on (step 1) and wait 5 minutes.', 'no-access': 'Google does not let us in. Add the email from step 3 and check the Property ID.' };
const ST_EV = { quote_request: 'Quote requests sent', contractor_apply: 'Contractor applications', start_quote: 'Pressed a Quote button', calc_calculated: 'Used the calculator' };
const ST_CH = { 'Organic Search': 'Google and other search', 'Direct': 'Typed the address', 'Referral': 'Links on other websites', 'Organic Social': 'Social networks', 'Paid Search': 'Search ads', 'Paid Social': 'Social ads', 'Email': 'Email', 'Unassigned': 'Unknown', 'AI Assistant': 'AI assistants' };
const stNum = n => Number(n || 0).toLocaleString('en-US');
function statsTile(name, now, was, fmt = stNum, lower) {
  const d = now - was, good = lower ? d < 0 : d > 0;
  return `<div class="st-t"><span>${L(name)}</span><b>${now || !lower ? fmt(now) : '—'}</b><small class="${d && was ? (good ? 'up' : 'down') : ''}">${was ? `${L('before')}: ${fmt(was)}` : L('no earlier data')}</small></div>`;
}
const statsTable = (head, rows) => rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${head.map((h, i) => `<th${i ? ' class="ta-r"' : ''}>${L(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${i ? ' class="ta-r"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="mute small">${L('No data yet.')}</p>`;
const statsErr = e => `<p class="warn small">${L(ST_ERR[e] || e)}</p>`;
function statsDraw() {
  const s = ST.set, r = ST.rep, ga = r && r.ga, g = r && r.search, own = ME.owner, dis = own ? '' : ' disabled', pos = n => n.toFixed(1);
  const ready = s.account, open = ST.setup || !ready || !s.ga_id;
  const link = (u, t) => `<a class="link" href="${u}" target="_blank" rel="noopener">${t}</a>`;
  return `<div class="qk" style="margin:0 0 14px">${[7, 28, 90].map(d => `<button type="button" class="chip" data-sd="${d}" aria-pressed="${d === ST.days}">${d} ${L('days')}</button>`).join('')}</div>
  <div class="panel"><h3>${L('Visitors on the website')}</h3>${!s.ga_id ? `<p class="warn small">${L('The counter is not on the website yet: enter the Measurement ID below.')}</p>` : ''}${!ga ? '' : ga.error ? statsErr(ga.error) : `
   <div class="st-g">${statsTile('Visitors', ga.now[0], ga.before[0])}${statsTile('Visits', ga.now[1], ga.before[1])}${statsTile('Pages viewed', ga.now[2], ga.before[2])}</div>
   <div class="st-2"><div><h4>${L('What visitors did')}</h4>${statsTable(['Action', 'Times'], ga.events.map(([k, n]) => [L(ST_EV[k]), stNum(n)]))}</div><div><h4>${L('Where they came from')}</h4>${statsTable(['Source', 'Visits'], ga.channels.map(([k, n]) => [L(ST_CH[k] || k), stNum(n)]))}</div>
   <div><h4>${L('Pages')}</h4>${statsTable(['Page', 'Views'], ga.pages.map(([k, n]) => [k, stNum(n)]))}</div><div><h4>${L('States and regions')}</h4>${statsTable(['Region', 'Visitors'], ga.regions.map(([k, n]) => [k === '(not set)' ? L('Unknown') : k, stNum(n)]))}</div></div>`}</div>
  <div class="panel"><h3>${L('Google search')}</h3>${!g ? '' : g.error ? statsErr(g.error) : `
   <div class="st-g">${statsTile('Shown in Google', g.now[1], g.before[1])}${statsTile('Clicks to the website', g.now[0], g.before[0])}${statsTile('Average position', g.now[2], g.before[2], pos, true)}</div>
   <p class="mute small">${L('Position 1 is the top of Google. Google adds data with a delay of 2 to 3 days.')}</p>
   <h4>${L('What people searched')}</h4>${statsTable(['Search', 'Shown', 'Clicks', 'Position'], g.queries.map(([k, c, i, p]) => [k, stNum(i), stNum(c), pos(p)]))}
   <h4>${L('Our pages in search')}</h4>${statsTable(['Page', 'Shown', 'Clicks', 'Position'], g.pages.map(([k, c, i, p]) => [k, stNum(i), stNum(c), pos(p)]))}
   <h4>${L('Is every page in Google?')}</h4>${ST.idx ? `<p class="note small">${L('In Google')}: ${ST.idx.pages.filter(x => x[1]).length} / ${ST.idx.pages.length}</p>${statsTable(['Page', 'In Google', 'Google says'], ST.idx.pages.map(x => [x[0], x[1] ? '✓' : x[1] === null ? '?' : '—', L(ST_ERR[x[2]] || x[2])]))}` : `<button type="button" class="btn sm ghost" id="stI"${ST.busy ? ' disabled' : ''}>${L(ST.busy ? 'Asking Google, up to a minute…' : 'Check all pages')}</button>`}`}</div>
  <details class="panel gm"${open ? ' open' : ''} id="stS"><summary>${L('Connection to Google')}</summary>
   <ol><li>${L('Turn on both services, press Enable in each:')} ${link('https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com', 'Google Analytics Data API')}, ${link('https://console.cloud.google.com/apis/library/searchconsole.googleapis.com', 'Google Search Console API')}.</li>
   <li>${link('https://console.cloud.google.com/iam-admin/serviceaccounts', L('Open Service Accounts'))}: ${L('Create service account → any name → Done. Open it → Keys → Add key → Create new key → JSON. A file is downloaded: upload it here and show it to nobody.')}</li>
   <li>${L('Give this email access:')} <b class="mono">${s.account ? esc(s.account) : L('it appears here after the upload')}</b>. ${link('https://analytics.google.com/', 'Google Analytics')}: ${L('Admin → Property access management → + → role Viewer.')} ${link('https://search.google.com/search-console/users', 'Search Console')}: ${L('Settings → Users and permissions → Add user → Full.')}</li></ol>
   <div class="row2"><label class="af">${L('Measurement ID (the counter on the website)')}<input id="stG" maxlength="24" placeholder="G-XXXXXXXXXX" value="${esc(s.ga_id)}"${dis}></label><label class="af">${L('Property ID (only digits)')}<input id="stP" maxlength="15" inputmode="numeric" placeholder="123456789" value="${esc(s.ga_property)}"${dis}></label></div>
   ${own ? `<label class="af">${L('Key file (.json)')}${s.account ? ` · ${L('uploaded')} ✓` : ''}<input type="file" id="stK" accept=".json,application/json"></label><div class="qk"><button type="button" class="btn sm" id="stV">${L('Save')}</button>${s.account ? `<button type="button" class="btn sm ghost" id="stX">${L('Remove the key')}</button>` : ''}</div>` : `<p class="note small">${L('Only the owner can change this.')}</p>`}</details>`;
}
async function statsLoad() { ST.set = await api('/api/admin/stats'); ST.rep = ST.set.account ? await api('/api/admin/stats/report?days=' + ST.days) : { ga: { error: 'no-key' }, search: { error: 'no-key' } }; }
const STATS = {
  title: 'Statistics', sub: 'Visitors from Google Analytics and searches from Google Search Console.', load: statsLoad, draw: statsDraw,
  bind() {
    const again = async f => { try { await f(); await statsLoad(); } catch (x) { toast(L(x.message)); } if (cur === 'stats') redraw(); };
    $$('[data-sd]').forEach(b => b.onclick = () => { ST.days = +b.dataset.sd; b.setAttribute('aria-pressed', 'true'); again(async () => { }); });
    const i = $('#stI'); if (i) i.onclick = async () => { ST.busy = true; redraw(); try { ST.idx = await api('/api/admin/stats/index'); } catch (x) { toast(L(ST_ERR[x.message] || x.message)); } ST.busy = false; if (cur === 'stats') redraw(); };
    $('#stS').ontoggle = e => { ST.setup = e.target.open; };
    const send = extra => again(async () => { ST.setup = true; await api('/api/admin/stats', { method: 'PUT', body: { ga_id: $('#stG').value, ga_property: $('#stP').value, ...extra } }); ST.idx = null; toast(L('Saved.')); });
    const v = $('#stV'); if (v) v.onclick = async () => { const f = $('#stK').files[0]; if (f && f.size > 20000) return toast(L('This is not the key file. Choose the .json file that Google downloaded.')); send(f ? { key: await f.text() } : {}); };
    const x = $('#stX'); if (x) x.onclick = () => { if (confirm(L('Remove the key? The statistics here will stop until you upload a new one.'))) send({ key: null }); };
  },
};
Object.assign(ADMIN_RU, {
  'Statistics': 'Статистика', 'Visitors from Google Analytics and searches from Google Search Console.': 'Посетители из Google Analytics и поиск из Google Search Console.',
  'Not connected yet. Follow the steps below.': 'Ещё не подключено. Сделайте шаги внизу.', 'Enter the Property ID below.': 'Впишите внизу Property ID.', 'The service is off in Google Cloud. Turn it on (step 1) and wait 5 minutes.': 'Сервис выключен в Google Cloud. Включите его (шаг 1) и подождите 5 минут.', 'Google does not let us in. Add the email from step 3 and check the Property ID.': 'Google не даёт доступ. Добавьте email из шага 3 и проверьте Property ID.',
  'Google did not answer. Try again in a minute.': 'Google не ответил. Попробуйте через минуту.', 'Google returned an error. Try again later.': 'Google вернул ошибку. Попробуйте позже.', 'Google does not accept the key file. Make a new key and upload it.': 'Google не принимает файл-ключ. Сделайте новый ключ и загрузите его.',
  'Quote requests sent': 'Отправили заявку', 'Contractor applications': 'Заявки подрядчиков', 'Pressed a Quote button': 'Нажали кнопку Quote', 'Used the calculator': 'Посчитали в калькуляторе',
  'Google and other search': 'Google и другой поиск', 'Typed the address': 'Прямой заход', 'Links on other websites': 'Ссылки с других сайтов', 'Social networks': 'Соцсети', 'Search ads': 'Реклама в поиске', 'Social ads': 'Реклама в соцсетях', 'Unknown': 'Неизвестно', 'AI assistants': 'ИИ-помощники',
  'before': 'раньше', 'no earlier data': 'раньше данных нет', 'No data yet.': 'Данных пока нет.', 'Visitors on the website': 'Посетители сайта', 'The counter is not on the website yet: enter the Measurement ID below.': 'Счётчика на сайте ещё нет: впишите внизу Measurement ID.',
  'Visitors': 'Посетители', 'Visits': 'Визиты', 'Pages viewed': 'Просмотры страниц', 'What visitors did': 'Что делали', 'Action': 'Действие', 'Times': 'Раз', 'Where they came from': 'Откуда пришли', 'Source': 'Источник', 'Page': 'Страница', 'Views': 'Просмотры', 'States and regions': 'Штаты и регионы', 'Region': 'Регион',
  'Google search': 'Поиск Google', 'Shown in Google': 'Показы в Google', 'Clicks to the website': 'Переходы на сайт', 'Average position': 'Средняя позиция', 'Position 1 is the top of Google. Google adds data with a delay of 2 to 3 days.': 'Позиция 1 это самый верх Google. Данные приходят с задержкой 2–3 дня.',
  'What people searched': 'Что люди искали', 'Search': 'Запрос', 'Shown': 'Показы', 'Clicks': 'Переходы', 'Position': 'Позиция', 'Our pages in search': 'Наши страницы в поиске', 'Is every page in Google?': 'Все ли страницы есть в Google?', 'In Google': 'Есть в Google', 'Google says': 'Ответ Google', 'Check all pages': 'Проверить все страницы', 'Asking Google, up to a minute…': 'Спрашиваю Google, до минуты…',
  'Submitted and indexed': 'В поиске', 'Indexed, not submitted in sitemap': 'В поиске', 'Crawled - currently not indexed': 'Google видел, но пока не добавил', 'Discovered - currently not indexed': 'Google знает, но ещё не смотрел', 'URL is unknown to Google': 'Google ещё не знает эту страницу',
  'Connection to Google': 'Подключение к Google', 'Turn on both services, press Enable in each:': 'Включите оба сервиса, в каждом нажмите Enable:', 'Open Service Accounts': 'Откройте Service Accounts', 'Create service account → any name → Done. Open it → Keys → Add key → Create new key → JSON. A file is downloaded: upload it here and show it to nobody.': 'Create service account → любое имя → Done. Откройте его → Keys → Add key → Create new key → JSON. Скачается файл: загрузите его здесь и никому не показывайте.',
  'Give this email access:': 'Дайте доступ этому email:', 'it appears here after the upload': 'появится здесь после загрузки файла', 'Admin → Property access management → + → role Viewer.': 'Admin → Property access management → + → роль Viewer.', 'Settings → Users and permissions → Add user → Full.': 'Settings → Users and permissions → Add user → Full.',
  'Measurement ID (the counter on the website)': 'Measurement ID (счётчик на сайте)', 'Property ID (only digits)': 'Property ID (только цифры)', 'Key file (.json)': 'Файл-ключ (.json)', 'uploaded': 'загружен', 'Remove the key': 'Удалить ключ', 'Remove the key? The statistics here will stop until you upload a new one.': 'Удалить ключ? Статистика здесь не будет работать, пока вы не загрузите новый.',
  'This is not the key file. Choose the .json file that Google downloaded.': 'Это не файл-ключ. Выберите файл .json, который скачал Google.', 'The Measurement ID looks like G-XXXXXXXXXX.': 'Measurement ID выглядит так: G-XXXXXXXXXX.', 'The Property ID has only digits.': 'В Property ID только цифры.', 'Only the owner can change this.': 'Менять это может только владелец.',
});

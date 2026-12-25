/* Google Analytics (visitors) and Search Console (Google search) for the admin panel, read-only.
   Two ways in. Main one: the owner presses "Connect Google" and signs in at Google (OAuth, read-only permissions).
   The other one: the key file of a Google service account. What Google gives us is kept next to the database and never sent back. */
import { createSign, createPrivateKey, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, rmSync, renameSync } from 'node:fs';

const bad = (msg, code = 400) => { throw Object.assign(new Error(msg), { code }); };
const HOSTS = { auth: 'https://accounts.google.com/o/oauth2/v2/auth', revoke: 'https://oauth2.googleapis.com/revoke', token: 'https://oauth2.googleapis.com/token', ga: 'https://analyticsdata.googleapis.com/v1beta', sc: 'https://www.googleapis.com/webmasters/v3', inspect: 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect' };
if (process.env.GOOGLE_TEST_URL) for (const k of Object.keys(HOSTS)) HOSTS[k] = process.env.GOOGLE_TEST_URL + k; // a pretend Google in the tests
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10); // '2026-12-25', -1 → '2026-12-24'
export const EVENTS = ['quote_request', 'contractor_apply', 'start_quote', 'calc_started', 'calc_calculated', 'select_color', 'state_pick', 'work_play'];
const SCOPES = ['https://www.googleapis.com/auth/analytics.readonly', 'https://www.googleapis.com/auth/webmasters.readonly']; // reading only

export function createStats({ keyFile, loginFile, setting, put, base, urls, names = () => ({}) }) {
  let token = null, cache = new Map(), zone = '', inspected = null, running = null, pending = null;
  const read = f => { try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; } catch { return null; } };
  const write = (f, d) => { writeFileSync(f + '.new', JSON.stringify(d), { mode: 0o600 }); renameSync(f + '.new', f); };
  const key = () => read(keyFile), login = () => read(loginFile), back = base + 'api/admin/stats/google';
  const forget = () => { token = null; inspected = null; zone = ''; cache.clear(); };
  const info = () => { const l = login(); return { ga_id: setting('ga_id'), ga_property: setting('ga_property'), account: key()?.client_email || '', client_id: l?.client_id || '', connected: !!l?.refresh_token, back }; };
  function saveKey(text) {
    let k; try { k = JSON.parse(text); } catch { }
    if (k?.type !== 'service_account' || !/^[^\s@]+@[\w.-]+\.gserviceaccount\.com$/.test(k.client_email || '')) bad('This is not the key file. Choose the .json file that Google downloaded.');
    try { createPrivateKey(k.private_key); } catch { bad('This is not the key file. Choose the .json file that Google downloaded.'); }
    write(keyFile, { type: k.type, client_email: k.client_email, private_key: k.private_key });
  }
  function save(b) {
    const id = String(b.ga_id ?? '').trim().toUpperCase(), prop = String(b.ga_property ?? '').trim();
    if (id && !/^G-[A-Z0-9]{4,20}$/.test(id)) bad('The Measurement ID looks like G-XXXXXXXXXX.');
    if (prop && !/^\d{5,15}$/.test(prop)) bad('The Property ID has only digits.');
    const client = String(b.client_id ?? '').trim(), secret = String(b.client_secret ?? '').trim(), was = login();
    if (client && !/^[\w-]{5,120}\.apps\.googleusercontent\.com$/.test(client)) bad('The Client ID ends with .apps.googleusercontent.com.');
    if (secret && !/^[\w-]{10,120}$/.test(secret)) bad('The Client secret is not complete. Copy it once more.');
    if (client && !secret && client !== was?.client_id) bad('Enter the Client secret too.');
    if (b.key) saveKey(String(b.key)); else if (b.key === null) rmSync(keyFile, { force: true });
    if (client && secret) write(loginFile, { client_id: client, client_secret: secret }); // a new pair: the owner presses "Connect Google" again
    if (b.disconnect && was) {
      if (was.refresh_token) fetch(HOSTS.revoke, { method: 'POST', body: new URLSearchParams({ token: was.refresh_token }), signal: AbortSignal.timeout(10000) }).catch(() => { });
      write(loginFile, { client_id: was.client_id, client_secret: was.client_secret });
    }
    put('ga_id', id); put('ga_property', prop); forget();
    return info();
  }
  // "Connect Google": the owner goes to Google, says yes there, and Google sends the browser back to us with a one-time code.
  function connect(who) {
    const l = login(); if (!l?.client_id) bad('Save the Client ID and the Client secret first.');
    pending = { who, state: randomBytes(24).toString('hex'), until: Date.now() + 15 * 6e4 };
    return HOSTS.auth + '?' + new URLSearchParams({ client_id: l.client_id, redirect_uri: back, response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent select_account', state: pending.state });
  }
  async function connected(who, q) {
    const p = pending, l = login();
    if (!l || !p || p.who !== who || p.until < Date.now() || q.get('state') !== p.state) return 'late'; // not started by this owner just now
    pending = null; if (!q.get('code')) return 'cancelled';
    let d; try { d = await form({ grant_type: 'authorization_code', code: q.get('code'), client_id: l.client_id, client_secret: l.client_secret, redirect_uri: back }); } catch (e) { return e.message === 'refused' ? 'secret' : 'failed'; }
    if (!SCOPES.every(s => String(d.scope).split(' ').includes(s))) return 'boxes'; // Google lets people untick a permission
    if (!d.refresh_token) return 'failed';
    write(loginFile, { ...l, refresh_token: d.refresh_token }); forget(); return 'ok';
  }
  async function call(url, body, headers = {}) {
    let r, d; try { r = await fetch(url, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), headers: { ...(body && !headers['Content-Type'] ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) }); d = await r.json(); }
    catch { bad('Google did not answer. Try again in a minute.', 502); }
    if (r.ok) return d;
    const t = JSON.stringify(d.error || d);
    if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project/.test(t)) bad('api-off', 502);
    if (r.status === 403 || r.status === 404) bad('no-access', 502);
    if (/invalid_grant|invalid_client/.test(t) || r.status === 401) bad('refused', 502);
    console.error('Google stats:', r.status, t.slice(0, 300)); bad('Google returned an error. Try again later.', 502);
  }
  const form = b => call(HOSTS.token, new URLSearchParams(b).toString(), { 'Content-Type': 'application/x-www-form-urlencoded' });
  async function pass() {
    if (token && token.until > Date.now()) return token.value;
    const l = login(), k = key(); let d;
    try {
      if (l?.refresh_token) d = await form({ grant_type: 'refresh_token', refresh_token: l.refresh_token, client_id: l.client_id, client_secret: l.client_secret });
      else if (k) {
        const t = Math.floor(Date.now() / 1000), head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: k.client_email, scope: SCOPES.join(' '), aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3600 });
        d = await form({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + createSign('RSA-SHA256').update(head).sign(k.private_key, 'base64url') });
      } else bad('no-key');
    } catch (e) { if (e.message !== 'refused') throw e; bad(l?.refresh_token ? 'ended' : 'Google does not accept the key file. Make a new key and upload it.', 502); }
    token = { value: d.access_token, until: Date.now() + 50 * 6e4 };
    return token.value;
  }
  async function google(url, body) {
    const ask = async () => call(url, body, { Authorization: 'Bearer ' + await pass() });
    try { return await ask(); } catch (e) { if (e.message !== 'refused') throw e; }
    token = null; try { return await ask(); } catch (e) { bad(e.message === 'refused' ? 'ended' : e.message, 502); } // the pass was cancelled: ask for a new one once
  }
  const ready = () => login()?.refresh_token || key() || bad('no-key');
  // "Today" is the day in the time zone of the statistics (USA), not of the server or of the person who looks. Google tells the zone; asked once.
  async function today() {
    const p = setting('ga_property');
    if (!zone && p) try {
      const z = (await google(`${HOSTS.ga}/properties/${p}:batchRunReports`, { requests: [{ dateRanges: [{ startDate: 'today', endDate: 'today' }], dimensions: [{ name: 'date' }], metrics: [{ name: 'activeUsers' }] }] })).reports?.[0]?.metadata?.timeZone;
      new Intl.DateTimeFormat('en-CA', { timeZone: z }); zone = z || '';
    } catch { }
    return new Date().toLocaleDateString('en-CA', { timeZone: zone || 'UTC' });
  }
  // The chosen days (from and to, both included) and the same number of days before them, to compare.
  function period(now, { from, to, days }) {
    const ok = d => /^\d{4}-\d\d-\d\d$/.test(d || '') && !Number.isNaN(Date.parse(d)) && add(d, 0) === d;
    if (from || to) { if (!ok(from) || !ok(to) || from > to || from > now) bad('Choose the dates once more.'); if (to > now) to = now; }
    else { to = now; from = add(now, 1 - (Number.isInteger(days) && days > 0 && days <= 366 ? days : 28)); }
    const n = Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1; if (n > 366) bad('Choose one year or less.');
    return { from, to, n, was: { from: add(from, -n), to: add(from, -1) } };
  }
  async function visitors({ from, to, n, was }) {
    ready(); const p = setting('ga_property'); if (!p) bad('no-property');
    const range = { startDate: from, endDate: to }, m = (...a) => a.map(name => ({ name }));
    const top = (dim, metric, limit, only) => ({ dateRanges: [range], dimensions: m(dim), metrics: m(metric), limit, orderBys: [{ metric: { metricName: metric }, desc: true }], ...(only ? { dimensionFilter: { filter: { fieldName: dim, ...only } } } : {}) });
    const at = `${HOSTS.ga}/properties/${p}`, ask = requests => google(at + ':batchRunReports', { requests }); // Google takes 5 reports at a time
    const [a, b, c, live] = await Promise.all([
      ask([{ dateRanges: [{ ...range, name: 'now' }, { startDate: was.from, endDate: was.to, name: 'before' }], metrics: m('activeUsers', 'sessions', 'screenPageViews', 'newUsers', 'averageSessionDuration') },
        top('sessionDefaultChannelGroup', 'sessions', 10), top('pagePath', 'screenPageViews', 15), top('region', 'activeUsers', 15), top('eventName', 'eventCount', 20, { inListFilter: { values: EVENTS } })]),
      ask([{ dateRanges: [range], dimensions: m('date'), metrics: m('activeUsers', 'sessions'), limit: 400, orderBys: [{ dimension: { dimensionName: 'date' } }] },
        top('deviceCategory', 'sessions', 6), top('operatingSystem', 'sessions', 8), top('browser', 'sessions', 8), top('pagePathPlusQueryString', 'screenPageViews', 250, { stringFilter: { matchType: 'BEGINS_WITH', value: '/product.html?' } })]),
      ask([top('sessionSource', 'sessions', 10), top('city', 'activeUsers', 15)]),
      google(at + ':runRealtimeReport', { metrics: m('activeUsers') })]);
    const rows = (d, i) => (d.reports?.[i]?.rows || []).map(r => [r.dimensionValues?.[0]?.value || '', ...(r.metricValues || []).map(v => Number(v.value))]);
    const total = n => (rows(a, 0).find(r => r[0] === n) || [n, 0, 0, 0, 0, 0]).slice(1), ev = Object.fromEntries(rows(a, 4)), seen = new Map(), styles = new Map(), fence = names();
    for (const [d, ...v] of rows(b, 0)) seen.set(d, v);
    for (const [u, n] of rows(b, 4)) { const id = new URLSearchParams(u.split('?')[1]).get('style'), name = Object.hasOwn(fence, id || '') && fence[id]; if (name) styles.set(name, (styles.get(name) || 0) + n); }
    // Two names of the same thing are one line: the home page and its old address, the two ways Google says "unknown".
    const same = l => { const o = new Map(); for (const [k, n] of l) { const x = k === '/index.html' ? '/' : k || '(not set)'; o.set(x, (o.get(x) || 0) + n); } return [...o].sort((x, y) => y[1] - x[1]); };
    // Google leaves out the days without visits: put them back as zeros, so the chart shows every day.
    const byDay = []; for (let i = 0; i < n; i++) { const d = add(from, i); byDay.push([d, ...(seen.get(d.replace(/-/g, '')) || [0, 0])]); }
    return { now: total('now'), before: total('before'), live: Number(live.rows?.[0]?.metricValues?.[0]?.value || 0), days: byDay, devices: rows(b, 1), systems: rows(b, 2), browsers: rows(b, 3), products: [...styles].sort((x, y) => y[1] - x[1]).slice(0, 15),
      channels: rows(a, 1), sources: same(rows(c, 0)), pages: same(rows(a, 2)), regions: same(rows(a, 3)), cities: same(rows(c, 1)), events: EVENTS.map(e => [e, ev[e] || 0]) };
  }
  async function site() {
    const host = new URL(base).hostname, l = ((await google(HOSTS.sc + '/sites')).siteEntry || []).filter(s => s.permissionLevel !== 'siteUnverifiedUser').map(s => s.siteUrl);
    return ['sc-domain:' + host.replace(/^www\./, ''), base].find(u => l.includes(u)) || bad('no-access', 502);
  }
  async function search({ from, to, was }) {
    const s = HOSTS.sc + '/sites/' + encodeURIComponent(await site()), ask = (a, b, dimension) => google(s + '/searchAnalytics/query', { startDate: a, endDate: b, dataState: 'all', ...(dimension ? { dimensions: [dimension], rowLimit: 500 } : {}) });
    const [a, b, q, p, dev, maps] = await Promise.all([ask(from, to), ask(was.from, was.to), ask(from, to, 'query'), ask(from, to, 'page'), ask(from, to, 'device'), google(s + '/sitemaps')]);
    const row = r => [r.clicks || 0, r.impressions || 0, r.position || 0], list = (d, n) => (d.rows || []).map(r => [r.keys[0], ...row(r)]).sort((x, y) => y[1] - x[1] || y[2] - x[2]).slice(0, n); // most visits first, then most shown
    return { now: row(a.rows?.[0] || {}), before: row(b.rows?.[0] || {}), queries: list(q, 40), pages: list(p, 20).map(([u, ...x]) => [u.replace(base, '/'), ...x]), devices: list(dev, 5), sitemap: (maps.sitemap || []).map(x => ({ path: x.path, read: x.lastDownloaded || '', errors: Number(x.errors || 0) })) };
  }
  async function report(ask) {
    const on = login()?.refresh_token || key(), now = on ? await today() : new Date().toISOString().slice(0, 10), t = period(now, ask), id = t.from + t.to, about = { from: t.from, to: t.to, days: t.n, was: t.was, today: now };
    if (!on) return { ...about, ga: { error: 'no-key' }, search: { error: 'no-key' } };
    const hit = cache.get(id); if (hit && hit.until > Date.now()) return hit.data;
    const part = async f => { try { return await f(t); } catch (e) { return { error: e.message }; } };
    const [ga, sc] = await Promise.all([part(visitors), part(search)]), data = { ...about, ga, search: sc, at: new Date().toISOString() };
    if (cache.size > 40) cache.clear();
    if (!ga.error && !sc.error) cache.set(id, { data, until: Date.now() + 2 * 6e4 });
    return data;
  }
  // Which pages Google has: asked page by page (Google allows 2000 questions a day), the answer is kept for 6 hours.
  async function index() {
    if (inspected && inspected.until > Date.now()) return inspected.data;
    return running ||= (async () => {
      const s = await site(), list = urls(), out = [];
      const next = async () => { for (let i; (i = list.shift());) { try { const r = (await google(HOSTS.inspect, { inspectionUrl: base + i.u, siteUrl: s })).inspectionResult?.indexStatusResult || {}; out[i.n] = ['/' + i.u, r.verdict === 'PASS', r.coverageState || '', r.lastCrawlTime || '']; } catch (e) { out[i.n] = ['/' + i.u, null, e.message, '']; } } };
      await Promise.all([next(), next(), next(), next(), next()]);
      const data = { pages: out, at: new Date().toISOString() };
      if (out.every(x => x[1] !== null)) inspected = { data, until: Date.now() + 6 * 36e5 };
      return data;
    })().finally(() => { running = null; });
  }
  return { info, save, connect, connected, report, index };
}

/* The visitor counter on public pages. No global names here (no `var`): they would clash with the scripts of the page and stop them. Not loaded in the admin preview or in the browsers of our own team. */
export const gaTag = id => /^G-[A-Z0-9]+$/.test(id || '') ? `<script>try{if(window.top===window&&!localStorage.getItem('fs-team')){window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${id}',{allow_google_signals:false,allow_ad_personalization_signals:false});const s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=${id}';document.head.appendChild(s)}}catch(e){}</script>\n` : '';

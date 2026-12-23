/* Google Analytics (visitors) and Search Console (Google search) for the admin panel, read-only.
   The owner uploads the key file of a Google service account; it is kept next to the database and never sent back. */
import { createSign, createPrivateKey } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, rmSync, renameSync } from 'node:fs';

const bad = (msg, code = 400) => { throw Object.assign(new Error(msg), { code }); };
const HOSTS = { token: 'https://oauth2.googleapis.com/token', ga: 'https://analyticsdata.googleapis.com/v1beta', sc: 'https://www.googleapis.com/webmasters/v3', inspect: 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect' };
if (process.env.GOOGLE_TEST_URL) for (const k of Object.keys(HOSTS)) HOSTS[k] = process.env.GOOGLE_TEST_URL + k; // a pretend Google in the tests
const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
export const EVENTS = ['quote_request', 'contractor_apply', 'start_quote', 'calc_calculated'];

export function createStats({ keyFile, setting, put, base, urls }) {
  let token = null, cache = new Map(), inspected = null, running = null;
  const key = () => { try { return existsSync(keyFile) ? JSON.parse(readFileSync(keyFile, 'utf8')) : null; } catch { return null; } };
  const info = () => ({ ga_id: setting('ga_id'), ga_property: setting('ga_property'), account: key()?.client_email || '' });
  function saveKey(text) {
    let k; try { k = JSON.parse(text); } catch { }
    if (k?.type !== 'service_account' || !/^[^\s@]+@[\w.-]+\.gserviceaccount\.com$/.test(k.client_email || '')) bad('This is not the key file. Choose the .json file that Google downloaded.');
    try { createPrivateKey(k.private_key); } catch { bad('This is not the key file. Choose the .json file that Google downloaded.'); }
    writeFileSync(keyFile + '.new', JSON.stringify({ type: k.type, client_email: k.client_email, private_key: k.private_key }), { mode: 0o600 }); renameSync(keyFile + '.new', keyFile);
  }
  function save(b) {
    const id = String(b.ga_id ?? '').trim().toUpperCase(), prop = String(b.ga_property ?? '').trim();
    if (id && !/^G-[A-Z0-9]{4,20}$/.test(id)) bad('The Measurement ID looks like G-XXXXXXXXXX.');
    if (prop && !/^\d{5,15}$/.test(prop)) bad('The Property ID has only digits.');
    if (b.key) saveKey(String(b.key)); else if (b.key === null) rmSync(keyFile, { force: true });
    put('ga_id', id); put('ga_property', prop); token = null; inspected = null; cache.clear();
    return info();
  }
  async function call(url, body, headers = {}) {
    let r, d; try { r = await fetch(url, { method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(20000), headers: { ...(body && !headers['Content-Type'] ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body && (typeof body === 'string' ? body : JSON.stringify(body)) }); d = await r.json(); }
    catch { bad('Google did not answer. Try again in a minute.', 502); }
    if (r.ok) return d;
    const t = JSON.stringify(d.error || d);
    if (/SERVICE_DISABLED|accessNotConfigured|has not been used in project/.test(t)) bad('api-off', 502);
    if (r.status === 403 || r.status === 404) bad('no-access', 502);
    if (/invalid_grant|invalid_client/.test(t) || r.status === 401) bad('Google does not accept the key file. Make a new key and upload it.', 502);
    console.error('Google stats:', r.status, t.slice(0, 300)); bad('Google returned an error. Try again later.', 502);
  }
  async function google(url, body) {
    const k = key(); if (!k) bad('no-key');
    if (!token || token.until < Date.now()) {
      const t = Math.floor(Date.now() / 1000), head = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: k.client_email, scope: 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly', aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3600 });
      const d = await call(HOSTS.token, new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + createSign('RSA-SHA256').update(head).sign(k.private_key, 'base64url') }).toString(), { 'Content-Type': 'application/x-www-form-urlencoded' });
      token = { value: d.access_token, until: Date.now() + 50 * 6e4 };
    }
    return call(url, body, { Authorization: 'Bearer ' + token.value });
  }
  async function visitors(days) {
    if (!key()) bad('no-key'); const p = setting('ga_property'); if (!p) bad('no-property');
    const dateRanges = [{ startDate: `${days - 1}daysAgo`, endDate: 'today' }], m = (...a) => a.map(name => ({ name })), top = (dim, metric, limit) => ({ dateRanges, dimensions: m(dim), metrics: m(metric), limit, orderBys: [{ metric: { metricName: metric }, desc: true }] });
    const d = await google(`${HOSTS.ga}/properties/${p}:batchRunReports`, { requests: [
      { dateRanges: [{ ...dateRanges[0], name: 'now' }, { startDate: `${2 * days - 1}daysAgo`, endDate: `${days}daysAgo`, name: 'before' }], metrics: m('activeUsers', 'sessions', 'screenPageViews') },
      top('sessionDefaultChannelGroup', 'sessions', 8), top('pagePath', 'screenPageViews', 10), top('region', 'activeUsers', 10),
      { ...top('eventName', 'eventCount', 20), dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: EVENTS } } } }] });
    const rows = i => (d.reports?.[i]?.rows || []).map(r => [r.dimensionValues?.[0]?.value || '', ...(r.metricValues || []).map(v => Number(v.value))]);
    const total = n => (rows(0).find(r => r[0] === n) || [n, 0, 0, 0]).slice(1), ev = Object.fromEntries(rows(4));
    return { now: total('now'), before: total('before'), channels: rows(1), pages: rows(2), regions: rows(3), events: EVENTS.map(e => [e, ev[e] || 0]) };
  }
  async function site() {
    const host = new URL(base).hostname, l = ((await google(HOSTS.sc + '/sites')).siteEntry || []).filter(s => s.permissionLevel !== 'siteUnverifiedUser').map(s => s.siteUrl);
    return ['sc-domain:' + host.replace(/^www\./, ''), base].find(u => l.includes(u)) || bad('no-access', 502);
  }
  async function search(days) {
    const s = HOSTS.sc + '/sites/' + encodeURIComponent(await site()), ask = (from, to, dimensions) => google(s + '/searchAnalytics/query', { startDate: day(from), endDate: day(to), dataState: 'all', ...(dimensions ? { dimensions, rowLimit: 15 } : {}) });
    const [a, b, q, p, maps] = await Promise.all([ask(days - 1, 0), ask(2 * days - 1, days), ask(days - 1, 0, ['query']), ask(days - 1, 0, ['page']), google(s + '/sitemaps')]);
    const row = r => [r.clicks || 0, r.impressions || 0, r.position || 0], list = d => (d.rows || []).map(r => [r.keys[0], ...row(r)]);
    return { now: row(a.rows?.[0] || {}), before: row(b.rows?.[0] || {}), queries: list(q), pages: list(p).map(([u, ...x]) => [u.replace(base, '/'), ...x]), sitemap: (maps.sitemap || []).map(x => ({ path: x.path, read: x.lastDownloaded || '', errors: Number(x.errors || 0) })) };
  }
  async function report(days) {
    const hit = cache.get(days); if (hit && hit.until > Date.now()) return hit.data;
    const part = async f => { try { return await f(days); } catch (e) { return { error: e.message }; } };
    const [ga, sc] = await Promise.all([part(visitors), part(search)]), data = { days, ga, search: sc, at: new Date().toISOString() };
    if (!ga.error && !sc.error) cache.set(days, { data, until: Date.now() + 10 * 6e4 });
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
  return { info, save, report, index };
}

/* The visitor counter on public pages. Not loaded in the admin preview or in the browsers of our own team. */
export const gaTag = id => /^G-[A-Z0-9]+$/.test(id || '') ? `<script>try{if(window.top===window&&!localStorage.getItem('fs-team')){window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${id}',{allow_google_signals:false,allow_ad_personalization_signals:false});var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=${id}';document.head.appendChild(s)}}catch(e){}</script>\n` : '';

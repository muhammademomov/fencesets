// A pretend Google for the tests: checks the signed request and answers in the form of the real services.
import http from 'node:http';
import { generateKeyPairSync, createVerify } from 'node:crypto';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
export const keyFile = JSON.stringify({ type: 'service_account', client_email: 'stats@fence-test.iam.gserviceaccount.com', private_key: privateKey, private_key_id: 'x' });
export const state = { deny: '', asked: [], scope: 'https://www.googleapis.com/auth/analytics.readonly https://www.googleapis.com/auth/webmasters.readonly', revoked: false };
export const CLIENT = { client_id: '1234-abc.apps.googleusercontent.com', client_secret: 'pretend-' + 'client-word' };
const back = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10).replace(/-/g, '');
const rows = (...r) => ({ rows: r.map(([k, ...v]) => ({ dimensionValues: [{ value: k }], metricValues: v.map(x => ({ value: String(x) })) })) });
export const google = http.createServer(async (q, r) => {
  let b = ''; for await (const c of q) b += c;
  const out = (o, code = 200) => { r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); }, u = decodeURIComponent(q.url); state.asked.push(u);
  if (u === '/revoke') { state.revoked = true; return out({}); }
  if (u === '/token' && !b.includes('jwt-bearer')) { // the sign-in of the owner: a one-time code first, later the kept permission
    const f = Object.fromEntries(new URLSearchParams(b)); state.form = f;
    if (f.client_id !== CLIENT.client_id || f.client_secret !== CLIENT.client_secret) return out({ error: 'invalid_client' }, 401);
    if (f.grant_type === 'authorization_code' && f.code === 'CODE') return out({ access_token: 'T', refresh_token: 'KEEP', scope: state.scope });
    return f.grant_type === 'refresh_token' && f.refresh_token === 'KEEP' && !state.revoked ? out({ access_token: 'T' }) : out({ error: 'invalid_grant' }, 400);
  }
  if (u === '/token') { const [h, p, s] = new URLSearchParams(b).get('assertion').split('.'); return createVerify('RSA-SHA256').update(h + '.' + p).verify(publicKey, s, 'base64url') ? out({ access_token: 'T' }) : out({ error: 'invalid_grant' }, 400); }
  if (q.headers.authorization !== 'Bearer T') return out({ error: { code: 401 } }, 401);
  if (state.deny && u.startsWith(state.deny)) return out({ error: { code: 403, status: 'PERMISSION_DENIED' } }, 403);
  if (u === '/ga/properties/123456789:runRealtimeReport') return out({ rows: [{ metricValues: [{ value: '3' }] }] });
  if (u === '/ga/properties/123456789:batchRunReports') { // answers by the names in the question, as Google does
    const ask = JSON.parse(b).requests; if (ask.length > 5) return out({ error: { code: 400, message: 'too many' } }, 400);
    const two = ask.find(x => x.dateRanges.length === 2); if (two) state.ranges = two.dateRanges.map(x => [x.startDate, x.endDate]);
    const have = { sessionDefaultChannelGroup: rows(['Organic Search', 260], ['Direct', 170], ['Referral', 40]), pagePath: rows(['/', 400], ['/shop.html', 420], ['/index.html', 300]), region: rows(['Kentucky', 160], ['Arizona', 31], ['(not set)', 4], ['', 3]), eventName: rows(['quote_request', 9], ['start_quote', 44]),
      date: { ...rows([back(0), 5, 6], [back(2), 14, 15]), metadata: { timeZone: 'UTC' } }, deviceCategory: rows(['mobile', 371], ['desktop', 143], ['tablet', 16]), operatingSystem: rows(['iOS', 230], ['Android', 141], ['Windows', 120]), browser: rows(['Safari', 240], ['Chrome <b>', 200]),
      pagePathPlusQueryString: rows(['/product.html?style=liberty-privacy', 30], ['/product.html?style=heritage-privacy&color=Teak', 21], ['/product.html?style=liberty-privacy&height=6', 12], ['/product.html?style=__proto__', 99]), sessionSource: rows(['google', 250], ['(direct)', 170], ['chatgpt.com', 12]), city: rows(['Louisville', 90], ['(not set)', 11]) };
    return out({ reports: ask.map(q => q.dimensions ? have[q.dimensions[0].name] || {} : rows(['now', 412, 530, 1890, 350, 95.4], ['before', 300, 401, 1500, 280, 80])) });
  }
  if (u === '/sc/sites') return out({ siteEntry: [{ siteUrl: 'sc-domain:fencesets.com', permissionLevel: 'siteFullUser' }] });
  if (u.endsWith('/sitemaps')) return out({ sitemap: [{ path: 'https://www.fencesets.com/sitemap.xml', errors: '0' }] });
  if (u.endsWith('/searchAnalytics/query')) { const { startDate, endDate, dimensions } = JSON.parse(b), d = dimensions?.[0]; if (d === 'query') state.searched = [startDate, endDate]; return out({ rows: d === 'query' ? [{ keys: ['fence near me'], clicks: 0, impressions: 90, position: 40 }, { keys: ['composite fence kits <b>'], clicks: 12, impressions: 340, position: 14.2 }] : d === 'device' ? [{ keys: ['MOBILE'], clicks: 30, impressions: 1500, position: 17 }, { keys: ['DESKTOP'], clicks: 8, impressions: 600, position: 21 }] : d ? [{ keys: ['https://www.fencesets.com/shop.html'], clicks: 20, impressions: 800, position: 11 }] : [{ clicks: 38, impressions: 2100, position: 18.4 }] }); }
  if (u === '/inspect') { const p = JSON.parse(b).inspectionUrl; return out({ inspectionResult: { indexStatusResult: /product/.test(p) ? { verdict: 'NEUTRAL', coverageState: 'Discovered - currently not indexed' } : { verdict: 'PASS', coverageState: 'Submitted and indexed' } } }); }
  out({ error: { code: 404 } }, 404);
});

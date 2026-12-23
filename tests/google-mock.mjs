// A pretend Google for the tests: checks the signed request and answers in the form of the real services.
import http from 'node:http';
import { generateKeyPairSync, createVerify } from 'node:crypto';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
export const keyFile = JSON.stringify({ type: 'service_account', client_email: 'stats@fence-test.iam.gserviceaccount.com', private_key: privateKey, private_key_id: 'x' });
export const state = { deny: '', asked: [] };
const rows = (...r) => ({ rows: r.map(([k, ...v]) => ({ dimensionValues: [{ value: k }], metricValues: v.map(x => ({ value: String(x) })) })) });
export const google = http.createServer(async (q, r) => {
  let b = ''; for await (const c of q) b += c;
  const out = (o, code = 200) => { r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); }, u = decodeURIComponent(q.url); state.asked.push(u);
  if (u === '/token') { const [h, p, s] = new URLSearchParams(b).get('assertion').split('.'); return createVerify('RSA-SHA256').update(h + '.' + p).verify(publicKey, s, 'base64url') ? out({ access_token: 'T' }) : out({ error: 'invalid_grant' }, 400); }
  if (q.headers.authorization !== 'Bearer T') return out({ error: { code: 401 } }, 401);
  if (state.deny && u.startsWith(state.deny)) return out({ error: { code: 403, status: 'PERMISSION_DENIED' } }, 403);
  if (u.startsWith('/ga/properties/123456789:batchRunReports')) return out({ reports: [rows(['now', 412, 530, 1890], ['before', 300, 401, 1500]), rows(['Organic Search', 260], ['Direct', 170], ['Referral', 40]), rows(['/', 700], ['/shop.html', 420]), rows(['Kentucky', 160], ['Arizona', 31]), rows(['quote_request', 9], ['start_quote', 44])] });
  if (u === '/sc/sites') return out({ siteEntry: [{ siteUrl: 'sc-domain:fencesets.com', permissionLevel: 'siteFullUser' }] });
  if (u.endsWith('/sitemaps')) return out({ sitemap: [{ path: 'https://www.fencesets.com/sitemap.xml', errors: '0' }] });
  if (u.endsWith('/searchAnalytics/query')) { const d = JSON.parse(b).dimensions?.[0]; return out({ rows: d === 'query' ? [{ keys: ['composite fence kits <b>'], clicks: 12, impressions: 340, position: 14.2 }] : d ? [{ keys: ['https://www.fencesets.com/shop.html'], clicks: 20, impressions: 800, position: 11 }] : [{ clicks: 38, impressions: 2100, position: 18.4 }] }); }
  if (u === '/inspect') { const p = JSON.parse(b).inspectionUrl; return out({ inspectionResult: { indexStatusResult: /product/.test(p) ? { verdict: 'NEUTRAL', coverageState: 'Discovered - currently not indexed' } : { verdict: 'PASS', coverageState: 'Submitted and indexed' } } }); }
  out({ error: { code: 404 } }, 404);
});

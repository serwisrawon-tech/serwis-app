import 'server-only';
// Official Inter Cars API (docs.webapi.intercars.eu). Keys live only in Vercel:
// IC_CLIENT_ID, IC_CLIENT_SECRET, optional IC_SHIP_TO and IC_LOCATION.
const API = process.env.IC_API_URL || 'https://api.webapi.intercars.eu/ic';
const TOKEN = process.env.IC_TOKEN_URL || 'https://is.webapi.intercars.eu/oauth2/token';
export const icReady = () => !!(process.env.IC_CLIENT_ID && process.env.IC_CLIENT_SECRET);

let token = null; // { value, until }
async function getToken() {
  if (token && token.until > Date.now()) return token.value;
  const basic = Buffer.from(`${process.env.IC_CLIENT_ID}:${process.env.IC_CLIENT_SECRET}`).toString('base64');
  const r = await fetch(TOKEN, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(8000),
    headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: `Basic ${basic}` },
    body: 'grant_type=client_credentials&scope=allinone',
  });
  if (!r.ok) throw new Error(`ic_login_${r.status}`);
  const j = await r.json();
  token = { value: j.access_token, until: Date.now() + (Number(j.expires_in || 600) - 60) * 1000 };
  return token.value;
}
async function call(path, init = {}) {
  const r = await fetch(API + path, {
    ...init, cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: { accept: 'application/json', 'accept-language': 'pl', authorization: `Bearer ${await getToken()}`, ...init.headers },
  });
  if (r.status === 401) token = null;
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`ic_${r.status}`);
  return r.json();
}

// index -> [{ sku, no, name, brand, net, list, vat }], net = the workshop's own price
// known: spellings that worked before, e.g. "OP 641" when someone types op641
export async function icPrices(no, known = []) {
  let products = [];
  for (const q of [...new Set([...known, no.trim(), no.trim().toUpperCase(), no.toUpperCase().replace(/[^0-9A-Z]/g, '')])]) {
    products = (await call(`/catalog/products?index=${encodeURIComponent(q)}&pageSize=30`))?.products || [];
    if (products.length) break;
  }
  if (!products.length) return [];
  const quote = await call('/pricing/quote', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...(process.env.IC_SHIP_TO ? { shipTo: process.env.IC_SHIP_TO } : {}),
      ...(process.env.IC_LOCATION ? { location: process.env.IC_LOCATION.split(',').map((x) => x.trim()) } : {}),
      lines: products.map((p) => ({ sku: p.sku, quantity: 1 })),
    }),
  });
  const price = Object.fromEntries((quote?.lines || []).map((l) => [l.sku, l.price]));
  return products
    .map((p) => ({
      sku: p.sku, no: p.index || p.articleNumber || no, name: p.shortDescription || p.description || '', brand: p.brand || '',
      net: Number(price[p.sku]?.customerPriceNet ?? 0), list: Number(price[p.sku]?.listPriceNet ?? 0), vat: Number(price[p.sku]?.vatPercentage ?? 23),
    }))
    .filter((o) => o.net > 0)
    .sort((a, b) => a.net - b.net);
}

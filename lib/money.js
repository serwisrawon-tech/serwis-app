// Same formula as car_totals() in the database.
export function totals(jobs = [], parts = []) {
  let labour = 0, labourVat = 0, partsNet = 0, partsVat = 0, cost = 0;
  for (const j of jobs) {
    const p = j.job_prices || j.price || {};
    const n = Number(p.price_net || 0);
    labour += n;
    labourVat += (n * Number(p.vat_rate ?? 23)) / 100;
  }
  for (const p of parts) {
    const q = Number(p.qty || 1);
    partsNet += Number(p.sell_net || 0) * q;
    partsVat += (Number(p.sell_net || 0) * q * Number(p.vat_rate ?? 23)) / 100;
    cost += Number(p.buy_net || 0) * q;
  }
  const net = labour + partsNet;
  const vat = Math.round((labourVat + partsVat) * 100) / 100;
  return { labour, partsNet, net, vat, gross: Math.round((net + vat) * 100) / 100, cost, profit: net - cost };
}

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// what the worker gets for one finished job: % of the net labour price
export const shareAmount = (price, share) =>
  !share ? 0 : share.amount != null ? Number(share.amount) : round2((Number(price || 0) * Number(share.pct || 0)) / 100);

export const zl = (n, digits = 2) =>
  Number(n || 0).toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + ' zł';

export const gross = (net, vat) => Number(net || 0) * (1 + Number(vat || 0) / 100);

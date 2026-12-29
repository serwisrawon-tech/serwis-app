'use client';
import { sb } from '@/lib/supabase';
import { put, has } from '@/lib/cache';
import { carStatus, startOfDay } from '@/lib/work';

const ok = (r) => { if (r.error) throw r.error; return r.data || []; };
// optional extras: if one is missing (e.g. a database update not run yet) the screen still loads
const soft = (r) => { if (r.error) console.warn(r.error); return r.error ? [] : r.data || []; };

export async function fetchBoard() {
  const since = startOfDay().toISOString();
  const data = ok(await sb()
    .from('cars')
    .select('id, make, model, plate, created_at, closed_at, car_clients(name), jobs(id, dept, position, status, assignee, waiting_since), issues(id, status), car_parts(id, status, name)')
    .or(`closed_at.is.null,closed_at.gte.${since}`)
    .order('created_at', { ascending: false }));
  return data.map((c) => ({ ...c, st: carStatus(c, c.jobs, c.issues) }));
}

export const RANGES = { today: 1, week: 7, month: 30 };
export async function fetchReport(range) {
  const days = RANGES[range];
  const since = startOfDay();
  since.setDate(since.getDate() - (days - 1));
  const iso = since.toISOString();
  const day = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;
  const [closed, received, done, working, techs, pays, expenses, adj] = await Promise.all([
    sb().from('cars').select('id, make, model, plate, closed_at, pay_method, paid_gross, jobs(dept, job_prices(price_net, vat_rate), job_shares(pct, amount)), car_parts(sell_net, buy_net, qty, vat_rate)')
      .gte('closed_at', iso).order('closed_at', { ascending: false }),
    sb().from('cars').select('id', { count: 'exact', head: true }).gte('created_at', iso),
    sb().from('jobs').select('id, assignee, minutes').eq('status', 'done').gte('finished_at', iso),
    sb().from('jobs').select('assignee, waiting_since').eq('status', 'work'),
    sb().from('profiles').select('id, full_name, dept, active').eq('role', 'tech').order('full_name'),
    sb().from('car_payments').select('id, kind, amount, amount_net, method, note, deduct_share, created_at, cars(id, make, model, plate)').gte('created_at', iso).order('created_at', { ascending: false }),
    sb().from('expenses').select('category, amount_gross, vat_rate').gte('spent_on', day),
    sb().from('worker_adjustments').select('amount').gte('created_at', iso),
  ]);
  return {
    days, since, closed: ok(closed), received: received.count || 0, done: ok(done), working: ok(working), techs: ok(techs).filter((x) => x.active),
    pays: soft(pays), expenses: soft(expenses), adj: soft(adj),
  };
}

export const fetchServices = async () =>
  ok(await sb().from('services').select('id, name_pl, name_ru, name_uz, dept').eq('active', true).order('sort').order('name_pl'));
export const fetchTechs = async () =>
  ok(await sb().from('profiles').select('id, full_name, dept').eq('role', 'tech').eq('active', true).order('full_name'));

// after the first screen is shown, quietly load what the other main tabs need
export function preloadStaff() {
  const get = (key, fn) => has(key) || fn().then((v) => has(key) || put(key, v)).catch(() => {});
  get('board', fetchBoard);
  get('report:today', () => fetchReport('today'));
  get('services', fetchServices);
  get('techs', fetchTechs);
}

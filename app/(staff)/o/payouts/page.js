'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { useStored } from '@/lib/cache';
import { useMe } from '@/components/Me';
import { toast } from '@/components/ui';
import { deptName, jobTitle, locale } from '@/lib/i18n';
import { shareAmount, zl, round2 } from '@/lib/money';
import { startOfDay } from '@/lib/work';

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // local date
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

// first and last day of each preset, both included
function preset(k) {
  const t = startOfDay();
  const mon = addDays(t, -((t.getDay() + 6) % 7));
  if (k === 'this_week') return [mon, addDays(mon, 6)];
  if (k === 'last_week') return [addDays(mon, -7), addDays(mon, -1)];
  const shift = k === 'last_month' ? -1 : 0;
  return [new Date(t.getFullYear(), t.getMonth() + shift, 1), new Date(t.getFullYear(), t.getMonth() + shift + 1, 0)];
}
const PRESETS = ['this_week', 'last_week', 'this_month', 'last_month'];
const COLS = 'job_id, user_id, pct, amount, payout_id, jobs!inner(title, services(name_pl, name_ru, name_uz), job_prices(price_net), cars!inner(id, make, model, plate, closed_at))';

export default function Payouts() {
  const { me, lang, T } = useMe();
  const [range, setRange] = useState(() => preset('this_week').map(iso));
  const [open, setOpen] = useState(null);
  const [ask, setAsk] = useState(null); // { id, amount, note }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [from, to] = range;
  const [d, setD] = useStored(`pay2:${from}:${to}`);
  const valid = from && to && from <= to;

  const load = useCallback(async () => {
    if (!valid) return;
    const a = parse(from).toISOString();
    const b = addDays(parse(to), 1).toISOString();
    const res = await Promise.all([
      sb().from('profiles').select('id, full_name, dept, active').eq('role', 'tech').order('full_name'),
      sb().from('worker_shares').select('user_id, pct'),
      sb().rpc('worker_balances'),
      sb().from('job_shares').select(COLS).gte('jobs.cars.closed_at', a).lt('jobs.cars.closed_at', b),
      sb().from('job_shares').select(COLS).is('jobs.cars.closed_at', null),
      sb().from('payouts').select('id, user_id, amount, jobs_count, paid_at, period_from, period_to, note').order('paid_at', { ascending: false }).limit(200),
      sb().from('worker_adjustments').select('id, user_id, amount, reason, created_at, cars(id, make, model, plate)').gte('created_at', a).lt('created_at', b),
    ]);
    const bad = res.find((r) => r.error);
    if (bad) { console.error(bad.error); return setErr(T('err')); }
    setErr('');
    const [people, shares, bal, period, pending, history, adj] = res.map((r) => r.data);
    setD({
      a: new Date(a), b: new Date(b), people, shares: Object.fromEntries(shares.map((s) => [s.user_id, Number(s.pct)])),
      bal: Object.fromEntries(bal.map((x) => [x.user_id, x])), period, pending, history, adj,
    });
  }, [from, to, valid, setD]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (me.role === 'owner') load(); }, [load, me.role]);

  if (me.role !== 'owner') return <p>403</p>;

  const price = (x) => Number(x.jobs.job_prices?.price_net || 0);
  const amt = (x) => shareAmount(price(x), x);
  const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const day = (x) => new Date(x).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' });
  const inPeriod = (h) => new Date(h.paid_at) >= d.a && new Date(h.paid_at) < d.b;

  async function pay(u) {
    const amount = Number(ask.amount);
    if (!(amount > 0)) return toast(T('bad_amount'));
    setBusy(true);
    const r = await sb().rpc('pay_worker_amount', { p_user: u.id, p_amount: amount, p_note: ask.note || null });
    setBusy(false);
    if (r.error) { console.error(r.error); return toast(T('err')); }
    setAsk(null);
    toast(`${u.full_name}: ${zl(amount)}`);
    load();
  }
  async function undo(h) {
    if (!window.confirm(T('undo_confirm'))) return;
    const r = await sb().rpc('delete_payout', { p_id: h.id });
    if (r.error) { console.error(r.error); return toast(T('err')); }
    toast(T('saved'));
    load();
  }

  const rows = d && d.people.map((u) => {
    const jobs = d.period.filter((x) => x.user_id === u.id);
    const adj = d.adj.filter((x) => x.user_id === u.id);
    const paid = d.history.filter((h) => h.user_id === u.id && inPeriod(h));
    const b = d.bal[u.id] || { balance: 0 };
    return {
      u, jobs, adj, earned: sum(jobs, amt) + sum(adj, (x) => Number(x.amount)), paid: sum(paid, (h) => Number(h.amount)),
      balance: Number(b.balance || 0), pending: sum(d.pending.filter((x) => x.user_id === u.id), amt),
    };
  }).filter((r) => r.u.active || r.jobs.length || r.balance || r.paid);

  return (
    <>
      <h1>{T('payouts_title')}</h1>
      <p className="mut" style={{ maxWidth: 760 }}>{T('payouts_hint')} {T('balance_hint')}</p>
      <div className="row" style={{ alignItems: 'end', marginBottom: 16 }}>
        {PRESETS.map((k) => {
          const p = preset(k).map(iso);
          return <button key={k} className="btn line pr" aria-pressed={p[0] === from && p[1] === to} onClick={() => setRange(p)}>{T(k)}</button>;
        })}
        <label className="f">{T('from')}<input type="date" value={from} onChange={(e) => setRange([e.target.value, to])} /></label>
        <label className="f">{T('to')}<input type="date" value={to} onChange={(e) => setRange([from, e.target.value])} /></label>
      </div>
      {err && <p className="err">{err}</p>}
      {!d ? !err && <p className="mut">{T('loading')}</p> : (
        <>
          <table className="tb stack">
            <thead><tr><th>{T('tech')}</th><th>{T('share')}</th><th>{T('jobs_done')}</th><th>{T('labour_sum')}</th><th>{T('earned_period')}</th><th>{T('paid_period')}</th><th>{T('balance')}</th><th></th></tr></thead>
            <tbody>
              {rows.map(({ u, jobs, adj, earned, paid, balance, pending }) => (
                <Fragment key={u.id}>
                  <tr>
                    <td data-l={T('tech')}><b>{u.full_name}</b> <span className="mut sm">{deptName(lang, u.dept)}</span></td>
                    <td data-l={T('share')}>{d.shares[u.id] === undefined ? <Link href="/o/people" className="err">{T('share_unset')}</Link> : `${d.shares[u.id]}%`}</td>
                    <td data-l={T('jobs_done')}>{jobs.length}</td>
                    <td data-l={T('labour_sum')}>{zl(sum(jobs, price))}</td>
                    <td data-l={T('earned_period')}>{zl(earned)}</td>
                    <td data-l={T('paid_period')}>{zl(paid)}</td>
                    <td data-l={T('balance')}><b className="due">{zl(balance)}</b>{balance < 0 && <div className="mut sm">{T('overpaid')}</div>}</td>
                    <td>
                      <div className="row">
                        {(jobs.length > 0 || adj.length > 0) && <button className="btn sm line" onClick={() => setOpen(open === u.id ? null : u.id)}>{open === u.id ? T('hide') : T('details')}</button>}
                        {ask?.id !== u.id && <button className="btn sm blk" onClick={() => setAsk({ id: u.id, amount: balance > 0 ? String(round2(balance)) : '', note: '' })}>{T('pay_btn')}</button>}
                      </div>
                    </td>
                  </tr>
                  {ask?.id === u.id && (
                    <tr className="sub"><td colSpan={8}>
                      <div className="payf">
                        <label className="f">{T('pay_amount')}<input type="number" min="0" step="0.01" inputMode="decimal" value={ask.amount} onChange={(e) => setAsk({ ...ask, amount: e.target.value })} /></label>
                        <label className="f">{T('note')}<input type="text" value={ask.note} onChange={(e) => setAsk({ ...ask, note: e.target.value })} /></label>
                        <button className="btn red" disabled={busy} onClick={() => pay(u)}>{T('pay_confirm')} {Number(ask.amount) > 0 ? zl(ask.amount) : ''}</button>
                        <button className="btn line" onClick={() => setAsk(null)}>{T('cancel')}</button>
                      </div>
                      <p className="mut sm" style={{ margin: '6px 0 0' }}>{T('pay_any')}</p>
                    </td></tr>
                  )}
                  {pending > 0 && (
                    <tr className="sub"><td colSpan={8} className="mut sm">{T('pending_cars')}: {zl(pending)}</td></tr>
                  )}
                  {open === u.id && jobs.map((x) => (
                    <tr key={x.job_id} className="sub">
                      <td colSpan={8}>
                        <Link href={`/m/car/${x.jobs.cars.id}`}>{x.jobs.cars.make} {x.jobs.cars.model} {x.jobs.cars.plate || ''}</Link> · {jobTitle(lang, x.jobs)} · {day(x.jobs.cars.closed_at)} · {zl(price(x))} × {x.pct == null ? '—' : `${Number(x.pct)}%`} = <b>{zl(amt(x))}</b>
                      </td>
                    </tr>
                  ))}
                  {open === u.id && adj.map((x) => (
                    <tr key={x.id} className="sub">
                      <td colSpan={8} style={{ color: 'var(--red)' }}>
                        {T('refund')}: {x.cars ? <Link href={`/m/car/${x.cars.id}`}>{x.cars.make} {x.cars.model}</Link> : ''} · {x.reason} · {day(x.created_at)} · <b>{zl(x.amount)}</b>
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
              <tr className="ttl"><td>{T('total')}</td><td></td><td></td>
                <td data-l={T('labour_sum')}>{zl(sum(rows, (r) => sum(r.jobs, price)))}</td>
                <td data-l={T('earned_period')}>{zl(sum(rows, (r) => r.earned))}</td>
                <td data-l={T('paid_period')}>{zl(sum(rows, (r) => r.paid))}</td>
                <td data-l={T('balance')}>{zl(sum(rows, (r) => r.balance))}</td><td></td></tr>
            </tbody>
          </table>

          {d.history.length > 0 && (
            <>
              <h2 className="h2">{T('history')}</h2>
              <table className="tb stack">
                <thead><tr><th>{T('date')}</th><th>{T('tech')}</th><th>{T('amount')}</th><th>{T('note')}</th><th></th></tr></thead>
                <tbody>
                  {d.history.map((h) => (
                    <tr key={h.id}>
                      <td data-l={T('date')}>{day(h.paid_at)}</td>
                      <td data-l={T('tech')}>{d.people.find((u) => u.id === h.user_id)?.full_name || '—'}</td>
                      <td data-l={T('amount')}><b>{zl(h.amount)}</b></td>
                      <td data-l={T('note')}>{h.note || (h.jobs_count ? `${T('period')}: ${day(h.period_from)} – ${day(new Date(h.period_to).getTime() - 1)}` : '')}</td>
                      <td><button className="btn sm line" onClick={() => undo(h)}>{T('undo')}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
      <style>{`
        .pr[aria-pressed=true]{background:var(--blk);border-color:var(--blk);color:#fff}
        input[type=date]{border:2px solid var(--line);background:var(--card);border-radius:10px;padding:8px 10px;min-height:44px}
        .due{font:700 22px/1 var(--font-head),sans-serif;color:var(--red);white-space:nowrap}
        .sub td{background:var(--soft);padding-inline-start:12px}
        .ttl td{font-weight:700;border-top:2px solid var(--ink)}
        .payf{display:flex;gap:10px;align-items:end;flex-wrap:wrap}
        @media(max-width:600px){.sub td{padding-inline-start:12px}}
      `}</style>
    </>
  );
}

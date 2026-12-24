'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { useStored } from '@/lib/cache';
import { useMe } from '@/components/Me';
import { toast } from '@/components/ui';
import { deptName, jobTitle, locale } from '@/lib/i18n';
import { shareAmount, zl } from '@/lib/money';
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
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [from, to] = range;
  const [d, setD] = useStored(`pay:${from}:${to}`);
  const valid = from && to && from <= to;

  const load = useCallback(async () => {
    if (!valid) return;
    const a = parse(from).toISOString();
    const b = addDays(parse(to), 1).toISOString();
    const res = await Promise.all([
      sb().from('profiles').select('id, full_name, dept, active').eq('role', 'tech').order('full_name'),
      sb().from('worker_shares').select('user_id, pct'),
      sb().from('job_shares').select(COLS).is('payout_id', null),
      sb().from('job_shares').select(COLS).not('payout_id', 'is', null).gte('jobs.cars.closed_at', a).lt('jobs.cars.closed_at', b),
      sb().from('payouts').select('id, user_id, period_from, period_to, amount, jobs_count, paid_at').order('paid_at', { ascending: false }).limit(50),
    ]);
    const bad = res.find((r) => r.error);
    if (bad) { console.error(bad.error); return setErr(T('err')); }
    setErr('');
    const [people, shares, unpaid, paid, history] = res.map((r) => r.data);
    setD({ a: new Date(a), b: new Date(b), people, shares: Object.fromEntries(shares.map((s) => [s.user_id, Number(s.pct)])), unpaid, paid, history });
  }, [from, to, valid, setD]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (me.role === 'owner') load(); }, [load, me.role]);

  if (me.role !== 'owner') return <p>403</p>;

  const price = (x) => Number(x.jobs.job_prices?.price_net || 0);
  const amt = (x) => shareAmount(price(x), x);
  const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
  const closed = (x) => (x.jobs.cars.closed_at ? new Date(x.jobs.cars.closed_at) : null);
  const day = (x) => new Date(x).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' });

  async function pay(u) {
    setBusy(true);
    const r = await sb().rpc('pay_worker', { p_user: u.id, p_from: d.a.toISOString(), p_to: d.b.toISOString() });
    setBusy(false);
    setAsk(null);
    if (r.error) { console.error(r.error); return toast(T('err')); }
    toast(`${u.full_name}: ${zl(r.data)}`);
    load();
  }

  const rows = d && d.people.map((u) => {
    const un = d.unpaid.filter((x) => x.user_id === u.id);
    const due = un.filter((x) => closed(x) && closed(x) >= d.a && closed(x) < d.b);
    const paid = d.paid.filter((x) => x.user_id === u.id);
    return {
      u, due, all: [...due, ...paid],
      older: sum(un.filter((x) => closed(x) && closed(x) < d.a), amt),
      pending: sum(un.filter((x) => !closed(x)), amt),
    };
  }).filter((r) => r.u.active || r.all.length || r.older || r.pending);

  return (
    <>
      <h1>{T('payouts_title')}</h1>
      <p className="mut" style={{ maxWidth: 720 }}>{T('payouts_hint')}</p>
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
            <thead><tr><th>{T('tech')}</th><th>{T('share')}</th><th>{T('jobs_done')}</th><th>{T('labour_sum')}</th><th>{T('earned')}</th><th>{T('paid_out')}</th><th>{T('to_pay')}</th><th></th></tr></thead>
            <tbody>
              {rows.map(({ u, due, all, older, pending }) => (
                <Fragment key={u.id}>
                  <tr>
                    <td data-l={T('tech')}><b>{u.full_name}</b> <span className="mut sm">{deptName(lang, u.dept)}</span></td>
                    <td data-l={T('share')}>{d.shares[u.id] === undefined ? <Link href="/o/people" className="err">{T('share_unset')}</Link> : `${d.shares[u.id]}%`}</td>
                    <td data-l={T('jobs_done')}>{all.length}</td>
                    <td data-l={T('labour_sum')}>{zl(sum(all, price))}</td>
                    <td data-l={T('earned')}>{zl(sum(all, amt))}</td>
                    <td data-l={T('paid_out')}>{zl(sum(all.filter((x) => x.payout_id), amt))}</td>
                    <td data-l={T('to_pay')}><b className="due">{zl(sum(due, amt))}</b></td>
                    <td>
                      <div className="row">
                        {all.length > 0 && <button className="btn sm line" onClick={() => setOpen(open === u.id ? null : u.id)}>{open === u.id ? T('hide') : T('details')}</button>}
                        {sum(due, amt) > 0 && (ask === u.id ? (
                          <>
                            <button className="btn sm red" disabled={busy} onClick={() => pay(u)}>{T('pay_confirm')} {zl(sum(due, amt))}</button>
                            <button className="btn sm line" onClick={() => setAsk(null)}>{T('cancel')}</button>
                          </>
                        ) : <button className="btn sm blk" onClick={() => setAsk(u.id)}>{T('pay_btn')}</button>)}
                      </div>
                    </td>
                  </tr>
                  {(older > 0 || pending > 0) && (
                    <tr className="sub"><td colSpan={8} className="mut sm">
                      {older > 0 && <b style={{ color: 'var(--red)' }}>{T('older_unpaid')}: {zl(older)}. </b>}
                      {pending > 0 && <>{T('pending_cars')}: {zl(pending)}</>}
                    </td></tr>
                  )}
                  {open === u.id && all.map((x) => (
                    <tr key={x.job_id} className="sub">
                      <td colSpan={8}>
                        <Link href={`/m/car/${x.jobs.cars.id}`}>{x.jobs.cars.make} {x.jobs.cars.model} {x.jobs.cars.plate || ''}</Link> · {jobTitle(lang, x.jobs)} · {day(x.jobs.cars.closed_at)} · {zl(price(x))} × {x.pct == null ? '—' : `${Number(x.pct)}%`} = <b>{zl(amt(x))}</b>{x.payout_id && <> <span className="pill out">{T('paid_out')}</span></>}
                      </td>
                    </tr>
                  ))}
                </Fragment>
              ))}
              <tr className="ttl"><td>{T('total')}</td><td></td><td></td>
                <td data-l={T('labour_sum')}>{zl(sum(rows, (r) => sum(r.all, price)))}</td>
                <td data-l={T('earned')}>{zl(sum(rows, (r) => sum(r.all, amt)))}</td>
                <td data-l={T('paid_out')}>{zl(sum(rows, (r) => sum(r.all.filter((x) => x.payout_id), amt)))}</td>
                <td data-l={T('to_pay')}>{zl(sum(rows, (r) => sum(r.due, amt)))}</td><td></td></tr>
            </tbody>
          </table>

          {d.history.length > 0 && (
            <>
              <h2 className="h2">{T('history')}</h2>
              <table className="tb stack">
                <thead><tr><th>{T('date')}</th><th>{T('tech')}</th><th>{T('period')}</th><th>{T('jobs_done')}</th><th>{T('amount')}</th></tr></thead>
                <tbody>
                  {d.history.map((h) => (
                    <tr key={h.id}>
                      <td data-l={T('date')}>{day(h.paid_at)}</td>
                      <td data-l={T('tech')}>{d.people.find((u) => u.id === h.user_id)?.full_name || '—'}</td>
                      <td data-l={T('period')}>{day(h.period_from)} – {day(new Date(h.period_to).getTime() - 1)}</td>
                      <td data-l={T('jobs_done')}>{h.jobs_count}</td>
                      <td data-l={T('amount')}><b>{zl(h.amount)}</b></td>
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
        @media(max-width:600px){.sub td{padding-inline-start:12px}}
      `}</style>
    </>
  );
}

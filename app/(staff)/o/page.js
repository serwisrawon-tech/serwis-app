'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useStored } from '@/lib/cache';
import { fetchReport, RANGES } from '@/lib/data';
import { useMe } from '@/components/Me';
import { Plate } from '@/components/ui';
import { DEPTS, deptName, minutesText, locale } from '@/lib/i18n';
import { totals, zl, shareAmount } from '@/lib/money';

export default function Reports() {
  const { me, lang, T } = useMe();
  const isOwner = me.role === 'owner';
  const [range, setRange] = useState('today');
  const [d, setD] = useStored(`report:${range}`);

  const [fail, setFail] = useState(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    setFail(null);
    fetchReport(range).then(setD).catch((e) => { console.error(e); setFail(e?.message || String(e)); });
  }, [range, setD, tries]);

  const head = (
    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
      <h1>{T('reports_title')}</h1>
      <div className="seg">
        {Object.keys(RANGES).map((r) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{T(r)}</button>)}
      </div>
    </div>
  );
  if (!d) return <>{head}{fail ? (
    <div><p className="err">{T('load_err')}</p><p className="mut sm">{fail}</p><button className="btn blk" onClick={() => setTries(tries + 1)}>{T('retry')}</button></div>
  ) : <p className="mut">{T('loading')}</p>}<Style /></>;

  const per = d.closed.map((c) => {
    const t = totals(c.jobs, c.car_parts);
    // shares are readable by the owner only; for the manager this stays 0
    t.pay = c.jobs.reduce((a, j) => a + shareAmount(j.job_prices?.price_net, j.job_shares), 0);
    t.profit -= t.pay;
    return { c, t };
  });
  const sum = (k) => per.reduce((a, x) => a + x.t[k], 0);
  const pays = d.pays || [];
  const refunds = pays.filter((p) => p.kind === 'refund');
  const refundGross = refunds.reduce((a, p) => a + Number(p.amount), 0);
  const refundNet = refunds.reduce((a, p) => a + Number(p.amount_net ?? p.amount), 0);
  const recovered = isOwner ? -(d.adj || []).reduce((a, x) => a + Number(x.amount), 0) : 0;
  const expNet = isOwner ? (d.expenses || []).reduce((a, e) => a + Number(e.amount_gross) / (1 + Number(e.vat_rate) / 100), 0) : 0;
  const expByCat = ['fuel', 'supplies', 'tools', 'transport', 'office', 'other']
    .map((c) => ({ c, v: (d.expenses || []).filter((e) => e.category === c).reduce((a, e) => a + Number(e.amount_gross), 0) })).filter((x) => x.v > 0);
  const revenue = d.closed.reduce((a, c) => a + Number(c.paid_gross || 0), 0) - refundGross;
  const finalProfit = per.reduce((a, x) => a + x.t.profit, 0) - refundNet + recovered - expNet;
  const byDept = DEPTS.map((k) => ({ k, v: d.closed.flatMap((c) => c.jobs).filter((j) => j.dept === k).reduce((a, j) => a + Number(j.job_prices?.price_net || 0), 0) }));
  const maxDept = Math.max(1, ...byDept.map((x) => x.v));
  const sign = (p) => (p.kind === 'refund' || p.kind === 'overpay_return' ? -1 : 1);
  const pay = ['card', 'cash', 'transfer'].map((m) => ({ m, v: pays.filter((p) => p.method === m).reduce((a, p) => a + sign(p) * Number(p.amount), 0) }));
  const cashMax = Math.max(1, ...pay.map((p) => Math.abs(p.v)));
  const dayBars = Array.from({ length: d.days }, (_, i) => {
    const s = new Date(d.since); s.setDate(s.getDate() + i);
    const e = new Date(s); e.setDate(e.getDate() + 1);
    const v = d.closed.filter((c) => new Date(c.closed_at) >= s && new Date(c.closed_at) < e).reduce((a, c) => a + Number(c.paid_gross || 0), 0);
    return { l: s.toLocaleDateString(locale(lang), d.days > 7 ? { day: 'numeric' } : { weekday: 'short' }), v };
  });
  const maxDay = Math.max(1, ...dayBars.map((x) => x.v));

  const unset = d.closed.flatMap((c) => c.jobs).filter((j) => j.job_shares && j.job_shares.pct == null);

  const kpis = [
    [T('revenue_gross'), zl(revenue, 0), 'r'],
    [T('revenue_net'), zl(sum('net') - refundNet, 0)],
    [T('profit'), zl(finalProfit, 0), 'b'],
    [T('cars_out'), d.closed.length],
    [T('cars_in'), d.received],
    [T('services_done'), d.done.length],
  ];

  return (
    <>
      {head}
      <div className="kpis">
        {kpis.map(([l, v, s]) => <div key={l} className={`kpi ${s || ''}`}><span>{l}</span><b>{v}</b></div>)}
      </div>

      <div className="scroll">
        <table className="tb split">
          <thead><tr><th>{T('source')}</th><th>{T('turnover_net')}</th><th>{isOwner ? `${T('worker_pay')} / ${T('parts_buy')}` : T('parts_buy')}</th><th>{T('profit')}</th></tr></thead>
          <tbody>
            <tr><td><b>{T('labour')}</b></td><td>{zl(sum('labour'))}</td><td>{isOwner ? <>− {zl(sum('pay'))}<br /><span className="mut sm">{T('worker_pay')}</span></> : '—'}</td><td><b>{zl(sum('labour') - sum('pay'))}</b></td></tr>
            <tr><td><b>{T('parts')}</b></td><td>{zl(sum('partsNet'))}</td><td>− {zl(sum('cost'))}<br /><span className="mut sm">{T('parts_buy')}</span></td><td><b>{zl(sum('partsNet') - sum('cost'))}</b></td></tr>
            {refundGross > 0 && (
              <tr><td><b>{T('refunds')}</b></td><td>− {zl(refundNet)}</td><td>{recovered > 0 ? <>+ {zl(recovered)}<br /><span className="mut sm">{T('refunds_back')}</span></> : '—'}</td><td><b>− {zl(refundNet - recovered)}</b></td></tr>
            )}
            {isOwner && (
              <tr><td><b>{T('expenses')}</b></td><td>—</td><td>− {zl(expNet)}</td><td><b>− {zl(expNet)}</b></td></tr>
            )}
            <tr className="ttl"><td>{T('total')}</td><td>{zl(sum('net') - refundNet)}</td><td>− {zl(sum('pay') + sum('cost') + expNet - recovered)}</td><td>{zl(finalProfit)}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mut sm">{T('report_note')} {!isOwner && <>{T('before_pay')} {T('exp_hidden')}</>}</p>
      {isOwner && unset.length > 0 && <p className="err">{T('share_unset_warn')}: {unset.length}</p>}

      <div className="og">
        {d.days > 1 && (
          <section>
            <h2 className="h2">{T('by_day')}</h2>
            <div className="wk" style={{ gridTemplateColumns: `repeat(${d.days},minmax(0,1fr))` }}>
              {dayBars.map((b, i) => (
                <div key={i} className={`wb ${i === d.days - 1 ? 't' : ''}`}>
                  {d.days <= 7 && <small>{Math.round(b.v).toLocaleString('pl-PL')}</small>}
                  <i style={{ height: `${Math.max(2, (b.v / maxDay) * 100)}%` }} title={zl(b.v, 0)} />
                  <span>{d.days <= 7 || i % 5 === 0 ? b.l : ''}</span>
                </div>
              ))}
            </div>
          </section>
        )}
        <section>
          <h2 className="h2">{T('by_dept')}</h2>
          {byDept.map((x) => (
            <div key={x.k} className="hb"><span>{deptName(lang, x.k)}</span><div><i style={{ width: `${(x.v / maxDept) * 100}%` }} /></div><b>{zl(x.v, 0)}</b></div>
          ))}
          <h2 className="h2">{T('cash_in')}</h2>
          {pay.map((p) => (
            <div key={p.m} className="hb"><span>{T(p.m)}</span><div><i className="k" style={{ width: `${(Math.abs(p.v) / cashMax) * 100}%` }} /></div><b>{zl(p.v, 0)}</b></div>
          ))}
          <p className="mut sm">{T('cash_hint')}</p>
          {isOwner && expByCat.length > 0 && (
            <>
              <h2 className="h2">{T('expenses')}</h2>
              {expByCat.map((x) => <div key={x.c} className="hb"><span>{T('cat_' + x.c)}</span><div><i style={{ width: `${(x.v / Math.max(...expByCat.map((y) => y.v))) * 100}%` }} /></div><b>{zl(x.v, 0)}</b></div>)}
            </>
          )}
        </section>
      </div>

      <h2 className="h2">{T('profit_by_car')}</h2>
      <div className="scroll">
        <table className="tb" style={{ minWidth: 680 }}>
          <thead><tr><th>{T('car')}</th><th>{T('labour_net')}</th><th>{T('parts_net')}</th><th>{T('parts_buy')}</th>{isOwner && <th>{T('worker_pay')}</th>}<th>{T('revenue_gross')}</th><th>{T('profit')}</th><th>{T('paid_by')}</th></tr></thead>
          <tbody>
            {per.map(({ c, t }) => (
              <tr key={c.id}>
                <td><Link href={`/m/car/${c.id}`}>{c.make} {c.model}</Link> <Plate plate={c.plate} /></td>
                <td>{zl(t.labour, 0)}</td><td>{zl(t.partsNet, 0)}</td><td>{zl(t.cost, 0)}</td>{isOwner && <td>{zl(t.pay, 0)}</td>}
                <td>{zl(c.paid_gross, 0)}</td><td><b>{zl(t.profit, 0)}</b></td><td>{T(c.pay_method)}</td>
              </tr>
            ))}
            {!per.length && <tr><td colSpan={8} className="mut">{T('no_closed')}</td></tr>}
          </tbody>
        </table>
      </div>

      {refunds.length > 0 && (
        <>
          <h2 className="h2">{T('refunds')}</h2>
          <table className="tb stack">
            <thead><tr><th>{T('date')}</th><th>{T('car')}</th><th>{T('amount')}</th><th>{T('reason')}</th></tr></thead>
            <tbody>
              {refunds.map((p) => (
                <tr key={p.id}>
                  <td data-l={T('date')}>{new Date(p.created_at).toLocaleDateString(locale(lang), { day: 'numeric', month: 'short' })}</td>
                  <td data-l={T('car')}>{p.cars && <Link href={`/m/car/${p.cars.id}`}>{p.cars.make} {p.cars.model}</Link>}</td>
                  <td data-l={T('amount')}><b>− {zl(p.amount)}</b> <span className="mut sm">{T(p.method)}</span></td>
                  <td data-l={T('reason')}>{p.note}{p.deduct_share && <> · <span className="mut sm">{T('deducted')}</span></>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h2 className="h2">{T('techs')}</h2>
      <table className="tb stack">
        <thead><tr><th>{T('tech')}</th><th>{T('dept')}</th><th>{T('jobs_done')}</th><th>{T('work_time')}</th><th>{T('now')}</th></tr></thead>
        <tbody>
          {d.techs.map((u) => {
            const mine = d.done.filter((j) => j.assignee === u.id);
            const busyNow = d.working.some((j) => j.assignee === u.id);
            return (
              <tr key={u.id}>
                <td data-l={T('tech')}><b>{u.full_name}</b></td>
                <td data-l={T('dept')}>{deptName(lang, u.dept)}</td>
                <td data-l={T('jobs_done')}>{mine.length}</td>
                <td data-l={T('work_time')}>{minutesText(lang, mine.reduce((a, j) => a + (j.minutes || 0), 0))}</td>
                <td data-l={T('now')}>{busyNow ? <span className="pill red">{d.working.some((j) => j.assignee === u.id && !j.waiting_since) ? T('working') : T('job_wait')}</span> : <span className="pill out">{T('free')}</span>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Style />
    </>
  );
}

function Style() {
  return (
    <style>{`
      .seg{display:flex;gap:6px;flex-wrap:wrap}
      .seg button{border:2px solid var(--line);background:var(--card);border-radius:999px;padding:6px 16px;min-height:44px;font-weight:600}
      .seg button[aria-pressed=true]{background:var(--blk);border-color:var(--blk);color:#fff}
      .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));border:2px solid var(--ink);border-top:0}
      .kpi{padding:14px 16px;border-top:2px solid var(--ink);display:grid;gap:2px}
      .kpi span{font-size:14px;color:var(--mut)}
      .kpi b{font:700 clamp(26px,3.2vw,38px)/1 var(--font-head),sans-serif}
      .kpi.r{background:var(--red);color:#fff}.kpi.r span{color:#ffd4da}
      .kpi.b b{color:var(--red)}
      .split{min-width:560px;font-size:18px;margin-top:22px}
      .split td{padding:12px 8px 12px 0;vertical-align:top}
      .split .ttl td{background:var(--blk);color:#fff;font:700 24px/1.1 var(--font-head),sans-serif;padding:14px 8px}
      .og{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:28px}
      .wk{display:grid;gap:6px;height:220px;align-items:end;border-bottom:2px solid var(--ink);margin-bottom:34px}
      .wb{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;gap:4px}
      .wb i{display:block;width:100%;background:var(--ink);border-radius:5px 5px 0 0}
      .wb small{font-size:12px;color:var(--mut);white-space:nowrap}
      .wb span{font-size:12px;font-weight:600;margin-bottom:-26px;height:22px;white-space:nowrap}
      .wb.t i{background:var(--red)}
      .hb{display:grid;grid-template-columns:minmax(0,9em) minmax(0,1fr) auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
      .hb div{background:var(--soft);height:18px;border-radius:9px;overflow:hidden}
      .hb i{display:block;height:100%;background:var(--red)}
      .hb i.k{background:var(--ink)}
      .hb b{font:700 20px/1 var(--font-head),sans-serif;white-space:nowrap}
    `}</style>
  );
}

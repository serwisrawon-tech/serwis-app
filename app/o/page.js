'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { Plate } from '@/components/ui';
import { DEPTS, deptName, minutesText, locale } from '@/lib/i18n';
import { totals, zl, shareAmount } from '@/lib/money';
import { startOfDay } from '@/lib/work';

const RANGES = { today: 1, week: 7, month: 30 };

export default function Reports() {
  const { me, lang, T } = useMe();
  const isOwner = me.role === 'owner';
  const [range, setRange] = useState('today');
  const [d, setD] = useState(null);

  useEffect(() => {
    (async () => {
      setD(null);
      const days = RANGES[range];
      const since = startOfDay();
      since.setDate(since.getDate() - (days - 1));
      const iso = since.toISOString();
      const [closed, received, done, working, techs] = await Promise.all([
        sb().from('cars').select('id, make, model, plate, closed_at, pay_method, paid_gross, jobs(dept, job_prices(price_net, vat_rate), job_shares(pct, amount)), car_parts(sell_net, buy_net, qty, vat_rate)')
          .gte('closed_at', iso).order('closed_at', { ascending: false }),
        sb().from('cars').select('id', { count: 'exact', head: true }).gte('created_at', iso),
        sb().from('jobs').select('id, assignee, minutes').eq('status', 'done').gte('finished_at', iso),
        sb().from('jobs').select('assignee, waiting_since').eq('status', 'work'),
        sb().from('profiles').select('id, full_name, dept, active').eq('role', 'tech').order('full_name'),
      ]);
      setD({ days, since, closed: closed.data || [], received: received.count || 0, done: done.data || [], working: working.data || [], techs: (techs.data || []).filter((x) => x.active) });
    })();
  }, [range]);

  const head = (
    <div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
      <h1>{T('reports_title')}</h1>
      <div className="seg">
        {Object.keys(RANGES).map((r) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{T(r)}</button>)}
      </div>
    </div>
  );
  if (!d) return <>{head}<p className="mut">{T('loading')}</p><Style /></>;

  const per = d.closed.map((c) => {
    const t = totals(c.jobs, c.car_parts);
    // shares are readable by the owner only; for the manager this stays 0
    t.pay = c.jobs.reduce((a, j) => a + shareAmount(j.job_prices?.price_net, j.job_shares), 0);
    t.profit -= t.pay;
    return { c, t };
  });
  const sum = (k) => per.reduce((a, x) => a + x.t[k], 0);
  const revenue = d.closed.reduce((a, c) => a + Number(c.paid_gross || 0), 0);
  const byDept = DEPTS.map((k) => ({ k, v: d.closed.flatMap((c) => c.jobs).filter((j) => j.dept === k).reduce((a, j) => a + Number(j.job_prices?.price_net || 0), 0) }));
  const maxDept = Math.max(1, ...byDept.map((x) => x.v));
  const pay = ['card', 'cash', 'transfer'].map((m) => ({ m, v: d.closed.filter((c) => c.pay_method === m).reduce((a, c) => a + Number(c.paid_gross || 0), 0) }));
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
    [T('revenue_net'), zl(sum('net'), 0)],
    [T('profit'), zl(sum('profit'), 0), 'b'],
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
            <tr className="ttl"><td>{T('total')}</td><td>{zl(sum('net'))}</td><td>− {zl(sum('pay') + sum('cost'))}</td><td>{zl(sum('profit'))}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="mut sm">{T('report_note')} {!isOwner && T('before_pay')}</p>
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
          <h2 className="h2">{T('payments')}</h2>
          {pay.map((p) => (
            <div key={p.m} className="hb"><span>{T(p.m)}</span><div><i className="k" style={{ width: `${revenue ? (p.v / revenue) * 100 : 0}%` }} /></div><b>{zl(p.v, 0)}</b></div>
          ))}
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

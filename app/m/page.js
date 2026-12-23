'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { Plate, Route } from '@/components/ui';
import { DEPTS, deptName, locale } from '@/lib/i18n';
import { carStatus, route, startOfDay } from '@/lib/work';

const COLS = ['new', 'work', 'wait', 'issue', 'ready', 'out'];

export default function Board() {
  const { lang, T } = useMe();
  const [cars, setCars] = useState(null);
  const [filt, setFilt] = useState('all');

  const load = useCallback(async () => {
    const since = startOfDay().toISOString();
    const { data } = await sb()
      .from('cars')
      .select('id, make, model, plate, created_at, closed_at, car_clients(name), jobs(id, dept, position, status, assignee, waiting_since), issues(id, status), car_parts(id, status)')
      .or(`closed_at.is.null,closed_at.gte.${since}`)
      .order('created_at', { ascending: false });
    setCars((data || []).map((c) => ({ ...c, st: carStatus(c, c.jobs, c.issues) })));
  }, []);

  useEffect(() => {
    load();
    const i = setInterval(load, 20000);
    return () => clearInterval(i);
  }, [load]);

  if (!cars) return <p className="mut">{T('loading')}</p>;
  const shown = cars.filter((c) => filt === 'all' || c.jobs.some((j) => j.dept === filt));
  const open = cars.filter((c) => !c.closed_at);

  return (
    <>
      <div className="mtop">
        <div>
          <h1>{T('board_title')}</h1>
          <p className="mut" style={{ margin: '4px 0 0' }}>
            {open.length} {T('in_service')} · {open.filter((c) => c.st === 'issue').length} {T('waiting_decision')}
          </p>
        </div>
        <Link className="btn red" href="/m/new">+ {T('nav_new')}</Link>
      </div>
      <div className="filt">
        {['all', ...DEPTS].map((k) => (
          <button key={k} aria-pressed={filt === k} onClick={() => setFilt(k)}>
            {k === 'all' ? T('all_depts') : deptName(lang, k)}
          </button>
        ))}
      </div>
      <div className="scroll">
        <div className="board">
          {COLS.map((s) => {
            const cs = shown.filter((c) => c.st === s);
            return (
              <section key={s} className={`col ${s}`}>
                <h3>{T('st_' + s)} <span>{cs.length}</span></h3>
                {cs.map((c) => (
                  <Link key={c.id} href={`/m/car/${c.id}`} className="cc">
                    <span className="row"><Plate plate={c.plate} />{s === 'issue' && <span className="pill red">{T('issue_badge')}</span>}</span>
                    <b>{c.make} {c.model}</b>
                    {c.car_clients?.name && <span className="mut sm">{c.car_clients.name}</span>}
                    {!c.closed_at && c.car_parts.some((x) => x.status === 'needed') && (
                      <span className="pill blk">{T('parts_todo')}: {c.car_parts.filter((x) => x.status === 'needed').length}</span>
                    )}
                    <Route items={route(c.jobs)} name={(d) => deptName(lang, d)} />
                    <span className="mut sm">
                      {T('received')} {new Date(c.created_at).toLocaleString(locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </Link>
                ))}
                {!cs.length && <p className="mut sm">{T('none')}</p>}
              </section>
            );
          })}
        </div>
      </div>
      <style>{`
        .mtop{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}
        .filt{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}
        .filt button{border:2px solid var(--line);background:var(--card);border-radius:999px;padding:6px 14px;min-height:44px;font-weight:600}
        .filt button[aria-pressed=true]{background:var(--blk);border-color:var(--blk);color:#fff}
        .board{display:grid;grid-template-columns:repeat(6,minmax(185px,1fr));gap:12px;padding-bottom:6px}
        .col{background:var(--soft);border-radius:14px;padding:10px;display:grid;align-content:start;gap:8px;min-height:260px}
        .col h3{font-size:20px;display:flex;justify-content:space-between;padding:4px 4px 6px;border-bottom:3px solid var(--ink)}
        .col.issue h3{border-color:var(--red);color:var(--red)}
        .cc{display:grid;gap:4px;justify-items:start;background:var(--card);border:2px solid var(--line);border-radius:12px;padding:10px;text-decoration:none}
        .cc b{font:700 20px/1.05 var(--font-head),sans-serif}
        .col.issue .cc{border-color:var(--red)}
      `}</style>
    </>
  );
}

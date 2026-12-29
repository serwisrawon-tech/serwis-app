'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useStored } from '@/lib/cache';
import { sb } from '@/lib/supabase';
import { fetchBoard } from '@/lib/data';
import { useMe } from '@/components/Me';
import { Plate, Route } from '@/components/ui';
import { DEPTS, deptName, locale } from '@/lib/i18n';
import { route } from '@/lib/work';

const COLS = ['new', 'work', 'wait', 'issue', 'ready', 'out'];

export default function Board() {
  const { lang, T } = useMe();
  const [cars, setCars] = useStored('board');
  const [filt, setFilt] = useState('all');

  const [fail, setFail] = useState(null);
  const [newBk, setNewBk] = useStored('newBookings', 0);
  const load = useCallback(() => {
    sb().from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'new').then((r) => !r.error && setNewBk(r.count || 0));
    return fetchBoard().then((c) => { setFail(null); setCars(c); }).catch((e) => { console.error(e); setFail(e?.message || String(e)); });
  }, [setCars, setNewBk]);

  useEffect(() => {
    load();
    const i = setInterval(load, 20000);
    return () => clearInterval(i);
  }, [load]);

  if (!cars) return fail ? (
    <div><p className="err">{T('load_err')}</p><p className="mut sm">{fail}</p><button className="btn blk" onClick={load}>{T('retry')}</button></div>
  ) : <p className="mut">{T('loading')}</p>;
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
        <div className="row">
          {newBk > 0 && <Link className="btn line" href="/m/bookings"><span className="pill red" style={{ marginRight: 6 }}>{newBk}</span>{T('new_bookings')}</Link>}
          <Link className="btn red" href="/m/new">+ {T('nav_new')}</Link>
        </div>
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
                    {s !== 'wait' && c.jobs.some((j) => j.status === 'work' && j.waiting_since) && <span className="pill out">{T('st_wait')}</span>}
                    {!c.closed_at && c.car_parts.some((x) => x.status === 'needed' && x.name) && (
                      <span className="pill blk">{T('parts_todo')}: {c.car_parts.filter((x) => x.status === 'needed' && x.name).length}</span>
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

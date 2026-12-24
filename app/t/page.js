'use client';
import { useCallback, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { useStored } from '@/lib/cache';
import { useMe, logout } from '@/components/Me';
import { Plate } from '@/components/ui';
import { deptName, jobTitle, minutesText } from '@/lib/i18n';
import { jobReady, workedMin } from '@/lib/work';

export default function TechJobs() {
  const { me, T } = useMe();
  const router = useRouter();
  const [list, setList] = useStored('tjobs');

  const load = useCallback(async () => {
    const { data: mine, error } = await sb()
      .from('jobs')
      .select('id, status, position, dept, assignee, started_at, waiting_since, waited_min, car_id, title, services(name_pl, name_ru, name_uz), cars!inner(make, model, color, plate, closed_at)')
      .eq('dept', me.dept)
      .neq('status', 'done')
      .is('cars.closed_at', null);
    if (error) return console.error(error);
    const carIds = [...new Set((mine || []).map((j) => j.car_id))];
    const [{ data: all }, { data: parts }] = carIds.length ? await Promise.all([
      sb().from('jobs').select('id, car_id, position, dept, status').in('car_id', carIds),
      sb().rpc('tech_parts', { p_cars: carIds }),
    ]) : [{ data: [] }, { data: [] }];
    const rows = (mine || [])
      .filter((j) => !j.assignee || j.assignee === me.id)
      .map((j) => ({ ...j, ready: jobReady(j, (all || []).filter((x) => x.car_id === j.car_id)), parts: (parts || []).filter((x) => x.car_id === j.car_id) }))
      .sort((a, b) => (a.status === 'work' ? 0 : 1) - (b.status === 'work' ? 0 : 1) || (b.ready ? 1 : 0) - (a.ready ? 1 : 0));
    setList(rows);
  }, [me, setList]);

  useEffect(() => {
    load();
    const i = setInterval(load, 20000);
    const f = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', f);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', f); };
  }, [load]);

  return (
    <>
      <div className="tbar">
        <span><b>{T('hello')}, {me.full_name}!</b><br /><small>{deptName('uz', me.dept)}</small></span>
        <button className="back" onClick={() => logout(router)}>{T('logout')}</button>
      </div>
      <div className="tl">
        <h1>{T('my_jobs')}</h1>
        {!list && <p className="mut">{T('loading')}</p>}
        {list && !list.length && <p className="empty">{T('no_jobs')}</p>}
        {list?.map((j) => (
          <Link key={j.id} href={`/t/job/${j.id}`} className={`jc ${j.ready ? '' : 'wait'}`}>
            <span className="row"><b>{j.cars.make} {j.cars.model}</b><Plate plate={j.cars.plate} /></span>
            {j.status === 'work'
              ? <span className="pill red">{j.waiting_since ? T('st_wait') : `${T('st_work')} · ${minutesText('uz', workedMin(j))}`}</span>
              : <span className="pill blk">{T('st_new')}</span>}
            <span className="job">{jobTitle('uz', j)}</span>
            {j.parts.length > 0 && (
              <span className={`sm ${j.parts.every((x) => ['arrived', 'installed'].includes(x.status)) ? 'okp' : 'mut'}`} style={{ gridColumn: '1/-1' }}>
                {T('parts')}: {j.parts.filter((x) => ['arrived', 'installed'].includes(x.status)).length}/{j.parts.length} {T('arrived_of')}
              </span>
            )}
            {!j.ready && <span className="mut sm" style={{ gridColumn: '1/-1' }}>{T('waiting_other')}</span>}
          </Link>
        ))}
      </div>
    </>
  );
}

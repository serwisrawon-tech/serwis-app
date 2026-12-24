'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { Plate, Sheet, PhotoPicker, PhotoGrid, toast } from '@/components/ui';
import { deptName, jobTitle, minutesText } from '@/lib/i18n';
import { jobReady, workedMin, byPos } from '@/lib/work';
import { useStored } from '@/lib/cache';
import { uploadAll, signedUrls, knownUrls } from '@/lib/photos';

const KIND = { in: 'Qabul', before: 'Oldin', issue: 'Muammo', after: 'Keyin' };

export default function TechJob() {
  const { id } = useParams();
  const { me, T } = useMe();
  const router = useRouter();
  const [d, setD] = useStored(`tjob:${id}`);
  const [sheet, setSheet] = useState(null);
  const [files, setFiles] = useState([]);
  const [note, setNote] = useState('');
  const [mins, setMins] = useState(30);
  const [busy, setBusy] = useState(false);
  const [parts, setParts] = useStored(`tparts:${id}`, []);
  const [want, setWant] = useState([{ name: '', qty: 1 }]);

  const load = useCallback(async () => {
    const { data: job, error } = await sb()
      .from('jobs')
      .select('id, status, position, dept, assignee, started_at, waiting_since, waited_min, car_id, title, services(name_pl, name_ru, name_uz), cars(id, make, model, color, plate, complaint)')
      .eq('id', id)
      .maybeSingle();
    if (error) return console.error(error);
    if (!job) return router.replace('/t');
    const [{ data: carJobs }, { data: photos }] = await Promise.all([
      sb().from('jobs').select('id, position, dept, status, title').eq('car_id', job.car_id),
      sb().from('photos').select('id, kind, path, created_at').eq('car_id', job.car_id).order('created_at'),
    ]);
    const next = { job, carJobs: (carJobs || []).sort(byPos), photos: photos || [] };
    const paths = next.photos.map((p) => p.path);
    setD({ ...next, urls: knownUrls(paths) }); // the page does not wait for photo links
    if (paths.length) setD({ ...next, urls: await signedUrls(sb(), paths) });
  }, [id, router, setD]);

  useEffect(() => { load(); }, [load]);

  // part statuses refresh by themselves while the page is open
  const carId = d?.job.car_id;
  const loadParts = useCallback(async () => {
    if (!carId) return;
    const { data } = await sb().rpc('tech_parts', { p_cars: [carId] });
    if (data) setParts(data);
  }, [carId, setParts]);
  useEffect(() => {
    loadParts();
    const i = setInterval(loadParts, 15000);
    return () => clearInterval(i);
  }, [loadParts]);

  if (!d) return <div className="loading">{T('loading')}</div>;
  const { job, carJobs, photos, urls } = d;
  const car = job.cars;
  const ready = jobReady(job, carJobs);
  const waiting = job.status === 'work' && !!job.waiting_since;
  const here = (p) => ['arrived', 'installed'].includes(p.status);
  const next = carJobs.find((x) => x.position > job.position && x.dept !== job.dept);

  const open = (s) => {
    setFiles([]); setNote(''); setWant([{ name: '', qty: 1 }]);
    if (s === 'done') setMins(Math.max(5, Math.round(workedMin(job) / 5) * 5));
    setSheet(s);
  };

  async function run(fn, okMsg, after) {
    setBusy(true);
    try {
      await fn();
      toast(okMsg);
      setSheet(null);
      after ? after() : await load();
    } catch (e) {
      console.error(e);
      toast(T('err'));
    } finally {
      setBusy(false);
    }
  }

  const accept = () => run(async () => {
    const r = await sb().rpc('tech_accept', { p_job: job.id });
    if (r.error) throw r.error;
    await uploadAll(sb(), files, { carId: car.id, jobId: job.id, kind: 'before' });
  }, T('started'));

  const problem = () => run(async () => {
    const r = await sb().rpc('tech_report_issue', { p_job: job.id, p_note: note });
    if (r.error) throw r.error;
    await uploadAll(sb(), files, { carId: car.id, jobId: job.id, issueId: r.data, kind: 'issue' });
  }, T('sent'));

  const wait = (on) => run(async () => {
    const r = await sb().rpc('tech_wait', { p_job: job.id, p_on: on });
    if (r.error) throw r.error;
  }, on ? T('wait_on') : T('started'));

  const askParts = () => run(async () => {
    const r = await sb().rpc('tech_request_parts', { p_job: job.id, p_items: want.filter((x) => x.name.trim()).map((x) => ({ name: x.name.trim(), qty: Number(x.qty) || 1 })) });
    if (r.error) throw r.error;
    await loadParts();
  }, T('sent'));

  const finish = () => run(async () => {
    await uploadAll(sb(), files, { carId: car.id, jobId: job.id, kind: 'after' });
    const r = await sb().rpc('tech_finish', { p_job: job.id, p_minutes: mins });
    if (r.error) throw r.error;
  }, T('finished'), () => router.replace('/t'));

  return (
    <>
      <div className="tbar">
        <Link className="back" href="/t">‹ {T('back')}</Link>
        <span>{me.full_name}</span>
      </div>
      <div className="tl">
        <div className="row"><h1>{car.make} {car.model}</h1><Plate plate={car.plate} /></div>
        {car.color && <p className="mut" style={{ margin: '4px 0 0' }}>{car.color}</p>}
        <div className="jobbox">
          <small>{T('job')}</small>
          <b style={{ whiteSpace: 'pre-line' }}>{jobTitle('uz', job)}</b>
          {job.status === 'work'
            ? <span className="pill red">{waiting ? T('st_wait') : `${T('st_work')}: ${minutesText('uz', workedMin(job))}`}</span>
            : <span className="pill" style={{ background: '#fff', color: '#000' }}>{T('st_new')}</span>}
        </div>
        {car.complaint && <p><small className="mut">{T('complaint')}</small><br />{car.complaint}</p>}
        {next && <p className="mut sm">{T('next_dept')}: {deptName('uz', next.dept)}</p>}

        <div className="acts">
          {job.status === 'new' && (ready
            ? <button className="btn big red" onClick={() => open('accept')}>{T('accept')}</button>
            : <p className="err">{T('waiting_other')}</p>)}
          {waiting && (
            <>
              {parts.length > 0 && parts.every(here) && <p className="okp" style={{ margin: 0, fontSize: 20 }}>{T('all_arrived')}</p>}
              <button className="btn big red" disabled={busy} onClick={() => wait(false)}>{T('resume')}</button>
              <button className="btn big line" onClick={() => open('parts')}>{T('need_parts')}</button>
            </>
          )}
          {job.status === 'work' && !waiting && (
            <>
              <button className="btn big line" onClick={() => open('parts')}>{T('need_parts')}</button>
              <button className="btn big line" disabled={busy} onClick={() => wait(true)}>{T('waiting')}</button>
              <button className="btn big blk" onClick={() => open('problem')}>{T('problem')}</button>
              <button className="btn big red" onClick={() => open('done')}>{T('finish')}</button>
            </>
          )}
        </div>

        {parts.length > 0 && (
          <>
            <p className="lbl">{T('parts')}</p>
            <ul className="pl">
              {parts.map((p) => (
                <li key={p.id} className={p.status}><b>{p.name}{Number(p.qty) > 1 ? ` × ${Number(p.qty)}` : ''}</b><span>{T('part_' + p.status)}</span></li>
              ))}
            </ul>
          </>
        )}

        {photos.length > 0 && (
          <>
            <p className="lbl">{T('photos')}</p>
            <PhotoGrid photos={photos} urls={urls} labels={KIND} />
          </>
        )}
      </div>

      {sheet === 'accept' && (
        <Sheet title={T('photo_state')} onClose={() => setSheet(null)}>
          <PhotoPicker files={files} setFiles={setFiles} label={T('take_photo')} />
          <button className="btn big red" disabled={busy} onClick={accept}>{busy ? T('saving') : T('accept')}</button>
        </Sheet>
      )}
      {sheet === 'problem' && (
        <Sheet title={T('what_broken')} onClose={() => setSheet(null)}>
          <PhotoPicker files={files} setFiles={setFiles} label={T('take_photo')} />
          <label className="f" htmlFor="note">{T('note_opt')}</label>
          <textarea id="note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} style={{ margin: '6px 0 14px' }} />
          <button className="btn big blk" disabled={busy || (!files.length && !note.trim())} onClick={problem}>
            {busy ? T('saving') : T('send_mgr')}
          </button>
        </Sheet>
      )}
      {sheet === 'parts' && (
        <Sheet title={T('need_parts')} onClose={() => setSheet(null)}>
          {want.map((x, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 80px', gap: 8, marginBottom: 8 }}>
              <input type="text" placeholder={T('part_name')} aria-label={T('part_name')} value={x.name}
                onChange={(e) => setWant(want.map((y, k) => (k === i ? { ...y, name: e.target.value } : y)))} />
              <input type="number" min="1" inputMode="numeric" aria-label={T('qty')} value={x.qty}
                onChange={(e) => setWant(want.map((y, k) => (k === i ? { ...y, qty: e.target.value } : y)))} />
            </div>
          ))}
          <button className="btn line" style={{ marginBottom: 14 }} onClick={() => setWant([...want, { name: '', qty: 1 }])}>+ {T('add_more')}</button>
          <button className="btn big red" disabled={busy || !want.some((x) => x.name.trim())} onClick={askParts}>{busy ? T('saving') : T('send_mgr')}</button>
        </Sheet>
      )}
      {sheet === 'done' && (
        <Sheet title={T('job_done_title')} onClose={() => setSheet(null)}>
          <p className="mut" style={{ marginTop: -6 }}>{T('photo_after')}</p>
          <PhotoPicker files={files} setFiles={setFiles} label={T('take_photo')} />
          <p className="lbl">{T('time_spent')}</p>
          <div className="stepper">
            <button onClick={() => setMins(Math.max(5, mins - 15))} aria-label="-15">−</button>
            <b>{minutesText('uz', mins)}</b>
            <button onClick={() => setMins(mins + 15)} aria-label="+15">+</button>
          </div>
          <button className="btn big red" disabled={busy} onClick={finish}>{busy ? T('saving') : T('confirm')}</button>
        </Sheet>
      )}
    </>
  );
}

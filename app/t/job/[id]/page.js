'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { Plate, Sheet, PhotoPicker, PhotoGrid, toast } from '@/components/ui';
import { deptName, minutesText } from '@/lib/i18n';
import { jobReady, elapsedMin, byPos } from '@/lib/work';
import { uploadAll, signedUrls } from '@/lib/photos';

const KIND = { in: 'Qabul', before: 'Oldin', issue: 'Muammo', after: 'Keyin' };

export default function TechJob() {
  const { id } = useParams();
  const { me, T } = useMe();
  const router = useRouter();
  const [d, setD] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [files, setFiles] = useState([]);
  const [note, setNote] = useState('');
  const [parts, setParts] = useState([]);
  const [chosen, setChosen] = useState([]);
  const [mins, setMins] = useState(30);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: job } = await sb()
      .from('jobs')
      .select('id, status, position, dept, assignee, started_at, car_id, services(name_uz), cars(id, make, model, color, plate, complaint)')
      .eq('id', id)
      .maybeSingle();
    if (!job) return router.replace('/t');
    const [{ data: carJobs }, { data: photos }] = await Promise.all([
      sb().from('jobs').select('id, position, dept, status, services(name_uz)').eq('car_id', job.car_id),
      sb().from('photos').select('id, kind, path, created_at').eq('car_id', job.car_id).order('created_at'),
    ]);
    const urls = await signedUrls(sb(), (photos || []).map((p) => p.path));
    setD({ job, carJobs: (carJobs || []).sort(byPos), photos: photos || [], urls });
  }, [id, router]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    sb().from('parts_catalog').select('id, name_uz').eq('active', true).order('name_uz').then(({ data }) => setParts(data || []));
  }, []);

  if (!d) return <div className="loading">{T('loading')}</div>;
  const { job, carJobs, photos, urls } = d;
  const car = job.cars;
  const ready = jobReady(job, carJobs);
  const next = carJobs.find((x) => x.position > job.position && x.dept !== job.dept);

  const open = (s) => {
    setFiles([]); setNote(''); setChosen([]);
    if (s === 'done') setMins(Math.max(5, Math.round(elapsedMin(job.started_at) / 5) * 5));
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

  const finish = () => run(async () => {
    await uploadAll(sb(), files, { carId: car.id, jobId: job.id, kind: 'after' });
    const r = await sb().rpc('tech_finish', { p_job: job.id, p_minutes: mins, p_parts: chosen });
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
          <b>{job.services?.name_uz}</b>
          {job.status === 'work'
            ? <span className="pill red">{T('st_work')}: {minutesText('uz', elapsedMin(job.started_at))}</span>
            : <span className="pill" style={{ background: '#fff', color: '#000' }}>{T('st_new')}</span>}
        </div>
        {car.complaint && <p><small className="mut">{T('complaint')}</small><br />{car.complaint}</p>}
        {next && <p className="mut sm">{T('next_dept')}: {deptName('uz', next.dept)}</p>}

        <div className="acts">
          {job.status === 'new' && (ready
            ? <button className="btn big red" onClick={() => open('accept')}>{T('accept')}</button>
            : <p className="err">{T('waiting_other')}</p>)}
          {job.status === 'work' && (
            <>
              <button className="btn big blk" onClick={() => open('problem')}>{T('problem')}</button>
              <button className="btn big red" onClick={() => open('done')}>{T('finish')}</button>
            </>
          )}
        </div>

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
      {sheet === 'done' && (
        <Sheet title={T('job_done_title')} onClose={() => setSheet(null)}>
          <p className="mut" style={{ marginTop: -6 }}>{T('photo_after')}</p>
          <PhotoPicker files={files} setFiles={setFiles} label={T('take_photo')} />
          {parts.length > 0 && (
            <>
              <p className="lbl">{T('parts_used')}</p>
              <div className="chips">
                {parts.map((p) => (
                  <button key={p.id} aria-pressed={chosen.includes(p.id)}
                    onClick={() => setChosen(chosen.includes(p.id) ? chosen.filter((x) => x !== p.id) : [...chosen, p.id])}>
                    {p.name_uz}
                  </button>
                ))}
              </div>
            </>
          )}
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

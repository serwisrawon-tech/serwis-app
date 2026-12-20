'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { PhotoPicker, toast } from '@/components/ui';
import { DEPTS, deptName, svcName } from '@/lib/i18n';
import { uploadAll } from '@/lib/photos';

// plate, color, mileage, complaint and photos are optional
const REQUIRED = ['make', 'model', 'vin', 'client', 'phone'];

export default function Intake() {
  const { lang, T } = useMe();
  const router = useRouter();
  const [f, setF] = useState({ make: '', model: '', color: '', plate: '', vin: '', mileage: '', client: '', phone: '', complaint: '' });
  const [divs, setDivs] = useState([]);
  const [pick, setPick] = useState({});
  const [services, setServices] = useState([]);
  const [techs, setTechs] = useState([]);
  const [files, setFiles] = useState([]);
  const [err, setErr] = useState('');
  const [miss, setMiss] = useState([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    sb().from('services').select('id, name_pl, name_ru, dept').eq('active', true).order('sort').then(({ data }) => setServices(data || []));
    sb().from('profiles').select('id, full_name, dept').eq('role', 'tech').eq('active', true).order('full_name').then(({ data }) => setTechs(data || []));
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (d) => {
    if (divs.includes(d)) return setDivs(divs.filter((x) => x !== d));
    setDivs([...divs, d]);
    const first = services.find((s) => s.dept === d);
    setPick((p) => ({ ...p, [d]: p[d] || { service: first?.id || '', tech: '' } }));
  };

  async function save() {
    const missing = REQUIRED.filter((k) => !f[k].trim());
    setMiss(missing);
    if (missing.length) return setErr(`${T('need_fields')}: ${missing.map((k) => T(k)).join(', ')}`);
    if (!divs.length) return setErr(T('need_dept'));
    setErr('');
    setBusy(true);
    try {
      const { data: { user } } = await sb().auth.getUser();
      const { data: car, error } = await sb().from('cars').insert({
        make: f.make.trim(), model: f.model.trim(), color: f.color.trim() || null,
        plate: f.plate.trim().toUpperCase() || null, vin: f.vin.trim().toUpperCase(),
        mileage: f.mileage ? parseInt(f.mileage, 10) : null, complaint: f.complaint.trim() || null, created_by: user.id,
      }).select('id').single();
      if (error) throw error;
      await sb().from('car_clients').insert({ car_id: car.id, name: f.client.trim(), phone: f.phone.trim() });
      const jobs = divs.map((d, i) => ({ car_id: car.id, service_id: pick[d].service, dept: d, position: i + 1, assignee: pick[d].tech || null }));
      const j = await sb().from('jobs').insert(jobs);
      if (j.error) throw j.error;
      await uploadAll(sb(), files, { carId: car.id, kind: 'in' });
      toast(T('saved'));
      router.replace(`/m/car/${car.id}`);
    } catch (e) {
      console.error(e);
      setErr(T('err'));
      setBusy(false);
    }
  }

  const field = (k, label, type = 'text') => {
    const req = REQUIRED.includes(k);
    return (
      <label className="f" htmlFor={`in-${k}`}>
        <span>{label}{req ? <b style={{ color: 'var(--red)' }}> *</b> : <span className="sm"> ({T('optional')})</span>}</span>
        <input id={`in-${k}`} type={type} value={f[k]} onChange={(e) => { set(k)(e); setMiss(miss.filter((x) => x !== k)); }}
          required={req} aria-invalid={miss.includes(k) || undefined}
          style={miss.includes(k) ? { borderColor: 'var(--red)' } : undefined}
          inputMode={k === 'mileage' ? 'numeric' : undefined} />
      </label>
    );
  };

  return (
    <div style={{ maxWidth: 860 }}>
      <h1 style={{ marginBottom: 16 }}>{T('intake_title')}</h1>
      <div className="fg">
        {field('make', T('make'))}{field('model', T('model'))}{field('plate', T('plate'))}{field('color', T('color'))}
        {field('vin', T('vin'))}{field('mileage', T('mileage'), 'number')}{field('client', T('client'))}{field('phone', T('phone'), 'tel')}
      </div>
      <label className="f" htmlFor="in-complaint" style={{ margin: '10px 0' }}><span>{T('complaint')} <span className="sm">({T('optional')})</span></span>
        <textarea id="in-complaint" rows={2} value={f.complaint} onChange={set('complaint')} />
      </label>

      <p className="lbl" style={{ fontWeight: 700, margin: '18px 0 8px' }}>
        {T('which_depts')}<b style={{ color: 'var(--red)' }}> *</b> <span className="mut sm">{T('click_order')}</span>
      </p>
      <div className="divs">
        {DEPTS.map((d) => {
          const i = divs.indexOf(d);
          return (
            <button key={d} aria-pressed={i >= 0} onClick={() => toggle(d)}>
              {i >= 0 && <em>{i + 1}</em>}{deptName(lang, d)}
            </button>
          );
        })}
      </div>
      {divs.map((d, i) => (
        <div className="dj" key={d}>
          <b>{i + 1}. {deptName(lang, d)}</b>
          <select aria-label={T('service')} value={pick[d]?.service || ''} onChange={(e) => setPick({ ...pick, [d]: { ...pick[d], service: e.target.value } })}>
            {services.filter((s) => s.dept === d).map((s) => <option key={s.id} value={s.id}>{svcName(lang, s)}</option>)}
          </select>
          <select aria-label={T('tech')} value={pick[d]?.tech || ''} onChange={(e) => setPick({ ...pick, [d]: { ...pick[d], tech: e.target.value } })}>
            <option value="">{T('any_tech')}</option>
            {techs.filter((t) => t.dept === d).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
          </select>
        </div>
      ))}

      <div style={{ marginTop: 18 }}>
        <PhotoPicker files={files} setFiles={setFiles} label={`${T('photos_in')} (${T('optional')})`} />
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn big red" disabled={busy} onClick={save}>{busy ? T('loading') : T('save_intake')}</button>

      <style>{`
        .divs{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:10px}
        .divs button{position:relative;min-height:64px;border:2px solid var(--line);background:var(--card);border-radius:14px;font:700 22px/1 var(--font-head),sans-serif}
        .divs button[aria-pressed=true]{background:var(--red);border-color:var(--red);color:#fff}
        .divs em{position:absolute;top:6px;left:8px;font:700 14px/1 var(--font-body),sans-serif;font-style:normal;background:#fff;color:var(--red);border-radius:50%;width:22px;height:22px;display:grid;place-items:center}
        .dj{display:grid;grid-template-columns:minmax(0,10em) minmax(0,1.4fr) minmax(0,1fr);gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
        @media(max-width:600px){.dj{grid-template-columns:minmax(0,1fr)}}
      `}</style>
    </div>
  );
}

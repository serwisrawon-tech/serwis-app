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
  const [toOrder, setToOrder] = useState([{ name: '', qty: 1 }]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    sb().from('services').select('id, name_pl, name_ru, dept').eq('active', true).order('sort').then(({ data }) => setServices(data || []));
    sb().from('profiles').select('id, full_name, dept').eq('role', 'tech').eq('active', true).order('full_name').then(({ data }) => setTechs(data || []));
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (d) => {
    if (divs.includes(d)) return setDivs(divs.filter((x) => x !== d));
    setDivs([...divs, d]);
    setPick((p) => ({ ...p, [d]: p[d] || { title: '', price: '', tech: '' } }));
  };

  async function save() {
    const missing = REQUIRED.filter((k) => !f[k].trim());
    setMiss(missing);
    if (missing.length) return setErr(`${T('need_fields')}: ${missing.map((k) => T(k)).join(', ')}`);
    if (!divs.length) return setErr(T('need_dept'));
    const noTitle = divs.filter((d) => !pick[d]?.title.trim());
    if (noTitle.length) return setErr(`${T('need_job_text')}: ${noTitle.map((d) => deptName(lang, d)).join(', ')}`);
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
      const jobs = divs.map((d, i) => ({ car_id: car.id, title: pick[d].title.trim(), dept: d, position: i + 1, assignee: pick[d].tech || null }));
      const j = await sb().from('jobs').insert(jobs).select('id, dept');
      if (j.error) throw j.error;
      // a price typed at intake (optional); it can also be set later on the car page
      for (const row of j.data) {
        const price = Number(pick[row.dept].price);
        if (price > 0) await sb().from('job_prices').upsert({ job_id: row.id, price_net: price, vat_rate: 23 });
      }
      // parts written down at intake: names only, priced later when they arrive
      const need = toOrder.filter((x) => x.name.trim()).map((x) => ({
        car_id: car.id, name: x.name.trim(), qty: Number(x.qty) || 1, status: 'needed', added_by: user.id,
      }));
      if (need.length) {
        const pr = await sb().from('car_parts').insert(need);
        if (pr.error) throw pr.error;
      }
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
      {divs.map((d, i) => {
        const up = (k) => (e) => setPick({ ...pick, [d]: { ...pick[d], [k]: e.target.value } });
        return (
          <div className="dj" key={d}>
            <b>{i + 1}. {deptName(lang, d)}</b>
            <label className="f">{T('what_to_do')}<b style={{ color: 'var(--red)' }}> *</b>
              <textarea rows={2} value={pick[d]?.title || ''} onChange={up('title')} placeholder={T('what_to_do_ph')} />
              {services.some((s) => s.dept === d) && (
                <span className="sug">
                  {services.filter((s) => s.dept === d).map((s) => (
                    <button type="button" key={s.id} onClick={() => {
                      const cur = pick[d]?.title.trim();
                      const add = svcName(lang, s);
                      setPick({ ...pick, [d]: { ...pick[d], title: cur ? `${cur}, ${add.toLowerCase()}` : add } });
                    }}>+ {svcName(lang, s)}</button>
                  ))}
                </span>
              )}
            </label>
            <div className="dj2">
              <label className="f">{T('price_net')} <span className="sm">({T('optional')})</span>
                <input type="number" min="0" step="10" value={pick[d]?.price || ''} onChange={up('price')} inputMode="decimal" />
              </label>
              <label className="f">{T('tech')}
                <select value={pick[d]?.tech || ''} onChange={up('tech')}>
                  <option value="">{T('any_tech')}</option>
                  {techs.filter((t) => t.dept === d).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                </select>
              </label>
            </div>
          </div>
        );
      })}

      <p style={{ fontWeight: 700, margin: '20px 0 4px' }}>
        {T('parts_to_order')} <span className="mut sm">({T('optional')})</span>
      </p>
      <p className="mut sm" style={{ margin: '0 0 8px' }}>{T('parts_to_order_hint')}</p>
      {toOrder.map((x, i) => (
        <div className="po" key={i}>
          <input type="text" placeholder={T('part_name')} aria-label={T('part_name')} value={x.name}
            onChange={(e) => setToOrder(toOrder.map((y, k) => (k === i ? { ...y, name: e.target.value } : y)))} />
          <input type="number" min="1" aria-label={T('qty')} value={x.qty}
            onChange={(e) => setToOrder(toOrder.map((y, k) => (k === i ? { ...y, qty: e.target.value } : y)))} />
          <button type="button" className="btn line" aria-label={T('del')}
            onClick={() => setToOrder(toOrder.length > 1 ? toOrder.filter((_, k) => k !== i) : [{ name: '', qty: 1 }])}>×</button>
        </div>
      ))}
      <button type="button" className="btn sm line" onClick={() => setToOrder([...toOrder, { name: '', qty: 1 }])}>+ {T('add_part')}</button>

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
        .dj{display:grid;gap:8px;padding:12px 0;border-bottom:1px solid var(--line)}
        .dj>b{font:700 20px/1 var(--font-head),sans-serif}
        .dj2{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px}
        .po{display:grid;grid-template-columns:minmax(0,1fr) 80px 46px;gap:8px;margin-bottom:8px}
        .sug{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
        .sug button{border:1.5px solid var(--line);background:var(--soft);border-radius:999px;padding:4px 10px;font-size:13px;font-weight:600;color:var(--ink)}
      `}</style>
    </div>
  );
}

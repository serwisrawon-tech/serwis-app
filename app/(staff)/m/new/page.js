'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { PhotoPicker, toast } from '@/components/ui';
import ServicePicker from '@/components/ServicePicker';
import { DEPTS, deptName, svcName } from '@/lib/i18n';
import { useStored } from '@/lib/cache';
import { fetchServices, fetchTechs } from '@/lib/data';
import { uploadAll } from '@/lib/photos';

// plate, color, mileage, complaint and photos are optional
const REQUIRED = ['make', 'model', 'vin', 'client', 'phone'];

export default function Intake() {
  const { me, lang, T } = useMe();
  const router = useRouter();
  const [f, setF] = useState({ make: '', model: '', color: '', plate: '', vin: '', mileage: '', client: '', phone: '', complaint: '' });
  const [divs, setDivs] = useState([]);
  const [lines, setLines] = useState([]); // one line = one job: { key, dept, svc, title, price, tech }
  const [services, setServices] = useStored('services', []);
  const [techs, setTechs] = useStored('techs', []);
  const [files, setFiles] = useState([]);
  const [err, setErr] = useState('');
  const [miss, setMiss] = useState([]);
  const [toOrder, setToOrder] = useState([{ name: '', qty: 1 }]);
  const [dep, setDep] = useState({ amount: '', method: 'cash' });
  const [busy, setBusy] = useState(false);

  const [booking, setBooking] = useState(null);
  useEffect(() => {
    fetchServices().then(setServices).catch(console.error);
    fetchTechs().then(setTechs).catch(console.error);
    // opened from a booking: fill in what the client already gave
    const bid = new URLSearchParams(window.location.search).get('booking');
    if (bid) sb().from('bookings').select('*').eq('id', bid).maybeSingle().then(({ data: b }) => {
      if (!b) return;
      setBooking(b);
      setF((x) => ({ ...x, make: b.make || '', model: b.model || '', plate: b.plate || '', client: b.name || '', phone: b.phone || '', complaint: b.description || '' }));
    });
  }, []);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const own = (d) => ({ key: crypto.randomUUID(), dept: d, svc: null, title: '', price: '', tech: '' });
  const apply = (ls) => {
    setLines(ls);
    // divisions keep the order in which they were first chosen
    setDivs((old) => [...old.filter((d) => ls.some((l) => l.dept === d)), ...new Set(ls.map((l) => l.dept).filter((d) => !old.includes(d)))]);
  };
  const toggleDept = (d) => apply(divs.includes(d) ? lines.filter((l) => l.dept !== d) : [...lines, own(d)]);
  const toggleService = (s) => {
    if (lines.some((l) => l.svc === s.id)) return apply(lines.filter((l) => l.svc !== s.id));
    // a picked service replaces an untouched empty line of the same division
    apply([...lines.filter((l) => l.dept !== s.dept || l.svc || l.title.trim() || l.price), { ...own(s.dept), svc: s.id, title: svcName(lang, s) }]);
  };
  const up = (key, k) => (e) => setLines(lines.map((l) => (l.key === key ? { ...l, [k]: e.target.value } : l)));

  async function save() {
    const missing = REQUIRED.filter((k) => !f[k].trim());
    setMiss(missing);
    if (missing.length) return setErr(`${T('need_fields')}: ${missing.map((k) => T(k)).join(', ')}`);
    if (!lines.length) return setErr(T('need_services'));
    const noTitle = divs.filter((d) => lines.some((l) => l.dept === d && !l.title.trim()));
    if (noTitle.length) return setErr(`${T('need_job_text')}: ${noTitle.map((d) => deptName(lang, d)).join(', ')}`);
    setErr('');
    setBusy(true);
    try {
      const user = me;
      const { data: car, error } = await sb().from('cars').insert({
        make: f.make.trim(), model: f.model.trim(), color: f.color.trim() || null,
        plate: f.plate.trim().toUpperCase() || null, vin: f.vin.trim().toUpperCase(),
        mileage: f.mileage ? parseInt(f.mileage, 10) : null, complaint: f.complaint.trim() || null, created_by: user.id,
      }).select('id').single();
      if (error) throw error;
      await sb().from('car_clients').insert({ car_id: car.id, name: f.client.trim(), phone: f.phone.trim() });
      const ordered = divs.flatMap((d) => lines.filter((l) => l.dept === d));
      const jobs = ordered.map((l, i) => ({ car_id: car.id, service_id: l.svc, title: l.title.trim(), dept: l.dept, position: i + 1, assignee: l.tech || null }));
      const j = await sb().from('jobs').insert(jobs).select('id, position');
      if (j.error) throw j.error;
      // prices typed at intake (optional); they can also be set later on the car page
      const prices = j.data
        .map((row) => ({ job_id: row.id, price_net: Number(ordered[row.position - 1].price) || 0, vat_rate: 23 }))
        .filter((x) => x.price_net > 0);
      if (prices.length) {
        const r = await sb().from('job_prices').upsert(prices);
        if (r.error) throw r.error;
      }
      // parts written down at intake: names only, priced later when they arrive
      const need = toOrder.filter((x) => x.name.trim()).map((x) => ({
        car_id: car.id, name: x.name.trim(), qty: Number(x.qty) || 1, status: 'needed', added_by: user.id,
      }));
      if (need.length) {
        const pr = await sb().from('car_parts').insert(need);
        if (pr.error) throw pr.error;
      }
      if (Number(dep.amount) > 0) {
        const r = await sb().rpc('add_car_payment', { p_car: car.id, p_kind: 'deposit', p_amount: Number(dep.amount), p_method: dep.method, p_note: null });
        if (r.error) throw r.error;
      }
      if (booking) await sb().from('bookings').update({ status: 'arrived', car_id: car.id }).eq('id', booking.id);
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
      <p style={{ fontWeight: 700, margin: '14px 0 8px' }}>{T('pick_services')}</p>
      <ServicePicker services={services} selected={lines.map((l) => l.svc)} onToggle={toggleService} />

      <p className="lbl" style={{ fontWeight: 700, margin: '18px 0 8px' }}>
        {T('which_depts')}<b style={{ color: 'var(--red)' }}> *</b> <span className="mut sm">{T('click_order')}</span>
      </p>
      <div className="divs">
        {DEPTS.map((d) => {
          const i = divs.indexOf(d);
          return (
            <button key={d} aria-pressed={i >= 0} type="button" onClick={() => toggleDept(d)}>
              {i >= 0 && <em>{i + 1}</em>}{deptName(lang, d)}
            </button>
          );
        })}
      </div>
      {divs.map((d, i) => (
        <div className="dj" key={d}>
          <b>{i + 1}. {deptName(lang, d)}</b>
          {lines.filter((l) => l.dept === d).map((l) => (
            <div className="ln" key={l.key}>
              <input type="text" className="lt" value={l.title} onChange={up(l.key, 'title')} placeholder={T('what_to_do_ph')} aria-label={T('what_to_do')} />
              <input type="number" min="0" step="10" value={l.price} onChange={up(l.key, 'price')} inputMode="decimal" placeholder={T('price_net')} aria-label={T('price_net')} />
              <select value={l.tech} onChange={up(l.key, 'tech')} aria-label={T('tech')}>
                <option value="">{T('any_tech')}</option>
                {techs.filter((t) => t.dept === d).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
              <button type="button" className="btn line" aria-label={T('del')} onClick={() => apply(lines.filter((x) => x.key !== l.key))}>×</button>
            </div>
          ))}
          <button type="button" className="btn sm line" style={{ justifySelf: 'start' }} onClick={() => apply([...lines, own(d)])}>+ {T('own_job')}</button>
        </div>
      ))}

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

      <p style={{ fontWeight: 700, margin: '20px 0 8px' }}>
        {T('deposit')} <span className="mut sm">({T('optional')})</span>
      </p>
      <div className="po">
        <input type="number" min="0" step="0.01" inputMode="decimal" placeholder={T('deposit_amount')} aria-label={T('deposit_amount')} value={dep.amount}
          onChange={(e) => setDep({ ...dep, amount: e.target.value })} />
        <select aria-label={T('deposit') + ' ' + T('paid_by')} value={dep.method} onChange={(e) => setDep({ ...dep, method: e.target.value })} style={{ gridColumn: 'span 2' }}>
          {['cash', 'card', 'transfer'].map((m) => <option key={m} value={m}>{T(m)}</option>)}
        </select>
      </div>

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
        .ln{display:grid;grid-template-columns:minmax(0,1fr) 130px 180px 46px;gap:8px}
        @media(max-width:700px){.ln{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 46px;padding-bottom:8px}.ln .lt{grid-column:1/-1}}
        .po{display:grid;grid-template-columns:minmax(0,1fr) 80px 46px;gap:8px;margin-bottom:8px}
      `}</style>
    </div>
  );
}

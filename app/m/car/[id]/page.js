'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { Plate, PhotoGrid, PhotoPicker, Route, toast } from '@/components/ui';
import { deptName, svcName, minutesText, locale } from '@/lib/i18n';
import { carStatus, route, byPos, elapsedMin } from '@/lib/work';
import { totals, zl, gross } from '@/lib/money';
import { uploadAll, signedUrls } from '@/lib/photos';

const VATS = [23, 8, 5, 0];

export default function CarPage() {
  const { id } = useParams();
  const { me, lang, T } = useMe();
  const [d, setD] = useState(null);
  const [services, setServices] = useState([]);
  const [techs, setTechs] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [nj, setNj] = useState({ service: '', tech: '' });
  const [np, setNp] = useState({ name: '', part_id: '', buy: '', sell: '', vat: 23, qty: 1 });
  const [method, setMethod] = useState('card');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [car, jobs, parts, issues, photos] = await Promise.all([
      sb().from('cars').select('*, car_clients(name, phone)').eq('id', id).maybeSingle(),
      sb().from('jobs').select('*, services(name_pl, name_ru), job_prices(price_net, vat_rate), profiles(full_name)').eq('car_id', id),
      sb().from('car_parts').select('*').eq('car_id', id).order('created_at'),
      sb().from('issues').select('*, reporter:profiles!issues_reported_by_fkey(full_name)').eq('car_id', id).order('created_at'),
      sb().from('photos').select('*').eq('car_id', id).order('created_at'),
    ]);
    const urls = await signedUrls(sb(), (photos.data || []).map((p) => p.path));
    setD({ car: car.data, jobs: (jobs.data || []).sort(byPos), parts: parts.data || [], issues: issues.data || [], photos: photos.data || [], urls });
  }, [id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    sb().from('services').select('id, name_pl, name_ru, dept, service_prices(price_net, vat_rate)').eq('active', true).order('sort')
      .then(({ data }) => { setServices(data || []); setNj((x) => ({ ...x, service: x.service || data?.[0]?.id || '' })); });
    sb().from('profiles').select('id, full_name, dept').eq('role', 'tech').eq('active', true).order('full_name').then(({ data }) => setTechs(data || []));
    sb().from('parts_catalog').select('id, name_pl, name_ru, parts_prices(buy_net, sell_net, vat_rate)').eq('active', true).order('name_pl')
      .then(({ data }) => setCatalog(data || []));
  }, []);

  if (!d) return <p className="mut">{T('loading')}</p>;
  if (!d.car) return <p>404</p>;
  const { car, jobs, parts, issues, photos, urls } = d;
  const st = carStatus(car, jobs, issues);
  const tt = totals(jobs, parts);
  const closed = !!car.closed_at;
  const when = (x) => new Date(x).toLocaleString(locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const KIND = { in: T('received'), before: T('job_work'), issue: T('issue_badge'), after: T('job_done') };

  async function act(fn, msg = T('saved')) {
    setBusy(true);
    try {
      const r = await fn();
      if (r?.error) throw r.error;
      toast(msg);
      await load();
    } catch (e) {
      console.error(e);
      toast(e?.message?.includes('jobs_not_done') || e?.message?.includes('open_issues') ? T('cant_close') : T('err'));
    } finally {
      setBusy(false);
    }
  }

  const setPrice = (j, price_net, vat_rate) =>
    act(() => sb().from('job_prices').upsert({ job_id: j.id, price_net: Number(price_net) || 0, vat_rate: Number(vat_rate) }));
  const addJob = () => {
    const s = services.find((x) => x.id === nj.service);
    if (!s) return;
    const pos = Math.max(0, ...jobs.map((j) => j.position)) + 1;
    act(() => sb().from('jobs').insert({ car_id: car.id, service_id: s.id, dept: s.dept, position: pos, assignee: nj.tech || null }));
  };
  const pickCatalog = (pid) => {
    const c = catalog.find((x) => x.id === pid);
    const pr = c?.parts_prices || {};
    setNp({ ...np, part_id: pid, name: c ? c.name_pl : '', buy: pr.buy_net ?? '', sell: pr.sell_net ?? '', vat: pr.vat_rate ?? 23 });
  };
  const addPart = () => {
    if (!np.name.trim()) return;
    act(async () => {
      const r = await sb().from('car_parts').insert({
        car_id: car.id, part_id: np.part_id || null, name: np.name.trim(), qty: Number(np.qty) || 1,
        buy_net: Number(np.buy) || 0, sell_net: Number(np.sell) || Number(np.buy) || 0, vat_rate: Number(np.vat), added_by: me.id,
      });
      if (!r.error) setNp({ name: '', part_id: '', buy: '', sell: '', vat: 23, qty: 1 });
      return r;
    });
  };
  const updPart = (p, patch) => act(() => sb().from('car_parts').update(patch).eq('id', p.id));
  const decide = (i, status) =>
    act(() => sb().from('issues').update({ status, decided_by: me.id, decided_at: new Date().toISOString() }).eq('id', i.id));
  const close = () => act(() => sb().rpc('close_car', { p_car: car.id, p_method: method }));
  const addPhotos = () => act(async () => { await uploadAll(sb(), files, { carId: car.id, kind: 'in' }); setFiles([]); });

  return (
    <>
      <div className="row" style={{ marginBottom: 6 }}>
        <h1>{car.make} {car.model}</h1>
        <Plate plate={car.plate} />
        <span className={`pill ${st === 'issue' ? 'red' : st === 'out' ? 'out' : 'blk'}`}>{T('st_' + st)}</span>
      </div>
      <Route items={route(jobs)} name={(x) => deptName(lang, x)} />

      <div className="cg">
        <div>
          <h3 className="h3">{T('client_data')}</h3>
          <dl className="dl">
            <dt>{T('client')}</dt><dd>{car.car_clients?.name || '—'}</dd>
            <dt>{T('phone')}</dt><dd>{car.car_clients?.phone ? <a href={`tel:${car.car_clients.phone}`}>{car.car_clients.phone}</a> : '—'}</dd>
            <dt>{T('color')}</dt><dd>{car.color || '—'}</dd>
            <dt>{T('vin')}</dt><dd>{car.vin || '—'}</dd>
            <dt>{T('mileage')}</dt><dd>{car.mileage ? car.mileage.toLocaleString(locale(lang)) : '—'}</dd>
            <dt>{T('received')}</dt><dd>{when(car.created_at)}</dd>
            <dt>{T('complaint')}</dt><dd>{car.complaint || '—'}</dd>
          </dl>

          <h3 className="h3">{T('photos')}</h3>
          <PhotoGrid photos={photos} urls={urls} labels={KIND} />
          {!closed && (
            <div style={{ marginTop: 10 }}>
              <PhotoPicker files={files} setFiles={setFiles} label={T('add_photo')} />
              {files.length > 0 && <button className="btn blk" disabled={busy} onClick={addPhotos}>{T('save')}</button>}
            </div>
          )}

          {issues.length > 0 && (
            <>
              <h3 className="h3">{T('issues')}</h3>
              {issues.map((i) => (
                <div key={i.id} className={`iss ${i.status === 'open' ? 'open' : ''}`}>
                  <b>{i.reporter?.full_name}, {when(i.created_at)}</b>
                  <p>{i.note || <span className="mut">{T('no_note')}</span>}</p>
                  <PhotoGrid photos={photos.filter((p) => p.issue_id === i.id)} urls={urls} labels={KIND} />
                  {i.status === 'open' ? (
                    <>
                      <div className="row" style={{ marginTop: 8 }}>
                        <button className="btn red" disabled={busy} onClick={() => decide(i, 'accepted')}>{T('accept_client')}</button>
                        <button className="btn line" disabled={busy} onClick={() => decide(i, 'rejected')}>{T('reject_client')}</button>
                      </div>
                      <p className="mut sm">{T('add_job_after')}</p>
                    </>
                  ) : <span className="pill out">{T(i.status)}</span>}
                </div>
              ))}
            </>
          )}
        </div>

        <div>
          <h3 className="h3">{T('jobs')}</h3>
          <table className="tb stack">
            <thead><tr><th>{T('service')}</th><th>{T('dept')}</th><th>{T('tech')}</th><th>{T('status')}</th><th>{T('time')}</th><th>{T('price_net')}</th><th>{T('vat')}</th><th></th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td data-l={T('service')}>{svcName(lang, j.services)}</td>
                  <td data-l={T('dept')}>{deptName(lang, j.dept)}</td>
                  <td data-l={T('tech')}>
                    {j.status === 'new' && !closed ? (
                      <select value={j.assignee || ''} onChange={(e) => act(() => sb().from('jobs').update({ assignee: e.target.value || null }).eq('id', j.id))}>
                        <option value="">{T('any_tech')}</option>
                        {techs.filter((t) => t.dept === j.dept).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                      </select>
                    ) : j.profiles?.full_name || '—'}
                  </td>
                  <td data-l={T('status')}>{T('job_' + j.status)}</td>
                  <td data-l={T('time')}>{j.status === 'done' ? minutesText(lang, j.minutes) : j.status === 'work' ? minutesText(lang, elapsedMin(j.started_at)) : ''}</td>
                  <td data-l={T('price_net')}>
                    <input type="number" min="0" step="10" defaultValue={j.job_prices?.price_net ?? 0} disabled={closed}
                      onBlur={(e) => Number(e.target.value) !== Number(j.job_prices?.price_net ?? 0) && setPrice(j, e.target.value, j.job_prices?.vat_rate ?? 23)} />
                  </td>
                  <td data-l={T('vat')}>
                    <select value={Number(j.job_prices?.vat_rate ?? 23)} disabled={closed} onChange={(e) => setPrice(j, j.job_prices?.price_net ?? 0, e.target.value)}>
                      {VATS.map((v) => <option key={v} value={v}>{v}%</option>)}
                    </select>
                  </td>
                  <td>{j.status === 'new' && !closed && <button className="btn sm line" disabled={busy} onClick={() => act(() => sb().from('jobs').delete().eq('id', j.id))}>{T('del')}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!closed && (
            <div className="addr">
              <select aria-label={T('service')} value={nj.service} onChange={(e) => setNj({ ...nj, service: e.target.value, tech: '' })}>
                {services.map((s) => <option key={s.id} value={s.id}>{svcName(lang, s)} ({deptName(lang, s.dept)})</option>)}
              </select>
              <select aria-label={T('tech')} value={nj.tech} onChange={(e) => setNj({ ...nj, tech: e.target.value })}>
                <option value="">{T('any_tech')}</option>
                {techs.filter((t) => t.dept === services.find((s) => s.id === nj.service)?.dept).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
              <button className="btn blk" disabled={busy} onClick={addJob}>{T('add_job')}</button>
            </div>
          )}

          <h3 className="h3">{T('parts')}</h3>
          <div className="scroll">
            <table className="tb" style={{ minWidth: 640 }}>
              <thead><tr><th>{T('part')}</th><th>{T('qty')}</th><th>{T('buy_net')}</th><th>{T('vat')}</th><th>{T('buy_gross')}</th><th>{T('sell_net')}</th><th>{T('status')}</th><th></th></tr></thead>
              <tbody>
                {parts.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td><input type="number" min="0" step="1" defaultValue={p.qty} disabled={closed} style={{ maxWidth: 70 }} onBlur={(e) => Number(e.target.value) !== Number(p.qty) && updPart(p, { qty: Number(e.target.value) || 1 })} /></td>
                    <td><input type="number" min="0" step="1" defaultValue={p.buy_net} disabled={closed} onBlur={(e) => Number(e.target.value) !== Number(p.buy_net) && updPart(p, { buy_net: Number(e.target.value) || 0 })} /></td>
                    <td>
                      <select value={Number(p.vat_rate)} disabled={closed} onChange={(e) => updPart(p, { vat_rate: Number(e.target.value) })}>
                        {VATS.map((v) => <option key={v} value={v}>{v}%</option>)}
                      </select>
                    </td>
                    <td>{zl(gross(p.buy_net, p.vat_rate) * p.qty)}</td>
                    <td><input type="number" min="0" step="1" defaultValue={p.sell_net} disabled={closed} onBlur={(e) => Number(e.target.value) !== Number(p.sell_net) && updPart(p, { sell_net: Number(e.target.value) || 0 })} /></td>
                    <td>
                      <select value={p.status} disabled={closed} onChange={(e) => updPart(p, { status: e.target.value })}>
                        {['ordered', 'arrived', 'installed'].map((s) => <option key={s} value={s}>{T('part_' + s)}</option>)}
                      </select>
                    </td>
                    <td>{!closed && <button className="btn sm line" disabled={busy} onClick={() => act(() => sb().from('car_parts').delete().eq('id', p.id))}>{T('del')}</button>}</td>
                  </tr>
                ))}
                {!parts.length && <tr><td colSpan={8} className="mut">{T('no_parts')}</td></tr>}
              </tbody>
            </table>
          </div>
          {!closed && (
            <div className="addp">
              <select aria-label={T('parts_catalog')} value={np.part_id} onChange={(e) => pickCatalog(e.target.value)}>
                <option value="">— {T('parts_catalog')} —</option>
                {catalog.map((c) => <option key={c.id} value={c.id}>{lang === 'ru' ? c.name_ru : c.name_pl}</option>)}
              </select>
              <input type="text" placeholder={T('part_name')} aria-label={T('part_name')} value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
              <input type="number" placeholder={T('qty')} aria-label={T('qty')} value={np.qty} min="1" onChange={(e) => setNp({ ...np, qty: e.target.value })} />
              <input type="number" placeholder={T('buy_net')} aria-label={T('buy_net')} value={np.buy} min="0" onChange={(e) => setNp({ ...np, buy: e.target.value })} />
              <select aria-label={T('vat')} value={np.vat} onChange={(e) => setNp({ ...np, vat: e.target.value })}>
                {VATS.map((v) => <option key={v} value={v}>{T('vat')} {v}%</option>)}
              </select>
              <input type="number" placeholder={T('sell_net')} aria-label={T('sell_net')} value={np.sell} min="0" onChange={(e) => setNp({ ...np, sell: e.target.value })} />
              <button className="btn blk" disabled={busy} onClick={addPart}>{T('add_part')}</button>
            </div>
          )}

          <div className="tots">
            <div><span>{T('labour_net')}</span><b>{zl(tt.labour)}</b></div>
            <div><span>{T('parts_net')}</span><b>{zl(tt.partsNet)}</b></div>
            <div><span>{T('vat_total')}</span><b>{zl(tt.vat)}</b></div>
            <div className="big"><span>{T('gross')}</span><b>{zl(tt.gross)}</b></div>
            <div><span>{T('parts_cost')}</span><b>{zl(tt.cost)}</b></div>
            <div className="pr"><span>{T('profit')}</span><b>{zl(tt.profit)}</b></div>
          </div>

          {closed ? (
            <p className="paid">{T('closed_info')} {when(car.closed_at)}, {T('paid_by')}: {T(car.pay_method)} · {zl(car.paid_gross)}</p>
          ) : st === 'ready' ? (
            <div className="addr">
              <select aria-label={T('paid_by')} value={method} onChange={(e) => setMethod(e.target.value)}>
                {['card', 'cash', 'transfer'].map((m) => <option key={m} value={m}>{T(m)}</option>)}
              </select>
              <button className="btn red" disabled={busy} onClick={close}>{T('close_car')}</button>
            </div>
          ) : <p className="mut sm">{T('cant_close')}</p>}
        </div>
      </div>

      <style>{`
        .cg{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:28px;margin-top:6px}
        @media(max-width:900px){.cg{grid-template-columns:minmax(0,1fr)}}
        .dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 14px;margin:0}
        .dl dt{color:var(--mut);font-size:14px}
        .dl dd{margin:0;font-weight:600;overflow-wrap:anywhere}
        .iss{border:2px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px}
        .iss.open{border-color:var(--red);background:var(--redsoft)}
        .iss p{margin:4px 0 8px}
        .addr,.addp{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}
        .tots{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:20px 0 12px}
        .tots div{background:var(--soft);border-radius:12px;padding:10px 12px;display:grid}
        .tots span{font-size:13px;color:var(--mut)}
        .tots b{font:700 22px/1.1 var(--font-head),sans-serif}
        .tots .big{background:var(--blk);color:#fff}.tots .big span{color:#bbb}
        .tots .pr b{color:var(--red)}
        .paid{font-weight:700;border-left:5px solid var(--red);padding-left:10px}
      `}</style>
    </>
  );
}

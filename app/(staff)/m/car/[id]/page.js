'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { Plate, PhotoGrid, PhotoPicker, Route, toast } from '@/components/ui';
import ServicePicker from '@/components/ServicePicker';
import PartPrice, { SupplierSelect } from '@/components/PartPrice';
import { DEPTS, deptName, svcName, jobTitle, minutesText, locale } from '@/lib/i18n';
import { carStatus, route, byPos, workedMin } from '@/lib/work';
import { totals, zl, gross } from '@/lib/money';
import { useStored } from '@/lib/cache';
import { fetchServices, fetchTechs } from '@/lib/data';
import { uploadAll, signedUrls, knownUrls } from '@/lib/photos';

const VATS = [23, 8, 5, 0];

export default function CarPage() {
  const { id } = useParams();
  const { me, lang, T } = useMe();
  const [d, setD] = useStored(`car:${id}`);
  const [techs, setTechs] = useStored('techs', []);
  const [services, setServices] = useStored('services', []);
  const [picking, setPicking] = useState(null); // ids of services ticked in the catalog, null = closed
  const [nj, setNj] = useState({ dept: 'mech', title: '', price: '', tech: '' });
  const blankPart = { no: '', brand: '', name: '', supplier: '', buy: '', sell: '', vat: 23, qty: 1 };
  const [nums, setNums] = useState([]);
  const [focusPart, setFocusPart] = useState(null);
  const [priceFor, setPriceFor] = useState(null); // { id: part id or 'new', no, supplier }
  const [np, setNp] = useState(blankPart);
  const [method, setMethod] = useState('card');
  const [dep, setDep] = useState({ amount: '', method: 'cash', note: '' });
  const [rf, setRf] = useState({ amount: '', method: 'cash', note: '', deduct: false });
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [car, jobs, parts, issues, photos, pays] = await Promise.all([
      sb().from('cars').select('*, car_clients(name, phone)').eq('id', id).maybeSingle(),
      sb().from('jobs').select('*, services(name_pl, name_ru, name_uz), job_prices(price_net, vat_rate), profiles!jobs_assignee_fkey(full_name)').eq('car_id', id),
      sb().from('car_parts').select('*, by:profiles!car_parts_added_by_fkey(full_name, role)').eq('car_id', id).order('pos').order('created_at'),
      sb().from('issues').select('*, reporter:profiles!issues_reported_by_fkey(full_name)').eq('car_id', id).order('created_at'),
      sb().from('photos').select('*').eq('car_id', id).order('created_at'),
      sb().from('car_payments').select('*, by:profiles!car_payments_created_by_fkey(full_name)').eq('car_id', id).order('created_at'),
    ]);
    const bad = [car, jobs, parts, issues, photos, pays].find((r) => r.error);
    if (bad) return console.error(bad.error);
    const next = { car: car.data, jobs: jobs.data.sort(byPos), parts: parts.data, issues: issues.data, photos: photos.data, pays: pays.data, urls: {} };
    // the page does not wait for photo links
    if (!photos.data.length) return setD(next);
    setD({ ...next, urls: knownUrls(photos.data.map((x) => x.path)) });
    setD({ ...next, urls: await signedUrls(sb(), photos.data.map((x) => x.path)) });
  }, [id, setD]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    fetchServices().then(setServices).catch(console.error);
    sb().rpc('part_numbers').then((r) => !r.error && setNums(r.data));
    fetchTechs().then(setTechs).catch(console.error);
  }, []);

  if (!d) return <p className="mut">{T('loading')}</p>;
  if (!d.car) return <p>404</p>;
  const { car, jobs, parts, issues, photos, urls } = d;
  const pays = d.pays || [];
  const paidDep = pays.filter((p) => p.kind === 'deposit').reduce((a, p) => a + Number(p.amount), 0);
  const refunded = pays.filter((p) => p.kind === 'refund').reduce((a, p) => a + Number(p.amount), 0);
  const st = carStatus(car, jobs, issues);
  const tt = totals(jobs, parts);
  const noPrice = parts.filter((p) => !(Number(p.sell_net) > 0));
  const asked = parts.filter((p) => p.status === 'needed' && p.by?.role === 'tech');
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
      const m = e?.message || '';
      toast(m.includes('jobs_not_done') || m.includes('open_issues') ? T('cant_close')
        : m.includes('refund_too_big') ? T('refund_too_big') : m.includes('need_reason') ? T('need_reason') : m.includes('bad_amount') ? T('bad_amount') : T('err'));
    } finally {
      setBusy(false);
    }
  }

  const setPrice = (j, price_net, vat_rate) =>
    act(() => sb().from('job_prices').upsert({ job_id: j.id, price_net: Number(price_net) || 0, vat_rate: Number(vat_rate) }));
  const addJob = () => {
    if (!nj.title.trim()) return toast(T('need_job_text'));
    act(async () => {
      const r = await sb().from('jobs').insert({ car_id: car.id, title: nj.title.trim(), dept: nj.dept, assignee: nj.tech || null }).select('id').single();
      if (r.error) return r;
      if (Number(nj.price) > 0) await sb().from('job_prices').upsert({ job_id: r.data.id, price_net: Number(nj.price), vat_rate: 23 });
      setNj({ ...nj, title: '', price: '', tech: '' });
      return r;
    });
  };
  const addPicked = () => {
    act(async () => {
      const r = await sb().from('jobs').insert(services.filter((s) => picking.includes(s.id))
        .map((s) => ({ car_id: car.id, service_id: s.id, title: svcName(lang, s), dept: s.dept })));
      if (!r.error) setPicking(null);
      return r;
    });
  };
  const addPart = () => {
    if (!np.name.trim()) return;
    act(async () => {
      const r = await sb().from('car_parts').insert({
        car_id: car.id, name: np.name.trim(), part_no: np.no.trim() || null, brand: np.brand.trim() || null, supplier: np.supplier.trim() || null, qty: Number(np.qty) || 1,
        buy_net: Number(np.buy) || 0, sell_net: Number(np.sell) || Number(np.buy) || 0, vat_rate: Number(np.vat), added_by: me.id,
        status: Number(np.buy) > 0 ? 'ordered' : 'needed',
      });
      if (!r.error) { setNp(blankPart); setPriceFor(null); }
      return r;
    });
  };
  const updPart = (p, patch) => act(() => sb().from('car_parts').update(patch).eq('id', p.id));
  // the same index bought before: fill name, brand, supplier and purchase price (sale price stays yours)
  const lookup = async (no) => {
    if (!no.trim()) return null;
    const r = await sb().rpc('part_lookup', { p_no: no });
    return r.error ? null : r.data?.[0] || null;
  };
  const setIndex = async (p, no) => {
    const f = await lookup(no);
    const patch = { part_no: no.trim() || null };
    if (f) {
      if (!p.name) patch.name = f.name;
      if (!p.brand && f.brand) patch.brand = f.brand;
      if (!p.supplier && f.supplier) patch.supplier = f.supplier;
      if (!(Number(p.buy_net) > 0) && Number(f.buy_net) > 0) { patch.buy_net = f.buy_net; patch.vat_rate = f.vat_rate; }
      if (p.status === 'needed' && patch.buy_net) patch.status = 'ordered';
    }
    await updPart(p, patch);
    if (f) toast(T('found_part'));
    const sup = patch.supplier || p.supplier;
    setPriceFor(sup && no.trim() ? { id: p.id, no: no.trim(), supplier: sup } : null);
  };
  // choosing a supplier shows its prices for this index
  const setSupplier = async (p, supplier) => {
    await updPart(p, { supplier: supplier || null });
    setPriceFor(supplier && p.part_no ? { id: p.id, no: p.part_no, supplier } : null);
    if (supplier && !p.part_no) toast(T('pr_noidx'));
  };
  const pickPrice = async (p, o) => {
    const patch = { buy_net: o.net, vat_rate: o.vat };
    if (!p.name && o.name) patch.name = o.name;
    if (o.brand) patch.brand = o.brand;
    await updPart(p, patch);
    setPriceFor(null);
  };
  const indexNew = async (no) => {
    const f = await lookup(no);
    if (f) {
      setNp((x) => ({ ...x, name: x.name || f.name, brand: x.brand || f.brand || '', supplier: x.supplier || f.supplier || '',
        buy: x.buy || (Number(f.buy_net) > 0 ? String(f.buy_net) : ''), vat: Number(f.buy_net) > 0 ? Number(f.vat_rate) : x.vat }));
      toast(T('found_part'));
    }
  };
  // "+" on a row: an empty part right under it
  const addBelow = (p, i) => act(async () => {
    const next = parts[i + 1];
    const pos = next ? (Number(p.pos) + Number(next.pos)) / 2 : Number(p.pos) + 1;
    const r = await sb().from('car_parts').insert({ car_id: car.id, name: '', qty: 1, buy_net: 0, sell_net: 0, vat_rate: 23, status: 'needed', added_by: me.id, pos }).select('id').single();
    if (!r.error) setFocusPart(r.data.id);
    return r;
  });
  const decide = (i, status) =>
    act(() => sb().from('issues').update({ status, decided_by: me.id, decided_at: new Date().toISOString() }).eq('id', i.id));
  const close = () => act(() => sb().rpc('close_car', { p_car: car.id, p_method: method }));
  const addDeposit = () => {
    if (!(Number(dep.amount) > 0)) return toast(T('bad_amount'));
    act(async () => {
      const r = await sb().rpc('add_car_payment', { p_car: car.id, p_kind: 'deposit', p_amount: Number(dep.amount), p_method: dep.method, p_note: dep.note });
      if (!r.error) setDep({ amount: '', method: dep.method, note: '' });
      return r;
    });
  };
  const addRefund = () => {
    if (!(Number(rf.amount) > 0)) return toast(T('bad_amount'));
    if (!rf.note.trim()) return toast(T('need_reason'));
    act(async () => {
      const r = await sb().rpc('add_car_payment', { p_car: car.id, p_kind: 'refund', p_amount: Number(rf.amount), p_method: rf.method, p_note: rf.note, p_deduct: rf.deduct });
      if (!r.error) setRf({ amount: '', method: rf.method, note: '', deduct: false });
      return r;
    });
  };
  const delPay = (p) => act(() => sb().rpc('delete_car_payment', { p_id: p.id }));
  const addPhotos = () => act(async () => { await uploadAll(sb(), files, { carId: car.id, kind: 'in' }); setFiles([]); });

  return (
    <>
      <div className="row" style={{ marginBottom: 6 }}>
        <h1>{car.make} {car.model}</h1>
        <Plate plate={car.plate} />
        <span className={`pill ${st === 'issue' ? 'red' : st === 'out' ? 'out' : 'blk'}`}>{T('st_' + st)}</span>
        <Link href={`/k/${car.id}`} className="btn red" style={{ marginLeft: 'auto' }}>{T('client_view')}</Link>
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
          <div className="scroll"><table className="tb stack jt">
            <thead><tr><th>{T('service')}</th><th>{T('dept')}</th><th>{T('tech')}</th><th>{T('status')}</th><th>{T('time')}</th><th>{T('price_net')}</th><th>{T('vat')}</th><th></th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td data-l={T('service')}>
                    {closed ? jobTitle(lang, j) : (
                      <textarea rows={(jobTitle(lang, j).length > 22 ? 2 : 1)} key={jobTitle(lang, j)} defaultValue={jobTitle(lang, j)} aria-label={T('what_to_do')} style={{ minWidth: 180, minHeight: 38, padding: '6px 8px' }}
                        onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== jobTitle(lang, j) && act(() => sb().from('jobs').update({ title: e.target.value.trim(), service_id: null }).eq('id', j.id))} />
                    )}
                  </td>
                  <td data-l={T('dept')}>{deptName(lang, j.dept)}</td>
                  <td data-l={T('tech')}>
                    {j.status === 'new' && !closed ? (
                      <select value={j.assignee || ''} onChange={(e) => act(() => sb().from('jobs').update({ assignee: e.target.value || null }).eq('id', j.id))}>
                        <option value="">{T('any_tech')}</option>
                        {techs.filter((t) => t.dept === j.dept).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                      </select>
                    ) : j.profiles?.full_name || '—'}
                  </td>
                  <td data-l={T('status')}>{j.status === 'work' && j.waiting_since ? <span className="pill red">{T('job_wait')}</span> : T('job_' + j.status)}</td>
                  <td data-l={T('time')}>{j.status === 'done' ? minutesText(lang, j.minutes) : j.status === 'work' ? minutesText(lang, workedMin(j)) : ''}</td>
                  <td data-l={T('price_net')}>
                    <input type="number" min="0" step="10" key={j.job_prices?.price_net ?? 0} defaultValue={j.job_prices?.price_net ?? 0} disabled={closed}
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
          </table></div>
          {!closed && (picking ? (
            <div style={{ margin: '10px 0' }}>
              <ServicePicker services={services} selected={picking} onToggle={(s) => setPicking(picking.includes(s.id) ? picking.filter((x) => x !== s.id) : [...picking, s.id])} />
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn red" disabled={busy || !picking.length} onClick={addPicked}>{T('add_picked')} ({picking.length})</button>
                <button className="btn line" onClick={() => setPicking(null)}>{T('cancel')}</button>
              </div>
            </div>
          ) : <button className="btn red" style={{ marginTop: 10 }} onClick={() => setPicking([])}>+ {T('from_catalog')}</button>)}
          {!closed && (
            <div className="addr">
              <select aria-label={T('dept')} value={nj.dept} onChange={(e) => setNj({ ...nj, dept: e.target.value, tech: '' })}>
                {DEPTS.map((d) => <option key={d} value={d}>{deptName(lang, d)}</option>)}
              </select>
              <input type="text" placeholder={T('what_to_do')} aria-label={T('what_to_do')} value={nj.title} onChange={(e) => setNj({ ...nj, title: e.target.value })} style={{ gridColumn: 'span 2' }} />
              <input type="number" min="0" step="10" placeholder={T('price_net')} aria-label={T('price_net')} value={nj.price} onChange={(e) => setNj({ ...nj, price: e.target.value })} />
              <select aria-label={T('tech')} value={nj.tech} onChange={(e) => setNj({ ...nj, tech: e.target.value })}>
                <option value="">{T('any_tech')}</option>
                {techs.filter((t) => t.dept === nj.dept).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
              <button className="btn blk" disabled={busy} onClick={addJob}>{T('add_job')}</button>
            </div>
          )}

          <h3 className="h3">{T('parts')}</h3>
          {!closed && asked.length > 0 && (
            <div className="iss open"><b>{T('tech_requests')}</b><p style={{ margin: '2px 0 0' }}>{asked.map((p) => `${p.name} × ${Number(p.qty)} (${p.by.full_name})`).join(', ')}</p></div>
          )}
          <div className="scroll">
            <table className="tb pt" style={{ minWidth: 1200 }}>
              <thead><tr><th>{T('part_no')}</th><th>{T('part')}</th><th>{T('brand')}</th><th>{T('supplier')}</th><th>{T('qty')}</th><th>{T('buy_net')}</th><th>{T('vat')}</th><th>{T('buy_gross')}</th><th>{T('sell_net')}</th><th>{T('status')}</th><th></th></tr></thead>
              <tbody>
                {parts.map((p, i) => (
                  <Fragment key={p.id}><tr>
                    <td><input type="text" list="part-nums" key={'no' + p.part_no} defaultValue={p.part_no || ''} disabled={closed} aria-label={T('part_no')} autoFocus={focusPart === p.id}
                      style={{ minWidth: 110 }} onBlur={(e) => e.target.value.trim() !== (p.part_no || '') && setIndex(p, e.target.value)} /></td>
                    <td><input type="text" key={'n' + p.name} defaultValue={p.name} disabled={closed} aria-label={T('part_name')} style={p.name ? { minWidth: 150 } : { minWidth: 150, borderColor: 'var(--red)' }}
                      onBlur={(e) => e.target.value.trim() !== p.name && e.target.value.trim() && updPart(p, { name: e.target.value.trim() })} />
                      {p.by?.role === 'tech' && <><br /><span className="mut sm">{T('requested_by')}: {p.by.full_name}</span></>}</td>
                    <td><input type="text" key={'b' + p.brand} defaultValue={p.brand || ''} disabled={closed} aria-label={T('brand')} style={{ minWidth: 90 }}
                      onBlur={(e) => e.target.value.trim() !== (p.brand || '') && updPart(p, { brand: e.target.value.trim() || null })} /></td>
                    <td><SupplierSelect T={T} value={p.supplier} disabled={closed} label={T('supplier')} onChange={(v) => setSupplier(p, v)} /></td>
                    <td><input type="number" min="0" step="1" key={p.qty} defaultValue={p.qty} disabled={closed} style={{ maxWidth: 70 }} onBlur={(e) => Number(e.target.value) !== Number(p.qty) && updPart(p, { qty: Number(e.target.value) || 1 })} /></td>
                    <td><input type="number" min="0" step="1" key={p.buy_net} defaultValue={p.buy_net} disabled={closed} style={Number(p.buy_net) > 0 ? undefined : { borderColor: 'var(--red)' }} onBlur={(e) => Number(e.target.value) !== Number(p.buy_net) && updPart(p, { buy_net: Number(e.target.value) || 0 })} /></td>
                    <td>
                      <select value={Number(p.vat_rate)} disabled={closed} onChange={(e) => updPart(p, { vat_rate: Number(e.target.value) })}>
                        {VATS.map((v) => <option key={v} value={v}>{v}%</option>)}
                      </select>
                    </td>
                    <td>{zl(gross(p.buy_net, p.vat_rate) * p.qty)}</td>
                    <td><input type="number" min="0" step="1" key={p.sell_net} defaultValue={p.sell_net} disabled={closed} style={Number(p.sell_net) > 0 ? undefined : { borderColor: 'var(--red)' }} onBlur={(e) => Number(e.target.value) !== Number(p.sell_net) && updPart(p, { sell_net: Number(e.target.value) || 0 })} /></td>
                    <td>
                      <select value={p.status} disabled={closed} onChange={(e) => updPart(p, { status: e.target.value })}>
                        {['needed', 'ordered', 'arrived', 'installed'].map((s) => <option key={s} value={s}>{T('part_' + s)}</option>)}
                      </select>
                    </td>
                    <td>{!closed && <div className="row" style={{ flexWrap: 'nowrap', gap: 6 }}>
                      <button className="btn sm blk plus" disabled={busy} title={T('add_below')} aria-label={T('add_below')} onClick={() => addBelow(p, i)}>+</button>
                      <button className="btn sm line" disabled={busy} onClick={() => act(() => sb().from('car_parts').delete().eq('id', p.id))}>{T('del')}</button>
                    </div>}</td>
                  </tr>
                  {priceFor?.id === p.id && !closed && (
                    <tr><td colSpan={11}><PartPrice key={priceFor.no + priceFor.supplier} no={priceFor.no} supplier={priceFor.supplier} lang={lang} T={T} onClose={() => setPriceFor(null)} onPick={(o) => pickPrice(p, o)} /></td></tr>
                  )}</Fragment>
                ))}
                {!parts.length && <tr><td colSpan={11} className="mut">{T('no_parts')}</td></tr>}
              </tbody>
            </table>
          </div>
          {!closed && (
            <div className="addp">
              <input type="text" list="part-nums" placeholder={T('part_no')} aria-label={T('part_no') + ' ' + T('add_part')} value={np.no} onChange={(e) => setNp({ ...np, no: e.target.value })} onBlur={(e) => indexNew(e.target.value)} />
              <input type="text" placeholder={T('part_name')} aria-label={T('part_name')} value={np.name} onChange={(e) => setNp({ ...np, name: e.target.value })} />
              <input type="text" placeholder={T('brand')} aria-label={T('brand') + ' ' + T('add_part')} value={np.brand} onChange={(e) => setNp({ ...np, brand: e.target.value })} />
              <SupplierSelect T={T} value={np.supplier} label={T('supplier') + ' ' + T('add_part')} onChange={(v) => {
                setNp((x) => ({ ...x, supplier: v }));
                if (v && !np.no.trim()) toast(T('pr_noidx'));
                setPriceFor(v && np.no.trim() ? { id: 'new', no: np.no.trim(), supplier: v } : null);
              }} />
              <input type="number" placeholder={T('qty')} aria-label={T('qty')} value={np.qty} min="1" onChange={(e) => setNp({ ...np, qty: e.target.value })} />
              <input type="number" placeholder={T('buy_net')} aria-label={T('buy_net')} value={np.buy} min="0" onChange={(e) => setNp({ ...np, buy: e.target.value })} />
              <select aria-label={T('vat')} value={np.vat} onChange={(e) => setNp({ ...np, vat: e.target.value })}>
                {VATS.map((v) => <option key={v} value={v}>{T('vat')} {v}%</option>)}
              </select>
              <input type="number" placeholder={T('sell_net')} aria-label={T('sell_net')} value={np.sell} min="0" onChange={(e) => setNp({ ...np, sell: e.target.value })} />
              <button className="btn blk" disabled={busy} onClick={addPart}>{T('add_part')}</button>
            </div>
          )}

          {priceFor?.id === 'new' && !closed && (
            <PartPrice key={priceFor.no + priceFor.supplier} no={priceFor.no} supplier={priceFor.supplier} lang={lang} T={T} onClose={() => setPriceFor(null)}
              onPick={(o) => { setNp((x) => ({ ...x, buy: String(o.net), vat: o.vat, name: x.name || o.name || '', brand: o.brand || x.brand })); setPriceFor(null); }} />
          )}

          <datalist id="part-nums">{nums.map((n) => <option key={n.part_no} value={n.part_no}>{n.name}</option>)}</datalist>

          <div className="tots">
            <div><span>{T('labour_net')}</span><b>{zl(tt.labour)}</b></div>
            <div><span>{T('parts_net')}</span><b>{zl(tt.partsNet)}</b></div>
            <div><span>{T('vat_total')}</span><b>{zl(tt.vat)}</b></div>
            <div className="big"><span>{T('gross')}</span><b>{zl(tt.gross)}</b></div>
            <div><span>{T('parts_cost')}</span><b>{zl(tt.cost)}</b></div>
            <div className="pr"><span>{T('profit_before')}</span><b>{zl(tt.profit)}</b></div>
          </div>

          {!closed && noPrice.length > 0 && (
            <p className="err">{T('parts_no_price')}: {noPrice.map((p) => p.name).join(', ')}</p>
          )}
          <h3 className="h3">{T('pay_title')}</h3>
          <table className="tb stack pays">
            <tbody>
              {pays.map((p) => {
                const out = p.kind === 'refund' || p.kind === 'overpay_return';
                const canDel = me.role === 'owner' || (p.kind === 'deposit' && !closed);
                return (
                  <tr key={p.id} className={out ? 'out' : ''}>
                    <td data-l={T('date')}>{when(p.created_at)}</td>
                    <td data-l={T('status')}><b>{T(p.kind)}</b>{p.deduct_share && <> · <span className="mut sm">{T('deducted')}</span></>}</td>
                    <td data-l={T('amount')}><b>{out ? '− ' : ''}{zl(p.amount)}</b></td>
                    <td data-l={T('paid_by')}>{T(p.method)}</td>
                    <td data-l={T('note')}>{p.note || ''} <span className="mut sm">{p.by?.full_name || ''}</span></td>
                    <td>{canDel && <button className="btn sm line" disabled={busy} onClick={() => delPay(p)}>{T('remove')}</button>}</td>
                  </tr>
                );
              })}
              {!pays.length && <tr><td className="mut">{T('no_payments')}</td></tr>}
            </tbody>
          </table>

          {!closed && (
            <div className="addr">
              <input type="number" min="0" step="0.01" inputMode="decimal" placeholder={T('deposit_amount')} aria-label={T('deposit_amount')} value={dep.amount} onChange={(e) => setDep({ ...dep, amount: e.target.value })} />
              <select aria-label={T('deposit') + ' ' + T('paid_by')} value={dep.method} onChange={(e) => setDep({ ...dep, method: e.target.value })}>
                {['cash', 'card', 'transfer'].map((m) => <option key={m} value={m}>{T(m)}</option>)}
              </select>
              <input type="text" placeholder={T('note')} aria-label={T('note')} value={dep.note} onChange={(e) => setDep({ ...dep, note: e.target.value })} />
              <button className="btn blk" disabled={busy} onClick={addDeposit}>+ {T('add_deposit')}</button>
            </div>
          )}

          {!closed && paidDep > 0 && (
            <div className="tots">
              <div><span>{T('gross')}</span><b>{zl(tt.gross)}</b></div>
              <div><span>{T('deposits_paid')}</span><b>− {zl(paidDep)}</b></div>
              <div className="big"><span>{tt.gross - paidDep >= 0 ? T('left_to_pay') : T('give_back')}</span><b>{zl(Math.abs(tt.gross - paidDep))}</b></div>
            </div>
          )}

          {closed ? (
            <>
              <p className="paid">{T('closed_info')} {when(car.closed_at)}, {T('paid_by')}: {T(car.pay_method)} · {zl(car.paid_gross)}{refunded > 0 && <> · {T('refunded')}: {zl(refunded)}</>}</p>
              <h3 className="h3">{T('refund_title')}</h3>
              <div className="addr">
                <input type="number" min="0" step="0.01" inputMode="decimal" placeholder={T('refund_amount')} aria-label={T('refund_amount')} value={rf.amount} onChange={(e) => setRf({ ...rf, amount: e.target.value })} />
                <select aria-label={T('refund') + ' ' + T('paid_by')} value={rf.method} onChange={(e) => setRf({ ...rf, method: e.target.value })}>
                  {['cash', 'card', 'transfer'].map((m) => <option key={m} value={m}>{T(m)}</option>)}
                </select>
                <input type="text" placeholder={T('refund_reason_ph')} aria-label={T('reason')} value={rf.note} onChange={(e) => setRf({ ...rf, note: e.target.value })} style={{ gridColumn: 'span 2' }} />
              </div>
              <label className="chk"><input type="checkbox" checked={rf.deduct} onChange={(e) => setRf({ ...rf, deduct: e.target.checked })} /> {T('deduct_share')} <span className="mut sm">{T('deduct_hint')}</span></label>
              <button className="btn red" style={{ marginTop: 8 }} disabled={busy} onClick={addRefund}>{T('do_refund')}</button>
            </>
          ) : st === 'ready' ? (
            <div className="addr">
              <select aria-label={T('paid_by')} value={method} onChange={(e) => setMethod(e.target.value)}>
                {['card', 'cash', 'transfer'].map((m) => <option key={m} value={m}>{T(m)}</option>)}
              </select>
              <button className="btn red" disabled={busy} onClick={close}>{T('close_car')}{paidDep > 0 ? ` · ${tt.gross - paidDep >= 0 ? zl(tt.gross - paidDep) : T('give_back') + ' ' + zl(paidDep - tt.gross)}` : ''}</button>
            </div>
          ) : <p className="mut sm">{T('cant_close')}</p>}
        </div>
      </div>

      <style>{`
        .cg{display:grid;grid-template-columns:270px minmax(0,1fr);gap:28px;margin-top:6px}
        .jt textarea{field-sizing:content}
        @media(max-width:1000px){.cg{grid-template-columns:minmax(0,1fr)}}
        .jt td select,.pt td select{min-width:76px}
        .jt td:nth-child(3) select,.pt td:nth-child(10) select{min-width:128px;max-width:none}
        .plus{font-size:20px;line-height:1;min-width:40px;padding:0}
        .jt td input,.pt td input[type=number]{min-width:78px}
        .pt td:first-child{min-width:120px}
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
        .pays tr.out td{color:var(--red)}
        .chk{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-weight:600}
        .chk input{width:22px;height:22px}
      `}</style>
    </>
  );
}

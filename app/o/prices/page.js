'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { toast } from '@/components/ui';
import { DEPTS, deptName } from '@/lib/i18n';

const VATS = [23, 8, 5, 0];
const blankS = { name_pl: '', name_ru: '', name_uz: '', dept: 'mech', price: '' };
const blankP = { name_pl: '', name_ru: '', name_uz: '', buy: '', sell: '', vat: 23 };

export default function Prices() {
  const { lang, T } = useMe();
  const [svcs, setSvcs] = useState([]);
  const [parts, setParts] = useState([]);
  const [ns, setNs] = useState(blankS);
  const [np, setNp] = useState(blankP);

  const load = useCallback(async () => {
    const [s, p] = await Promise.all([
      sb().from('services').select('*, service_prices(price_net, vat_rate)').order('dept').order('sort'),
      sb().from('parts_catalog').select('*, parts_prices(buy_net, sell_net, vat_rate)').order('name_pl'),
    ]);
    setSvcs(s.data || []);
    setParts(p.data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const save = async (q) => {
    const r = await q;
    if (r.error) { console.error(r.error); return toast(T('err')); }
    toast(T('saved'));
    load();
  };

  const svcRow = (s, k, v) => save(sb().from('services').update({ [k]: v }).eq('id', s.id));
  const svcPrice = (s, patch) => save(sb().from('service_prices').upsert({
    service_id: s.id, price_net: s.service_prices?.price_net ?? 0, vat_rate: s.service_prices?.vat_rate ?? 23, ...patch,
  }));
  const partRow = (p, k, v) => save(sb().from('parts_catalog').update({ [k]: v }).eq('id', p.id));
  const partPrice = (p, patch) => save(sb().from('parts_prices').upsert({
    part_id: p.id, buy_net: p.parts_prices?.buy_net ?? 0, sell_net: p.parts_prices?.sell_net ?? 0, vat_rate: p.parts_prices?.vat_rate ?? 23, ...patch,
  }));

  async function addService() {
    if (!ns.name_pl.trim()) return;
    const { data, error } = await sb().from('services')
      .insert({ name_pl: ns.name_pl.trim(), name_ru: ns.name_ru.trim() || ns.name_pl.trim(), name_uz: ns.name_uz.trim() || ns.name_pl.trim(), dept: ns.dept, sort: 100 })
      .select('id').single();
    if (error) return toast(T('err'));
    await save(sb().from('service_prices').insert({ service_id: data.id, price_net: Number(ns.price) || 0 }));
    setNs(blankS);
  }
  async function addPart() {
    if (!np.name_pl.trim()) return;
    const { data, error } = await sb().from('parts_catalog')
      .insert({ name_pl: np.name_pl.trim(), name_ru: np.name_ru.trim() || np.name_pl.trim(), name_uz: np.name_uz.trim() || np.name_pl.trim() })
      .select('id').single();
    if (error) return toast(T('err'));
    await save(sb().from('parts_prices').insert({ part_id: data.id, buy_net: Number(np.buy) || 0, sell_net: Number(np.sell) || 0, vat_rate: Number(np.vat) }));
    setNp(blankP);
  }

  const txt = (val, onSave, label) => (
    <input type="text" defaultValue={val} aria-label={label} onBlur={(e) => e.target.value.trim() && e.target.value !== val && onSave(e.target.value.trim())} />
  );
  const num = (val, onSave, label) => (
    <input type="number" min="0" defaultValue={val ?? 0} aria-label={label} onBlur={(e) => Number(e.target.value) !== Number(val ?? 0) && onSave(Number(e.target.value) || 0)} />
  );
  const vat = (val, onSave) => (
    <select value={Number(val ?? 23)} onChange={(e) => onSave(Number(e.target.value))} aria-label={T('vat')}>
      {VATS.map((v) => <option key={v} value={v}>{v}%</option>)}
    </select>
  );

  return (
    <>
      <h1>{T('prices_title')}</h1>

      <h2 className="h2">{T('services')}</h2>
      <div className="scroll">
        <table className="tb wide">
          <thead><tr><th>{T('name_pl')}</th><th>{T('name_ru')}</th><th>{T('name_uz')}</th><th>{T('dept')}</th><th>{T('price_net')}</th><th>{T('vat')}</th><th></th></tr></thead>
          <tbody>
            {svcs.map((s) => (
              <tr key={s.id} style={s.active ? undefined : { opacity: 0.45 }}>
                <td>{txt(s.name_pl, (v) => svcRow(s, 'name_pl', v), T('name_pl'))}</td>
                <td>{txt(s.name_ru, (v) => svcRow(s, 'name_ru', v), T('name_ru'))}</td>
                <td>{txt(s.name_uz, (v) => svcRow(s, 'name_uz', v), T('name_uz'))}</td>
                <td>{deptName(lang, s.dept)}</td>
                <td>{num(s.service_prices?.price_net, (v) => svcPrice(s, { price_net: v }), T('price_net'))}</td>
                <td>{vat(s.service_prices?.vat_rate, (v) => svcPrice(s, { vat_rate: v }))}</td>
                <td><button className="btn sm line" onClick={() => svcRow(s, 'active', !s.active)}>{s.active ? T('deactivate') : T('activate')}</button></td>
              </tr>
            ))}
            <tr>
              <td><input type="text" placeholder={T('name_pl')} value={ns.name_pl} onChange={(e) => setNs({ ...ns, name_pl: e.target.value })} /></td>
              <td><input type="text" placeholder={T('name_ru')} value={ns.name_ru} onChange={(e) => setNs({ ...ns, name_ru: e.target.value })} /></td>
              <td><input type="text" placeholder={T('name_uz')} value={ns.name_uz} onChange={(e) => setNs({ ...ns, name_uz: e.target.value })} /></td>
              <td><select value={ns.dept} onChange={(e) => setNs({ ...ns, dept: e.target.value })}>{DEPTS.map((d) => <option key={d} value={d}>{deptName(lang, d)}</option>)}</select></td>
              <td><input type="number" placeholder={T('price_net')} value={ns.price} onChange={(e) => setNs({ ...ns, price: e.target.value })} /></td>
              <td></td>
              <td><button className="btn sm red" onClick={addService}>{T('add_service')}</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2 className="h2">{T('parts_catalog')}</h2>
      <div className="scroll">
        <table className="tb wide">
          <thead><tr><th>{T('name_pl')}</th><th>{T('name_ru')}</th><th>{T('name_uz')}</th><th>{T('buy_net')}</th><th>{T('sell_net')}</th><th>{T('vat')}</th><th></th></tr></thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.id} style={p.active ? undefined : { opacity: 0.45 }}>
                <td>{txt(p.name_pl, (v) => partRow(p, 'name_pl', v), T('name_pl'))}</td>
                <td>{txt(p.name_ru, (v) => partRow(p, 'name_ru', v), T('name_ru'))}</td>
                <td>{txt(p.name_uz, (v) => partRow(p, 'name_uz', v), T('name_uz'))}</td>
                <td>{num(p.parts_prices?.buy_net, (v) => partPrice(p, { buy_net: v }), T('buy_net'))}</td>
                <td>{num(p.parts_prices?.sell_net, (v) => partPrice(p, { sell_net: v }), T('sell_net'))}</td>
                <td>{vat(p.parts_prices?.vat_rate, (v) => partPrice(p, { vat_rate: v }))}</td>
                <td><button className="btn sm line" onClick={() => partRow(p, 'active', !p.active)}>{p.active ? T('deactivate') : T('activate')}</button></td>
              </tr>
            ))}
            <tr>
              <td><input type="text" placeholder={T('name_pl')} value={np.name_pl} onChange={(e) => setNp({ ...np, name_pl: e.target.value })} /></td>
              <td><input type="text" placeholder={T('name_ru')} value={np.name_ru} onChange={(e) => setNp({ ...np, name_ru: e.target.value })} /></td>
              <td><input type="text" placeholder={T('name_uz')} value={np.name_uz} onChange={(e) => setNp({ ...np, name_uz: e.target.value })} /></td>
              <td><input type="number" placeholder={T('buy_net')} value={np.buy} onChange={(e) => setNp({ ...np, buy: e.target.value })} /></td>
              <td><input type="number" placeholder={T('sell_net')} value={np.sell} onChange={(e) => setNp({ ...np, sell: e.target.value })} /></td>
              <td>{vat(np.vat, (v) => setNp({ ...np, vat: v }))}</td>
              <td><button className="btn sm red" onClick={addPart}>{T('add_catalog_part')}</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <style>{`.tb.wide{min-width:860px}.tb.wide input,.tb.wide select{max-width:none}`}</style>
    </>
  );
}

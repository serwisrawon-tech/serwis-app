'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { useStored } from '@/lib/cache';
import { useMe } from '@/components/Me';
import { toast } from '@/components/ui';
import { DEPTS, deptName } from '@/lib/i18n';

// Common job names, shown only as quick suggestions at car intake. No prices:
// every repair is priced by hand.
const blank = { name_pl: '', name_ru: '', name_uz: '', dept: 'mech' };

export default function Templates() {
  const { lang, T } = useMe();
  const [list, setList] = useStored('catalog', []);
  const [n, setN] = useState(blank);

  const load = useCallback(async () => {
    const { data } = await sb().from('services').select('*').order('dept').order('sort').order('name_pl');
    setList(data || []);
  }, [setList]);
  useEffect(() => { load(); }, [load]);

  const save = async (q) => {
    const r = await q;
    if (r.error) { console.error(r.error); return toast(T('err')); }
    toast(T('saved'));
    load();
  };
  const upd = (s, k, v) => save(sb().from('services').update({ [k]: v }).eq('id', s.id));
  const add = () => {
    if (!n.name_pl.trim()) return;
    save(sb().from('services').insert({
      name_pl: n.name_pl.trim(), name_ru: n.name_ru.trim() || n.name_pl.trim(), name_uz: n.name_uz.trim() || n.name_pl.trim(), dept: n.dept, sort: 100,
    }));
    setN({ ...blank, dept: n.dept });
  };
  const txt = (s, k) => (
    <input type="text" key={s[k]} defaultValue={s[k]} aria-label={T(k)} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== s[k] && upd(s, k, e.target.value.trim())} />
  );

  return (
    <>
      <h1>{T('templates_title')}</h1>
      <p className="mut" style={{ maxWidth: 680 }}>{T('templates_hint')}</p>
      <div className="scroll">
        <table className="tb" style={{ minWidth: 760 }}>
          <thead><tr><th>{T('name_pl')}</th><th>{T('name_ru')}</th><th>{T('name_uz')}</th><th>{T('dept')}</th><th></th></tr></thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.id} style={s.active ? undefined : { opacity: 0.45 }}>
                <td>{txt(s, 'name_pl')}</td><td>{txt(s, 'name_ru')}</td><td>{txt(s, 'name_uz')}</td>
                <td>
                  <select value={s.dept} onChange={(e) => upd(s, 'dept', e.target.value)} aria-label={T('dept')}>
                    {DEPTS.map((d) => <option key={d} value={d}>{deptName(lang, d)}</option>)}
                  </select>
                </td>
                <td><button className="btn sm line" onClick={() => upd(s, 'active', !s.active)}>{s.active ? T('deactivate') : T('activate')}</button></td>
              </tr>
            ))}
            <tr>
              <td><input type="text" placeholder={T('name_pl')} value={n.name_pl} onChange={(e) => setN({ ...n, name_pl: e.target.value })} /></td>
              <td><input type="text" placeholder={T('name_ru')} value={n.name_ru} onChange={(e) => setN({ ...n, name_ru: e.target.value })} /></td>
              <td><input type="text" placeholder={T('name_uz')} value={n.name_uz} onChange={(e) => setN({ ...n, name_uz: e.target.value })} /></td>
              <td><select value={n.dept} onChange={(e) => setN({ ...n, dept: e.target.value })}>{DEPTS.map((d) => <option key={d} value={d}>{deptName(lang, d)}</option>)}</select></td>
              <td><button className="btn sm red" onClick={add}>{T('add_service')}</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <style>{`.tb input,.tb select{max-width:none}`}</style>
    </>
  );
}

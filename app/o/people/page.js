'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { useMe } from '@/components/Me';
import { toast } from '@/components/ui';
import { DEPTS, deptName } from '@/lib/i18n';
import { createPerson, setPassword, setActive } from '../../actions';

export default function People() {
  const { me, lang, T } = useMe();
  const [list, setList] = useState([]);
  const [f, setF] = useState({ name: '', username: '', password: '', role: 'tech', dept: 'mech' });
  const [pins, setPins] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await sb().from('profiles').select('*').order('role').order('full_name');
    setList(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (me.role !== 'owner') return <p>403</p>;

  async function run(fn, after) {
    setBusy(true);
    setMsg('');
    const r = await fn();
    setBusy(false);
    if (r?.error) return setMsg(r.error);
    toast(T('saved'));
    after?.();
    load();
  }

  return (
    <div style={{ maxWidth: 960 }}>
      <h1>{T('people_title')}</h1>
      <p className="mut">{T('pin_hint')}</p>

      <h2 className="h2">{T('create_user')}</h2>
      <div className="fg">
        <label className="f">{T('name')}<input type="text" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="f">{T('username')}<input type="text" autoCapitalize="none" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></label>
        <label className="f">{T('pin_or_pass')}<input type="text" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        <label className="f">{T('role')}
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {['tech', 'manager', 'owner'].map((r) => <option key={r} value={r}>{T('role_' + r)}</option>)}
          </select>
        </label>
        {f.role === 'tech' && (
          <label className="f">{T('dept')}
            <select value={f.dept} onChange={(e) => setF({ ...f, dept: e.target.value })}>
              {DEPTS.map((d) => <option key={d} value={d}>{deptName(lang, d)}</option>)}
            </select>
          </label>
        )}
      </div>
      {msg && <p className="err">{msg}</p>}
      <button className="btn red" style={{ marginTop: 12 }} disabled={busy}
        onClick={() => run(() => createPerson(f), () => setF({ name: '', username: '', password: '', role: 'tech', dept: f.dept }))}>
        {T('create_user')}
      </button>

      <h2 className="h2">{T('nav_people')}</h2>
      <table className="tb stack">
        <thead><tr><th>{T('name')}</th><th>{T('username')}</th><th>{T('role')}</th><th>{T('dept')}</th><th>{T('new_pin')}</th><th></th></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id} style={p.active ? undefined : { opacity: 0.5 }}>
              <td data-l={T('name')}><b>{p.full_name}</b>{!p.active && <> <span className="pill out">{T('blocked')}</span></>}</td>
              <td data-l={T('username')}>{p.username}</td>
              <td data-l={T('role')}>{T('role_' + p.role)}</td>
              <td data-l={T('dept')}>{p.dept ? deptName(lang, p.dept) : '—'}</td>
              <td data-l={T('new_pin')}>
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <input type="text" style={{ maxWidth: 120 }} value={pins[p.id] || ''} onChange={(e) => setPins({ ...pins, [p.id]: e.target.value })} aria-label={T('new_pin')} />
                  <button className="btn sm blk" disabled={busy || !pins[p.id]} onClick={() => run(() => setPassword(p.id, pins[p.id]), () => setPins({ ...pins, [p.id]: '' }))}>{T('reset_pin')}</button>
                </div>
              </td>
              <td>{p.id !== me.id && (
                <button className="btn sm line" disabled={busy} onClick={() => run(() => setActive(p.id, !p.active))}>
                  {p.active ? T('deactivate') : T('activate')}
                </button>
              )}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

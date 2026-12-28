'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { useStored } from '@/lib/cache';
import { useMe } from '@/components/Me';
import { toast } from '@/components/ui';
import { DEPTS, deptName } from '@/lib/i18n';
import { createPerson, setPassword, setActive, renamePerson } from '@/app/actions';

export default function People() {
  const { me, lang, T } = useMe();
  const [list, setList] = useStored('people', []);
  const [f, setF] = useState({ name: '', username: '', password: '', role: 'tech', dept: 'mech', share: '' });
  const [shares, setShares] = useStored('shares', {});
  const [pins, setPins] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([
      sb().from('profiles').select('*').order('role').order('full_name'),
      sb().from('worker_shares').select('user_id, pct'),
    ]);
    if (p.error || s.error) return console.error(p.error || s.error);
    setShares(Object.fromEntries(s.data.map((x) => [x.user_id, Number(x.pct)])));
    setList(p.data);
  }, [setList, setShares]);
  useEffect(() => { load(); }, [load]);

  if (me.role !== 'owner') return <p>403</p>;

  async function run(fn, after) {
    setBusy(true);
    setMsg('');
    const r = await fn();
    setBusy(false);
    if (r?.error) { setMsg(r.error.message || r.error); return load(); }
    toast(T('saved'));
    after?.();
    load();
  }

  const setShare = (id, pct) => sb().rpc('set_worker_share', { p_user: id, p_pct: pct });
  const addPerson = async () => {
    const r = await createPerson(f);
    if (r?.ok && f.role === 'tech' && f.share !== '') return setShare(r.id, Number(f.share));
    return r;
  };

  return (
    <div style={{ maxWidth: 1060 }}>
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
        {f.role === 'tech' && (
          <label className="f">{T('share')}
            <input type="number" min="0" max="100" step="1" value={f.share} onChange={(e) => setF({ ...f, share: e.target.value })} />
          </label>
        )}
      </div>
      {msg && <p className="err">{msg}</p>}
      <button className="btn red" style={{ marginTop: 12 }} disabled={busy}
        onClick={() => run(addPerson, () => setF({ name: '', username: '', password: '', role: 'tech', dept: f.dept, share: '' }))}>
        {T('create_user')}
      </button>

      <h2 className="h2">{T('nav_people')}</h2>
      <p className="mut" style={{ maxWidth: 700 }}>{T('share_hint')}</p>
      <table className="tb stack">
        <thead><tr><th>{T('name')}</th><th>{T('username')}</th><th>{T('role')}</th><th>{T('dept')}</th><th>{T('share')}</th><th>{T('new_pin')}</th><th></th></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id} style={p.active ? undefined : { opacity: 0.5 }}>
              <td data-l={T('name')}>
                <input type="text" key={'n' + p.full_name} defaultValue={p.full_name} aria-label={`${T('name')}: ${p.full_name}`}
                  onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== p.full_name ? run(() => renamePerson(p.id, { name: e.target.value })) : (e.target.value = p.full_name)} />
                {!p.active && <> <span className="pill out">{T('blocked')}</span></>}
              </td>
              <td data-l={T('username')}>
                <input type="text" autoCapitalize="none" autoComplete="off" spellCheck={false} key={'u' + p.username} defaultValue={p.username} aria-label={`${T('username')}: ${p.full_name}`}
                  style={{ maxWidth: 140 }}
                  onBlur={(e) => e.target.value.trim() && e.target.value.trim().toLowerCase() !== p.username ? run(() => renamePerson(p.id, { username: e.target.value }), () => toast(T('login_changed'))) : (e.target.value = p.username)} />
              </td>
              <td data-l={T('role')}>{p.id === me.id ? T('role_' + p.role) : (
                <select value={p.role} aria-label={`${T('role')}: ${p.full_name}`} onChange={(e) => run(() => renamePerson(p.id, { role: e.target.value }))}>
                  {['tech', 'manager', 'owner'].map((r) => <option key={r} value={r}>{T('role_' + r)}</option>)}
                </select>
              )}</td>
              <td data-l={T('dept')}>{p.role === 'tech' ? (
                <select value={p.dept || 'mech'} aria-label={`${T('dept')}: ${p.full_name}`} onChange={(e) => run(() => renamePerson(p.id, { dept: e.target.value }))}>
                  {DEPTS.map((d) => <option key={d} value={d}>{deptName(lang, d)}</option>)}
                </select>
              ) : '—'}</td>
              <td data-l={T('share')}>{p.role === 'tech' ? (
                <input type="number" min="0" max="100" step="1" key={shares[p.id] ?? 'none'} defaultValue={shares[p.id] ?? ''} placeholder="—" aria-label={`${T('share')}: ${p.full_name}`}
                  style={{ maxWidth: 80, borderColor: shares[p.id] === undefined ? 'var(--red)' : undefined }}
                  onBlur={(e) => e.target.value !== '' && Number(e.target.value) !== shares[p.id] && run(() => setShare(p.id, Number(e.target.value)))} />
              ) : '—'}</td>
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

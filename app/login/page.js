'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb, toEmail } from '@/lib/supabase';
import { saveMe, forgetMe, homeOf } from '@/lib/session';

export default function Login() {
  const router = useRouter();
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const { data, error } = await sb().auth.signInWithPassword({ email: toEmail(user), password: pass });
    if (error) {
      setBusy(false);
      return setErr('Zły login lub hasło · Login yoki parol noto‘g‘ri');
    }
    forgetMe();
    const { data: me } = await sb().from('profiles').select('*').eq('id', data.user.id).maybeSingle();
    if (me?.active) saveMe(me);
    router.replace(me ? homeOf(me.role) : '/');
  }

  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 380, display: 'grid', gap: 14 }}>
        <div className="logo" style={{ marginBottom: 8 }}>
          <i style={{ width: 44, height: 44, background: 'var(--red)', borderRadius: 10, display: 'grid', placeItems: 'center' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" /></svg>
          </i>
          <b style={{ fontSize: 34 }}>Serwis</b>
        </div>
        <label className="f" htmlFor="u">Login · Foydalanuvchi
          <input id="u" type="text" autoCapitalize="none" autoComplete="username" value={user} onChange={(e) => setUser(e.target.value)} required />
        </label>
        <label className="f" htmlFor="p">Hasło lub PIN · Parol yoki PIN
          <input id="p" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} required />
        </label>
        {err && <p className="err" style={{ margin: 0 }}>{err}</p>}
        <button className="btn big red" disabled={busy}>Zaloguj · Kirish</button>
      </form>
    </main>
  );
}

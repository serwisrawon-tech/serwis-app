'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { t } from '@/lib/i18n';
import { memMe, savedMe, saveMe, forgetMe, sessionUser, homeOf } from '@/lib/session';

const Ctx = createContext(null);

// draws the screen from the saved profile at once, then checks it with the database
export function MeProvider({ roles, fixedLang, children }) {
  const [me, setMe] = useState(() => { const m = memMe(); return m && roles.includes(m.role) ? m : null; });
  const router = useRouter();

  useEffect(() => {
    (async () => {
      const user = await sessionUser();
      if (!user) { forgetMe(); return router.replace('/login'); }
      const known = savedMe(user.id);
      if (known && roles.includes(known.role)) setMe(known);
      const { data, error } = await sb().from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) return; // no connection right now: do not log the person out
      if (!data || !data.active) {
        forgetMe();
        await sb().auth.signOut();
        return router.replace('/login');
      }
      saveMe(data);
      if (!roles.includes(data.role)) return router.replace(homeOf(data.role));
      setMe(data);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me) return <div className="loading">…</div>;
  const lang = fixedLang || (me.lang === 'ru' ? 'ru' : 'pl');
  const setLang = async (l) => {
    const next = { ...me, lang: l };
    setMe(next);
    saveMe(next);
    await sb().rpc('set_my_lang', { p_lang: l });
  };
  const T = (k) => t(lang, k);
  return <Ctx.Provider value={{ me, lang, setLang, T }}>{children}</Ctx.Provider>;
}

export const useMe = () => useContext(Ctx);

export async function logout(router) {
  forgetMe();
  await sb().auth.signOut();
  router.replace('/login');
}

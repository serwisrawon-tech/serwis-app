'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { t } from '@/lib/i18n';

const Ctx = createContext(null);

// loads the signed-in person's profile and checks the role for this part of the app
export function MeProvider({ roles, fixedLang, children }) {
  const [me, setMe] = useState(null);
  const router = useRouter();

  useEffect(() => {
    (async () => {
      const { data: { user } } = await sb().auth.getUser();
      if (!user) return router.replace('/login');
      const { data } = await sb().from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (!data || !data.active) {
        await sb().auth.signOut();
        return router.replace('/login');
      }
      if (!roles.includes(data.role)) return router.replace('/');
      setMe(data);
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!me) return <div className="loading">…</div>;
  const lang = fixedLang || (me.lang === 'ru' ? 'ru' : 'pl');
  const setLang = async (l) => {
    setMe({ ...me, lang: l });
    await sb().rpc('set_my_lang', { p_lang: l });
  };
  const T = (k) => t(lang, k);
  return <Ctx.Provider value={{ me, lang, setLang, T }}>{children}</Ctx.Provider>;
}

export const useMe = () => useContext(Ctx);

export async function logout(router) {
  await sb().auth.signOut();
  router.replace('/login');
}

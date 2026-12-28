'use client';
import { createBrowserClient } from '@supabase/ssr';
import { processLock } from '@supabase/supabase-js';

// No request may hang for ever: a read that gets no answer is cut and tried once more,
// a save is cut after 25 s so the screen shows an error instead of loading without end.
async function patientFetch(input, init = {}) {
  const method = (init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
  const read = method === 'GET' || method === 'HEAD';
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const outer = init.signal;
    if (outer) outer.addEventListener('abort', () => ctrl.abort(), { once: true });
    const timer = setTimeout(() => ctrl.abort(), read ? 10000 : 25000);
    try {
      return await fetch(input, { ...init, signal: ctrl.signal });
    } catch (e) {
      if (outer?.aborted || !read || attempt >= 1) throw e;
    } finally {
      clearTimeout(timer);
    }
  }
}

let client;
export function sb() {
  if (!client) {
    client = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      global: { fetch: patientFetch },
      // the default cross-tab lock can get stuck when the app is open in several tabs or comes back
      // from the background, and then every screen waits for ever; an in-tab lock does not
      auth: { lock: processLock },
    });
  }
  return client;
}

// usernames are turned into internal e-mail addresses for Supabase Auth
export const USER_DOMAIN = 'serwis.app';
export const toEmail = (username) => {
  const u = String(username || '').trim().toLowerCase();
  return u.includes('@') ? u : `${u}@${USER_DOMAIN}`;
};

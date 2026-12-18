'use client';
import { createBrowserClient } from '@supabase/ssr';

let client;
export function sb() {
  if (!client) {
    client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );
  }
  return client;
}

// usernames are turned into internal e-mail addresses for Supabase Auth
export const USER_DOMAIN = 'serwis.app';
export const toEmail = (username) => {
  const u = String(username || '').trim().toLowerCase();
  return u.includes('@') ? u : `${u}@${USER_DOMAIN}`;
};

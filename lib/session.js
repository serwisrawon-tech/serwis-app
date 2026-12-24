'use client';
import { sb } from '@/lib/supabase';
import { clearCache } from '@/lib/cache';

const KEY = 'serwis-me';
export const homeOf = (role) => ({ tech: '/t', owner: '/o' }[role] || '/m');

let mem = null;
// The saved profile only decides which screen to draw first.
// What a person may read or change is always checked by the database.
export function savedMe(userId) {
  if (mem?.id === userId) return mem;
  try {
    const m = JSON.parse(localStorage.getItem(KEY) || 'null');
    return m?.id === userId ? (mem = m) : null;
  } catch { return null; }
}
export const memMe = () => mem;
export function saveMe(me) {
  mem = me;
  try { localStorage.setItem(KEY, JSON.stringify(me)); } catch { /* private mode */ }
  document.cookie = `serwis-role=${me.role};path=/;max-age=31536000;samesite=lax`;
}
export function forgetMe() {
  mem = null;
  clearCache();
  try { localStorage.removeItem(KEY); } catch { /* private mode */ }
  document.cookie = 'serwis-role=;path=/;max-age=0';
}
export async function sessionUser() {
  const { data: { session } } = await sb().auth.getSession();
  return session?.user || null;
}

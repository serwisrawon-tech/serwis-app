/** @type {import('next').NextConfig} */
// Vercel may refuse key-like values in NEXT_PUBLIC_ variables, so the
// public Supabase values can also be stored as SUPABASE_URL / SUPABASE_ANON_KEY.
// people often copy the API URL with /rest/v1/ at the end: keep only https://xxxx.supabase.co
const clean = (u) => (u || '').trim().replace(/\/(rest|auth)\/v1\/?$/, '').replace(/\/+$/, '');

export default {
  env: {
    NEXT_PUBLIC_SUPABASE_URL: clean(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
  },
  experimental: { staleTimes: { dynamic: 300, static: 3600 }, serverActions: { bodySizeLimit: '2mb' } },
};

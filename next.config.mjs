/** @type {import('next').NextConfig} */
// Vercel may refuse key-like values in NEXT_PUBLIC_ variables, so the
// public Supabase values can also be stored as SUPABASE_URL / SUPABASE_ANON_KEY.
export default {
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY,
  },
  experimental: { serverActions: { bodySizeLimit: '2mb' } },
};

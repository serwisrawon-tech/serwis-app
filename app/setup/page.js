import { redirect } from 'next/navigation';
import { adminClient } from '@/lib/supabase-server';
import SetupForm from './SetupForm';

export const dynamic = 'force-dynamic';

function NotReady({ title, text, detail }) {
  return (
    <main style={{ padding: 24, maxWidth: 600, margin: '0 auto' }}>
      <h1>{title}</h1>
      <p>{text}</p>
      {detail && <p className="mut sm">{detail}</p>}
    </main>
  );
}

export default async function Setup() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url.trim())) {
    return <NotReady title="Zły adres Supabase" text="SUPABASE_URL w Vercel musi wyglądać tak: https://xxxx.supabase.co (bez niczego po .co). Popraw i zrób Redeploy." detail={url ? `Teraz: ${url}` : 'Brak wartości.'} />;
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return <NotReady title="Brak klucza" text="Dodaj SUPABASE_SERVICE_ROLE_KEY w Vercel (Supabase → Project Settings → API Keys → service_role / secret) i zrób Redeploy." />;
  }
  const admin = adminClient();
  // the owner account can only be created with the secret key: check it first
  const test = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
  if (test.error) {
    return <NotReady title="Zły klucz SUPABASE_SERVICE_ROLE_KEY" text="W Vercel w SUPABASE_SERVICE_ROLE_KEY musi być klucz service_role (secret), a nie anon / publishable. Popraw go i zrób Redeploy." detail={test.error.message} />;
  }
  // a normal (not HEAD) request so a database error comes back with its message
  const { count, error } = await admin.from('profiles').select('id', { count: 'exact' }).limit(1);
  if (error) {
    return <NotReady title="Baza danych nie jest gotowa" text="Uruchom plik supabase/migrations/0001_init.sql w Supabase (SQL Editor) i sprawdź Project Settings → Data API (włączone, schemat public)." detail={[error.code, error.message, error.hint].filter(Boolean).join(' · ') || JSON.stringify(error)} />;
  }
  if (count > 0) redirect('/login');
  return <SetupForm />;
}

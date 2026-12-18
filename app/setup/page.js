import { redirect } from 'next/navigation';
import { adminClient } from '@/lib/supabase-server';
import SetupForm from './SetupForm';

export const dynamic = 'force-dynamic';

export default async function Setup() {
  const { count, error } = await adminClient().from('profiles').select('id', { count: 'exact', head: true });
  if (error) {
    return (
      <main style={{ padding: 24, maxWidth: 560, margin: '0 auto' }}>
        <h1>Baza danych nie jest gotowa</h1>
        <p>Uruchom plik <code>supabase/migrations/0001_init.sql</code> w Supabase (SQL Editor) i sprawdź zmienne środowiskowe.</p>
        <p className="mut sm">{error.message}</p>
      </main>
    );
  }
  if (count > 0) redirect('/login');
  return <SetupForm />;
}

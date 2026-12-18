'use client';
import { useActionState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createOwner } from '../actions';

export default function SetupForm() {
  const [state, action, pending] = useActionState(createOwner, null);
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) router.replace('/login');
  }, [state, router]);
  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <form action={action} style={{ width: '100%', maxWidth: 420, display: 'grid', gap: 12 }}>
        <h1>Pierwsze uruchomienie</h1>
        <p className="mut" style={{ margin: 0 }}>Utwórz konto właściciela. Pozostałe osoby dodasz potem w zakładce Ludzie.</p>
        <label className="f">Imię i nazwisko<input type="text" name="name" required /></label>
        <label className="f">Login<input type="text" name="username" autoCapitalize="none" required /></label>
        <label className="f">Hasło (min. 8 znaków)<input type="password" name="password" minLength={8} required /></label>
        {state?.error && <p className="err">{state.error}</p>}
        <button className="btn big red" disabled={pending}>Utwórz konto</button>
      </form>
    </main>
  );
}

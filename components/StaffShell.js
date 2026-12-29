'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { preloadStaff } from '@/lib/data';
import { MeProvider, useMe, logout } from '@/components/Me';

function Bar() {
  const { me, lang, setLang, T } = useMe();
  const path = usePathname();
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(preloadStaff, 600);
    return () => clearTimeout(t);
  }, []);
  const links = [
    ['/m', T('nav_board')],
    ['/m/new', T('nav_new')],
    ['/m/bookings', T('nav_bookings')],
    ['/m/expenses', T('nav_expenses')],
    ['/o', T('nav_reports')],
    ...(me.role === 'owner' ? [['/o/payouts', T('nav_payouts')], ['/o/prices', T('nav_prices')], ['/o/people', T('nav_people')]] : []),
  ];
  return (
    <header className="top">
      <Link href="/m" className="logo">
        <i><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" /></svg></i>
        <b>Serwis</b>
      </Link>
      <nav className="nav">
        {links.map(([href, label]) => (
          <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>
        ))}
        <button className="lang" aria-pressed={lang === 'pl'} onClick={() => setLang('pl')}>PL</button>
        <button className="lang" aria-pressed={lang === 'ru'} onClick={() => setLang('ru')}>RU</button>
        <button onClick={() => logout(router)} title={me.full_name}>{T('logout')}</button>
      </nav>
    </header>
  );
}

export default function StaffShell({ children }) {
  return (
    <MeProvider roles={['owner', 'manager']}>
      <Bar />
      <main className="staff">{children}</main>
    </MeProvider>
  );
}

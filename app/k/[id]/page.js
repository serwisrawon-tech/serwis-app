'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { useStored } from '@/lib/cache';
import { totals, zl, gross } from '@/lib/money';
import { locale, jobTitle } from '@/lib/i18n';

// What the client sees: work done, parts fitted and sale prices with VAT.
// Purchase prices, suppliers and margins are never loaded into this page.
const TXT = {
  pl: {
    title: 'Podsumowanie naprawy', car: 'Pojazd', client: 'Klient', date: 'Data', vin: 'VIN', mileage: 'Przebieg',
    work: 'Wykonane prace', parts: 'Części', qty: 'Ilość', unit: 'Cena jedn. brutto', price: 'Cena brutto',
    net: 'Razem netto', vat: 'VAT', gross: 'Do zapłaty', back: 'Wróć do auta', print: 'Drukuj', none: 'Brak',
    missing: 'Uwaga: niektóre pozycje nie mają jeszcze ceny (widoczne tylko dla serwisu).', complaint: 'Zgłoszenie',
    total: 'Razem brutto', deposit: 'Wpłacona zaliczka', left: 'Pozostało do zapłaty', back_money: 'Do zwrotu', paid: 'Zapłacono', refund: 'Zwrot',
  },
  ru: {
    title: 'Итог ремонта', car: 'Автомобиль', client: 'Клиент', date: 'Дата', vin: 'VIN', mileage: 'Пробег',
    work: 'Выполненные работы', parts: 'Запчасти', qty: 'Кол-во', unit: 'Цена за ед. брутто', price: 'Цена брутто',
    net: 'Итого нетто', vat: 'НДС', gross: 'К оплате', back: 'Назад к авто', print: 'Печать', none: 'Нет',
    missing: 'Внимание: у некоторых позиций ещё нет цены (видно только сервису).', complaint: 'Жалоба',
    total: 'Итого брутто', deposit: 'Внесена предоплата', left: 'Осталось оплатить', back_money: 'К возврату', paid: 'Оплачено', refund: 'Возврат',
  },
};

export default function ClientView() {
  const { id } = useParams();
  const [lang, setLang] = useState('pl');
  const [d, setD] = useStored(`client:${id}`);

  useEffect(() => {
    (async () => {
      const [car, jobs, parts, pays] = await Promise.all([
        sb().from('cars').select('id, make, model, plate, vin, mileage, complaint, closed_at, car_clients(name)').eq('id', id).maybeSingle(),
        sb().from('jobs').select('id, title, position, services(name_pl, name_ru, name_uz), job_prices(price_net, vat_rate)').eq('car_id', id).order('position'),
        sb().from('car_parts').select('id, name, qty, sell_net, vat_rate').eq('car_id', id).neq('name', '').order('pos').order('created_at'),
        sb().from('car_payments').select('kind, amount').eq('car_id', id),
      ]);
      setD({ car: car.data, jobs: jobs.data || [], parts: parts.data || [], pays: pays.data || [] });
    })();
  }, [id, setD]);

  const L = TXT[lang];
  if (!d) return <p className="loading">…</p>;
  if (!d.car) return <p className="loading">404</p>;
  const { car, jobs, parts } = d;
  const t = totals(jobs, parts);
  const by = (k) => (d.pays || []).filter((p) => p.kind === k).reduce((a, p) => a + Number(p.amount), 0);
  const dep = by('deposit'), refund = by('refund');
  const missing = jobs.some((j) => !(Number(j.job_prices?.price_net) > 0)) || parts.some((p) => !(Number(p.sell_net) > 0));
  const money = (n) => (Number(n) > 0 ? zl(n) : '—');

  return (
    <main className="cv">
      <div className="bar no-print">
        <Link className="btn line" href={`/m/car/${car.id}`}>‹ {L.back}</Link>
        <span className="row">
          <button className="btn line" aria-pressed={lang === 'pl'} onClick={() => setLang('pl')}>PL</button>
          <button className="btn line" aria-pressed={lang === 'ru'} onClick={() => setLang('ru')}>RU</button>
          <button className="btn red" onClick={() => window.print()}>{L.print}</button>
        </span>
      </div>
      {missing && <p className="err no-print">{L.missing}</p>}

      <header className="hd">
        <div className="logo">
          <i><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z" /></svg></i>
          <b>Serwis</b>
        </div>
        <h1>{L.title}</h1>
      </header>

      <dl className="info">
        <div><dt>{L.car}</dt><dd>{car.make} {car.model}{car.plate ? ` · ${car.plate}` : ''}</dd></div>
        {car.car_clients?.name && <div><dt>{L.client}</dt><dd>{car.car_clients.name}</dd></div>}
        {car.vin && <div><dt>{L.vin}</dt><dd>{car.vin}</dd></div>}
        {car.mileage && <div><dt>{L.mileage}</dt><dd>{car.mileage.toLocaleString(locale(lang))} km</dd></div>}
        <div><dt>{L.date}</dt><dd>{new Date().toLocaleDateString(locale(lang))}</dd></div>
      </dl>

      <h2>{L.work}</h2>
      <table className="lines">
        <thead><tr><th>#</th><th></th><th className="r">{L.price}</th></tr></thead>
        <tbody>
          {jobs.map((j, i) => (
            <tr key={j.id}>
              <td className="n">{i + 1}</td>
              <td style={{ whiteSpace: 'pre-line' }}>{jobTitle(lang, j)}</td>
              <td className="r">{money(gross(j.job_prices?.price_net, j.job_prices?.vat_rate ?? 23))}</td>
            </tr>
          ))}
          {!jobs.length && <tr><td colSpan={3} className="mut">{L.none}</td></tr>}
        </tbody>
      </table>

      <h2>{L.parts}</h2>
      <table className="lines">
        <thead><tr><th>#</th><th></th><th className="r">{L.qty}</th><th className="r">{L.unit}</th><th className="r">{L.price}</th></tr></thead>
        <tbody>
          {parts.map((p, i) => (
            <tr key={p.id}>
              <td className="n">{i + 1}</td>
              <td>{p.name}</td>
              <td className="r">{Number(p.qty)}</td>
              <td className="r">{money(gross(p.sell_net, p.vat_rate))}</td>
              <td className="r">{money(gross(p.sell_net, p.vat_rate) * Number(p.qty))}</td>
            </tr>
          ))}
          {!parts.length && <tr><td colSpan={5} className="mut">{L.none}</td></tr>}
        </tbody>
      </table>

      <div className="sum">
        <div><span>{L.net}</span><b>{zl(t.net)}</b></div>
        <div><span>{L.vat}</span><b>{zl(t.vat)}</b></div>
        {car.closed_at ? (
          <>
            <div className="tot"><span>{L.paid}</span><b>{zl(t.gross)}</b></div>
            {refund > 0 && <div><span>{L.refund}</span><b>− {zl(refund)}</b></div>}
          </>
        ) : dep > 0 ? (
          <>
            <div><span>{L.total}</span><b>{zl(t.gross)}</b></div>
            <div><span>{L.deposit}</span><b>− {zl(dep)}</b></div>
            <div className="tot"><span>{t.gross - dep >= 0 ? L.left : L.back_money}</span><b>{zl(Math.abs(t.gross - dep))}</b></div>
          </>
        ) : <div className="tot"><span>{L.gross}</span><b>{zl(t.gross)}</b></div>}
      </div>

      <style>{`
        .cv{max-width:860px;margin:0 auto;padding:20px 16px 60px}
        .bar{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:16px}
        .bar .btn[aria-pressed=true]{background:var(--blk);color:#fff;border-color:var(--blk)}
        .hd{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;border-bottom:5px solid var(--red);padding-bottom:12px}
        .hd .logo{display:flex;align-items:center;gap:10px}
        .hd .logo i{width:34px;height:34px;background:var(--red);border-radius:8px;display:grid;place-items:center}
        .hd .logo b{font:700 28px/1 var(--font-head),sans-serif}
        .info{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px 20px;margin:18px 0}
        .info dt{font-size:13px;color:var(--mut)}
        .info dd{margin:0;font-weight:700;font-size:18px;overflow-wrap:anywhere}
        .cv h2{font-size:26px;margin:24px 0 8px}
        .lines{width:100%;border-collapse:collapse;font-size:17px}
        .lines th{text-align:start;font-size:13px;color:var(--mut);font-weight:600;border-bottom:2px solid var(--ink);padding:6px 8px 6px 0}
        .lines td{border-bottom:1px solid var(--line);padding:10px 8px 10px 0;vertical-align:top}
        .lines .r{text-align:end;white-space:nowrap}
        .lines .n{width:32px;color:var(--mut)}
        .sum{margin:24px 0 0 auto;max-width:360px;display:grid;gap:6px}
        .sum div{display:flex;justify-content:space-between;gap:12px;font-size:18px}
        .sum .tot{background:var(--blk);color:#fff;border-radius:12px;padding:12px 16px;margin-top:6px}
        .sum .tot b{font:700 30px/1 var(--font-head),sans-serif}
        @media print{.no-print{display:none!important}.cv{padding:0}.sum .tot{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
      `}</style>
    </main>
  );
}

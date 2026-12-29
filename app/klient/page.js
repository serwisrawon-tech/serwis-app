'use client';
import { useEffect, useRef, useState } from 'react';
import { sb } from '@/lib/supabase';
import { deptName } from '@/lib/i18n';

// Public page for clients: a chat "bot" to book a visit, follow the car and check a booking.
// No login. The database only answers what a client may see (functions in 0012_index_booking.sql).

const TX = {
  pl: {
    hi: 'Dzień dobry! 👋 Jestem asystentem serwisu. W czym mogę pomóc?',
    m_book: '📅 Umów wizytę', m_status: '🚗 Status mojego auta', m_check: '🔎 Moja rezerwacja', m_info: '📍 Adres i godziny', menu: '↩︎ Menu',
    q_car: 'Jaki to samochód? Napisz markę i model, np. „Audi A4”.', q_plate: 'Numer rejestracyjny? (możesz pominąć)', skip: 'Pomiń',
    q_desc: 'Co trzeba zrobić? Opisz krótko problem albo usługę.', q_day: 'Wybierz dzień:', q_time: 'Wybierz godzinę:', no_days: 'Brak wolnych terminów. Zadzwoń do nas, proszę.',
    q_name: 'Jak się nazywasz?', q_phone: 'Numer telefonu? Zadzwonimy lub napiszemy w razie potrzeby.',
    sum: 'Sprawdź, proszę:', confirm: '✅ Potwierdzam', change: '✏️ Zacznij od nowa',
    booked: (c) => `Gotowe! Twoja rezerwacja ma kod ${c}. Potwierdzimy ją wkrótce — status sprawdzisz tutaj w „Moja rezerwacja” (kod i telefon).`,
    q_splate: 'Podaj numer rejestracyjny auta.', q_sphone: 'Podaj numer telefonu podany przy przyjęciu auta.',
    not_found: 'Nie znalazłem auta z tym numerem i telefonem. Sprawdź dane albo zadzwoń do nas.',
    q_code: 'Podaj kod rezerwacji (6 znaków).', q_cphone: 'Podaj numer telefonu z rezerwacji.', bk_nf: 'Nie znalazłem takiej rezerwacji.',
    cancel: '❌ Odwołaj rezerwację', cancelled: 'Rezerwacja odwołana.',
    bks: { new: 'czeka na potwierdzenie', approved: 'potwierdzona ✅', declined: 'odrzucona', cancelled: 'odwołana', arrived: 'auto przyjęte' },
    st: { queue: 'Auto czeka w kolejce.', work: 'Auto jest w naprawie. 🔧', parts: 'Czekamy na części. 📦', issue: 'Znaleźliśmy dodatkową usterkę — skontaktujemy się z Tobą.', ready: 'Auto jest gotowe do odbioru! 🎉', out: 'Auto zostało wydane.' },
    js: { new: 'w kolejce', work: 'w trakcie', wait: 'czeka na części', done: 'zrobione ✔' },
    ps: { needed: 'do zamówienia', ordered: 'zamówiona, w drodze', arrived: 'jest na miejscu ✔', installed: 'zamontowana ✔' },
    jobs: 'Prace', parts: 'Części', hours: 'Godziny otwarcia', closed: 'zamknięte', call: '📞 Zadzwoń', send: 'Wyślij', write: 'Napisz…',
    err: 'Coś poszło nie tak. Spróbuj jeszcze raz.', slot_taken: 'Ten termin właśnie się zajął. Wybierz inny.', too_many: 'Masz już 3 aktywne rezerwacje. Zadzwoń do nas, proszę.',
    need_phone: 'Podaj pełny numer telefonu (min. 9 cyfr).', off: 'Rezerwacje online są teraz wyłączone. Zadzwoń do nas, proszę.',
    wd: ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'], loc: 'pl-PL',
  },
  ru: {
    hi: 'Здравствуйте! 👋 Я помощник автосервиса. Чем помочь?',
    m_book: '📅 Записаться', m_status: '🚗 Статус моей машины', m_check: '🔎 Моя бронь', m_info: '📍 Адрес и часы', menu: '↩︎ Меню',
    q_car: 'Какая машина? Напишите марку и модель, например «Audi A4».', q_plate: 'Госномер? (можно пропустить)', skip: 'Пропустить',
    q_desc: 'Что нужно сделать? Коротко опишите проблему или услугу.', q_day: 'Выберите день:', q_time: 'Выберите время:', no_days: 'Свободных окон нет. Позвоните нам, пожалуйста.',
    q_name: 'Как вас зовут?', q_phone: 'Номер телефона? Позвоним или напишем при необходимости.',
    sum: 'Проверьте, пожалуйста:', confirm: '✅ Подтверждаю', change: '✏️ Начать заново',
    booked: (c) => `Готово! Код вашей брони: ${c}. Мы скоро подтвердим — статус можно проверить здесь в «Моя бронь» (код и телефон).`,
    q_splate: 'Укажите госномер машины.', q_sphone: 'Укажите телефон, который вы дали при приёмке.',
    not_found: 'Не нашёл машину с таким номером и телефоном. Проверьте данные или позвоните нам.',
    q_code: 'Укажите код брони (6 знаков).', q_cphone: 'Укажите телефон из брони.', bk_nf: 'Такая бронь не найдена.',
    cancel: '❌ Отменить бронь', cancelled: 'Бронь отменена.',
    bks: { new: 'ждёт подтверждения', approved: 'подтверждена ✅', declined: 'отклонена', cancelled: 'отменена', arrived: 'машина принята' },
    st: { queue: 'Машина ждёт в очереди.', work: 'Машина в ремонте. 🔧', parts: 'Ждём запчасти. 📦', issue: 'Нашли дополнительную неисправность — мы с вами свяжемся.', ready: 'Машина готова, можно забирать! 🎉', out: 'Машина выдана.' },
    js: { new: 'в очереди', work: 'в работе', wait: 'ждёт запчасти', done: 'готово ✔' },
    ps: { needed: 'нужно заказать', ordered: 'заказана, в пути', arrived: 'уже на месте ✔', installed: 'установлена ✔' },
    jobs: 'Работы', parts: 'Запчасти', hours: 'Часы работы', closed: 'выходной', call: '📞 Позвонить', send: 'Отправить', write: 'Напишите…',
    err: 'Что-то пошло не так. Попробуйте ещё раз.', slot_taken: 'Это время только что заняли. Выберите другое.', too_many: 'У вас уже 3 активные брони. Позвоните нам, пожалуйста.',
    need_phone: 'Укажите полный номер телефона (минимум 9 цифр).', off: 'Онлайн-запись сейчас выключена. Позвоните нам, пожалуйста.',
    wd: ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'], loc: 'ru-RU',
  },
};

const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function Klient() {
  const [lang, setLang] = useState('pl');
  const L = TX[lang];
  const [info, setInfoState] = useState(null);
  const infoRef = useRef(null);
  const setInfo = (x) => { infoRef.current = x; setInfoState(x); };
  const [msgs, setMsgs] = useState([]);
  const [choices, setChoices] = useState([]);
  const [ask, setAskState] = useState(null); // { key, type, optional }
  const askRef = useRef(null);
  const setAsk = (a) => { askRef.current = a; setAskState(a); };
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const data = useRef({});
  const end = useRef(null);

  const say = (t, who = 'bot') => setMsgs((m) => [...m, { who, t, id: Math.random() }]);
  const menu = (Lx = L) => {
    setAsk(null);
    setChoices([
      [Lx.m_book, () => startBook()], [Lx.m_status, () => startStatus()],
      [Lx.m_check, () => startCheck()], [Lx.m_info, () => showInfo()],
    ]);
  };
  const back = [L.menu, () => { say(L.menu, 'me'); say(L.hi); menu(); }];
  const prompt = (t, key, opts = {}) => { say(t); setAsk({ key, ...opts }); setChoices(opts.extra ? [...opts.extra, back] : [back]); };

  useEffect(() => {
    try { const s = localStorage.getItem('rawon-lang'); if (s && TX[s]) setLang(s); } catch {}
    sb().rpc('booking_info').then((r) => setInfo(r.data || {}));
  }, []);
  useEffect(() => { setMsgs([{ who: 'bot', t: L.hi, id: 0 }]); menu(L); data.current = {}; }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, choices]);

  // ---------- answers typed by the client ----------
  async function submit(v) {
    const ask = askRef.current;
    const val = (v ?? text).trim();
    if (!ask || (!val && !ask.optional)) return;
    say(val || L.skip, 'me');
    setText('');
    const k = ask.key;
    data.current[k] = val;
    setAsk(null);
    if (k === 'car') return prompt(L.q_plate, 'plate', { optional: true, extra: [[L.skip, () => submit('')]] });
    if (k === 'plate') return prompt(L.q_desc, 'desc');
    if (k === 'desc') return pickDay();
    if (k === 'name') return prompt(L.q_phone, 'phone', { type: 'tel' });
    if (k === 'phone') {
      if (val.replace(/\D/g, '').length < 9) { say(L.need_phone); return prompt(L.q_phone, 'phone', { type: 'tel' }); }
      return summary();
    }
    if (k === 'splate') return prompt(L.q_sphone, 'sphone', { type: 'tel' });
    if (k === 'sphone') return carStatus();
    if (k === 'code') return prompt(L.q_cphone, 'cphone', { type: 'tel' });
    if (k === 'cphone') return checkBooking();
  }

  // ---------- booking ----------
  function startBook() {
    say(L.m_book, 'me');
    const info = infoRef.current;
    if (info && info.enabled === false) { say(L.off); return menu(); }
    data.current = {};
    prompt(L.q_car, 'car');
  }
  async function pickDay() {
    const info = infoRef.current;
    setBusy(true);
    const days = [];
    const today = new Date();
    for (let i = 0; i < Math.min(info?.days_ahead || 30, 21) && days.length < 8; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      const r = await sb().rpc('booking_slots', { p_day: isoDay(d) });
      if (r.data?.length) days.push({ d, slots: r.data });
    }
    setBusy(false);
    if (!days.length) { say(L.no_days); return menu(); }
    say(L.q_day);
    setChoices([...days.map(({ d, slots }) => [d.toLocaleDateString(L.loc, { weekday: 'short', day: 'numeric', month: 'short' }), () => pickTime(d, slots)]), back]);
  }
  function pickTime(d, slots) {
    say(d.toLocaleDateString(L.loc, { weekday: 'long', day: 'numeric', month: 'long' }), 'me');
    say(L.q_time);
    setChoices([...slots.map((s) => [new Date(s.slot).toLocaleTimeString(L.loc, { hour: '2-digit', minute: '2-digit' }), () => {
      data.current.slot = s.slot;
      say(new Date(s.slot).toLocaleTimeString(L.loc, { hour: '2-digit', minute: '2-digit' }), 'me');
      prompt(L.q_name, 'name');
    }]), back]);
  }
  function summary() {
    const x = data.current;
    say(`${L.sum}\n📅 ${new Date(x.slot).toLocaleString(L.loc, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}\n🚗 ${x.car}${x.plate ? ` · ${x.plate}` : ''}\n🔧 ${x.desc}\n👤 ${x.name} · ${x.phone}`);
    setChoices([[L.confirm, () => book()], [L.change, () => startBook()], back]);
  }
  async function book() {
    const x = data.current;
    say(L.confirm, 'me');
    setBusy(true);
    const [make, ...rest] = x.car.split(/\s+/);
    const r = await sb().rpc('create_booking', { p_slot: x.slot, p_name: x.name, p_phone: x.phone, p_make: make, p_model: rest.join(' '), p_plate: x.plate || '', p_description: x.desc, p_lang: lang });
    setBusy(false);
    if (r.error) {
      const m = r.error.message || '';
      say(m.includes('slot_taken') ? L.slot_taken : m.includes('too_many') ? L.too_many : m.includes('need_phone') ? L.need_phone : L.err);
      if (m.includes('slot_taken')) return pickDay();
      return menu();
    }
    try { localStorage.setItem('rawon-booking', JSON.stringify({ code: r.data.code, phone: x.phone })); } catch {}
    say(L.booked(r.data.code));
    menu();
  }

  // ---------- car status ----------
  function startStatus() { say(L.m_status, 'me'); data.current = {}; prompt(L.q_splate, 'splate'); }
  async function carStatus() {
    setBusy(true);
    const r = await sb().rpc('car_status', { p_plate: data.current.splate, p_phone: data.current.sphone });
    setBusy(false);
    const c = r.data;
    if (r.error || !c) { say(r.error ? L.err : L.not_found); return menu(); }
    const jobs = c.jobs || [], parts = c.parts || [];
    const st = c.closed_at ? 'out' : c.open_issue ? 'issue' : jobs.length && jobs.every((j) => j.status === 'done') ? 'ready'
      : jobs.some((j) => j.waiting) || (parts.some((p) => p.status === 'needed' || p.status === 'ordered') && !jobs.some((j) => j.status === 'work')) ? 'parts'
        : jobs.some((j) => j.status === 'work') ? 'work' : 'queue';
    const jl = jobs.map((j) => `• ${lang === 'ru' ? j.title_ru || j.title : j.title} (${deptName(lang, j.dept)}) — ${L.js[j.waiting ? 'wait' : j.status] || j.status}`).join('\n');
    const pl = parts.map((p) => `• ${p.name} — ${L.ps[p.status] || p.status}`).join('\n');
    say(`🚗 ${c.make} ${c.model || ''} ${c.plate ? `· ${c.plate}` : ''}\n${L.st[st]}${jl ? `\n\n${L.jobs}:\n${jl}` : ''}${pl ? `\n\n${L.parts}:\n${pl}` : ''}`);
    menu();
  }

  // ---------- booking check ----------
  function startCheck() {
    say(L.m_check, 'me');
    data.current = {};
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('rawon-booking') || 'null'); } catch {}
    if (saved?.code && saved?.phone) { data.current = { code: saved.code, cphone: saved.phone }; return checkBooking(); }
    prompt(L.q_code, 'code');
  }
  async function checkBooking() {
    setBusy(true);
    const r = await sb().rpc('booking_check', { p_code: data.current.code, p_phone: data.current.cphone });
    setBusy(false);
    const b = r.data;
    if (r.error || !b) { say(r.error ? L.err : L.bk_nf); try { localStorage.removeItem('rawon-booking'); } catch {} return menu(); }
    say(`${b.code} · ${new Date(b.slot).toLocaleString(L.loc, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}\n🚗 ${b.make || ''} ${b.model || ''}\n→ ${L.bks[b.status] || b.status}${b.answer ? `\n💬 ${b.answer}` : ''}`);
    if ((b.status === 'new' || b.status === 'approved') && new Date(b.slot) > new Date()) {
      setAsk(null);
      setChoices([[L.cancel, async () => {
        say(L.cancel, 'me');
        const c = await sb().rpc('booking_cancel', { p_code: b.code, p_phone: data.current.cphone });
        say(c.error ? L.err : L.cancelled);
        menu();
      }], back]);
    } else menu();
  }

  // ---------- info ----------
  function showInfo() {
    const info = infoRef.current;
    say(L.m_info, 'me');
    const h = info?.hours || {};
    const lines = [1, 2, 3, 4, 5, 6, 0].map((d) => `${L.wd[d]}: ${h[d] ? `${h[d][0]}–${h[d][1]}` : L.closed}`).join('\n');
    say(`${info?.name || ''}${info?.address ? `\n📍 ${info.address}` : ''}${info?.phone ? `\n📞 ${info.phone}` : ''}\n\n${L.hours}:\n${lines}${info?.note ? `\n\nℹ️ ${info.note}` : ''}`);
    menu();
  }

  const setL = (l) => { setLang(l); try { localStorage.setItem('rawon-lang', l); } catch {} };

  return (
    <div className="kl">
      <header>
        <div className="brand"><span className="logo" aria-hidden>
          <svg viewBox="0 0 64 64" width="22" height="22"><path d="M39 17a10 10 0 0 0-13.5 13.5L12 44l8 8 13.5-13.5A10 10 0 0 0 47 25l-6.5 6.5-6-1.5-1.5-6z" fill="none" stroke="#fff" strokeWidth="5" strokeLinejoin="round" /></svg>
        </span><b>{info?.name || 'Serwis'}</b></div>
        <div className="row">
          {info?.phone && <a className="call" href={`tel:${info.phone}`}>{L.call}</a>}
          {['pl', 'ru'].map((l) => <button key={l} className="lg" aria-pressed={lang === l} onClick={() => setL(l)}>{l.toUpperCase()}</button>)}
        </div>
      </header>
      <main>
        {msgs.map((m) => <div key={m.id} className={`msg ${m.who}`}>{m.t}</div>)}
        {busy && <div className="msg bot dots"><i /><i /><i /></div>}
        {!busy && choices.length > 0 && (
          <div className="ch">{choices.map(([label, fn]) => <button key={label} onClick={() => { setChoices([]); fn(); }}>{label}</button>)}</div>
        )}
        <div ref={end} />
      </main>
      {ask && (
        <form className="in" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input autoFocus type={ask.type || 'text'} inputMode={ask.type === 'tel' ? 'tel' : undefined} value={text} placeholder={L.write}
            aria-label={L.write} onChange={(e) => setText(e.target.value)} maxLength={ask.key === 'desc' ? 600 : 80} />
          <button type="submit" disabled={!text.trim() && !ask.optional}>{L.send}</button>
        </form>
      )}
      <style>{`
        body{background:#f4f4f4}
        .kl{max-width:640px;margin:0 auto;min-height:100dvh;display:flex;flex-direction:column;background:#fff;font-family:var(--font-body),system-ui,sans-serif}
        .kl header{position:sticky;top:0;z-index:2;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;background:#fff;border-bottom:4px solid #d90429}
        .brand{display:flex;align-items:center;gap:10px;font:700 22px/1 var(--font-head),sans-serif}
        .logo{width:36px;height:36px;border-radius:9px;background:#d90429;display:grid;place-items:center}
        .row{display:flex;gap:6px;align-items:center;flex-wrap:nowrap}
        .brand b{white-space:nowrap}
        @media(max-width:420px){.brand{font-size:18px}.call{padding:7px 10px;font-size:14px}.lg{padding:5px 8px}}
        .lg{border:2px solid #ddd;background:#fff;border-radius:999px;padding:6px 10px;font-weight:700}
        .lg[aria-pressed=true]{background:#111;border-color:#111;color:#fff}
        .call{background:#d90429;color:#fff;border-radius:999px;padding:7px 12px;font-weight:700;text-decoration:none;white-space:nowrap}
        .kl main{flex:1;padding:16px 14px 8px;display:flex;flex-direction:column;gap:8px}
        .msg{max-width:86%;padding:10px 14px;border-radius:18px;white-space:pre-line;line-height:1.45;font-size:16px}
        .msg.bot{background:#f1f1f1;align-self:flex-start;border-bottom-left-radius:6px}
        .msg.me{background:#111;color:#fff;align-self:flex-end;border-bottom-right-radius:6px}
        .ch{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
        .ch button{border:2px solid #d90429;color:#d90429;background:#fff;border-radius:999px;padding:10px 14px;font-weight:700;font-size:15px}
        .ch button:hover{background:#d90429;color:#fff}
        .in{position:sticky;bottom:0;display:flex;gap:8px;padding:10px 12px;background:#fff;border-top:1px solid #eee}
        .in input{flex:1;border:2px solid #ddd;border-radius:999px;padding:12px 16px;font-size:16px;min-width:0}
        .in button{background:#d90429;color:#fff;border:0;border-radius:999px;padding:0 18px;font-weight:700}
        .in button:disabled{opacity:.4}
        .dots{display:flex;gap:4px}.dots i{width:7px;height:7px;border-radius:50%;background:#999;animation:b 1s infinite}
        .dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}
        @keyframes b{0%,80%{opacity:.3}40%{opacity:1}}
      `}</style>
    </div>
  );
}

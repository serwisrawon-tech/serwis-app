'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { sb } from '@/lib/supabase';
import { useStored } from '@/lib/cache';
import { useMe } from '@/components/Me';
import { toast } from '@/components/ui';
import { locale } from '@/lib/i18n';

const DAYS = [1, 2, 3, 4, 5, 6, 0];

export default function Bookings() {
  const { me, lang, T } = useMe();
  const owner = me.role === 'owner';
  const [tab, setTab] = useState('new');
  const [list, setList] = useStored(`bookings:${tab}`);
  const [answers, setAnswers] = useState({});
  const [busy, setBusy] = useState(false);
  const [cfg, setCfg] = useState(null);
  const [origin, setOrigin] = useState('');

  const load = useCallback(async () => {
    let q = sb().from('bookings').select('*').order('slot');
    const now = new Date();
    if (tab === 'new') q = q.eq('status', 'new');
    else if (tab === 'next') q = q.in('status', ['new', 'approved']).gte('slot', new Date(now.getTime() - 3 * 3600e3).toISOString());
    else q = q.gte('slot', new Date(now.getTime() - 30 * 864e5).toISOString());
    const r = await q;
    if (r.error) return console.error(r.error);
    setList(r.data);
  }, [tab, setList]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    setOrigin(window.location.origin);
    sb().from('booking_settings').select('*').eq('id', 1).maybeSingle().then((r) => r.data && setCfg(r.data));
  }, []);

  const decide = async (b, status) => {
    setBusy(true);
    const r = await sb().from('bookings').update({ status, answer: answers[b.id]?.trim() || b.answer || null, decided_by: me.id, decided_at: new Date().toISOString() }).eq('id', b.id);
    setBusy(false);
    if (r.error) { console.error(r.error); return toast(T('err')); }
    toast(T('saved'));
    load();
  };
  const saveCfg = async () => {
    setBusy(true);
    const { id, updated_at, ...rest } = cfg;
    const r = await sb().from('booking_settings').update({ ...rest, updated_at: new Date().toISOString() }).eq('id', 1);
    setBusy(false);
    if (r.error) { console.error(r.error); return toast(T('err')); }
    toast(T('saved'));
  };
  const setHours = (d, v) => setCfg({ ...cfg, hours: { ...cfg.hours, [d]: v } });

  const when = (x) => new Date(x).toLocaleString(locale(lang), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const link = `${origin}/klient`;

  return (
    <div style={{ maxWidth: 1060 }}>
      <h1>{T('bk_title')}</h1>
      <p className="mut">{T('bk_hint')}</p>
      <div className="row" style={{ margin: '6px 0 14px', alignItems: 'center' }}>
        <span className="mut sm">{T('bk_link')}:</span> <a href="/klient" target="_blank" rel="noreferrer"><b>{link}</b></a>
        <button className="btn sm line" onClick={() => navigator.clipboard?.writeText(link).then(() => toast(T('bk_copied')))}>{T('bk_copy')}</button>
      </div>
      <div className="seg" style={{ marginBottom: 12 }}>
        {['new', 'next', 'all'].map((k) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{T('bk_' + k)}</button>)}
      </div>

      {!list ? <p className="mut">{T('loading')}</p> : !list.length ? <p className="mut">{T('bk_none')}</p> : (
        <div className="bks">
          {list.map((b) => (
            <div key={b.id} className={`bk ${b.status}`}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                <b className="bt">{when(b.slot)}</b>
                <span className={`pill ${b.status === 'new' ? 'red' : b.status === 'approved' ? 'blk' : ''}`}>{T('bks_' + b.status)}</span>
              </div>
              <p style={{ margin: '6px 0 2px' }}><b>{b.name}</b> · <a href={`tel:${b.phone}`}>{b.phone}</a></p>
              <p style={{ margin: 0 }}>{b.make} {b.model} {b.plate && <span className="mut">· {b.plate}</span>}</p>
              {b.description && <p className="mut" style={{ margin: '4px 0 0' }}>{T('bk_desc')}: {b.description}</p>}
              {b.answer && <p className="sm" style={{ margin: '4px 0 0' }}>↳ {b.answer}</p>}
              {(b.status === 'new' || b.status === 'approved') && (
                <>
                  {b.status === 'new' && <input type="text" placeholder={T('bk_answer_ph')} aria-label={T('bk_answer')} value={answers[b.id] || ''}
                    onChange={(e) => setAnswers({ ...answers, [b.id]: e.target.value })} style={{ marginTop: 8, width: '100%' }} />}
                  <div className="row" style={{ marginTop: 8 }}>
                    {b.status === 'new' && <button className="btn sm red" disabled={busy} onClick={() => decide(b, 'approved')}>{T('bk_approve')}</button>}
                    {b.status === 'new' && <button className="btn sm line" disabled={busy} onClick={() => decide(b, 'declined')}>{T('bk_decline')}</button>}
                    {b.status === 'approved' && <Link className="btn sm red" href={`/m/new?booking=${b.id}`}>{T('bk_intake')}</Link>}
                    {b.status === 'approved' && <button className="btn sm line" disabled={busy} onClick={() => decide(b, 'cancelled')}>{T('bk_cancel')}</button>}
                  </div>
                </>
              )}
              {b.car_id && <Link className="sm" href={`/m/car/${b.car_id}`}>{T('open_car')} →</Link>}
            </div>
          ))}
        </div>
      )}

      {owner && cfg && (
        <>
          <h2 className="h2">{T('bk_settings')}</h2>
          <label className="chk"><input type="checkbox" checked={cfg.enabled} onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked })} /> {T('bk_enabled')}</label>
          <div className="fg" style={{ marginTop: 10 }}>
            <label className="f">{T('bk_slot')}<input type="number" min="15" max="480" step="15" value={cfg.slot_min} onChange={(e) => setCfg({ ...cfg, slot_min: Number(e.target.value) })} /></label>
            <label className="f">{T('bk_per_slot')}<input type="number" min="1" max="50" value={cfg.per_slot} onChange={(e) => setCfg({ ...cfg, per_slot: Number(e.target.value) })} /></label>
            <label className="f">{T('bk_days')}<input type="number" min="1" max="180" value={cfg.days_ahead} onChange={(e) => setCfg({ ...cfg, days_ahead: Number(e.target.value) })} /></label>
            <label className="f">{T('bk_name')}<input type="text" value={cfg.name || ''} onChange={(e) => setCfg({ ...cfg, name: e.target.value })} /></label>
            <label className="f">{T('bk_address')}<input type="text" value={cfg.address || ''} onChange={(e) => setCfg({ ...cfg, address: e.target.value })} /></label>
            <label className="f">{T('bk_phone')}<input type="text" value={cfg.phone || ''} onChange={(e) => setCfg({ ...cfg, phone: e.target.value })} /></label>
          </div>
          <label className="f" style={{ marginTop: 10, display: 'grid' }}>{T('bk_note')}<input type="text" value={cfg.note || ''} onChange={(e) => setCfg({ ...cfg, note: e.target.value })} /></label>
          <h3 className="h3">{T('bk_hours')}</h3>
          <div className="hrs">
            {DAYS.map((d) => {
              const h = cfg.hours?.[d];
              return (
                <div key={d} className="hr">
                  <label className="chk"><input type="checkbox" checked={!!h} aria-label={T('wd' + d)} onChange={(e) => setHours(d, e.target.checked ? ['08:00', '17:00'] : null)} /> <b>{T('wd' + d)}</b></label>
                  {h ? (
                    <span className="row" style={{ gap: 6 }}>
                      <input type="time" value={h[0]} aria-label={T('wd' + d) + ' od'} onChange={(e) => setHours(d, [e.target.value, h[1]])} />–
                      <input type="time" value={h[1]} aria-label={T('wd' + d) + ' do'} onChange={(e) => setHours(d, [h[0], e.target.value])} />
                    </span>
                  ) : <span className="mut">{T('bk_closed')}</span>}
                </div>
              );
            })}
          </div>
          <button className="btn red" style={{ marginTop: 12 }} disabled={busy} onClick={saveCfg}>{T('bk_save')}</button>
        </>
      )}
      <style>{`
        .seg{display:inline-flex;gap:6px;flex-wrap:wrap}
        .seg button{border:2px solid var(--line);background:var(--card);border-radius:999px;padding:8px 14px;font-weight:700}
        .seg button[aria-pressed=true]{background:var(--blk);border-color:var(--blk);color:#fff}
        .bks{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px}
        .bk{border:2px solid var(--line);border-radius:14px;padding:12px 14px;background:var(--card)}
        .bk.new{border-color:var(--red)}
        .bk.declined,.bk.cancelled{opacity:.6}
        .bt{font:700 20px/1.1 var(--font-head),sans-serif}
        .pill.red{background:var(--red);color:#fff}
        .chk{display:flex;gap:8px;align-items:center;font-weight:600}
        .chk input{width:22px;height:22px}
        .hrs{display:grid;gap:8px;max-width:520px}
        .hr{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding-bottom:8px}
        input[type=time]{border:2px solid var(--line);border-radius:10px;padding:6px 8px;min-height:40px}
      `}</style>
    </div>
  );
}

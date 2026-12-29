'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { partPrices } from '@/app/part-actions';
import { SUPPLIERS, findSupplier } from '@/lib/suppliers';
import { locale } from '@/lib/i18n';
import { round2, zl } from '@/lib/money';

// supplier drop-down; "Inny…" turns it into a text field
export function SupplierSelect({ value, onChange, disabled, label, T }) {
  const known = findSupplier(value)?.name;
  const [other, setOther] = useState(false);
  if (other) return (
    <input type="text" autoFocus defaultValue="" placeholder={T('sup_other')} aria-label={label}
      onBlur={(e) => { setOther(false); if (e.target.value.trim()) onChange(e.target.value.trim()); }}
      onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
  );
  return (
    <select value={known || value || ''} disabled={disabled} aria-label={label} style={{ minWidth: 130 }}
      onChange={(e) => (e.target.value === '__other' ? setOther(true) : onChange(e.target.value))}>
      <option value="">{T('sup_pick')}</option>
      {SUPPLIERS.map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
      {value && !known && <option value={value}>{value}</option>}
      <option value="__other">{T('sup_other')}</option>
    </select>
  );
}

// prices for one index at one supplier; onPick({ net, vat, name, brand })
export default function PartPrice({ no, supplier, lang, T, onPick, onClose }) {
  const [res, setRes] = useState(null);
  const [last, setLast] = useState(null);
  const [typed, setTyped] = useState('');
  const s = findSupplier(supplier);
  const load = useCallback(async (force) => {
    setRes(null);
    const [r, h] = await Promise.all([
      partPrices(supplier, no, force).catch(() => ({ state: 'error' })),
      sb().rpc('part_history', { p_no: no }),
    ]);
    setLast((h.data || []).find((x) => (findSupplier(x.supplier)?.name || x.supplier).toLowerCase() === (s?.name || supplier).toLowerCase()) || null);
    setRes(r);
  }, [no, supplier, s]);
  useEffect(() => { load(false); }, [load]);

  const day = (x) => new Date(x).toLocaleString(locale(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const g = Number(String(typed).replace(',', '.'));
  const manual = res && res.state !== 'ok' && res.state !== 'old';

  return (
    <div className="ppx">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>{s?.name || supplier} · {no}</b>
        <button className="btn sm line" onClick={onClose}>{T('hide')}</button>
      </div>
      {!res && <p className="mut">{T('pr_wait')}</p>}
      {res && !manual && (
        <>
          {res.state === 'old' && <p className="err">{T('pr_old')}</p>}
          {res.offers.map((o) => (
            <div key={o.sku} className="of">
              <span><b>{o.brand}</b> {o.name} <span className="mut sm">{o.no}</span></span>
              <span className="pr2"><b>{zl(o.net)}</b> <span className="mut sm">{T('pr_net')} · {zl(o.net * (1 + o.vat / 100))} {T('pr_gross')}</span></span>
              <button className="btn sm red" onClick={() => onPick({ net: round2(o.net), vat: o.vat, name: o.name, brand: o.brand })}>{T('pr_use')}</button>
            </div>
          ))}
          {!res.offers.length && <p className="mut">{T('pr_none')}</p>}
          <p className="mut sm">{T('pr_at')}: {day(res.at)} <button className="btn sm line" onClick={() => load(true)}>{T('pr_refresh')}</button></p>
        </>
      )}
      {res?.state === 'nokey' && <p className="mut sm">{T('pr_nokey')}</p>}
      {res?.state === 'error' && <p className="err">{T('pr_err')}</p>}
      {last && (
        <div className="of">
          <span>{T('pr_last')} <span className="mut sm">{day(last.bought_at)}</span></span>
          <span className="pr2"><b>{zl(last.buy_net)}</b> <span className="mut sm">{T('pr_net')}</span></span>
          <button className="btn sm line" onClick={() => onPick({ net: Number(last.buy_net), vat: Number(last.vat_rate), name: last.name, brand: last.brand })}>{T('pr_use')}</button>
        </div>
      )}
      {(manual || (res && !res.offers?.length)) && (
        <div className="row" style={{ marginTop: 8, alignItems: 'center' }}>
          {s && <a className="btn sm blk" href={s.url(no)} target="_blank" rel="noreferrer">{T('pr_open')} {s.name} ↗</a>}
          <input type="text" inputMode="decimal" value={typed} placeholder={T('pr_type')} aria-label={T('pr_type')} onChange={(e) => setTyped(e.target.value)} style={{ maxWidth: 210 }} />
          <button className="btn sm red" disabled={!(g > 0)} onClick={() => onPick({ net: round2(g / 1.23), vat: 23 })}>{T('pr_use')}{g > 0 ? ` · ${zl(g / 1.23)} ${T('pr_net')}` : ''}</button>
        </div>
      )}
      <style>{`
        .ppx{border:2px solid var(--blk);border-radius:12px;padding:12px;margin:8px 0;background:var(--card);max-width:760px}
        .of{display:grid;grid-template-columns:1fr auto auto;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}
        .pr2{white-space:nowrap;text-align:right}
        @media(max-width:600px){.of{grid-template-columns:1fr auto}.pr2{white-space:normal;text-align:left;grid-column:1}}
      `}</style>
    </div>
  );
}

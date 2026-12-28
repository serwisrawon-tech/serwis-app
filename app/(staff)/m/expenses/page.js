'use client';
import { useCallback, useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';
import { useStored } from '@/lib/cache';
import { useMe } from '@/components/Me';
import { PhotoPicker, toast } from '@/components/ui';
import { locale } from '@/lib/i18n';
import { zl, round2 } from '@/lib/money';
import { compress, signedUrls } from '@/lib/photos';

const CATS = ['fuel', 'supplies', 'tools', 'transport', 'office', 'other'];
const VATS = [23, 8, 5, 0];
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const netOf = (e) => round2(Number(e.amount_gross) / (1 + Number(e.vat_rate) / 100));
function month(shift) {
  const t = new Date();
  return [iso(new Date(t.getFullYear(), t.getMonth() + shift, 1)), iso(new Date(t.getFullYear(), t.getMonth() + shift + 1, 0))];
}

export default function Expenses() {
  const { me, lang, T } = useMe();
  const owner = me.role === 'owner';
  const blank = { spent_on: iso(new Date()), category: 'fuel', amount: '', vat: 23, method: 'card', note: '' };
  const [f, setF] = useState(blank);
  const [files, setFiles] = useState([]);
  const [range, setRange] = useState(month(0));
  const [from, to] = range;
  const [d, setD] = useStored(`exp:${from}:${to}`);
  const [urls, setUrls] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    if (!from || !to || from > to) return;
    const r = await sb().from('expenses').select('*, by:profiles!expenses_created_by_fkey(full_name)')
      .gte('spent_on', from).lte('spent_on', to).order('spent_on', { ascending: false }).order('created_at', { ascending: false });
    if (r.error) return console.error(r.error);
    setD(r.data);
    const paths = r.data.map((e) => e.receipt_path).filter(Boolean);
    if (paths.length) setUrls(await signedUrls(sb(), paths));
  }, [from, to, setD]);
  useEffect(() => { load(); }, [load]);

  async function add() {
    if (!(Number(f.amount) > 0)) return setErr(T('bad_amount'));
    setErr('');
    setBusy(true);
    try {
      const id = crypto.randomUUID();
      let receipt_path = null;
      if (files[0]) {
        receipt_path = `${id}/${crypto.randomUUID()}.jpg`;
        const up = await sb().storage.from('photos').upload(receipt_path, await compress(files[0]), { contentType: 'image/jpeg' });
        if (up.error) throw up.error;
      }
      const r = await sb().from('expenses').insert({
        id, spent_on: f.spent_on, category: f.category, amount_gross: Number(f.amount), vat_rate: Number(f.vat),
        method: f.method, note: f.note.trim() || null, receipt_path, created_by: me.id,
      });
      if (r.error) throw r.error;
      toast(T('saved'));
      setF({ ...blank, category: f.category, method: f.method });
      setFiles([]);
      load();
    } catch (e) {
      console.error(e);
      setErr(T('err'));
    } finally {
      setBusy(false);
    }
  }
  const upd = async (e, patch) => {
    const r = await sb().from('expenses').update(patch).eq('id', e.id);
    if (r.error) { console.error(r.error); return toast(T('err')); }
    toast(T('saved')); load();
  };
  const del = async (e) => {
    const r = await sb().from('expenses').delete().eq('id', e.id).select('id');
    if (r.error || !r.data?.length) { console.error(r.error); return toast(T('err')); }
    toast(T('saved')); load();
  };

  const list = d || [];
  const byCat = CATS.map((c) => ({ c, v: list.filter((e) => e.category === c).reduce((a, e) => a + Number(e.amount_gross), 0) })).filter((x) => x.v > 0);
  const day = (x) => new Date(x + 'T12:00').toLocaleDateString(locale(lang), { day: 'numeric', month: 'short' });
  const fresh = (e) => Date.now() - new Date(e.created_at).getTime() < 24 * 3600e3;

  return (
    <div style={{ maxWidth: 1060 }}>
      <h1>{T('expenses_title')}</h1>
      <p className="mut">{T('expenses_hint')}</p>

      <h2 className="h2">{T('add_expense')}</h2>
      <div className="fg">
        <label className="f">{T('date')}<input type="date" value={f.spent_on} onChange={(e) => setF({ ...f, spent_on: e.target.value })} /></label>
        <label className="f">{T('category')}
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATS.map((c) => <option key={c} value={c}>{T('cat_' + c)}</option>)}</select>
        </label>
        <label className="f">{T('amount_gross')}<input type="number" min="0" step="0.01" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></label>
        <label className="f">{T('vat')}
          <select value={f.vat} onChange={(e) => setF({ ...f, vat: e.target.value })}>{VATS.map((v) => <option key={v} value={v}>{v}%</option>)}</select>
        </label>
        <label className="f">{T('paid_by')}
          <select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{['card', 'cash', 'transfer'].map((m) => <option key={m} value={m}>{T(m)}</option>)}</select>
        </label>
        <label className="f">{T('note')}<input type="text" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      </div>
      <div style={{ marginTop: 10, maxWidth: 420 }}>
        <PhotoPicker files={files} setFiles={(x) => setFiles(x.slice(-1))} label={`${T('receipt_photo')} (${T('optional')})`} />
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn red" disabled={busy} onClick={add}>{busy ? T('loading') : T('add_expense')}</button>

      <div className="row" style={{ alignItems: 'end', margin: '26px 0 12px', justifyContent: 'space-between' }}>
        <h2 className="h2" style={{ margin: 0 }}>{owner ? T('expenses') : T('my_expenses')}</h2>
        <div className="row" style={{ alignItems: 'end' }}>
          {[['this_month', 0], ['last_month', -1]].map(([k, sh]) => {
            const p = month(sh);
            return <button key={k} className="btn line pr" aria-pressed={p[0] === from && p[1] === to} onClick={() => setRange(p)}>{T(k)}</button>;
          })}
          <label className="f">{T('from')}<input type="date" value={from} onChange={(e) => setRange([e.target.value, to])} /></label>
          <label className="f">{T('to')}<input type="date" value={to} onChange={(e) => setRange([from, e.target.value])} /></label>
        </div>
      </div>

      {byCat.length > 0 && (
        <div className="cats">
          {byCat.map((x) => <div key={x.c}><span>{T('cat_' + x.c)}</span><b>{zl(x.v)}</b></div>)}
          <div className="t"><span>{T('sum_gross')} · {T('sum_net')} {zl(list.reduce((a, e) => a + netOf(e), 0))}</span><b>{zl(list.reduce((a, e) => a + Number(e.amount_gross), 0))}</b></div>
        </div>
      )}

      <table className="tb stack">
        <thead><tr><th>{T('date')}</th><th>{T('category')}</th><th>{T('amount_gross')}</th><th>{T('vat')}</th><th>{T('paid_by')}</th><th>{T('note')}</th>{owner && <th>{T('who')}</th>}<th>{T('receipt')}</th><th></th></tr></thead>
        <tbody>
          {list.map((e) => (
            <tr key={e.id}>
              <td data-l={T('date')}>{day(e.spent_on)}</td>
              <td data-l={T('category')}>{owner ? (
                <select value={e.category} aria-label={T('category')} onChange={(x) => upd(e, { category: x.target.value })}>{CATS.map((c) => <option key={c} value={c}>{T('cat_' + c)}</option>)}</select>
              ) : T('cat_' + e.category)}</td>
              <td data-l={T('amount_gross')}>{owner ? (
                <input type="number" min="0" step="0.01" key={e.amount_gross} defaultValue={e.amount_gross} aria-label={T('amount_gross')} style={{ maxWidth: 110 }}
                  onBlur={(x) => Number(x.target.value) > 0 && Number(x.target.value) !== Number(e.amount_gross) && upd(e, { amount_gross: Number(x.target.value) })} />
              ) : <b>{zl(e.amount_gross)}</b>}</td>
              <td data-l={T('vat')}>{Number(e.vat_rate)}%</td>
              <td data-l={T('paid_by')}>{T(e.method)}</td>
              <td data-l={T('note')}>{e.note || ''}</td>
              {owner && <td data-l={T('who')}>{e.by?.full_name || '—'}</td>}
              <td data-l={T('receipt')}>{e.receipt_path && urls[e.receipt_path] ? <a href={urls[e.receipt_path]} target="_blank" rel="noreferrer"><img className="rc" src={urls[e.receipt_path]} alt={T('receipt')} /></a> : '—'}</td>
              <td>{(owner || fresh(e)) && <button className="btn sm line" onClick={() => del(e)}>{T('del')}</button>}</td>
            </tr>
          ))}
          {d && !list.length && <tr><td colSpan={9} className="mut">{T('no_expenses')}</td></tr>}
        </tbody>
      </table>
      {!owner && <p className="mut sm">{T('del_24h')}</p>}
      <style>{`
        .pr[aria-pressed=true]{background:var(--blk);border-color:var(--blk);color:#fff}
        input[type=date]{border:2px solid var(--line);background:var(--card);border-radius:10px;padding:8px 10px;min-height:44px}
        .cats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-bottom:14px}
        .cats div{background:var(--soft);border-radius:12px;padding:10px 12px;display:grid}
        .cats span{font-size:13px;color:var(--mut)}
        .cats b{font:700 22px/1.1 var(--font-head),sans-serif}
        .cats .t{background:var(--blk);color:#fff}.cats .t span{color:#bbb}
        .rc{width:56px;height:56px;object-fit:cover;border-radius:8px;display:block}
      `}</style>
    </div>
  );
}

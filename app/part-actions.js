'use server';
import { serverClient, adminClient } from '@/lib/supabase-server';
import { icPrices, icReady } from '@/lib/intercars';
import { findSupplier, noKey } from '@/lib/suppliers';

const FRESH_MS = 12 * 3600e3; // a saved price is reused for 12 hours, then asked for again

export async function partPrices(supplier, no, force = false) {
  const supabase = await serverClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { state: 'error' };
  const { data: me } = await supabase.from('profiles').select('role, active').eq('id', user.id).maybeSingle();
  if (!me?.active || !['owner', 'manager'].includes(me.role)) return { state: 'error' };

  const s = findSupplier(supplier);
  const k = noKey(no);
  if (!k || k.length > 40) return { state: 'empty', offers: [] };
  if (!s?.api) return { state: 'manual' };
  if (!icReady()) return { state: 'nokey' };

  const db = adminClient();
  const { data: saved } = await db.from('part_prices').select('offers, fetched_at').eq('supplier', s.name).eq('no_key', k).maybeSingle();
  if (saved && !force && Date.now() - new Date(saved.fetched_at).getTime() < FRESH_MS) return { state: 'ok', offers: saved.offers, at: saved.fetched_at };
  try {
    const offers = await icPrices(no, (saved?.offers || []).map((o) => o.no).filter((x) => noKey(x) === k).slice(0, 2));
    const at = new Date().toISOString();
    await db.from('part_prices').upsert({ supplier: s.name, no_key: k, offers, fetched_at: at });
    return { state: 'ok', offers, at };
  } catch (e) {
    console.error('part prices', e?.message);
    // supplier not answering: better an older price with its date than nothing
    return saved ? { state: 'old', offers: saved.offers, at: saved.fetched_at } : { state: 'error' };
  }
}

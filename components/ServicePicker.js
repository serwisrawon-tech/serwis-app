'use client';
import { useState } from 'react';
import { DEPTS, deptName, svcName } from '@/lib/i18n';
import { useMe } from '@/components/Me';

// pick list of common services grouped by division, with search in any language
export default function ServicePicker({ services, selected, onToggle }) {
  const { lang, T } = useMe();
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const hit = (s) => !needle || [s.name_pl, s.name_ru, s.name_uz].some((n) => (n || '').toLowerCase().includes(needle));
  const groups = DEPTS.map((d) => [d, services.filter((s) => s.dept === d && hit(s))]).filter(([, l]) => l.length);
  return (
    <div className="spick">
      <input type="text" placeholder={T('search_service')} aria-label={T('search_service')} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="splist">
        {groups.map(([d, l]) => (
          <div key={d}>
            <b>{deptName(lang, d)}</b>
            <div className="spchips">
              {l.map((s) => (
                <button type="button" key={s.id} aria-pressed={selected.includes(s.id)} onClick={() => onToggle(s)}>
                  {selected.includes(s.id) ? '✓ ' : ''}{svcName(lang, s)}
                </button>
              ))}
            </div>
          </div>
        ))}
        {!groups.length && <p className="mut sm" style={{ margin: 0 }}>{T('no_service_found')}</p>}
      </div>
      <style>{`
        .spick{border:2px solid var(--line);border-radius:14px;padding:10px;display:grid;gap:10px}
        .splist{display:grid;gap:12px;max-height:340px;overflow:auto}
        .splist b{font:700 18px/1 var(--font-head),sans-serif;display:block;margin-bottom:6px}
        .spchips{display:flex;flex-wrap:wrap;gap:6px}
        .spchips button{border:2px solid var(--line);background:var(--card);border-radius:10px;padding:6px 12px;min-height:42px;font-size:15px;font-weight:600;text-align:start}
        .spchips button[aria-pressed=true]{background:var(--red);border-color:var(--red);color:#fff}
      `}</style>
    </div>
  );
}

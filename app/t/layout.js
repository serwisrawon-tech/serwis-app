'use client';
import { MeProvider } from '@/components/Me';

export default function TechLayout({ children }) {
  return (
    <MeProvider roles={['tech']} fixedLang="uz">
      <div className="phone">{children}</div>
      <style>{`
        .phone{max-width:520px;margin:0 auto;min-height:100dvh;background:var(--bg)}
        .tbar{background:var(--red);color:#fff;display:flex;justify-content:space-between;align-items:center;gap:10px;padding:14px 16px;position:sticky;top:0;z-index:5}
        .tbar small{opacity:.85}
        .back{background:rgba(0,0,0,.25);color:#fff;border:0;border-radius:10px;min-height:44px;padding:0 14px;font-weight:700;text-decoration:none;display:inline-flex;align-items:center}
        .tl{padding:16px 16px 32px}
        .tl h1{font-size:32px}
        .jc{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;align-items:center;width:100%;text-align:start;border:2px solid var(--line);background:var(--card);border-radius:16px;padding:14px;margin-top:10px;text-decoration:none}
        .jc b{font:700 24px/1.05 var(--font-head),sans-serif}
        .jc .job{grid-column:1/-1;font-weight:600}
        .jc.wait{opacity:.55}
        .empty{padding:48px 0;text-align:center;color:var(--mut);font-size:20px}
        .jobbox{background:var(--blk);color:#fff;border-radius:16px;padding:14px;display:grid;gap:6px;justify-items:start;margin:12px 0}
        .jobbox small{opacity:.7}
        .jobbox b{font:700 26px/1.05 var(--font-head),sans-serif}
        .acts{display:grid;gap:10px;margin:18px 0}
        .chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
        .chips button{border:2px solid var(--line);background:var(--card);border-radius:12px;padding:10px 14px;min-height:48px;font-weight:600}
        .chips button[aria-pressed=true]{background:var(--blk);color:#fff;border-color:var(--blk)}
        .stepper{display:flex;align-items:center;gap:10px;margin-bottom:16px}
        .stepper b{flex:1;text-align:center;font:700 26px/1 var(--font-head),sans-serif}
        .stepper button{width:64px;height:56px;border-radius:12px;border:2px solid var(--line);background:var(--card);font-size:24px;font-weight:700}
        .okp{color:#0a7a33;font-weight:700}
        .pl{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:8px}
        .pl li{display:flex;justify-content:space-between;align-items:center;gap:10px;border:2px solid var(--line);border-radius:12px;padding:10px 12px}
        .pl span{font-size:14px;font-weight:700;text-align:end;color:var(--mut)}
        .pl .needed span{color:var(--red)}
        .pl .arrived{border-color:#0a7a33}.pl .arrived span,.pl .installed span{color:#0a7a33}
        .lbl{font-weight:700;margin:6px 0 8px}
      `}</style>
    </MeProvider>
  );
}

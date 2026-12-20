'use client';
import { useEffect, useState } from 'react';

export const Plate = ({ plate }) => (plate ? <span className="plate">{plate}</span> : null);

export function Sheet({ title, onClose, wide, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="ov" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sh" style={wide ? { maxWidth: 1100 } : undefined} role="dialog" aria-modal="true">
        <div className="shead">
          <h2>{title}</h2>
          <button className="x" onClick={onClose} aria-label="×">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// opens the phone camera; keeps the chosen files with small previews
export function PhotoPicker({ files, setFiles, label }) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const u = files.map((f) => URL.createObjectURL(f));
    setUrls(u);
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [files]);
  return (
    <>
      <label className="photo-in">
        <input
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          onChange={(e) => {
            setFiles([...files, ...e.target.files]);
            e.target.value = '';
          }}
        />
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="4" />
        </svg>
        {label}
      </label>
      {urls.length > 0 && (
        <div className="phs" style={{ marginBottom: 14 }}>
          {urls.map((u, i) => (
            <div className="ph" key={u}>
              <img src={u} alt="" />
              <button
                className="x"
                style={{ position: 'absolute', top: 4, right: 4, width: 32, height: 32, fontSize: 16, background: '#fff' }}
                onClick={() => setFiles(files.filter((_, k) => k !== i))}
                aria-label="×"
              >×</button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function PhotoGrid({ photos, urls, labels }) {
  if (!photos.length) return null;
  return (
    <div className="phs">
      {photos.map((p) => (
        <a className="ph" key={p.id} href={urls[p.path] || '#'} target="_blank" rel="noreferrer">
          {urls[p.path] ? <img src={urls[p.path]} alt="" loading="lazy" /> : null}
          <span className={p.kind === 'issue' ? 'r' : ''}>{labels[p.kind]}</span>
        </a>
      ))}
    </div>
  );
}

export function toast(msg) {
  const d = document.createElement('div');
  d.className = 'toast';
  d.textContent = msg;
  document.body.append(d);
  setTimeout(() => d.remove(), 2600);
}

export function Route({ items, name }) {
  return (
    <span className="route">
      {items.map((r, i) => (
        <span key={r.d} style={{ display: 'contents' }}>
          {i > 0 && <i style={{ fontStyle: 'normal' }}>›</i>}
          <span className={r.cur ? 'cur' : r.done ? 'dn' : ''}>{name(r.d)}</span>
        </span>
      ))}
    </span>
  );
}

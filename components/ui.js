'use client';
// Umumiy UI bo'laklari: ikon, avatar, daraja nishoni, xabar (toast), bayram oynasi, menyu.
import Link from 'next/link';
import { useEffect, useId, useState, useCallback } from 'react';
import { ICONS } from '@/lib/client/icons';
import { color, shareTg, toast } from '@/lib/client/core';
import { giftArtMarkup } from '@/lib/client/giftart';

export function Ic({ n, s = 20, cls }) {
  return <svg viewBox="0 0 24 24" width={s} height={s} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" className={'ic' + (cls ? ' ' + cls : '')} dangerouslySetInnerHTML={{ __html: ICONS[n] || '' }} />;
}

export function Av({ name, id, size, av }) {
  const st = { background: color(id), ...(size ? { width: size, height: size } : {}) };
  // Profil rasmi bo'lsa rasm, bo'lmasa ism bosh harfi
  if (av) return <span className="av" style={{ ...st, overflow: 'hidden', padding: 0 }}><img src={`/api/avatars/${id}?v=${av}`} alt="" width={size || 40} height={size || 40} loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></span>;
  return <span className="av" style={st}>{(name || '?').trim().charAt(0).toUpperCase()}</span>;
}

export const Back = ({ href }) => <Link className="back" href={href} aria-label="Orqaga"><Ic n="back" /></Link>;

const LV_COL = [['#9fb3c8', '#6f8499'], ['#7fe0b0', '#2fa874'], ['#7db7ff', '#3d7fd6'], ['#b9b2ff', '#7a6cf0'], ['#f4c35e', '#d68f12'], ['#ff9e7a', '#e0533a']];
export function LvBadge({ lv, size = 34 }) {
  const n = Math.max(1, Math.min(6, (lv && lv.n) || 1)); const [a, b] = LV_COL[n - 1]; const id = 'lg' + useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 40 44" width={size} height={Math.round(size * 1.1)} className="lvb" role="img" aria-label={`${n}-daraja`}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
      <path d="M20 2 37 11.5v21L20 42 3 32.5v-21z" fill={`url(#${id})`} />
      <path d="M20 6.5 33 13.8v16.4L20 37.5 7 30.2V13.8z" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.2" />
      <text x="20" y="27.5" textAnchor="middle" fontFamily="Manrope,Inter,sans-serif" fontWeight="800" fontSize="16" fill="#0b1410">{n}</text>
    </svg>
  );
}

export function LevelCard({ lv, compact }) {
  return (
    <Link className="card lvcard row" href="/profil">
      <LvBadge lv={lv} size={compact ? 36 : 44} />
      <div className="grow">
        <div className="row" style={{ justifyContent: 'space-between', gap: 6 }}><b>{`${lv.n}-daraja · ${lv.name}`}</b><span className="tiny mute">{lv.next ? `${lv.total} / ${lv.next}` : 'eng yuqori'}</span></div>
        <div className="bar lv" style={{ marginTop: 7 }}><i style={{ width: lv.pct + '%' }} /></div>
        {lv.next ? <div className="tiny mute" style={{ marginTop: 5 }}>{`“${lv.nextName}” darajasigacha ${lv.next - lv.total} coin`}</div> : null}
      </div>
    </Link>
  );
}

export function GiftArt({ cat, title }) {
  const id = 'ga' + useId().replace(/:/g, '');
  return <svg viewBox="0 0 160 120" className="giftart" role="img" aria-label={title || cat || 'sovg‘a'} preserveAspectRatio="xMidYMid slice" dangerouslySetInnerHTML={{ __html: giftArtMarkup(cat, title, id) }} />;
}

export function Media({ fileId, mime }) {
  if (!fileId) return null; const src = '/api/files/' + encodeURIComponent(fileId);
  if (/^image\//.test(mime || '') && !/heic|heif/.test(mime)) return <a href={src} target="_blank" rel="noopener"><img src={src} alt="Isbot rasmi" loading="lazy" /></a>;
  if (/^audio\//.test(mime || '')) return <audio src={src} controls preload="metadata" />;
  if (/^video\//.test(mime || '')) return <video src={src} controls preload="metadata" playsInline />;
  return <a href={src} target="_blank" rel="noopener" className="b"><Ic n="clip" s={16} /> Faylni ochish</a>;
}

export function Ring({ frac }) {
  const C = 2 * Math.PI * 36;
  return (
    <svg width="86" height="86" viewBox="0 0 86 86" aria-hidden="true">
      <circle cx="43" cy="43" r="36" fill="none" stroke="var(--okEdge)" strokeWidth="9" strokeLinecap="round" />
      <circle cx="43" cy="43" r="36" fill="none" stroke="var(--acc)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(C * frac).toFixed(1)} ${C.toFixed(1)}`} />
    </svg>
  );
}

/** Tugma bosilganda: kutish holati va xatoni ko'rsatish */
export function useAction() {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const run = useCallback(async (fn, { toastErr } = {}) => {
    setBusy(true); setErr('');
    try { return await fn(); } catch (e) { if (toastErr) toast(e.message); else setErr(e.message); return undefined; } finally { setBusy(false); }
  }, []);
  return { busy, err, setErr, run };
}
export const Err = ({ children }) => <div className="err" role="alert">{children}</div>;

/** Bir martalik yuklash: { data, error, reload } */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null });
  const load = useCallback(async () => {
    try { setState({ data: await fn(), error: null }); } catch (e) { setState((s) => ({ data: s.data, error: e.message })); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}

export function Loading({ error, onRetry }) {
  if (error) return <main className="page"><div className="empty">{error}</div><button className="btn" type="button" onClick={onRetry}>Qayta urinish</button></main>;
  return <main className="page" aria-busy="true"><div className="boot">INTIZOM</div></main>;
}

// ---------- toast ----------
export function Toaster() {
  const [t, setT] = useState(null);
  useEffect(() => {
    let timer; const on = (e) => { setT(e.detail); clearTimeout(timer); timer = setTimeout(() => setT(null), 2600); };
    window.addEventListener('iz:toast', on); return () => { window.removeEventListener('iz:toast', on); clearTimeout(timer); };
  }, []);
  return <div id="toast" role="status" className={t ? 'show' + (t.coin ? ' coin' : '') : ''}>{t ? t.text : ''}</div>;
}

// ---------- coin animatsiyasi va bayram ----------
export function coinBurst(n) { window.dispatchEvent(new CustomEvent('iz:burst', { detail: { n } })); }
export function celebrate(icon, title, sub, shareText) { window.dispatchEvent(new CustomEvent('iz:celebrate', { detail: { icon, title, sub, shareText } })); coinBurst('🎉'); }

export function Effects({ refCode }) {
  const [bursts, setBursts] = useState([]); const [cel, setCel] = useState(null);
  useEffect(() => {
    const b = (e) => { const id = Math.random(); const parts = Array.from({ length: 14 }, (_, i) => ({ x: Math.round(Math.cos(i / 14 * 6.28) * (70 + Math.random() * 60)), y: Math.round(-60 - Math.random() * 120), d: i * 18 }));
      setBursts((x) => [...x, { id, n: e.detail.n, parts }]); setTimeout(() => setBursts((x) => x.filter((y) => y.id !== id)), 1500); };
    const c = (e) => setCel(e.detail);
    window.addEventListener('iz:burst', b); window.addEventListener('iz:celebrate', c);
    return () => { window.removeEventListener('iz:burst', b); window.removeEventListener('iz:celebrate', c); };
  }, []);
  return <>
    {bursts.map((bu) => <div key={bu.id} className="burst" aria-hidden="true">
      {bu.parts.map((p, i) => <span key={i} style={{ '--x': p.x + 'px', '--y': p.y + 'px', animationDelay: p.d + 'ms' }}><Ic n="coin" s={22} /></span>)}
      {typeof bu.n === 'number' ? <b className="burst-n">{'+' + bu.n}</b> : null}
    </div>)}
    {cel ? <div className="celeb" role="dialog" aria-modal="true" aria-label={cel.title} onClick={(e) => { if (e.target === e.currentTarget) setCel(null); }}>
      <div className="celeb-in pop"><div className="celeb-ic">{cel.icon}</div><h2>{cel.title}</h2><div className="mute">{cel.sub}</div>
        {cel.shareText ? <button className="btn blue block" type="button" onClick={() => shareTg(cel.shareText, refCode)}><Ic n="plane" s={18} />Do‘stlarga maqtanish</button> : null}
        <button className="btn ghost block" type="button" onClick={() => setCel(null)}>Davom etish</button></div>
    </div> : null}
  </>;
}

/** Ikki marta bosib o'chirish */
export function useConfirm() {
  const [armed, setArmed] = useState(null);
  return (key) => { if (armed === key) { setArmed(null); return true; } setArmed(key); toast('O‘chirish uchun yana bir marta bosing'); setTimeout(() => setArmed((a) => (a === key ? null : a)), 3000); return false; };
}

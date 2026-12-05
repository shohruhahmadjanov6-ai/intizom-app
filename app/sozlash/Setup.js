'use client';
/* Birinchi sozlash: sayt egasi admin kodini o'zi kiritadi. Kod bazada faqat xesh holida saqlanadi. */
import { useState } from 'react';

export default function Setup() {
  const [f, setF] = useState({ code: '', code2: '', telegram: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [path, setPath] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  if (path) {
    const url = (typeof window !== 'undefined' ? window.location.origin : '') + path;
    return (
      <div className="page" style={{ maxWidth: 460, margin: '8vh auto 0', width: '100%' }}>
        <div className="brand">INTIZOM</div><h1>Tayyor ✅</h1>
        <div className="small">Admin panel manzili <b>faqat hozir bir marta</b> ko‘rsatiladi. Yozib oling yoki saqlab qo‘ying:</div>
        <div className="input" style={{ wordBreak: 'break-all', userSelect: 'all' }}>{url}</div>
        <div className="small mute">Bu manzil va admin kodini hech kimga bermang. Sozlash sahifasi endi yopildi.</div>
        <a className="btn block" href={path}>Admin panelni ochish</a>
      </div>
    );
  }
  return (
    <form className="page" style={{ maxWidth: 420, margin: '8vh auto 0', width: '100%' }} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('');
      try {
        const r = await fetch('/api/setup', { method: 'POST', credentials: 'same-origin', headers: { 'X-Intizom': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || 'Xato'); setPath(d.adminPath);
      } catch (x) { setErr(x.message); } finally { setBusy(false); }
    }}>
      <div className="brand">INTIZOM</div><h1>Birinchi sozlash</h1>
      <div className="small mute">Sayt egasi uchun, faqat bir marta. Admin kodini o‘ylab toping (kamida 12 belgi). U hech qayerda ochiq yozilmaydi.</div>
      <input className="input" type="password" autoComplete="new-password" placeholder="Admin kodi" aria-label="Admin kodi" autoFocus value={f.code} onChange={set('code')} />
      <input className="input" type="password" autoComplete="new-password" placeholder="Admin kodi (yana bir marta)" aria-label="Admin kodi qayta" value={f.code2} onChange={set('code2')} />
      <input className="input" placeholder="Telegram username (ixtiyoriy, masalan intizom_admin)" aria-label="Telegram username" value={f.telegram} onChange={set('telegram')} />
      <div className="small mute">Ustozlar “Adminga yozish”ni bosganda shu Telegram ochiladi.</div>
      <div className="err" role="alert">{err}</div>
      <button className="btn block" type="submit" disabled={busy}>Saqlash</button>
    </form>
  );
}

'use client';
/* INTIZOM boshqaruv paneli. Ilovadan havola yo'q: faqat maxfiy manzilni bilgan va admin kodini kiritgan kishi kiradi. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from '@/lib/client/core';
import { GIFT_CAT_NAMES as CN } from '@/lib/client/giftart';
import { GiftArt, Toaster } from '@/components/ui';

class Unauth extends Error {}
async function api(method, url, body) {
  let r; try { r = await fetch(url, { method, credentials: 'same-origin', headers: { 'X-Intizom': '1', 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new Error('Internet bilan aloqa yo‘q'); }
  let d = {}; try { d = await r.json(); } catch { /* bo'sh */ }
  if (r.status === 401 && url !== '/api/admin/login') throw new Unauth(d.error || 'Kiring');
  if (!r.ok) throw new Error(d.error || 'Xato');
  return d;
}
const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const fmt = (ts) => { if (!ts) return '—'; const d = new Date(ts); return `${d.getDate()}-${MON[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const pretty = (c) => (c.startsWith('UST') ? `UST-${c.slice(3, 7)}-${c.slice(7)}` : c);

function Login({ onIn }) {
  const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <form className="page" style={{ maxWidth: 380, margin: '10vh auto 0', width: '100%' }} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('');
      try { await api('POST', '/api/admin/login', { code }); onIn(); } catch (x) { setErr(x.message); } finally { setBusy(false); }
    }}>
      <div className="brand">INTIZOM</div><h1>Boshqaruv</h1><div className="small mute">Serverga o‘zingiz qo‘ygan admin kodini kiriting.</div>
      <input className="input" type="password" autoComplete="current-password" placeholder="Admin kodi" aria-label="Admin kodi" autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
      <div className="err" role="alert">{err}</div>
      <button className="btn block" type="submit" disabled={busy}>Kirish</button>
    </form>
  );
}

function Btn({ cls = 'btn sm', onClick, children }) {
  const [busy, setBusy] = useState(false);
  return <button className={cls} type="button" disabled={busy} onClick={async () => { setBusy(true); try { await onClick(); } catch (x) { toast(x.message); } finally { setBusy(false); } }}>{children}</button>;
}

function Codes({ tc, reload }) {
  const [note, setNote] = useState(''); const [out, setOut] = useState(null); const [busy, setBusy] = useState(false); const [copied, setCopied] = useState(false);
  return <>
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
      try { const r = await api('POST', '/api/admin/teacher-codes', { note }); setNote(''); setOut(r.pretty); setCopied(false); await reload(); } catch (x) { toast(x.message); } finally { setBusy(false); } }}>
      <input className="input" placeholder="Kimga: masalan, Dilnoza · matematika" maxLength={120} aria-label="Kod kimga" value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn" type="submit" disabled={busy}>Kod yaratish</button>
    </form>
    {out ? <div className="card hero stack pop"><div className="small">Shu kodni ustozga Telegram’da yuboring (14 kun amal qiladi, bir martalik):</div><div className="newcode">{out}</div>
      <button type="button" className="btn ghost sm" onClick={async () => { try { await navigator.clipboard.writeText(out); setCopied(true); } catch { toast('Qo‘lda belgilang'); } }}>{copied ? 'Nusxa olindi ✓' : 'Nusxa olish'}</button></div> : null}
    <div className="scroll">
      {tc.waiting.length ? <div className="card violet small" style={{ marginBottom: 10 }}><b>{`Ustozman deb ro‘yxatdan o‘tganlar (${tc.waiting.length}):`}</b>{' ' + tc.waiting.map((w) => `${w.name} ${w.phone}`).join(' · ')}</div> : null}
      <table><thead><tr>{['Kod', 'Kimga', 'Holat', ''].map((t) => <th key={t}>{t}</th>)}</tr></thead>
        <tbody>{tc.codes.map((c) => <tr key={c.code}><td className="b">{pretty(c.code)}</td><td>{c.note || '—'}</td>
          <td>{c.used_at ? <span className="pill ok">{`${c.used_name} kirdi`}</span> : c.expires < Date.now() ? <span className="pill">muddati o‘tgan</span> : <span className="pill gold">kutmoqda</span>}</td>
          <td>{!c.used_at && c.expires > Date.now() ? <Btn cls="btn danger sm" onClick={async () => { await api('POST', `/api/admin/teacher-codes/${encodeURIComponent(c.code)}/revoke`); await reload(); }}>Bekor</Btn> : null}</td></tr>)}</tbody></table>
    </div>
  </>;
}

const AU = [['all', 'Hammaga'], ['students', 'O‘quvchilarga'], ['teachers', 'Ustozlarga']];
function Announce({ ann, reload }) {
  const [body, setBody] = useState(''); const [aud, setAud] = useState('all');
  return <>
    <textarea className="input" placeholder="Masalan: Ertadan yangi sovg‘alar! 🎁" maxLength={500} aria-label="E’lon matni" value={body} onChange={(e) => setBody(e.target.value)} />
    <div className="chips">{AU.map(([k, n]) => <button key={k} type="button" className={'chip' + (aud === k ? ' on' : '')} onClick={() => setAud(k)}>{n}</button>)}</div>
    <Btn cls="btn" onClick={async () => { await api('POST', '/api/admin/announcements', { body, audience: aud }); toast('E’lon yuborildi ✓'); setBody(''); await reload(); }}>Yuborish</Btn>
    <div className="stack small">{ann.items.map((a) => <div key={a.id || a.created} className="mute">{fmt(a.created) + ' · ' + a.audience + ' · '}<span style={{ color: 'var(--ink)' }}>{a.body}</span></div>)}</div>
  </>;
}

const OS = { pending: ['gold', 'kutmoqda'], given: ['ok', 'berildi'], cancelled: ['', 'bekor'] };
function OrderRow({ o, reload }) {
  const [nt, setNt] = useState('');
  return (
    <tr><td><b>{o.name}</b><div className="small mute">{o.phone}</div>{o.sources ? <div className="small mute" title="Coin manbalari: tekshirib bering">{`${o.days} kun · ${o.sources}`}</div> : null}</td>
      <td>{o.title}<div className="small mute">{`${o.cost} coin · ${fmt(o.created)}`}</div></td><td>{o.contact || '—'}</td>
      <td><span className={'pill ' + OS[o.status][0]}>{OS[o.status][1]}</span>{o.admin_note ? <div className="small mute">{o.admin_note}</div> : null}</td>
      <td style={{ whiteSpace: 'nowrap' }}>{o.status === 'pending' ? <>
        <input className="input" placeholder="Izoh foydalanuvchiga" style={{ minHeight: 38, width: 170 }} value={nt} onChange={(e) => setNt(e.target.value)} />{' '}
        <Btn onClick={async () => { await api('POST', `/api/admin/gift-orders/${o.id}/give`, { note: nt }); toast('Berildi deb belgilandi ✓'); await reload(); }}>Berildi</Btn>{' '}
        <Btn cls="btn danger sm" onClick={async () => { await api('POST', `/api/admin/gift-orders/${o.id}/cancel`, { note: nt }); toast('Bekor qilindi, coin qaytarildi'); await reload(); }}>Bekor</Btn></> : null}</td></tr>
  );
}

function GiftForm({ reload }) {
  const [v, setV] = useState({ title: '', descr: '', cat: Object.keys(CN)[0], cost: '1000', stock: '', min_days: '90' }); const [busy, setBusy] = useState(false);
  const f = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  return (
    <form className="stack" onSubmit={async (e) => { e.preventDefault(); setBusy(true);
      try { await api('POST', '/api/admin/gifts', v); toast('Sovg‘a qo‘shildi ✓'); setV({ ...v, title: '', descr: '' }); await reload(); } catch (x) { toast(x.message); } finally { setBusy(false); } }}>
      <input className="input" placeholder="Nomi: masalan, INTIZOM daftari" maxLength={80} aria-label="Sovg‘a nomi" {...f('title')} />
      <input className="input" placeholder="Izoh: qanday topshiriladi (ixtiyoriy)" maxLength={200} aria-label="Sovg‘a izohi" {...f('descr')} />
      <label className="small mute">Toifa (rasm bo‘lmasa shu toifa chizmasi chiqadi)<select className="input" aria-label="Toifa" {...f('cat')}>{Object.entries(CN).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      <div className="row"><label className="grow small mute">Narx (coin)<input className="input" type="number" min="50" aria-label="Narx (coin)" {...f('cost')} /></label>
        <label className="grow small mute">Soni<input className="input" type="number" min="1" placeholder="Soni (bo‘sh = cheksiz)" aria-label="Soni" {...f('stock')} /></label>
        <label className="grow small mute">Kamida kun<input className="input" type="number" min="0" aria-label="Ilovada kamida necha kun" {...f('min_days')} /></label></div>
      <button className="btn" type="submit" disabled={busy}>Sovg‘a qo‘shish</button>
      <Btn cls="btn ghost" onClick={async () => { const r = await api('POST', '/api/admin/gifts/preset'); toast(`${r.added} ta sovg‘a qo‘shildi`); await reload(); }}>Tayyor katalog: 115 ta sovg‘a (quloqchin → noutbuk)</Btn>
    </form>
  );
}

function GiftList({ gifts, reload }) {
  const [q, setQ] = useState(''); const files = useRef({});
  if (!gifts.length) return <div className="small mute">Hali sovg‘a yo‘q. Foydalanuvchilar “Sovg‘alar” bo‘limida “tez orada” ko‘radi.</div>;
  const upImg = async (g, file) => {
    if (!file) return; if (file.size > 2 * 1024 * 1024) { toast('Rasm 2 MB dan kichik bo‘lsin'); return; }
    try { const r = await fetch(`/api/admin/gifts/${g.id}/image`, { method: 'POST', credentials: 'same-origin', headers: { 'X-Intizom': '1', 'Content-Type': file.type }, body: file });
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Xato'); toast('Rasm qo‘yildi ✓'); await reload(); } catch (x) { toast(x.message); }
  };
  const ql = q.trim().toLowerCase(); const withImg = gifts.filter((g) => g.image).length;
  return (
    <div className="stack"><div className="small mute">{`${gifts.length} ta sovg‘a · ${withImg} tasida haqiqiy rasm. Rasm yo‘q sovg‘ada toifa chizmasi ko‘rinadi. Rasm: JPG/PNG/WEBP, 2 MB gacha, 4:3 nisbat yaxshi.`}</div>
      <input className="input" type="search" placeholder="Sovg‘a qidirish" aria-label="Sovg‘a qidirish" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="scroll" style={{ maxHeight: 620, overflow: 'auto' }}><table><thead><tr>{['', 'Sovg‘a', 'Narx', 'Kamida', 'Olindi', 'Qoldi', ''].map((x, i) => <th key={i}>{x}</th>)}</tr></thead>
        <tbody>{gifts.filter((g) => !ql || (g.title + ' ' + (CN[g.cat] || '')).toLowerCase().includes(ql)).map((g) => <tr key={g.id}>
          <td><div className="gthumb">{g.image ? <img src={`/api/gifts/${g.id}/image?v=${encodeURIComponent(g.image)}`} alt="" /> : <GiftArt cat={g.cat} title={g.title} />}</div></td>
          <td><b>{g.title}</b><div className="small mute">{[CN[g.cat] || '—', g.descr].filter(Boolean).join(' · ')}</div></td>
          <td>{g.cost + ' coin'}</td><td>{g.min_days ? Math.round(g.min_days / 30) + ' oy' : '—'}</td><td>{String(g.taken)}</td><td>{g.left == null ? '∞' : String(g.left)}</td>
          <td style={{ whiteSpace: 'nowrap' }}>
            <input ref={(el) => { files.current[g.id] = el; }} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const fl = e.target.files[0]; e.target.value = ''; upImg(g, fl); }} />
            <button className="btn sm" type="button" onClick={() => files.current[g.id] && files.current[g.id].click()}>{g.image ? 'Rasmni almashtirish' : 'Rasm qo‘yish'}</button>{' '}
            {g.image ? <><Btn cls="btn ghost sm" onClick={async () => { await api('POST', `/api/admin/gifts/${g.id}/image-remove`); await reload(); }}>Rasmni olish</Btn>{' '}</> : null}
            <Btn cls="btn danger sm" onClick={async () => { await api('POST', `/api/admin/gifts/${g.id}/archive`); await reload(); }}>Olib tashlash</Btn></td></tr>)}</tbody></table></div>
    </div>
  );
}

const ROLE = { student: 'o‘quvchi', teacher: 'ustoz ✓', self: 'o‘zi uchun' };
function Users() {
  const [q, setQ] = useState(''); const [users, setUsers] = useState([]); const [pin, setPin] = useState(null);
  const load = useCallback(async (qq) => { try { const d = await api('GET', '/api/admin/users?q=' + encodeURIComponent(qq)); setUsers(d.users); } catch (x) { toast(x.message); } }, []);
  useEffect(() => { const t = setTimeout(() => load(q), q ? 300 : 0); return () => clearTimeout(t); }, [q, load]);
  return <>
    <input className="input" placeholder="Ism yoki telefon bo‘yicha qidirish" aria-label="Qidirish" value={q} onChange={(e) => setQ(e.target.value)} />
    {pin ? <div className="card hero small">{`${pin[0]} uchun yangi PIN: `}<b style={{ fontSize: 18 }}>{pin[1]}</b> (faqat shu yerda ko‘rinadi)</div> : null}
    <div className="scroll"><table><thead><tr>{['Ism', 'Telefon', 'Rol', 'Coin', 'Oxirgi kirish', ''].map((t, i) => <th key={i}>{t}</th>)}</tr></thead>
      <tbody>{users.map((u) => <tr key={u.id} style={u.blocked ? { opacity: 0.5 } : undefined}><td className="b">{u.name}</td><td>{u.phone}</td>
        <td>{ROLE[u.role] + (u.wants_teacher ? ' (ustoz bo‘lmoqchi)' : '') + (u.role === 'teacher' ? ` · ${u.groups} guruh` : '')}</td><td>{String(u.coins)}</td><td>{fmt(u.last_seen)}</td>
        <td style={{ whiteSpace: 'nowrap' }}>
          <Btn cls="btn ghost sm" onClick={async () => { const r = await api('POST', `/api/admin/users/${u.id}/resetpin`); toast('Yangi PIN: ' + r.pin + ' — foydalanuvchiga ayting'); setPin([u.name, r.pin]); }}>PIN</Btn>{' '}
          {u.role === 'teacher' ? <><Btn cls="btn ghost sm" onClick={async () => { await api('POST', `/api/admin/users/${u.id}/unteacher`); await load(q); }}>Ustozlikni olish</Btn>{' '}</> : null}
          <Btn cls="btn danger sm" onClick={async () => { await api('POST', `/api/admin/users/${u.id}/${u.blocked ? 'unblock' : 'block'}`); await load(q); }}>{u.blocked ? 'Ochish' : 'Bloklash'}</Btn></td></tr>)}</tbody></table></div>
  </>;
}

export default function Admin() {
  const [state, setState] = useState('loading'); const [d, setD] = useState(null);
  const load = useCallback(async () => {
    try {
      const [st, tc, ann, gf] = await Promise.all([api('GET', '/api/admin/stats'), api('GET', '/api/admin/teacher-codes'), api('GET', '/api/admin/announcements'), api('GET', '/api/admin/gifts')]);
      setD({ st, tc, ann, gf }); setState('in');
    } catch (x) { if (x instanceof Unauth) setState('out'); else { toast(x.message); setState((s) => (s === 'loading' ? 'out' : s)); } }
  }, []);
  useEffect(() => { load(); }, [load]);
  let body;
  if (state === 'loading') body = <div className="boot">INTIZOM</div>;
  else if (state === 'out' || !d) body = <Login onIn={load} />;
  else {
    const { st, tc, ann, gf } = d;
    const K = [['Foydalanuvchi', st.users], ['O‘quvchi', st.students], ['Ustoz', st.teachers], ['O‘zi uchun', st.self], ['Bugun faol', st.activeToday], ['Bugun yangi', st.newToday],
      ['Guruh', st.groups], ['Vazifa', st.tasks], ['Bugun isbot', st.subsToday], ['Tekshirilmagan', st.pending], ['Bugun baholandi', st.gradedToday], ['Sovg‘a so‘rovi', st.giftsPending]];
    body = (
      <main className="page" style={{ paddingBottom: 30 }}>
        <div className="row"><div className="grow"><div className="brand">INTIZOM · BOSHQARUV</div><h1>Bugun</h1></div>
          <button className="btn ghost sm" type="button" onClick={load}>Yangilash</button>
          <button className="btn ghost sm" type="button" onClick={async () => { await api('POST', '/api/admin/logout').catch(() => {}); setState('out'); }}>Chiqish</button></div>
        <div className="grid">{K.map(([n, v]) => <div key={n} className="card kpi"><span className="small mute">{n}</span><b>{String(v)}</b></div>)}</div>
        <div className="cols">
          <section className="card stack"><h2>Ustozga kod berish</h2><div className="small mute">Ustoz sizga Telegram’da yozadi. Gaplashib bo‘lgach, shu yerda kod yarating va unga yuboring. Ustoz kodni kiritsa, ustoz paneli avtomatik ochiladi.</div><Codes tc={tc} reload={load} /></section>
          <section className="card stack"><h2>E’lon yuborish</h2><div className="small mute">Ilovaning bosh ekranida 7 kun ko‘rinadi.</div><Announce ann={ann} reload={load} /></section>
        </div>
        <section className="card stack"><h2>{`Sovg‘a so‘rovlari${st.giftsPending ? ' · ' + st.giftsPending : ''}`}</h2><div className="small mute">Foydalanuvchi bilan telefon yoki Telegram orqali bog‘lanib, sovg‘ani topshiring va “Berildi”ni bosing. Bekor qilsangiz, coin avtomatik qaytadi.</div>
          <div className="scroll">{gf.orders.length ? <table><thead><tr>{['Kim', 'Sovg‘a', 'Aloqa', 'Holat', ''].map((x, i) => <th key={i}>{x}</th>)}</tr></thead><tbody>{gf.orders.map((o) => <OrderRow key={o.id} o={o} reload={load} />)}</tbody></table> : <div className="small mute">So‘rov yo‘q</div>}</div></section>
        <section className="card stack"><h2>Yangi sovg‘a</h2><div className="small mute">Sovg‘ani ilova nomidan siz berasiz. Mo‘ljal: faol foydalanuvchi oyiga ~3 000 coin, o‘rtacha ~1 500 coin yig‘adi.</div><GiftForm reload={load} /></section>
        <section className="card stack"><h2>Sovg‘alar ro‘yxati</h2><GiftList gifts={gf.gifts} reload={load} /></section>
        <section className="card stack"><h2>Foydalanuvchilar</h2><Users /></section>
      </main>
    );
  }
  return <><div id="app" className="kp">{body}</div><Toaster /></>;
}

'use client';
// Reyting va profil
import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, applyTheme, ls, LV_FROM, LV_NAMES, shareTg, ss, toast } from '@/lib/client/core';
import { Av, Ic, LevelCard, Loading, LvBadge, useLoad } from '@/components/ui';
import { Nav, useSession } from '@/components/session';

const SC = [['friends', 'Do‘stlar'], ['group', 'Guruh'], ['all', 'Hammasi']];

function RRow({ r }) {
  return (
    <div className={'li' + (r.me ? ' meli' : '')}><span className="rank">{String(r.rank)}</span><Av name={r.name} id={r.id} av={r.av} size={34} />
      <div className="grow"><b>{r.name + (r.me ? ' (siz)' : '')}</b>
        <div className="tiny mute meta" style={{ marginTop: 1 }}><span>{`${r.level.n}-daraja · ${r.level.name}`}</span>{r.streak ? <span className="mi streakt"><Ic n="flame" s={12} />{String(r.streak)}</span> : null}</div></div>
      <b className="mi gold" style={{ fontSize: 15 }}><Ic n="coin" s={15} />{String(r.score)}</b>
    </div>
  );
}
function Pod({ r, place }) {
  if (!r) return <div className={'pod p' + place + ' nopod'}><div className="pstep">{String(place)}</div></div>;
  return (
    <div className={'pod p' + place + (r.me ? ' me' : '')}>
      {place === 1 ? <span className="crown"><Ic n="crown" s={22} /></span> : null}
      <div className="pav"><Av name={r.name} id={r.id} av={r.av} size={place === 1 ? 68 : 54} /><span className="pbadge"><LvBadge lv={r.level} size={24} /></span></div>
      <b className="pn">{r.name + (r.me ? ' (siz)' : '')}</b><span className="mi gold"><Ic n="coin" s={14} />{String(r.score)}</span><div className="pstep">{String(place)}</div>
    </div>
  );
}

export function Rating() {
  const { me: sess } = useSession();
  const [scope, setScope] = useState(() => ss('iz_rs') || (sess.user.role === 'student' ? 'group' : 'all'));
  const [period, setPeriod] = useState(() => ss('iz_rp') || 'week');
  const { data: d, error, reload } = useLoad(() => api('GET', `/api/rating?scope=${scope}&period=${period}`), [scope, period]);
  if (!d) return <Loading error={error} onRetry={reload} />;
  const top = d.rows.slice(0, 3), rest = d.rows.slice(3); const me = d.me;
  return <>
    <main className="page rating">
      <div className="row"><div className="grow"><h1>Reyting</h1><div className="small mute">{(period === 'week' ? 'Oxirgi 7 kun' : 'Oxirgi 30 kun') + ` · ${d.total} ishtirokchi`}</div></div>
        <div className="seg">{[['week', 'Hafta'], ['month', 'Oy']].map(([k, n]) => <button key={k} type="button" className={period === k ? 'on' : undefined} aria-pressed={String(period === k)} onClick={() => { ss('iz_rp', k); setPeriod(k); }}>{n}</button>)}</div></div>
      <div className="tabs three">{SC.map(([k, n]) => <button key={k} type="button" className={scope === k ? 'on' : undefined} aria-pressed={String(scope === k)} onClick={() => { ss('iz_rs', k); setScope(k); }}>{n}</button>)}</div>
      {d.rows.length > 1 ? <div className="podium"><Pod r={top[1]} place={2} /><Pod r={top[0]} place={1} /><Pod r={top[2]} place={3} /></div>
        : <div className="empty stack"><div>{scope === 'friends' ? 'Do‘stlaringiz hali yo‘q. Taklif qiling va birga bellashing!' : scope === 'group' ? 'Ustozga ulansangiz, guruhdoshlar bilan bellashasiz.' : 'Hali hech kim yo‘q.'}</div>
          <Link className="btn sm" href={scope === 'group' ? '/ulanish' : '/dostlar'} style={{ alignSelf: 'center' }}>{scope === 'group' ? 'Ustozga ulanish' : 'Do‘st taklif qilish'}</Link></div>}
      {rest.length ? <div className="card list" style={{ padding: '4px 14px' }}>{rest.map((r) => <RRow key={r.id} r={r} />)}</div> : null}
      <div className="card small row"><Ic n="spark" s={18} /><span className="grow mute">Ball: tanlangan davrda yig‘ilgan coin. Odat, fokus, challenge va ustoz baholari hammasi hisoblanadi.</span></div>
      {me ? <div className="mebar"><span className="rank big">{String(me.rank)}</span><LvBadge lv={me.level} size={30} />
        <div className="grow"><b>Sizning o‘rningiz</b><div className="tiny mute">{me.rank === 1 ? 'Birinchi o‘rindasiz! 🏆' : `${me.rank - 1}-o‘ringa chiqish uchun ${d.gap} coin`}</div></div>
        <b className="mi gold" style={{ fontSize: 16 }}><Ic n="coin" s={16} />{String(me.score)}</b>
        <button className="iconbtn ghosty" type="button" aria-label="Ulashish" onClick={() => shareTg(`INTIZOM reytingida ${me.rank}-o‘rindaman (${me.score} coin)! Kim meni quvib yetadi? 😎`, sess.ref)}><Ic n="share" s={18} /></button>
      </div> : null}
    </main>
    <Nav active="/reyting" />
  </>;
}

const LINKS = [['/natija', 'chart', 'blue', 'Haftalik natija', 'Grafik va ota-onaga hisobot'], ['/dostlar', 'gift', 'gold', 'Do‘st taklif qilish', 'Har do‘st uchun 500 coin'],
  ['/sovgalar', 'gift', 'gold', 'Sovg‘alar', 'Coin’ni sovg‘aga almashtirish'], ['/challenge', 'target', 'violet', 'Challenge', '20 ta sinov'], ['/fokus', 'clock', '', 'Fokus taymer', '15–90 daqiqa'], ['/premium', 'crown', 'gold', 'Premium', 'Tez orada · pilotda bepul']];

// Sozlamalar → Admin: faqat sayt egasiga ko'rinadi; admin kodini so'raydi va admin panelni ochadi
function AdminItem() {
  const [open, setOpen] = useState(false); const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    try {
      const w = await api('GET', '/api/owner');
      if (!w.configured) { window.location.href = '/sozlash'; return; }
      if (w.open) { window.location.href = w.open; return; }
      setOpen(true);
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return <>
    <button type="button" className="li" style={{ width: '100%', background: 'none', border: 0, color: 'inherit', font: 'inherit', textAlign: 'left', cursor: 'pointer' }} disabled={busy} onClick={go}>
      <span className="tile sm"><Ic n="shield" s={18} /></span><span className="grow"><b>Admin</b><div className="tiny mute">Boshqaruv panelini ochish</div></span><Ic n="next" s={16} />
    </button>
    {open ? <form className="stack" style={{ padding: '4px 0 12px' }} onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setErr('');
      try { const d = await api('POST', '/api/owner/enter', { code }); window.location.href = d.path; } catch (x) { setErr(x.message); setBusy(false); }
    }}>
      <input className="input" type="password" autoComplete="current-password" placeholder="Admin kodi" aria-label="Admin kodi" autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
      <button className="btn block" type="submit" disabled={busy || !code}>Kirish</button>
    </form> : null}
    {err ? <div className="err" role="alert">{err}</div> : null}
  </>;
}

// Rasmni 256x256 kvadrat qilib kesib, JPEG ga aylantiradi (yuklash kichik va tez bo'ladi)
async function squareJpeg(file, size = 256) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Rasmni ochib bo‘lmadi')); i.src = url; });
    const s = Math.min(img.naturalWidth, img.naturalHeight); const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86));
  } finally { URL.revokeObjectURL(url); }
}
function AvatarEdit({ u }) {
  const { refresh } = useSession(); const inp = useRef(null); const [busy, setBusy] = useState(false);
  const pick = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
    setBusy(true);
    try { const blob = await squareJpeg(f); await api('POST', '/api/me/avatar', undefined, { blob, type: 'image/jpeg', name: 'avatar.jpg' }); await refresh(); toast('Rasm qo‘yildi'); }
    catch (x) { toast(x.message); } finally { setBusy(false); }
  };
  return <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
    <button type="button" aria-label="Profil rasmini almashtirish" disabled={busy} onClick={() => inp.current && inp.current.click()} style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', borderRadius: '50%', opacity: busy ? 0.5 : 1 }}>
      <Av name={u.name} id={u.id} av={u.av} size={56} />
    </button>
    <input ref={inp} type="file" accept="image/*" hidden onChange={pick} />
    <div className="row" style={{ gap: 8 }}>
      <button type="button" className="tiny b" style={{ background: 'none', border: 0, color: 'var(--violet)', cursor: 'pointer', padding: 0 }} disabled={busy} onClick={() => inp.current && inp.current.click()}>{u.av ? 'Almashtirish' : 'Rasm qo‘yish'}</button>
      {u.av ? <button type="button" className="tiny mute" style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0 }} disabled={busy} onClick={async () => { setBusy(true); try { await api('DELETE', '/api/me/avatar'); await refresh(); } catch (x) { toast(x.message); } finally { setBusy(false); } }}>O‘chirish</button> : null}
    </div>
  </div>;
}

export function Profile() {
  const { me } = useSession(); const router = useRouter(); const u = me.user;
  const [theme, setTheme] = useState(() => ls('iz_theme') || 'auto');
  const student = u.role !== 'teacher';
  return <>
    <main className="page">
      <div className="row"><AvatarEdit u={u} /><div className="grow"><h1 style={{ fontSize: 22 }}>{u.name}{u.role === 'teacher' ? ' ✓' : ''}</h1><div className="small mute">{u.phone + ' · ' + ({ teacher: 'ustoz', student: 'o‘quvchi', self: 'o‘zim uchun' })[u.role]}</div></div></div>
      <div className="row"><span className="coins"><Ic n="coin" s={17} />{String(u.coins)} coin</span>{me.streak ? <span className="streak"><Ic n="flame" s={17} />{String(me.streak)} kun</span> : null}</div>
      {student && u.level ? <LevelCard lv={u.level} /> : null}
      {student ? <div className="card list" style={{ padding: '2px 14px' }}>{LINKS.map(([href, i, k, a, b]) => (
        <Link key={href} className="li" href={href}><span className={'tile sm ' + k}><Ic n={i} s={18} /></span><span className="grow"><b>{a}</b><div className="tiny mute">{b}</div></span><Ic n="next" s={16} /></Link>))}</div> : null}
      {student ? <div className="card stack"><b>Darajalar</b><div className="ladder">{LV_NAMES.map((n, i) => (
        <div key={n} className={'lstep' + ((u.level || {}).n === i + 1 ? ' cur' : (u.level || {}).n > i + 1 ? ' past' : '')}><LvBadge lv={{ n: i + 1 }} size={30} /><b>{n}</b><span className="tiny mute">{LV_FROM[i] + '+'}</span></div>))}</div></div> : null}
      <div className="card stack"><b>Ko‘rinish</b><div className="chips">{[['auto', 'Avto', 'auto'], ['light', 'Kunduzgi', 'sun'], ['dark', 'Tungi', 'moon']].map(([k, n, i]) => (
        <button key={k} type="button" className={'chip' + (theme === k ? ' on' : '')} onClick={() => { ls('iz_theme', k); applyTheme(k); setTheme(k); }}><Ic n={i} s={16} />{n}</button>))}</div></div>
      {student ? <Link className="card row" href="/ulanish" style={{ textDecoration: 'none', color: 'var(--ink)' }}><span className="tile violet"><Ic n="link" /></span><span className="grow b">Ustozga ulanish</span><Ic n="next" s={18} /></Link> : null}
      {student ? <Link className="card row" href="/ustoz-kodi" style={{ textDecoration: 'none', color: 'var(--ink)' }}><span className="tile"><Ic n="cap" /></span><span className="grow"><b>Ustozmisiz?</b><div className="small mute">Admin bergan kod bilan ustoz panelini oching</div></span><Ic n="next" s={18} /></Link> : null}
      {me.admin && me.admin.show ? <div className="card list" style={{ padding: '2px 14px' }}><div className="tiny mute" style={{ padding: '10px 0 2px' }}>Sozlamalar</div><AdminItem /></div> : null}
      <div className="card small mute">Coin qanday yig‘iladi: odat +3, o‘z ishingiz +5, fokus har 5 daqiqaga +1 (bularning jami kuniga 60 tagacha), 7 kunlik seriya +25, challenge 70–500, do‘st taklifi +500, ustoz vazifasi ustoz belgilagancha. Daraja umrbod yig‘ilgan coin bo‘yicha, sarflansa ham tushmaydi.</div>
      <button className="btn ghost" type="button" onClick={async () => { await api('POST', '/api/logout'); ss('iz_mode', 'login'); router.push('/'); window.dispatchEvent(new Event('iz:logout')); }}>Chiqish</button>
    </main>
    <Nav active="/profil" />
  </>;
}

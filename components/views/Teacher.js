'use client';
// Ustoz paneli: xabarlar, guruhlar, guruh, vazifa berish, isbotni tekshirish, vazifa holati
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, color, dueText, ls, PROOF, ss, toast, when } from '@/lib/client/core';
import { Av, Back, Err, Ic, Loading, Media, useAction, useConfirm, useLoad } from '@/components/ui';
import { Nav, useSession } from '@/components/session';
import { GradeButtons } from '@/components/views/Chat';

function SubCard({ s, after }) {
  return (
    <div className="card stack" style={s.status === 'pending' ? { borderColor: 'var(--violetEdge)' } : undefined}>
      <div className="row"><Av name={s.student} id={s.student_id} av={s.av} />
        <div className="grow"><b>{s.student}</b> <span className="pill">{s.grp}</span>
          <div className="small"><span className="mi"><Ic n={PROOF[s.kind] ? PROOF[s.kind][0] : 'clip'} s={14} />{s.task}</span>{s.late ? <span className="pill warn" style={{ marginLeft: 6 }}>kechikdi</span> : null}</div></div>
        <span className="tiny mute">{when(s.created)}</span></div>
      {s.body ? <div className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{s.body}</div> : null}
      <div className="inmedia"><Media fileId={s.file_id} mime={s.mime} />{s.nfiles > 1 ? <span className="pill"><Ic n="clip" s={13} />{`+${s.nfiles - 1} fayl`}</span> : null}</div>
      {s.status === 'pending' ? <div className="row wrap"><GradeButtons subId={s.id} after={after} /><Link className="btn sm" href={'/tekshir/' + s.id} style={{ marginLeft: 'auto' }}><Ic n="eye" s={16} />Ochish</Link></div>
        : <div className="tiny b" style={{ color: 'var(--gold)' }}>{`Baho ${s.grade} · +${s.coins} coin berildi ✓`}</div>}
    </div>
  );
}

export function Inbox() {
  const { me } = useSession();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/teacher/inbox'));
  const [f, setF] = useState(() => ss('iz_f') || 'new');
  useEffect(() => {
    if (!d) return undefined;
    const t = setInterval(async () => { try { const n = await api('GET', '/api/teacher/inbox'); if (n.submissions.length !== d.submissions.length || n.questions.length !== d.questions.length) reload(); } catch { /* jim */ } }, 20000);
    return () => clearInterval(t);
  }, [d, reload]);
  if (!d) return <Loading error={error} onRetry={reload} />;
  const pending = d.submissions.filter((s) => s.status === 'pending');
  const F = [['new', `Tekshirilmagan ${pending.length}`], ['q', `Savollar ${d.questions.length}`], ['all', 'Hammasi']];
  const list = f === 'new' ? pending : d.submissions;
  return <>
    <main className="page">
      <div className="row"><div className="grow"><div className="small b" style={{ color: 'var(--violet)' }}>{me.user.name + ' ✓'}</div><h1>Xabarlar</h1></div>
        <div style={{ textAlign: 'right' }}><div style={{ font: '800 22px Manrope,Inter,sans-serif', color: 'var(--acc)' }}>{String(d.gradedToday)}</div><div className="tiny mute">bugun tekshirildi</div></div></div>
      {me.announcement && ls('iz_ann') !== String(me.announcement.id) ? <div className="card blue small row"><Ic n="bell" />{me.announcement.body}</div> : null}
      <div className="chips">{F.map(([k, n]) => <button key={k} type="button" className={'chip' + (f === k ? ' on' : '')} onClick={() => { setF(k); ss('iz_f', k); }}>{n}</button>)}</div>
      <div className="stack">
        {f !== 'q' ? <>{list.map((s) => <SubCard key={s.id} s={s} after={reload} />)}{!list.length ? <div className="empty">{f === 'new' ? 'Hammasi tekshirilgan 🎉' : 'Hali isbot yo‘q'}</div> : null}</> : null}
        {f !== 'new' ? <>{d.questions.map((q) => (
          <Link key={q.student_id} className="card row" href={'/chat/' + q.student_id} style={{ textDecoration: 'none', color: 'var(--ink)' }}><Av name={q.student} id={q.student_id} av={q.av} />
            <div className="grow"><b>{q.student}</b><div className="small mute" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{q.last || 'Fayl'}</div></div><span className="badge">{q.n}</span></Link>))}
          {f === 'q' && !d.questions.length ? <div className="empty">Javobsiz savol yo‘q</div> : null}</> : null}
      </div>
      <Link href="/chat" className="small b center">Barcha o‘quvchilar bilan chat ›</Link>
    </main>
    <Nav active="/xabarlar" />
  </>;
}

export function Groups() {
  const router = useRouter();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/teacher/groups'));
  const [name, setName] = useState(''); const a = useAction();
  if (!d) return <Loading error={error} onRetry={reload} />;
  return <>
    <main className="page">
      <div><h1>Guruhlarim</h1><div className="small mute">{`${d.groups.length} / ${d.max} guruh`}</div></div>
      {d.groups.length ? <div className="stack">{d.groups.map((g) => (
        <Link key={g.id} className="card row" href={'/guruh/' + g.id} style={{ textDecoration: 'none', color: 'var(--ink)' }}>
          <span className="tile" style={{ color: color(g.id) }}><Ic n="users" s={22} /></span>
          <div className="grow"><b>{g.name}</b><div className="small mute">{`${g.members} o‘quvchi · kod ${g.code}`}</div></div>
          {g.pending ? <span className="pill violet">{g.pending + ' yangi'}</span> : null}<Ic n="next" s={18} />
        </Link>))}</div> : <div className="empty">Birinchi guruhingizni oching. Keyin o‘quvchilarni havola yoki kod bilan qo‘shasiz.</div>}
      {d.groups.length < d.max ? <form className="card stack" onSubmit={(e) => { e.preventDefault(); a.run(async () => { const r = await api('POST', '/api/teacher/groups', { name }); router.push('/guruh/' + r.id); }); }}>
        <b>Yangi guruh</b><input className="input" placeholder="Masalan: DTM matematika 14:00" maxLength={60} aria-label="Guruh nomi" value={name} onChange={(e) => setName(e.target.value)} />
        <Err>{a.err}</Err><button className="btn" type="submit" disabled={a.busy}>+ Guruh ochish</button>
      </form> : <div className="card small mute">{`Ko‘pi bilan ${d.max} ta guruh. Kerak bo‘lmaganini arxivlang.`}</div>}
    </main>
    <Nav active="/guruhlar" />
  </>;
}

export function Group({ id }) {
  const router = useRouter();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/teacher/groups/' + id), [id]);
  const [tab, setTab] = useState(() => ss('iz_gt') || 'link'); const [copied, setCopied] = useState(false); const [phone, setPhone] = useState('');
  const inv = useAction(); const act = useAction(); const confirm = useConfirm();
  if (!d) return <Loading error={error} onRetry={reload} />;
  const g = d.group; const link = location.origin + '/g/' + g.code;
  const msg = `📚 Endi vazifalarni INTIZOM’da beraman. Havolani bosing, “${g.name}” guruhimizga qo‘shilasiz:\n${link}\nYoki guruh kodi: ${g.code}`;
  const TABS = [['link', 'Havola', 'link'], ['code', 'Kod', 'hash'], ['phone', 'Telefon', 'phone']];
  return <>
    <main className="page">
      <div className="row"><Back href="/guruhlar" /><div className="grow"><div className="small mute">{`${d.members.length} o‘quvchi · kod ${g.code}`}</div><h1 style={{ fontSize: 22 }}>{g.name}</h1></div>
        <Link className="btn sm" href={'/vazifa?g=' + g.id}>+ Vazifa</Link></div>
      <h2>O‘quvchi qo‘shish</h2>
      <div className="chips">{TABS.map(([k, n, i]) => <button key={k} type="button" className={'chip' + (tab === k ? ' on' : '')} onClick={() => { setTab(k); ss('iz_gt', k); }}><Ic n={i} s={16} />{n}</button>)}</div>
      <div>
        {tab === 'link' ? <div className="card stack"><div className="small mute">Eski Telegram guruhingizga bir marta tashlang. Bosgan o‘quvchi ro‘yxatdan o‘tadi va to‘g‘ri shu guruhga tushadi.</div>
          <div className="card small" style={{ background: 'var(--panel2)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{msg}</div>
          <div className="row"><button type="button" className="btn ghost sm grow" onClick={async () => { try { await navigator.clipboard.writeText(msg); setCopied(true); } catch { toast('Nusxa olinmadi, qo‘lda belgilang'); } }}>{copied ? 'Nusxa olindi ✓' : 'Nusxa olish'}</button>
            <a className="btn blue sm grow" target="_blank" rel="noopener" href={'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(`“${g.name}” guruhimizga qo‘shiling. Kod: ${g.code}`)}><Ic n="plane" s={16} />Telegram</a></div></div> : null}
        {tab === 'code' ? <div className="card stack center"><div className="small mute">Darsda ekranga chiqaring. O‘quvchi ilovada “Ustozga ulanish”ga shu kodni yozadi.</div><div className="bigcode">{g.code}</div>
          <button type="button" className="btn ghost sm" disabled={act.busy} onClick={() => act.run(async () => { await api('POST', `/api/teacher/groups/${g.id}/newcode`); toast('Yangi kod yaratildi. Eski kod endi ishlamaydi.'); await reload(); }, { toastErr: true })}>Kodni yangilash</button></div> : null}
        {tab === 'phone' ? <form className="card stack" onSubmit={(e) => { e.preventDefault(); inv.run(async () => { const r = await api('POST', `/api/teacher/groups/${g.id}/invite`, { phone });
          toast(r.registered ? 'Taklif yuborildi. O‘quvchi ilovada qabul qiladi.' : 'Bu raqam hali ro‘yxatdan o‘tmagan. O‘tishi bilan taklifni ko‘radi. Havolani ham yuboring.'); setPhone(''); await reload(); }); }}>
          <div className="small mute">O‘quvchi shu raqam bilan ro‘yxatdan o‘tsa, taklifingizni ko‘radi va bir bosishda qo‘shiladi.</div>
          <div className="row"><div className="grow"><input className="input" type="tel" placeholder="+998 90 123 45 67" aria-label="O‘quvchi telefoni" value={phone} onChange={(e) => setPhone(e.target.value)} /></div><button className="btn sm" type="submit" disabled={inv.busy}>Taklif</button></div>
          <Err>{inv.err}</Err>
          {d.invites.length ? <div className="list">{d.invites.map((i) => <div key={i.id} className="li small"><span className="grow">{i.phone}</span>
            <span className={'pill' + (i.status === 'accepted' ? ' ok' : i.status === 'pending' ? ' gold' : '')}>{({ pending: 'kutmoqda', accepted: 'qo‘shildi', declined: 'rad etdi' })[i.status]}</span></div>)}</div> : null}
        </form> : null}
      </div>
      <div className="sec"><h2>O‘quvchilar</h2><span className="tiny mute">topshirdi · seriya · coin</span></div>
      {d.members.length ? <div className="card list" style={{ padding: '4px 14px' }}>{d.members.map((m) => (
        <div key={m.id} className="li"><Av name={m.name} id={m.id} av={m.av} size={34} />
          <Link className="grow" href={'/chat/' + m.id} style={{ color: 'var(--ink)', textDecoration: 'none' }}><b>{m.name}</b>
            <div className="tiny mute"><span className="meta"><span>{`${m.done}/${m.assigned} topshirdi`}</span><span className="mi streakt"><Ic n="flame" s={13} />{String(m.streak)}</span><span className="mi gold"><Ic n="coin" s={13} />{String(m.coins)}</span></span></div>
            <div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${m.assigned ? Math.round(100 * m.done / m.assigned) : 0}%` }} /></div></Link>
          <button type="button" className="iconbtn ghosty" aria-label="Guruhdan chiqarish" disabled={act.busy} onClick={() => act.run(async () => { if (!confirm('m' + m.id)) return; await api('POST', `/api/teacher/groups/${g.id}/remove/${m.id}`); await reload(); }, { toastErr: true })}><Ic n="x" s={18} /></button>
        </div>))}</div> : <div className="empty">Hali o‘quvchi yo‘q. Yuqoridagi havolani Telegram guruhingizga tashlang.</div>}
      <div className="sec"><h2>Vazifalar</h2></div>
      {d.tasks.length ? <div className="card list" style={{ padding: '4px 14px' }}>{d.tasks.map((t) => (
        <Link key={t.id} className="li" href={'/vazifa-holat/' + t.id}><div className="grow"><b>{t.title}</b>
          <div className="tiny mute"><span className="meta"><span className="mi"><Ic n={PROOF[t.proof][0]} s={13} />{PROOF[t.proof][1]}</span><span className="mi gold"><Ic n="coin" s={13} />{'+' + t.coins}</span><span className="mi"><Ic n="clock" s={13} />{dueText(t.due)}</span></span></div></div>
          <span className="small b" style={{ color: 'var(--acc)' }}>Holat</span><Ic n="next" s={16} /></Link>))}</div> : <div className="empty">Vazifa yo‘q</div>}
      <button type="button" className="btn danger" disabled={act.busy} onClick={() => act.run(async () => { if (!confirm('arch')) return; await api('POST', `/api/teacher/groups/${g.id}/archive`); router.push('/guruhlar'); }, { toastErr: true })}>Guruhni arxivlash</button>
    </main>
    <Nav active="/guruhlar" />
  </>;
}

const PK = ['photo', 'voice', 'file', 'text', 'link', 'any'];
const CV = [10, 20, 30, 50, 100];
function defaultDue() { const t = new Date(Date.now() + 864e5); const pad = (n) => String(n).padStart(2, '0'); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}T20:00`; }

export function NewTask({ pre }) {
  const router = useRouter();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/teacher/groups'));
  const [sel, setSel] = useState(null); const [proof, setProof] = useState('photo'); const [coins, setCoins] = useState(30);
  const [title, setTitle] = useState(''); const [details, setDetails] = useState(''); const [due, setDue] = useState(defaultDue);
  const a = useAction();
  if (!d) return <Loading error={error} onRetry={reload} />;
  if (!d.groups.length) return <><main className="page"><h1>Vazifa berish</h1><div className="empty">Avval guruh oching.</div><Link className="btn" href="/guruhlar">Guruh ochish</Link></main><Nav active="/vazifa" /></>;
  const chosen = sel || new Set(pre ? [Number(pre)] : [d.groups[0].id]);
  const toggle = (id) => { const n = new Set(chosen); if (n.has(id)) n.delete(id); else n.add(id); setSel(n); };
  return <>
    <form className="page" onSubmit={(e) => { e.preventDefault(); a.run(async () => {
      const r = await api('POST', '/api/teacher/tasks', { group_ids: [...chosen], title, details, proof, coins, due: due ? new Date(due).toISOString() : null });
      toast(`Vazifa ${r.ids.length} ta guruhga yuborildi ✓`); router.push('/vazifa-holat/' + r.ids[0]);
    }); }}>
      <h1>Vazifa berish</h1>
      <div className="field">Qaysi guruhlarga<div className="chips" style={{ flexWrap: 'wrap' }}>{d.groups.map((g) => <button key={g.id} type="button" className={'chip' + (chosen.has(g.id) ? ' on' : '')} onClick={() => toggle(g.id)}>{g.name}</button>)}</div></div>
      <label className="field">Vazifa<input className="input" placeholder="Masalan: 3-mavzu, 15 ta masala" maxLength={140} aria-label="Vazifa nomi" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <textarea className="input" placeholder="Izoh: qaysi betlar, qanday topshirish (ixtiyoriy)" maxLength={2000} aria-label="Izoh" value={details} onChange={(e) => setDetails(e.target.value)} />
      <div className="field">Qanday isbot bilan topshiradi<div className="kinds">{PK.map((k) => <button key={k} type="button" className={'kind' + (proof === k ? ' on' : '')} onClick={() => setProof(k)}><Ic n={PROOF[k][0]} s={24} />{PROOF[k][1]}</button>)}</div></div>
      <div className="field">Coin (o‘zingiz belgilaysiz)<div className="chips">{CV.map((v) => <button key={v} type="button" className={'chip' + (coins === v ? ' on' : '')} onClick={() => setCoins(v)}>{'+' + v}</button>)}</div>
        <span className="tiny mute">Baho 5 — to‘liq, 4 — 80%, 3 — yarmi. Kechiksa yarmi.</span></div>
      <label className="field">Muddat<input className="input" type="datetime-local" aria-label="Muddat" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      <div className="card small mute">Vazifa har bir o‘quvchining Bugun → Reja ro‘yxatida va siz bilan shaxsiy chatida chiqadi. Topshirilganlar “Xabarlar”ga tushadi.</div>
      <Err>{a.err}</Err>
      <button className="btn block" type="submit" disabled={a.busy}>Vazifani yuborish</button>
    </form>
    <Nav active="/vazifa" />
  </>;
}

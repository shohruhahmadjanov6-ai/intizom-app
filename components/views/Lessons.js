'use client';
// Onlayn dars xonasi: o'quvchi ro'yxati, ustoz rejalashtirishi va davomat
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, copyText, hm, p2, toast, untilText } from '@/lib/client/core';
import { Av, Back, Err, Ic, Loading, useAction, useConfirm, useLoad } from '@/components/ui';
import { Nav } from '@/components/session';
import { LessonCard, lessonWhen } from './parts';

export function Lessons() {
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/lessons'));
  useEffect(() => {
    if (!d) return undefined;
    const t = setInterval(() => { if (d.lessons.some((l) => l.state === 'soon' && l.starts - 15 * 60000 <= Date.now())) reload(); }, 30000);
    return () => clearInterval(t);
  }, [d, reload]);
  if (!d) return <Loading error={error} onRetry={reload} />;
  return <>
    <main className="page">
      <div className="row"><Back href="/" /><div className="grow"><h1>Onlayn darslar</h1><div className="small mute">Ustozlaringizning qo‘shimcha darslari</div></div></div>
      {d.lessons.length ? d.lessons.map((l) => <LessonCard key={l.id} l={l} />) : <div className="empty">Hozircha rejalashtirilgan dars yo‘q. Ustoz dars qo‘ysa, shu yerda va chatda xabar chiqadi.</div>}
      <div className="card small row"><Ic n="spark" s={18} /><span className="grow mute">Xona dars boshlanishidan 15 daqiqa oldin ochiladi. Qo‘shilsangiz davomatga yoziladi va +10 coin olasiz.</span></div>
    </main>
    <Nav active="/" />
  </>;
}

const localDT = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
const MV = [30, 45, 60, 90, 120];

function LessonRow({ l }) {
  return (
    <Link className={'card lesson row' + (l.state === 'live' ? ' live' : '')} href={'/dars/' + l.id}><span className={'tile ' + (l.state === 'live' ? '' : 'blue')}><Ic n="video" s={22} /></span>
      <div className="grow">{l.state === 'live' ? <div className="livetag"><span className="dot" />HOZIR</div> : null}<b>{l.title}</b>
        <div className="meta"><span className="mi"><Ic n="clock" s={13} />{lessonWhen(l)}</span><span>{l.groups.map((x) => x.name).join(', ')}</span></div></div>
      <span className={'pill' + (l.attended ? ' ok' : '')}><Ic n="users" s={13} />{`${l.attended}/${l.invited}`}</span></Link>
  );
}

function LessonForm({ groups }) {
  const router = useRouter(); const a = useAction();
  const [sel, setSel] = useState(() => (groups.length ? [groups[0].id] : []));
  const [mins, setMins] = useState(60); const [title, setTitle] = useState(''); const [link, setLink] = useState(''); const [note, setNote] = useState('');
  const [whenV, setWhen] = useState(() => { const t0 = new Date(Date.now() + 3600e3); t0.setMinutes(0, 0, 0); return localDT(t0); });
  if (!groups.length) return <div className="empty">Avval guruh oching, keyin onlayn dars qo‘yasiz.</div>;
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); a.run(async () => {
      const r = await api('POST', '/api/teacher/lessons', { group_ids: sel, title, starts: whenV ? new Date(whenV).toISOString() : '', minutes: mins, link, note });
      toast('Dars rejalashtirildi. O‘quvchilarga xabar ketdi ✓'); router.push('/dars/' + r.id); }); }}>
      <b>Yangi onlayn dars</b>
      <div className="field">Guruhlar<div className="chips" style={{ flexWrap: 'wrap' }}>{groups.map((x) => <button key={x.id} type="button" className={'chip' + (sel.includes(x.id) ? ' on' : '')} onClick={() => setSel(sel.includes(x.id) ? sel.filter((y) => y !== x.id) : [...sel, x.id])}>{x.name}</button>)}</div></div>
      <label className="field">Mavzu<input className="input" placeholder="Masalan: Qo‘shimcha dars, kasrlar" maxLength={120} aria-label="Dars mavzusi" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <div className="field">Boshlanish<div className="row"><div className="grow"><input className="input" type="datetime-local" aria-label="Boshlanish vaqti" value={whenV} onChange={(e) => setWhen(e.target.value)} /></div>
        <button type="button" className="btn ghost sm" onClick={() => setWhen(localDT(new Date()))}>Hozir boshlash</button></div></div>
      <div className="field">Davomiyligi<div className="chips">{MV.map((v) => <button key={v} type="button" className={'chip' + (mins === v ? ' on' : '')} onClick={() => setMins(v)}>{v + ' daq'}</button>)}</div></div>
      <label className="field">Xona havolasi (Zoom, Google Meet, Telegram)<input className="input" type="url" placeholder="https://… (bo‘sh qoldirsangiz, bepul xona yaratiladi)" aria-label="Dars havolasi" value={link} onChange={(e) => setLink(e.target.value)} /></label>
      <div className="row wrap" style={{ gap: 6 }}><a className="chip" href="https://meet.google.com/new" target="_blank" rel="noopener"><Ic n="plus" s={14} />Google Meet yaratish</a><a className="chip" href="https://zoom.us/start/videomeeting" target="_blank" rel="noopener"><Ic n="plus" s={14} />Zoom yaratish</a></div>
      <div className="tiny mute">Havola bo‘sh bo‘lsa, Jitsi’da bepul xona avtomatik ochiladi. Dars boshlanishida Jitsi bir marta Google bilan kirishni so‘rashi mumkin.</div>
      <input className="input" placeholder="Izoh: nima tayyorlab kelish kerak (ixtiyoriy)" maxLength={500} aria-label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
      <Err>{a.err}</Err>
      <button className="btn block" type="submit" disabled={a.busy}><Ic n="video" s={18} />Darsni rejalashtirish</button>
    </form>
  );
}

export function TeacherLessons() {
  const { data: d, error, reload } = useLoad(() => Promise.all([api('GET', '/api/teacher/lessons'), api('GET', '/api/teacher/groups')]));
  if (!d) return <Loading error={error} onRetry={reload} />;
  const [ls, g] = d;
  const up = ls.lessons.filter((l) => l.state !== 'ended').sort((x, y) => x.starts - y.starts), past = ls.lessons.filter((l) => l.state === 'ended');
  return <>
    <main className="page">
      <div><h1>Onlayn darslar</h1><div className="small mute">Qo‘shimcha dars, konsultatsiya yoki imtihon oldi takrorlash</div></div>
      {up.length ? <div className="stack">{up.map((l) => <LessonRow key={l.id} l={l} />)}</div> : <div className="empty">Rejalashtirilgan dars yo‘q</div>}
      <LessonForm groups={g.groups} />
      {past.length ? <><div className="sec"><h2>O‘tgan darslar</h2></div><div className="stack">{past.slice(0, 10).map((l) => <LessonRow key={l.id} l={l} />)}</div></> : null}
    </main>
    <Nav active="/darslar" />
  </>;
}

export function TeacherLesson({ id }) {
  const router = useRouter(); const a = useAction(); const confirm = useConfirm();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/teacher/lessons/' + id), [id]);
  useEffect(() => {
    if (!d || d.lesson.state === 'ended') return undefined;
    const t = setInterval(() => reload(), 30000); return () => clearInterval(t);
  }, [d, reload]);
  if (!d) return <Loading error={error} onRetry={reload} />;
  const l = d.lesson; const came = d.rows.filter((r) => r.joined).length;
  return <>
    <main className="page">
      <div className="row"><Back href="/darslar" /><div className="grow"><div className="small mute">{l.groups.map((x) => x.name).join(', ')}</div><h1 style={{ fontSize: 22 }}>{l.title}</h1></div></div>
      <div className="card hero stack"><div className="row"><span className="tile"><Ic n="video" s={22} /></span><div className="grow"><b>{lessonWhen(l)}</b>
        <div className="small" style={{ color: 'var(--heroMute)' }}>{l.state === 'live' ? 'Xona ochiq. O‘quvchilar qo‘shila oladi.' : l.state === 'ended' ? 'Dars tugagan' : 'Boshlanishi ' + untilText(l.starts)}</div></div></div>
        {l.note ? <div className="small">{l.note}</div> : null}
        {l.state !== 'ended' ? <a className="btn block" href={l.link} target="_blank" rel="noopener"><Ic n="play" s={18} />Xonaga kirish</a> : null}
        <div className="row"><button type="button" className="btn ghost sm grow" onClick={() => copyText(l.link)}><Ic n="copy" s={16} />Havolani nusxalash</button></div></div>
      <div className="sec"><h2>Davomat</h2><span className="small b">{`${came} / ${d.rows.length} keldi`}</span></div>
      <div className="bar" style={{ height: 8 }}><i style={{ width: (d.rows.length ? Math.round(100 * came / d.rows.length) : 0) + '%' }} /></div>
      {d.rows.length ? <div className="card list" style={{ padding: '4px 14px' }}>{d.rows.map((r) => <Link key={r.id} className="li" href={'/chat/' + r.id}><Av name={r.name} id={r.id} av={r.av} size={34} /><b className="grow">{r.name}</b>
        {r.joined ? <span className="pill ok"><Ic n="check" s={13} />{hm(new Date(r.joined))}</span> : <span className="pill">{l.state === 'soon' ? 'kutilmoqda' : 'kelmadi'}</span>}</Link>)}</div>
        : <div className="empty">Guruhda o‘quvchi yo‘q</div>}
      <div className="tiny mute">Davomat o‘quvchi ilovadagi “Qo‘shilish” tugmasini bosganda yoziladi. Kelganlarga avtomatik +10 coin.</div>
      {l.state !== 'ended' ? <button type="button" className="btn danger" disabled={a.busy} onClick={() => a.run(async () => { if (!confirm('cancel')) return; await api('POST', `/api/teacher/lessons/${l.id}/cancel`); toast('Dars bekor qilindi, o‘quvchilarga xabar ketdi'); router.push('/darslar'); }, { toastErr: true })}>Darsni bekor qilish</button> : null}
    </main>
    <Nav active="/darslar" />
  </>;
}

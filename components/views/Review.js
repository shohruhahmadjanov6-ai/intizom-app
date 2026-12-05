'use client';
// USTOZ: isbotni tekshirish va vazifa holati
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, dueText, toast, when } from '@/lib/client/core';
import { Av, Back, Err, Ic, Loading, Media, useAction, useLoad } from '@/components/ui';
import { Nav } from '@/components/session';

const FAC = { 5: 1, 4: 0.8, 3: 0.5, 2: 0 };
const QUICK = ['Barakalla! 👏', 'Juda toza ishlangan', 'Xatolar ustida ishlang', 'Rasm aniq emas, qayta oling'];

export function Review({ id }) {
  const router = useRouter();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/teacher/submissions/' + id), [id]);
  const [grade, setGrade] = useState(null); const [note, setNote] = useState(''); const a = useAction();
  if (!d) return <Loading error={error} onRetry={reload} />;
  const s = d.sub;
  const coinsFor = (g) => { let c = Math.round(s.max * FAC[g]); if (s.late) c = Math.floor(c / 2); return c; };
  const rest = d.queue.filter((x) => x !== s.id);
  const next = () => { setGrade(null); setNote(''); router.push(rest.length ? '/tekshir/' + rest[0] : '/xabarlar'); };
  return <>
    <main className="page">
      <div className="row"><Back href="/xabarlar" /><div className="grow"><div className="small mute">{s.grp}</div><h1 style={{ fontSize: 21 }}>{s.task}</h1></div>{rest.length ? <span className="pill violet">{`navbatda yana ${rest.length}`}</span> : null}</div>
      <div className="card row"><Av name={s.student} id={s.student_id} av={s.av} size={46} /><div className="grow"><b>{s.student}</b>
        <div className="tiny mute meta"><span>{d.history.graded ? `o‘rtacha baho ${d.history.avg} (${d.history.graded} ta)` : 'birinchi bahosi'}</span><span className="mi streakt"><Ic n="flame" s={12} />{d.history.streak + ' kun'}</span></div></div>
        <Link className="btn ghost sm" href={'/chat/' + s.student_id}><Ic n="chat" s={16} />Chat</Link></div>
      <div className="row small wrap" style={{ gap: 6 }}><span className="pill"><Ic n="clock" s={13} />{'yuborildi ' + when(s.created)}</span>{s.late ? <span className="pill warn">kechikdi · coin yarmi</span> : <span className="pill ok">o‘z vaqtida</span>}
        <span className="pill gold"><Ic n="coin" s={13} />{'ko‘pi bilan +' + s.max}</span>{d.files.length > 1 ? <span className="pill"><Ic n="clip" s={13} />{d.files.length + ' ta fayl'}</span> : null}</div>
      {d.files.length ? <div className={'gallery' + (d.files.length > 1 ? ' multi' : '')}>{d.files.map((f) => <div key={f.id} className="gitem"><Media fileId={f.id} mime={f.mime} /></div>)}</div> : null}
      {s.body ? <div className="card" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{s.body}</div> : null}
      {s.status === 'graded' ? <div className="card hero stack" style={{ gap: 4 }}><b>{`Baho ${s.grade} · +${s.coins} coin berilgan`}</b>{s.note ? <div className="small">{s.note}</div> : null}<div className="tiny" style={{ color: 'var(--heroMute)' }}>Kerak bo‘lsa, bahoni o‘zgartirishingiz mumkin.</div></div> : null}
      {s.status === 'redo' ? <div className="card small">Qayta ishlashga qaytarilgan. O‘quvchi yangi isbot yuborishini kuting.</div> : null}
      {s.status === 'replaced' ? <div className="card small">Bu eski isbot. O‘quvchi yangisini yuborgan.</div> : null}
      {['pending', 'graded'].includes(s.status) ? <div className="card stack"><b>Baholash</b>
        <div className="gbigs">{[5, 4, 3, 2].map((g) => <button key={g} type="button" className={'gbig' + (g < 3 ? ' low' : '') + ((grade ?? s.grade) === g ? ' on' : '')} aria-label={`Baho ${g}`} onClick={() => setGrade(g)}><b>{String(g)}</b><span>{'+' + coinsFor(g)}</span></button>)}</div>
        <div className="chips">{QUICK.map((q) => <button key={q} type="button" className="chip" onClick={() => setNote(q)}>{q}</button>)}</div>
        <textarea className="input" placeholder="Izoh: baholashda ixtiyoriy, qayta ishlashga qaytarishda majburiy" maxLength={1000} aria-label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
        <Err>{a.err}</Err>
        <button className="btn block" type="button" disabled={grade == null || a.busy} onClick={() => a.run(async () => {
          const r = await api('POST', `/api/teacher/submissions/${s.id}/grade`, { grade, note }); toast(`Baho ${r.grade} · +${r.coins} coin berildi` + (rest.length ? ' · keyingisi' : ''), true); next(); })}>
          {grade == null ? 'Bahoni tanlang' : `Baho ${grade} qo‘yish · +${coinsFor(grade)} coin`}</button>
        {s.status === 'pending' ? <button className="btn ghost block" type="button" disabled={a.busy} onClick={() => a.run(async () => {
          if (!note.trim()) throw new Error('Nimani tuzatish kerakligini izohda yozing');
          await api('POST', `/api/teacher/submissions/${s.id}/redo`, { note }); toast('O‘quvchiga qayta ishlash uchun qaytarildi'); next(); })}><Ic n="undo" s={18} />Qayta ishlashga qaytarish</button> : null}
      </div> : null}
    </main>
    <Nav active="/xabarlar" />
  </>;
}

const ST = { pending: ['gold', 'Tekshirilmagan'], graded: ['ok', 'Baholandi'], redo: ['warn', 'Qayta ishlashda'] };

export function TaskStatus({ id }) {
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/teacher/tasks/' + id), [id]);
  const a = useAction();
  if (!d) return <Loading error={error} onRetry={reload} />;
  const t = d.task, c = d.counts;
  const done = c.pending + c.graded; const pct = c.total ? Math.round(100 * done / c.total) : 0;
  return <>
    <main className="page">
      <div className="row"><Back href={'/guruh/' + t.group_id} /><div className="grow"><div className="small mute">{t.grp + ' · ' + dueText(t.due)}</div><h1 style={{ fontSize: 21 }}>{t.title}</h1></div></div>
      <div className="card stack"><div className="row" style={{ justifyContent: 'space-between' }}><b>{`${done} / ${c.total} topshirdi`}</b><span className="small mute">{pct + '%'}</span></div>
        <div className="bar" style={{ height: 8 }}><i style={{ width: pct + '%' }} /></div>
        <div className="tiles four">{[['Yangi', c.pending, 'gold'], ['Baholandi', c.graded, 'ok'], ['Qayta', c.redo, 'warn'], ['Topshirmagan', c.missing, '']].map(([n, v, k]) => <div key={n} className={'stile2 ' + k}><b>{String(v)}</b><span className="tiny">{n}</span></div>)}</div></div>
      <button className="btn block" type="button" disabled={!(c.missing + c.redo) || a.busy} onClick={() => a.run(async () => {
        const r = await api('POST', `/api/teacher/tasks/${t.id}/remind`); toast(r.sent ? `${r.sent} o‘quvchiga shaxsiy chatda eslatma yuborildi ✓` : 'Hamma topshirgan'); }, { toastErr: true })}><Ic n="bell" s={18} />{`Topshirmaganlarga eslatma (${c.missing + c.redo})`}</button>
      <div className="card list" style={{ padding: '4px 14px' }}>{d.rows.length ? d.rows.map((r) => {
        const st = ST[r.status];
        const inner = <><Av name={r.name} id={r.id} av={r.av} size={34} /><div className="grow"><b>{r.name}</b><div className="tiny mute">{r.created ? 'yuborildi ' + when(r.created) + (r.late ? ' · kechikdi' : '') : 'hali topshirmagan'}</div></div>
          {st ? <span className={'pill ' + st[0]}>{r.status === 'graded' ? 'Baho ' + r.grade : st[1]}</span> : <span className="pill">—</span>}{r.sub_id ? <Ic n="next" s={16} /> : null}</>;
        return r.sub_id ? <Link key={r.id} className="li" href={'/tekshir/' + r.sub_id}>{inner}</Link> : <div key={r.id} className="li">{inner}</div>;
      }) : <div className="empty">Guruhda o‘quvchi yo‘q</div>}</div>
    </main>
    <Nav active="/guruhlar" />
  </>;
}

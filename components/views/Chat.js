'use client';
// Shaxsiy chat (o'quvchi ↔ ustoz) va chatlar ro'yxati
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, dueText, PROOF, toast, upload, when } from '@/lib/client/core';
import { Av, Back, Ic, Loading, Media, useLoad } from '@/components/ui';
import { Nav, useSession } from '@/components/session';

export function GradeButtons({ subId, after }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="grades" style={{ marginTop: 8 }}>{[5, 4, 3, 2].map((g) => (
      <button key={g} type="button" className={'grade' + (g < 3 ? ' low' : '')} aria-label={'Baho ' + g} disabled={busy} onClick={async () => {
        setBusy(true);
        try { const r = await api('POST', `/api/teacher/submissions/${subId}/grade`, { grade: g }); toast(`Baho ${g} · +${r.coins} coin berildi`, true); await after(); }
        catch (e) { toast(e.message); } finally { setBusy(false); }
      }}>{String(g)}</button>))}
    </div>
  );
}

export function Chats() {
  const { me } = useSession(); const teacher = me.user.role === 'teacher';
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/chats'));
  if (!d) return <Loading error={error} onRetry={reload} />;
  return <>
    <main className="page">
      <h1>{teacher ? 'O‘quvchilar bilan chat' : 'Ustozlarim'}</h1>
      {!d.chats.length ? <>
        <div className="empty">{teacher ? 'Guruhingizga o‘quvchi qo‘shilgach, ular shu yerda chiqadi.' : 'Hali ustozga ulanmagansiz.'}</div>
        {teacher ? <Link className="btn" href="/guruhlar">O‘quvchi qo‘shish</Link> : <Link className="btn" href="/ulanish">Ustozga ulanish</Link>}
      </> : <div className="card list" style={{ padding: '4px 14px' }}>{d.chats.map((c) => (
        <Link key={c.id} className="li" href={'/chat/' + c.id}><Av name={c.name} id={c.id} av={c.av} />
          <div className="grow"><b>{c.name}</b><div className="small mute" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.last || c.grp || ''}</div></div>
          <div className="stack" style={{ alignItems: 'flex-end', gap: 4 }}><span className="tiny mute">{when(c.at)}</span>{c.unread ? <span className="badge">{c.unread}</span> : null}</div>
        </Link>))}</div>}
      {!teacher && d.chats.length ? <Link href="/ulanish" className="small b center">+ Boshqa ustozga ulanish</Link> : null}
    </main>
    <Nav active={teacher ? '/xabarlar' : '/chat'} />
  </>;
}

export function Chat({ otherId }) {
  const { me, refresh } = useSession(); const teacher = me.user.role === 'teacher';
  const [d, setD] = useState(null); const [error, setError] = useState(null);
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  const last = useRef(-1); const fileIn = useRef(null); const inputRef = useRef(null);
  const load = useCallback(async (scroll) => {
    const x = await api('GET', '/api/chat/' + otherId);
    const newest = x.messages.length ? x.messages[x.messages.length - 1].id : 0;
    if (newest === last.current && !scroll) return; last.current = newest;
    const atBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 80;
    setD(x);
    if (scroll || atBottom) requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight));
    refresh().catch(() => {});
  }, [otherId, refresh]);
  useEffect(() => {
    load(true).catch((e) => setError(e.message));
    const t = setInterval(() => load(false).catch(() => {}), 8000);
    return () => clearInterval(t);
  }, [load]);
  const sendMsg = async (file) => {
    setBusy(true);
    try {
      const fileId = file ? (await upload(file)).id : null;
      await api('POST', '/api/chat/' + otherId, { body: file ? '' : text, file_id: fileId });
      if (!file) setText(''); await load(true);
    } catch (e) { toast(e.message); } finally { setBusy(false); }
  };
  if (!d) return <Loading error={error} onRetry={() => load(true).catch((e) => setError(e.message))} />;
  const quick = teacher ? ['Barakalla! 👏', 'Qayta ishlab yuboring', 'Ertaga darsda ko‘ramiz'] : ['Savolim bor', 'Bajardim ✅', 'Muddatni cho‘zsa bo‘ladimi?'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <div className="chathead"><Back href={teacher ? '/xabarlar' : '/chat'} /><Av name={d.other.name} id={d.other.id} av={d.other.av} />
        <div className="grow"><b>{d.other.name}</b><div className="tiny mute">{teacher ? 'o‘quvchi' : 'ustoz · shaxsiy chat'}</div></div></div>
      <div style={{ padding: '0 12px' }}>{(d.openTasks || []).map((t) => (
        <div key={t.id} className="card violet row" style={{ marginTop: 10 }}>
          <div className="grow"><div className="tiny b" style={{ color: 'var(--violet)' }}>{'VAZIFA · +' + t.coins + ' coin'}</div><b>{t.title}</b><div className="tiny mute">{dueText(t.due)}</div></div>
          <Link className="btn sm" href={'/topshir/' + t.id}>Shu yerda topshirish</Link>
        </div>))}</div>
      <div className="chat">
        {!d.messages.length ? <div className="empty">Hali xabar yo‘q. Savolingiz bo‘lsa, shu yerga yozing.</div> : null}
        {d.messages.map((m) => {
          const mine = m.sender_id === d.me;
          return (
            <div key={m.id} className={'msg' + (mine ? ' me' : '') + (m.submission_id ? ' proof' : '')}>
              {m.submission_id ? <div className="proofhead"><Ic n={PROOF[m.kind] ? PROOF[m.kind][0] : 'clip'} s={14} />{` Isbot: ${m.task || ''}`}</div> : null}
              {m.body ? <div>{m.body}</div> : null}
              {m.files && m.files.length ? m.files.map((f) => <Media key={f.id} fileId={f.id} mime={f.mime} />) : <Media fileId={m.file_id} mime={m.mime} />}
              {m.submission_id ? <div className="tiny b" style={{ marginTop: 4, color: m.status === 'graded' ? 'var(--acc)' : 'var(--gold)' }}>
                {m.status === 'graded' ? `Baho ${m.grade} · +${m.coins} coin` : m.status === 'replaced' ? 'Yangisi yuborilgan' : m.status === 'redo' ? '↩ Qayta ishlash so‘raldi' : (m.seen_at ? 'Ustoz ko‘rdi 👁' : 'Ustoz navbatida ⏳') + (m.late ? ' · kechikkan' : '')}</div> : null}
              {teacher && m.submission_id && m.status === 'pending' ? <><GradeButtons subId={m.submission_id} after={() => load(true)} />
                <Link className="small b" href={'/tekshir/' + m.submission_id} style={{ display: 'inline-block', marginTop: 6 }}>Batafsil tekshirish ›</Link></> : null}
              <div className="at">{when(m.created)}</div>
            </div>
          );
        })}
      </div>
      <div className="chips" style={{ padding: '0 12px 6px' }}>{quick.map((q) => <button key={q} type="button" className="chip" onClick={() => { setText(q); inputRef.current && inputRef.current.focus(); }}>{q}</button>)}</div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); if (text.trim()) sendMsg(null); }}>
        <button type="button" className="iconbtn" aria-label="Fayl yoki rasm" onClick={() => fileIn.current.click()}>+</button>
        <input ref={fileIn} type="file" hidden accept="image/*,audio/*,video/*,.pdf,.doc,.docx,.ppt,.pptx" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) sendMsg(f); }} />
        <textarea ref={inputRef} className="input grow" rows={1} placeholder={teacher ? 'O‘quvchiga yozing…' : 'Ustozga yozing…'} maxLength={2000} aria-label="Xabar" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="iconbtn acc" type="submit" aria-label="Yuborish" disabled={busy}>➤</button>
      </form>
    </div>
  );
}

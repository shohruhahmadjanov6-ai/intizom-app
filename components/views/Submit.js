'use client';
// Vazifani isbot bilan topshirish
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, dueText, PROOF, toast, upload, when } from '@/lib/client/core';
import { Back, Err, Ic, Loading, useLoad } from '@/components/ui';

const MAXF = 5;
const KINDS = ['photo', 'voice', 'file', 'text', 'link'];

/** Ovoz yozish: MediaRecorder bo'lmasa, fayl tanlashga o'tadi */
function Recorder({ onDone }) {
  const [state, setState] = useState({ rec: false, sec: 0, denied: false, again: false });
  const ref = useRef({ rec: null, tick: null });
  useEffect(() => () => { clearInterval(ref.current.tick); if (ref.current.rec) ref.current.rec.stop(); }, []);
  const supported = typeof window !== 'undefined' && window.MediaRecorder && navigator.mediaDevices;
  const fallback = <input type="file" accept="audio/*" capture className="input" style={{ padding: 10 }} onChange={(e) => e.target.files[0] && onDone(e.target.files[0])} />;
  if (!supported) return <div className="stack"><div className="small mute">Ovoz faylini tanlang:</div>{fallback}</div>;
  if (state.denied) return <div className="stack"><div className="small mute">Mikrofonga ruxsat berilmadi. Ovoz faylini tanlang:</div>{fallback}</div>;
  const click = async () => {
    const r = ref.current;
    if (r.rec) { r.rec.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream); const chunks = []; r.rec = rec;
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); clearInterval(r.tick); const type = (rec.mimeType || 'audio/webm').split(';')[0]; r.rec = null;
        setState((s) => ({ ...s, rec: false, again: true }));
        onDone(new File(chunks, 'ovoz.' + (type.includes('mp4') ? 'm4a' : 'webm'), { type })); };
      rec.start(); const t0 = Date.now(); setState((s) => ({ ...s, rec: true, sec: 0 }));
      r.tick = setInterval(() => { const sec = Math.floor((Date.now() - t0) / 1000); setState((s) => ({ ...s, sec })); if (sec >= 600 && r.rec) r.rec.stop(); }, 500);
    } catch { setState((s) => ({ ...s, denied: true })); }
  };
  return (
    <div className="stack">
      {state.rec ? <div className="rec"><span className="dot" />Yozilmoqda <b>{`${Math.floor(state.sec / 60)}:${String(state.sec % 60).padStart(2, '0')}`}</b></div> : null}
      <button type="button" className="btn block" onClick={click}>{state.rec ? 'To‘xtatish' : <><Ic n="mic" s={18} />{state.again ? 'Qayta yozish' : 'Yozishni boshlash'}</>}</button>
      <div className="tiny mute center">10 daqiqagacha</div>
    </div>
  );
}

function Thumb({ f, i, onRemove }) {
  const url = useMemo(() => URL.createObjectURL(f), [f]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const audio = /^audio\//.test(f.type);
  return (
    <div className={'thumb' + (audio ? ' wide' : '')}>
      {/^image\//.test(f.type) ? <img src={url} alt={`Tanlangan rasm ${i + 1}`} /> : audio ? <audio src={url} controls /> : /^video\//.test(f.type) ? <video src={url} muted playsInline />
        : <div className="tf"><Ic n="clip" s={22} /><span className="tiny">{f.name}</span></div>}
      <span className="tsz">{`${(f.size / 1048576).toFixed(1)} MB`}</span>
      <button type="button" className="tx" aria-label="Olib tashlash" onClick={onRemove}><Ic n="x" s={14} /></button>
    </div>
  );
}

export default function Submit({ taskId }) {
  const router = useRouter();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/today'));
  const [kind, setKind] = useState(null); const [files, setFiles] = useState([]); const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false); const [label, setLabel] = useState(null); const [err, setErr] = useState('');
  const t = d && d.tasks.find((x) => String(x.id) === String(taskId));
  useEffect(() => { if (d && !t) { toast('Vazifa topilmadi'); router.replace('/'); } }, [d, t, router]);
  if (!d) return <Loading error={error} onRetry={reload} />;
  if (!t) return null;
  const k = kind || (t.proof === 'any' ? 'photo' : t.proof);
  const left = MAXF - files.length;
  const addFiles = (list) => { const next = [...files]; for (const f of list) { if (next.length >= MAXF) { toast(`Ko‘pi bilan ${MAXF} ta fayl`); break; } next.push(f); } setFiles(next); };
  const pick = (e) => { addFiles([...e.target.files]); e.target.value = ''; };
  const has = ['photo', 'voice', 'file'].includes(k) ? files.length > 0 : note.trim().length > 0;
  const steps = [['Isbot turi', true], ['Isbot qo‘shish', has], ['Yuborish', false]];
  const send = async () => {
    setBusy(true); setErr('');
    try {
      const ids = [];
      if (['photo', 'voice', 'file'].includes(k)) {
        if (!files.length) throw new Error('Avval isbotni qo‘shing');
        for (let i = 0; i < files.length; i++) { setLabel(`Yuklanmoqda ${i + 1}/${files.length}…`); ids.push((await upload(files[i])).id); }
      }
      const r = await api('POST', `/api/tasks/${t.id}/submit`, { kind: k, body: note, file_ids: ids });
      toast(r.late ? 'Yuborildi. Kechikkani uchun coin yarmi beriladi.' : 'Yuborildi! Ustoz ko‘rgach, shu yerda belgi chiqadi ✓'); router.push('/chat/' + t.teacher_id);
    } catch (e) { setErr(e.message); } finally { setBusy(false); setLabel(null); }
  };
  let timeline = null;
  if (t.status === 'pending' || t.status === 'redo') {
    const tl = [['Yuborildi', true, when(t.sub_at)], ['Ustoz ko‘rdi', !!t.seen_at, t.seen_at ? when(t.seen_at) : 'kutilmoqda'],
      t.status === 'redo' ? ['Qayta ishlash so‘raldi', true, ''] : ['Baholanadi', false, 'coin avtomatik qo‘shiladi']];
    timeline = (
      <div className="card stack"><b>{t.status === 'redo' ? 'Ustoz qayta ishlashni so‘radi' : 'Isbotingiz ustozda'}</b>
        <ol className={'timeline' + (t.status === 'redo' ? ' redo' : '')}>{tl.map(([n, ok, sub], i) => (
          <li key={n} className={ok ? 'done' : undefined}><span className="td">{ok ? <Ic n={i === 2 && t.status === 'redo' ? 'undo' : 'check'} s={12} /> : null}</span><div><b>{n}</b>{sub ? <div className="tiny mute">{sub}</div> : null}</div></li>))}</ol>
        {t.status === 'redo' && t.note ? <div className="note big"><Ic n="chat" s={15} /><span><b>{t.teacher + ': '}</b>{t.note}</span></div> : null}
        <div className="tiny mute">{t.status === 'redo' ? 'Tuzatib, pastdan yangi isbot yuboring.' : 'Xato yuborgan bo‘lsangiz, yangi isbot yuboring: avvalgisining o‘rnini bosadi.'}</div>
      </div>
    );
  }
  return (
    <main className="page">
      <div className="row"><Back href="/" /><div className="grow"><div className="small mute">{t.teacher + ' · ' + t.grp}</div><h1 style={{ fontSize: 22 }}>{t.title}</h1></div></div>
      <div className="card stack">
        {t.details ? <div style={{ whiteSpace: 'pre-wrap' }}>{t.details}</div> : null}
        <div className="row small wrap" style={{ gap: 6 }}><span className="pill gold"><Ic n="coin" s={13} />{`+${t.coins} coin`}</span><span className="pill"><Ic n="clock" s={13} />{dueText(t.due)}</span><span className="pill"><Ic n={PROOF[t.proof][0]} s={13} />{'isbot: ' + PROOF[t.proof][1]}</span></div>
      </div>
      {timeline}
      <div><ol className="steps3">{steps.map(([n, ok], i) => <li key={n} className={ok ? 'done' : (i === 1 && !has) || (i === 2 && has) ? 'cur' : undefined}><span>{ok ? <Ic n="check" s={13} /> : String(i + 1)}</span>{n}</li>)}</ol></div>
      <div className="kinds">{KINDS.map((x) => <button key={x} type="button" className={'kind' + (x === k ? ' on' : '')} onClick={() => { setKind(x); setFiles([]); }}><Ic n={PROOF[x][0]} s={24} />{PROOF[x][1]}</button>)}</div>
      <div className="stack">
        {k === 'photo' && left > 0 ? <div className="row">
          <label className="btn ghost grow"><Ic n="camera" s={18} />Kamera<input type="file" accept="image/*" capture="environment" hidden onChange={pick} /></label>
          <label className="btn ghost grow"><Ic n="plus" s={18} />{`Galereya (${left})`}<input type="file" accept="image/*" multiple hidden onChange={pick} /></label></div> : null}
        {k === 'voice' && !files.length ? <Recorder onDone={(f) => addFiles([f])} /> : null}
        {k === 'file' && left > 0 ? <label className="btn ghost block"><Ic n="clip" s={18} />{`Fayl qo‘shish: PDF, Word, video (${left})`}<input type="file" multiple hidden accept=".pdf,.doc,.docx,.ppt,.pptx,video/*,image/*,audio/*" onChange={pick} /></label> : null}
        {['photo', 'file'].includes(k) ? <div className="tiny mute">Bir nechta sahifa bo‘lsa, hammasini qo‘shing (5 tagacha). Katta rasmlar avtomatik siqiladi.</div> : null}
      </div>
      <div className="thumbs">{files.map((f, i) => <Thumb key={i + f.name + f.size} f={f} i={i} onRemove={() => setFiles(files.filter((_, j) => j !== i))} />)}</div>
      <textarea className="input" placeholder={k === 'link' ? 'https://…' : k === 'text' ? 'Javobingizni yozing' : 'Izoh (ixtiyoriy)'} maxLength={2000} aria-label="Izoh" value={note} onChange={(e) => setNote(e.target.value)} />
      <Err>{err}</Err>
      <button className="btn block" type="button" disabled={busy} onClick={send}>{label || <><Ic n="send" s={18} />Ustozga yuborish</>}</button>
      <div className="tiny mute center">Isbot ustozning shaxsiy chatiga boradi. Baho 5 — to‘liq coin, 4 — 80%, 3 — yarmi.</div>
    </main>
  );
}

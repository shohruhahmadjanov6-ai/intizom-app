'use client';
// Maqsad: kirish so'rovnomasi (yo'nalish → daraja → muddat → nega → birinchi odat) va maqsad sahifasi (bosqichlar)
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, MON, toast } from '@/lib/client/core';
import { CATS, MINUTES, MONTHS, goalTitle, habitsOf } from '@/lib/goals';
import { Back, Err, Ic, Loading, useAction, useLoad } from '@/components/ui';
import { Nav, useSession } from '@/components/session';

const CAT_IC = { til: 'book', oqish: 'cap', sport: 'flame', shaxsiy: 'leaf', kasb: 'rocket' };
const STEPS = 5;
export const fmtDate = (ts) => { const d = new Date(ts); return `${d.getDate()}-${MON[d.getMonth()]} ${d.getFullYear()}`; };
const monthsLabel = (m) => (MONTHS.find(([x]) => x === m) || [0, m + ' oy'])[1];

function Chips({ opts, value, onPick, multi }) {
  return <div className="row wrap" style={{ gap: 8 }}>{opts.map((o) => {
    const [v, label] = Array.isArray(o) ? o : [o, o]; const on = multi ? value.includes(v) : value === v;
    return <button key={String(v)} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={String(on)} onClick={() => onPick(v)}>{label}</button>;
  })}</div>;
}
const Q = ({ children }) => <div className="b small" style={{ color: 'var(--ink2)' }}>{children}</div>;

export function GoalWizard() {
  const router = useRouter(); const { refresh } = useSession();
  const [step, setStep] = useState(0);
  const [catKey, setCatKey] = useState(CATS[0].key);
  const cat = CATS.find((c) => c.key === catKey);
  const [goalKey, setGoalKey] = useState(cat.goals[0].key);
  const goal = cat.goals.find((g) => g.key === goalKey) || cat.goals[0];
  const [fan, setFan] = useState(null); const [now, setNow] = useState(null);
  const [to, setTo] = useState(goal.to[Math.min(2, goal.to.length - 1)]);
  const [months, setMonths] = useState(6); const [whys, setWhys] = useState([]); const [whyText, setWhyText] = useState('');
  const [minutes, setMinutes] = useState(20); const [habit, setHabit] = useState(0);
  const [created, setCreated] = useState(null);
  const save = useAction(); const first = useAction();
  const habits = habitsOf(cat, goal);
  const fanV = goal.fan ? fan || goal.fan[0] : null;
  const title = goalTitle(goal, to, fanV);
  const why = [...whys, whyText.trim()].filter(Boolean).join(', ').slice(0, 300);

  const pickCat = (k) => { const c = CATS.find((x) => x.key === k); setCatKey(k); pickGoal(c.goals[0]); setWhys([]); };
  const pickGoal = (g) => { setGoalKey(g.key); setFan(null); setNow(null); setTo(g.to[Math.min(2, g.to.length - 1)]); setHabit(0); };
  const next = () => setStep((s) => Math.min(STEPS - 1, s + 1));
  const prev = () => setStep((s) => Math.max(0, s - 1));
  const submit = () => save.run(async () => {
    const r = await api('POST', '/api/goal', { cat: cat.key, goal: goal.key, fan: fanV, now, to, months, why, minutes, habit });
    setCreated(r);
  });
  const doFirst = (mini) => first.run(async () => {
    const r = await api('POST', `/api/items/${created.item_id}/toggle`, mini ? { mini: true } : {});
    if (r.done && r.coins) toast(`+${r.coins} coin · 1-qadam qo‘yildi!`, true);
    await refresh(); router.push('/');
  }, { toastErr: true });

  const nav2 = (label, onClick, disabled) => (
    <div className="row" style={{ marginTop: 'auto', paddingTop: 8 }}>
      <button className="btn ghost" type="button" onClick={prev}>Orqaga</button>
      <button className="btn grow" type="button" onClick={onClick} disabled={disabled}>{label}</button>
    </div>);

  if (created) return (
    <main className="page">
      <div className="card hero stack pop">
        <div className="tiny b caps" style={{ color: 'var(--heroMute)' }}>Maqsad saqlandi</div>
        <h1 style={{ fontSize: 26 }}>{created.title}</h1>
        <div className="small" style={{ color: 'var(--heroMute)' }}>{`${monthsLabel(months)} ichida · Nega: ${why || '—'}`}</div>
      </div>
      <div className="card stack center">
        <b style={{ fontSize: 19 }}>Birinchi qadamni hozir qo‘ying</b>
        <div className="small mute">{`“${habits[habit][0]}” — bugun bajardingizmi? Vaqt kam bo‘lsa, kichik versiyasi ham hisoblanadi: ${habits[habit][1]}.`}</div>
        <button className="btn block" type="button" disabled={first.busy} onClick={() => doFirst(false)}><Ic n="check" s={18} />Bajardim</button>
        <button className="btn ghost block" type="button" disabled={first.busy} onClick={() => doFirst(true)}>{`Kichik versiyasini qildim (${habits[habit][1]})`}</button>
        <Link className="small b" href="/">Keyinroq</Link>
      </div>
    </main>);

  return (
    <main className="page" style={{ minHeight: '100dvh' }}>
      <div className="row"><span className="brand grow">INTIZOM</span><span className="tiny mute b">{`${step + 1} / ${STEPS}`}</span></div>
      <ol className="steps3" aria-hidden="true">{Array.from({ length: STEPS }, (_, i) => <li key={i} className={i < step ? 'done' : i === step ? 'cur' : undefined} />)}</ol>

      {step === 0 ? <>
        <h1>Nimaga erishmoqchisiz?</h1>
        <div className="mute">Yo‘nalishni, keyin aniq maqsadni tanlang. Qolganini Intizom kichik qadamlarga bo‘lib beradi.</div>
        <div className="chips">{CATS.map((c) => (
          <button key={c.key} type="button" className={'chip' + (c.key === catKey ? ' on' : '')} aria-pressed={String(c.key === catKey)} onClick={() => pickCat(c.key)}>
            <Ic n={CAT_IC[c.key]} s={16} />{c.t}</button>))}</div>
        <div className="stack">{cat.goals.map((g) => (
          <button key={g.key} type="button" className={'role' + (g.key === goal.key ? ' on' : '')} aria-pressed={String(g.key === goal.key)} onClick={() => pickGoal(g)}>
            <span className="grow"><b style={{ display: 'block', fontSize: 16 }}>{g.t}</b><span className="small mute">{g.d}</span></span>
          </button>))}</div>
        <div className="row" style={{ marginTop: 'auto', paddingTop: 8 }}>
          <Link className="btn ghost" href="/">Keyinroq</Link>
          <button className="btn grow" type="button" onClick={next}>Davom etish</button>
        </div>
      </> : null}

      {step === 1 ? <>
        <h1>Maqsadni aniqlaymiz</h1>
        <span className="pill ok" style={{ alignSelf: 'flex-start' }}>{goal.t}</span>
        {goal.fan ? <div className="stack"><Q>{goal.fq}</Q><Chips opts={goal.fan} value={fanV} onPick={setFan} /></div> : null}
        <div className="stack"><Q>{goal.nq + ' (ixtiyoriy)'}</Q><Chips opts={goal.now} value={now} onPick={(v) => setNow(now === v ? null : v)} /></div>
        <div className="stack"><Q>{goal.tq}</Q><Chips opts={goal.to} value={to} onPick={setTo} />{goal.note ? <div className="small" style={{ color: 'var(--heroMute)' }}>{goal.note}</div> : null}</div>
        <div className="stack"><Q>Qachongacha erishmoqchisiz?</Q><Chips opts={MONTHS} value={months} onPick={setMonths} /></div>
        <div className="card hero stack" style={{ gap: 4 }}>
          <div className="tiny b caps" style={{ color: 'var(--heroMute)' }}>Maqsadingiz</div>
          <b style={{ fontSize: 19 }}>{title}</b>
          <span className="small" style={{ color: 'var(--heroMute)' }}>{(now ? `Hozir: ${now} · ` : '') + monthsLabel(months) + ' ichida'}</span>
        </div>
        {nav2('Davom etish', next)}
      </> : null}

      {step === 2 ? <>
        <h1>Bu sizga nega kerak?</h1>
        <div className="mute">Qiyin kunda aynan shu sabab sizni qaytaradi. U har kuni Bugun ekranida ko‘rinadi.</div>
        <span className="pill ok" style={{ alignSelf: 'flex-start' }}>{title}</span>
        <Q>Bir yoki bir nechtasini tanlang</Q>
        <Chips multi opts={cat.why} value={whys} onPick={(v) => setWhys(whys.includes(v) ? whys.filter((x) => x !== v) : [...whys, v])} />
        <label className="field">O‘z so‘zlaringiz bilan
          <textarea className="input" maxLength={200} placeholder={cat.ph} value={whyText} onChange={(e) => setWhyText(e.target.value)} /></label>
        {nav2('Davom etish', next)}
      </> : null}

      {step === 3 ? <>
        <h1>Har kungi qadam</h1>
        <div className="stack"><Q>Kuniga qancha vaqt ajrata olasiz?</Q><Chips opts={MINUTES} value={minutes} onPick={setMinutes} /></div>
        <Q>Birinchi odat</Q>
        <div className="stack">{habits.map(([full, mini], i) => (
          <button key={full} type="button" className={'role' + (i === habit ? ' on' : '')} aria-pressed={String(i === habit)} onClick={() => setHabit(i)}>
            <span className="grow"><b style={{ display: 'block', fontSize: 15 }}>{full}</b><span className="small mute">{'Yomon kunda: ' + mini}</span></span>
          </button>))}</div>
        {nav2('Rejani ko‘rish', next)}
      </> : null}

      {step === 4 ? <>
        <h1>Rejangiz tayyor</h1>
        <div className="card hero stack">
          <div className="row tiny b caps" style={{ color: 'var(--heroMute)', justifyContent: 'space-between' }}><span>Maqsad</span><span>{monthsLabel(months) + ' ichida'}</span></div>
          <b style={{ fontSize: 22, lineHeight: 1.2 }}>{title}</b>
          <span className="small" style={{ color: 'var(--heroMute)' }}>{'Nega: '}<b style={{ color: 'var(--ink)' }}>{why || '—'}</b></span>
          <div className="stack" style={{ gap: 6, borderTop: '1px solid var(--okEdge)', paddingTop: 10 }}>
            <span className="tiny b caps" style={{ color: 'var(--heroMute)' }}>Intizom rejani bo‘lib berdi</span>
            <div className="small">{`1. Har kuni ${MINUTES.find(([m]) => m === minutes)[1]}: ${habits[habit][0].toLowerCase()}`}</div>
            <div className="small">2. Oraliq sinov va natijani o‘lchash</div>
            <div className="small">{'3. Natija: ' + title}</div>
          </div>
        </div>
        <Err>{save.err}</Err>
        {nav2(save.busy ? 'Saqlanmoqda…' : 'Boshlash', submit, save.busy)}
      </> : null}
    </main>
  );
}

export function GoalPage() {
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/goal'));
  const [title, setTitle] = useState(''); const add = useAction(); const row = useAction();
  if (!d) return <Loading error={error} onRetry={reload} />;
  const g = d.goal;
  if (!g) return <>
    <main className="page">
      <div className="row"><Back href="/" /><h1 className="grow">Maqsad</h1></div>
      <div className="card hero stack"><b style={{ fontSize: 19 }}>Hali maqsad yo‘q</b>
        <div className="small" style={{ color: 'var(--heroMute)' }}>Bitta katta maqsad tanlang: til sertifikati, universitet, sport yoki kasb. 1 daqiqa vaqt oladi.</div>
        <Link className="btn" href="/maqsad/yangi">Maqsadni belgilash</Link></div>
    </main><Nav active="/" /></>;
  const toggle = (m) => row.run(async () => { await api('POST', `/api/goal/milestones/${m.id}/toggle`); await reload(); }, { toastErr: true });
  const del = (m) => row.run(async () => { await api('DELETE', `/api/goal/milestones/${m.id}`); await reload(); }, { toastErr: true });
  const setLevel = (lv) => row.run(async () => { await api('POST', '/api/goal/level', { level: lv }); toast('Daraja yangilandi ✓'); await reload(); }, { toastErr: true });
  const WDS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
  const dayLbl = (i) => WDS[(new Date(Date.now() - (6 - i) * 864e5).getDay() + 6) % 7];
  return <>
    <main className="page">
      <div className="row"><Back href="/" /><div className="grow"><div className="small mute">Katta maqsad · kichik qadamlar</div><h1>Maqsad</h1></div></div>
      <div className="card hero stack">
        <div className="row tiny b caps" style={{ color: 'var(--heroMute)', justifyContent: 'space-between' }}><span>{'Muddat: ' + fmtDate(g.deadline)}</span><span>{g.daysLeft + ' kun qoldi'}</span></div>
        <h2 style={{ fontSize: 26 }}>{g.title}</h2>
        {g.why ? <div className="small" style={{ color: 'var(--heroMute)' }}>{'Nega: '}<b style={{ color: 'var(--ink)' }}>{g.why}</b></div> : null}
        <div className="stack" style={{ gap: 6 }}>
          <div className="row small" style={{ justifyContent: 'space-between' }}><span>{`Bosqichlar: ${g.msDone} / ${g.msTotal}`}</span><span className="mute">{`muddatning ${g.timePct}% o‘tdi`}</span></div>
          <div className="bar lv"><i style={{ width: (g.msTotal ? Math.round(100 * g.msDone / g.msTotal) : 0) + '%' }} /></div>
        </div>
      </div>

      {d.levels.length ? <div className="card stack">
        <b>{'Hozirgi darajangiz: ' + (g.now_level || 'belgilanmagan')}</b>
        <div className="small mute">Sinov yoki mock testdan keyin yangilang. Haqiqiy natija belgilardan muhimroq.</div>
        <Chips opts={d.levels} value={g.now_level} onPick={setLevel} />
      </div> : null}

      <div className="sec"><h2>Bosqichlar</h2></div>
      {g.milestones.map((m) => (
        <div key={m.id} className={'item' + (m.done_at ? ' done' : '')}>
          <span className="stripe" style={{ background: 'var(--acc)' }} />
          <button className="check" aria-label={m.done_at ? 'Bekor qilish' : 'Bajarildi'} aria-pressed={String(!!m.done_at)} disabled={row.busy} onClick={() => toggle(m)}><Ic n="check" s={16} /></button>
          <div className="grow"><div className="title">{m.title}</div>{m.due ? <div className="meta"><span className="mi"><Ic n="clock" s={14} />{fmtDate(m.due) + ' gacha'}</span></div> : null}</div>
          <button className="iconbtn ghosty" aria-label="O‘chirish" disabled={row.busy} onClick={() => del(m)}><Ic n="trash" s={18} /></button>
        </div>))}
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); add.run(async () => { await api('POST', '/api/goal/milestones', { title }); setTitle(''); await reload(); }); }}>
        <b>Bosqich qo‘shish</b>
        <input className="input" placeholder="Masalan: 1-mock test, 6.0 ball" maxLength={140} aria-label="Yangi bosqich" value={title} onChange={(e) => setTitle(e.target.value)} />
        <Err>{add.err}</Err><button className="btn" type="submit" disabled={add.busy}>+ Qo‘shish</button>
      </form>

      <div className="sec"><h2>Har kungi odatlar</h2><Link href="/" className="small b">Bugun ›</Link></div>
      {d.habits.length ? d.habits.map((h) => (
        <div key={h.id} className="card stack" style={{ gap: 8 }}>
          <div className="row"><b className="grow">{h.title}</b>{h.streak ? <span className="mi streakt"><Ic n="flame" s={14} />{h.streak + ' kun'}</span> : null}</div>
          {h.mini ? <div className="tiny mute">{'Kichik versiya: ' + h.mini}</div> : null}
          <div className="cells" role="img" aria-label={`Oxirgi 7 kun: ${h.week.filter(Boolean).length} kun bajarilgan`}>
            {h.week.map((on, i) => <span key={i} className={on ? 'on' : undefined}>{dayLbl(i)}</span>)}</div>
        </div>)) : <div className="empty">Bu maqsadga bog‘langan odat yo‘q. Bugun ekranidan odat qo‘shing.</div>}

      <Link className="btn ghost" href="/maqsad/yangi">Boshqa maqsad tanlash</Link>
      <div className="tiny mute center">Yangi maqsad tanlasangiz, hozirgisi arxivga o‘tadi. Odatlaringiz saqlanib qoladi.</div>
    </main>
    <Nav active="/" />
  </>;
}

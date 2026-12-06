'use client';
// Bugun (o'quvchi bosh sahifasi), ustozga ulanish, ustoz kodi
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, color, dayName, dueText, greet, ls, PROOF, ss, toast } from '@/lib/client/core';
import { Av, Back, celebrate, Err, Ic, LevelCard, Loading, LvBadge, Ring, useAction, useConfirm, useLoad } from '@/components/ui';
import { Nav, useSession } from '@/components/session';
import { ChMini, LessonCard } from '@/components/views/parts';

const SUG = [['📚', '20 daqiqa kitob o‘qish'], ['🏃', '15 daqiqa jismoniy mashq'], ['🇬🇧', '10 ta yangi so‘z yodlash'], ['💧', '2 litr suv ichish'], ['📝', '10 ta test yechish'], ['🌅', '6:30 da turish']];

function RiskCard({ d, doneN, onFreeze, busy }) {
  const hr = new Date().getHours(); const fz = d.freeze || {};
  if (doneN > 0 || d.focusToday > 0) return d.streak >= 3 ? <div className="card streakok row"><Ic n="flame" /><span className="grow small"><b>{`${d.streak} kun ketma-ket! `}</b>Seriyangiz bugun ham saqlandi.</span></div> : null;
  if (fz.today) return <div className="card blue row"><Ic n="shield" /><span className="grow small"><b>Bugun dam olish kuni. </b>{`Seriya muzlatildi: ${d.streak} kun saqlanadi. Ertaga davom etamiz.`}</span></div>;
  if (d.streak > 0 && hr >= 16) return <div className="card risk stack"><div className="row"><span className="tile warm"><Ic n="flame" s={22} /></span><div className="grow"><b>{`${d.streak} kunlik seriyangiz xavfda!`}</b>
    <div className="small mute">Yarim tungacha bitta ishni bajaring. Vaqt yo‘qmi? Odatning kichik versiyasi ham seriyani saqlaydi.</div></div></div>
    {fz.available ? <button className="btn ghost sm" type="button" disabled={busy} onClick={onFreeze}><Ic n="shield" s={16} />Bugun dam olaman (haftasiga 1 marta)</button> : null}</div>;
  return null;
}

function GoalCard({ g }) {
  if (!g) return (
    <Link className="card hero row" href="/maqsad/yangi" style={{ textDecoration: 'none', color: 'var(--ink)' }}>
      <span className="tile"><Ic n="target" s={22} /></span>
      <span className="grow"><b>Maqsadingizni belgilang</b><div className="small" style={{ color: 'var(--heroMute)' }}>IELTS, Milliy sertifikat, sport yoki kasb. 1 daqiqa: daraja, muddat va nega.</div></span>
      <Ic n="next" s={18} />
    </Link>);
  return (
    <Link className="card hero stack" href="/maqsad" style={{ textDecoration: 'none', color: 'var(--ink)', gap: 8 }}>
      <div className="row tiny b caps" style={{ color: 'var(--heroMute)', justifyContent: 'space-between' }}><span>Maqsad</span><span>{g.daysLeft + ' kun qoldi ›'}</span></div>
      <b style={{ fontSize: 21, lineHeight: 1.2 }}>{g.title}</b>
      {g.why ? <div className="small" style={{ color: 'var(--heroMute)' }}>{'Nega: '}<b style={{ color: 'var(--ink)' }}>{g.why}</b></div> : null}
      <div className="bar lv"><i style={{ width: (g.msTotal ? Math.round(100 * g.msDone / g.msTotal) : 0) + '%' }} /></div>
      <div className="tiny" style={{ color: 'var(--heroMute)' }}>{`Bosqichlar: ${g.msDone} / ${g.msTotal} · muddatning ${g.timePct}% o‘tdi` + (g.now_level ? ` · hozir: ${g.now_level}` : '')}</div>
    </Link>);
}

function TaskRow({ t }) {
  const st = t.status === 'graded' ? <span className="pill ok"><Ic n="check" s={13} />{`Baho ${t.grade} · +${t.got}`}</span>
    : t.status === 'redo' ? <Link className="btn sm warnbtn" href={'/topshir/' + t.id}><Ic n="undo" s={15} />Qayta</Link>
    : t.status === 'pending' ? <Link className={'pill ' + (t.seen_at ? 'violet' : 'gold')} href={'/topshir/' + t.id} style={{ textDecoration: 'none' }}><Ic n={t.seen_at ? 'eye' : 'clock'} s={13} />{t.seen_at ? 'Ko‘rildi' : 'Yuborildi'}</Link>
    : <Link className="btn sm" href={'/topshir/' + t.id}>Topshirish</Link>;
  return (
    <div className={'item' + (t.status === 'graded' || t.status === 'pending' ? ' done' : '') + (t.status === 'redo' ? ' redo' : '')}>
      <span className="stripe" style={{ background: color(t.teacher_id) }} />
      <span className="check" aria-hidden="true"><Ic n="check" s={16} /></span>
      <div className="grow">
        <div className="title">{t.title}</div>
        <div className="meta"><span>{t.teacher}</span><span className="mi"><Ic n={PROOF[t.proof][0]} s={14} />{PROOF[t.proof][1]}</span><span className="mi gold"><Ic n="coin" s={14} />{'+' + t.coins}</span>
          <span className={'mi' + (t.due && t.due < Date.now() && !t.status ? ' warn' : '')}><Ic n="clock" s={14} />{dueText(t.due)}</span></div>
        {t.status === 'redo' && t.note ? <div className="note"><Ic n="undo" s={13} />{t.note}</div> : null}
      </div>
      {st}
    </div>
  );
}

export function Today() {
  const { me, refresh } = useSession(); const u = me.user;
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/today'));
  const [annHidden, setAnnHidden] = useState(false);
  const [kind, setKind] = useState('habit'); const [title, setTitle] = useState('');
  const add = useAction(); const row = useAction(); const confirm = useConfirm();
  const lvChecked = useRef(false);
  useEffect(() => {
    if (!d || lvChecked.current) return; lvChecked.current = true;
    const seen = Number(ls('iz_lv_' + u.id) || 0);
    if (seen && d.level.n > seen) celebrate(<LvBadge lv={d.level} size={72} />, `${d.level.n}-daraja: ${d.level.name}!`, 'Har kungi kichik qadamlar natija berdi. Shu ruhda davom eting!', `Men INTIZOM’da ${d.level.n}-darajaga (${d.level.name}) chiqdim! 💪 Sen ham qo‘shil:`);
    ls('iz_lv_' + u.id, String(d.level.n));
  }, [d, u.id]);
  if (!d) return <Loading error={error} onRetry={reload} />;

  const total = d.tasks.length + d.own.length;
  const doneN = d.tasks.filter((t) => t.status).length + d.own.filter((o) => o.done).length;
  const chItems = new Set(d.challenges.map((c) => c.item_id).filter(Boolean));
  const ann = me.announcement && !annHidden && ls('iz_ann') !== String(me.announcement.id) ? me.announcement : null;
  const toggle = (it, mini) => row.run(async () => {
    const r = await api('POST', `/api/items/${it.id}/toggle`, mini ? { mini: true } : undefined);
    if (r.done && r.mini) toast(`Kichik versiya ✓ Seriya saqlandi` + (r.coins ? ` · +${r.coins} coin` : ''), !!r.coins);
    else if (r.done && r.coins) toast(`+${r.coins} coin` + (r.streak && r.streak % 7 === 0 ? ` · ${r.streak} kunlik seriya!` : ''), true);
    else if (r.done) toast('Bajarildi ✓ (bugungi coin chegarasi to‘ldi)');
    await refresh(); await reload();
  }, { toastErr: true });
  const freeze = () => row.run(async () => { await api('POST', '/api/freeze'); toast('Bugun muzlatildi. Seriya saqlanadi ✓'); await refresh(); await reload(); }, { toastErr: true });
  const goalId = d.goal ? d.goal.id : null;
  const del = (it) => row.run(async () => { if (!confirm('i' + it.id)) return; await api('DELETE', `/api/items/${it.id}`); await reload(); }, { toastErr: true });

  return <>
    <main className="page">
      <div className="top"><Av name={u.name} id={u.id} av={u.av} size={44} />
        <div className="grow"><div className="tiny mute cap1">{dayName(new Date())}</div><h1 className="greet">{greet() + ', ' + u.name.split(' ')[0]}</h1></div>
        <Link className="coins" href="/sovgalar" title="Coin va sovg‘alar" style={{ textDecoration: 'none' }}><Ic n="coin" s={17} />{String(d.coins)}</Link>
        {d.streak ? <span className="streak" title="Kunlik seriya"><Ic n="flame" s={17} />{String(d.streak)}</span> : null}
      </div>
      {ann ? <div className="card blue row"><Ic n="bell" /><span className="grow small">{ann.body}</span>
        <button className="iconbtn ghosty" aria-label="Yopish" onClick={() => { ls('iz_ann', String(ann.id)); setAnnHidden(true); }}><Ic n="x" s={18} /></button></div> : null}
      <GoalCard g={d.goal} />
      <div className="card hero row">
        <div className="ring" role="img" aria-label={`${doneN} / ${total} bajarildi`}><Ring frac={total ? doneN / total : 0} /><b>{`${doneN}/${total}`}<small>bajarildi</small></b></div>
        <div className="grow"><h2 style={{ fontSize: 24 }}>Bugun</h2>
          <div className="small" style={{ color: 'var(--heroMute)' }}>{total ? (doneN === total ? 'Hammasi bajarildi! Zo‘r 🎉' : 'Har bir ishni bajaring va coin yig‘ing') : 'Rejangiz bo‘sh. Challenge tanlang yoki pastdan ish qo‘shing.'}</div></div>
      </div>
      <RiskCard d={d} doneN={doneN} onFreeze={freeze} busy={row.busy} />
      {(me.invites || []).length ? <Link className="card violet row" href="/ulanish" style={{ textDecoration: 'none', color: 'var(--ink)' }}><span className="grow"><b>Ustozdan taklif bor</b><div className="small mute">Qabul qilsangiz, vazifalari shu yerda chiqadi</div></span><span className="pill violet">Ko‘rish</span></Link> : null}

      {(d.lessons || []).length ? <>
        <div className="sec"><h2>Onlayn darslar</h2><Link href="/onlayn" className="small b">Hammasi ›</Link></div>
        {d.lessons.map((l) => <LessonCard key={l.id} l={l} />)}
      </> : null}

      {d.tasks.length ? <>
        <div className="sec"><h2>Ustoz vazifalari</h2><Link href="/chat" className="small b">Chat ›</Link></div>
        {d.tasks.map((t) => <TaskRow key={t.id} t={t} />)}
      </> : !d.teachers.length && u.role === 'student' ? (
        <Link className="card row" href="/ulanish" style={{ textDecoration: 'none', color: 'var(--ink)' }}><span className="tile violet"><Ic n="cap" s={22} /></span><span className="grow"><b>Ustozingiz bormi?</b><div className="small mute">Guruh kodi bilan ulaning, vazifalar shu yerda chiqadi</div></span><span className="pill">Ulanish</span></Link>
      ) : null}

      <div className="sec"><h2>Mening rejam</h2><span className="tiny mute">odat +3 · ish +5 · kuniga 60 gacha</span></div>
      {!d.own.length ? <div className="card stack starter"><b>Birinchi odatingizni tanlang 👇</b><div className="small mute">Bir bosishda qo‘shiladi. Har kuni belgilasangiz +3 coin, 7 kun ketma-ket +25 bonus.</div>
        <div className="sugs">{SUG.map(([e, t]) => <button key={t} type="button" className="sug" disabled={row.busy} onClick={() => row.run(async () => { await api('POST', '/api/items', { title: t, kind: 'habit' }); toast(`“${t}” rejaga qo‘shildi ✓`); await reload(); }, { toastErr: true })}><span>{e}</span>{t}</button>)}</div></div> : null}
      {d.own.map((it) => (
        <div key={it.id} className={'item' + (it.done ? ' done' : '')}>
          <span className="stripe" style={{ background: it.kind === 'habit' ? '#f29bc4' : '#7cb6ff' }} />
          <button className="check" aria-label={it.done ? 'Bekor qilish' : 'Bajarildi'} aria-pressed={String(it.done)} disabled={row.busy} onClick={() => toggle(it)}><Ic n="check" s={16} /></button>
          <div className="grow"><div className="title">{it.doneMini ? it.mini : it.title}</div>
            <div className="meta">{it.kind === 'habit' ? <>{goalId && it.goal_id === goalId ? <span className="mi" style={{ color: 'var(--acc)', fontWeight: 700 }}><Ic n="target" s={14} />Maqsad</span>
                : chItems.has(it.id) ? <span className="mi" style={{ color: 'var(--violet)', fontWeight: 700 }}><Ic n="target" s={14} />Challenge</span> : <span className="mi"><Ic n="repeat" s={14} />Har kuni</span>}
              {it.streak ? <span className="mi streakt"><Ic n="flame" s={14} />{it.streak + ' kun'}</span> : null}
              {it.doneMini ? <span className="mi">kichik versiya</span> : it.mini && !it.done ? <span className="mi">{'yoki: ' + it.mini}</span> : null}</> : <span className="mi"><Ic n="check" s={14} />Bir martalik</span>}</div></div>
          {it.kind === 'habit' && it.mini && !it.done ? <button className="chip" type="button" style={{ minHeight: 36 }} disabled={row.busy} aria-label={'Kichik versiyani bajardim: ' + it.mini} onClick={() => toggle(it, true)}>Kichik</button> : null}
          <button className="iconbtn ghosty" aria-label="O‘chirish" disabled={row.busy} onClick={() => del(it)}><Ic n="trash" s={18} /></button>
        </div>))}
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); add.run(async () => { await api('POST', '/api/items', { title, kind }); setTitle(''); await reload(); }); }}>
        <b>Rejaga qo‘shish</b>
        <input className="input" placeholder="Nima qilasiz?" maxLength={120} aria-label="Yangi ish nomi" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="chips"><button type="button" className={'chip' + (kind === 'habit' ? ' on' : '')} onClick={() => setKind('habit')}><Ic n="repeat" s={16} />Har kuni (odat)</button>
          <button type="button" className={'chip' + (kind === 'task' ? ' on' : '')} onClick={() => setKind('task')}><Ic n="check" s={16} />Bir martalik</button></div>
        <Err>{add.err}</Err>
        <button className="btn" type="submit" disabled={add.busy}>+ Qo‘shish</button>
      </form>

      <div className="sec"><h2>Challenge’larim</h2><Link href="/challenge" className="small b">Hammasi ›</Link></div>
      {d.challenges.length ? <div className="chrow">{d.challenges.map((c) => <ChMini key={c.id} c={c} />)}</div>
        : <Link className="card chpromo row" href="/challenge"><span className="tile violet"><Ic n="target" s={22} /></span><span className="grow"><b>20 ta challenge sizni kutmoqda</b><div className="small mute">21 kun kitob, 30 kun so‘z, 7 kun sport… Tugatsangiz 70–500 coin.</div></span><Ic n="next" s={18} /></Link>}

      <LevelCard lv={d.level} compact />
      <div className="quick">
        <Link href="/fokus" className="qa"><span className="tile"><Ic n="clock" /></span><b>Fokus</b><span className="tiny mute">{d.focusToday ? `bugun ${d.focusToday} daq` : '25 daqiqa'}</span></Link>
        <Link href="/natija" className="qa"><span className="tile blue"><Ic n="chart" /></span><b>Natija</b><span className="tiny mute">haftalik</span></Link>
        <Link href="/sovgalar" className="qa"><span className="tile gold"><Ic n="gift" /></span><b>Sovg‘alar</b><span className="tiny mute">coin almashtirish</span></Link>
      </div>
      <Link className="card refstrip row" href="/dostlar"><span className="tile gold sm"><Ic n="users" s={18} /></span><span className="grow small"><b>Do‘stingizni olib keling: </b>+500 coin har biri uchun</span><Ic n="next" s={16} /></Link>
    </main>
    <Nav active="/" />
  </>;
}

export function TeacherCode() {
  const { me, refresh } = useSession(); const router = useRouter();
  const [code, setCode] = useState(''); const a = useAction(); const tg = me.adminTelegram;
  return (
    <form className="page" onSubmit={(e) => { e.preventDefault(); a.run(async () => { await api('POST', '/api/teacher/activate', { code }); await refresh(); toast('Ustoz paneli ochildi ✓'); router.push('/guruhlar'); }); }}>
      <div className="row"><Back href="/profil" /><div><div className="small b" style={{ color: 'var(--violet)' }}>Ustoz paneli</div><h1>Admin kodi bilan kirish</h1></div></div>
      <div className="card stack"><b>1. Adminga Telegram’da yozing</b>
        <div className="small mute">Qaysi fandan, qayerda dars berishingizni ayting. Admin gaplashib, sizga shaxsiy bir martalik kod beradi.</div>
        {tg ? <a className="btn blue" href={'https://t.me/' + encodeURIComponent(tg)} target="_blank" rel="noopener"><Ic n="plane" s={18} />Adminga Telegram’da yozish</a> : <div className="small mute">Admin bilan bog‘lanish manzilini markazingizdan so‘rang.</div>}</div>
      <div className="card stack"><b>2. Kodni kiriting</b>
        <input className="input code" placeholder="UST-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" aria-label="Admin bergan kod" value={code} onChange={(e) => setCode(e.target.value)} />
        <Err>{a.err}</Err><button className="btn block" type="submit" disabled={a.busy}>Kirish</button></div>
      <div className="small mute center">Kirgach: 10 tagacha guruh, vazifaga +100 coin gacha va ismingiz yonida ✓ belgisi.</div>
      <Link href="/" className="center b small" style={{ marginTop: 'auto' }}>Hozircha oddiy foydalanuvchi sifatida davom etish</Link>
    </form>
  );
}

export function Join({ codeArg }) {
  const { me, refresh } = useSession();
  const [code, setCode] = useState(codeArg || ''); const [done, setDone] = useState(null); const [hidden, setHidden] = useState([]);
  const a = useAction(); const inv = useAction(); const auto = useRef(false);
  const success = (r) => { ss('iz_join', null); setDone(r); };
  const join = (c) => a.run(async () => { const r = await api('POST', '/api/join', { code: c }); await refresh(); success(r); });
  useEffect(() => { if (codeArg) ss('iz_join', codeArg); if (codeArg && !auto.current) { auto.current = true; join(codeArg); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codeArg]);
  const invites = (me.invites || []).filter((i) => !hidden.includes(i.id));
  return (
    <form className="page" onSubmit={(e) => { e.preventDefault(); join(code); }}>
      <div className="row"><Back href="/" /><div><h1>Ustozga ulanish</h1><div className="small mute">Ixtiyoriy. Ilova ustozsiz ham to‘liq ishlaydi.</div></div></div>
      {done ? <div className="card hero stack pop">
        <b style={{ fontSize: 17, color: 'var(--acc)' }}>{done.already ? 'Siz allaqachon bu guruhdasiz' : 'Ulandingiz! 🎉' + (done.bonus ? ` +${done.bonus} coin` : '')}</b>
        {done.group ? <div>{`${done.teacher} · “${done.group}”`}</div> : null}
        <div className="small row"><Ic n="today" s={18} />Ustoz vazifalari Bugun ekranidagi ro‘yxatda chiqadi.</div>
        <div className="small row"><Ic n="chat" s={18} />Topshirgan isbotingiz ustozning shaxsiy chatiga boradi.</div>
        <Link className="btn" href="/">Bugungi rejamni ko‘rish</Link>
      </div> : <>
        {invites.map((i) => (
          <div key={i.id} className="card violet stack">
            <div className="tiny b" style={{ color: 'var(--violet)', letterSpacing: '.04em' }}>SIZGA TAKLIF KELDI</div>
            <div className="row"><Av name={i.teacher} id={i.id} size={44} /><div><b>{i.teacher}</b><div className="small" style={{ color: 'var(--violet)' }}>{`“${i.grp}” · ${i.members} o‘quvchi`}</div></div></div>
            <div className="row">
              <button className="btn ghost sm" type="button" disabled={inv.busy} onClick={() => inv.run(async () => { await api('POST', `/api/invites/${i.id}/decline`); setHidden([...hidden, i.id]); }, { toastErr: true })}>Rad etish</button>
              <button className="btn sm grow" type="button" disabled={inv.busy} onClick={() => inv.run(async () => { const r = await api('POST', `/api/invites/${i.id}/accept`); await refresh(); success({ ...r, group: i.grp, teacher: i.teacher }); }, { toastErr: true })}>Qabul qilish</button>
            </div>
          </div>))}
        <div className="card stack"><b>Guruh kodini kiriting</b>
          <div className="small mute">Kodni ustozingiz beradi: Telegram guruhidagi havola, darsdagi ekran yoki xabar orqali.</div>
          <div className="row"><div className="grow"><input className="input code" placeholder="Guruh kodi" autoComplete="off" autoCapitalize="characters" aria-label="Guruh kodi" value={code} onChange={(e) => setCode(e.target.value)} /></div>
            <button className="btn" type="submit" disabled={a.busy}>Ulanish</button></div>
          <Err>{a.err}</Err></div>
        <div className="card small mute">Kursga bormaysizmi? Muammo yo‘q: reja, odat, coin va reyting ustozsiz ham ishlaydi.</div>
        <Link className="btn ghost" href="/">Ustozsiz davom etish</Link>
      </>}
    </form>
  );
}

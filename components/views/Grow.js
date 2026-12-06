'use client';
// O'sish: challenge, fokus taymer, haftalik natija, do'st taklifi, premium
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, copyText, dayName, ls, p2, ss, toast, WD } from '@/lib/client/core';
import { Av, Back, celebrate, coinBurst, Err, Ic, LevelCard, Loading, Ring, useAction, useConfirm, useLoad } from '@/components/ui';
import { Nav, useSession } from '@/components/session';
import { ChCard, UNIT } from './parts';

// ---------- haftalik ulashish kartasi (Story uchun rasm, 1080x1920) ----------
function wrapLines(ctx, text, maxW) {
  const words = String(text).split(' '); const out = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out.slice(0, 3);
}
async function weekCardPng({ name, activeDays, days, streak, coins, goal, ref, origin }) {
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  try { await document.fonts.ready; } catch { /* shrift bo'lmasa ham chiziladi */ }
  const F = (w, s) => `${w} ${s}px Manrope, Inter, system-ui, sans-serif`;
  x.fillStyle = '#0d1219'; x.fillRect(0, 0, W, H);
  const card = (y, h) => { x.fillStyle = '#13261f'; x.strokeStyle = '#2f5a48'; x.lineWidth = 3; x.beginPath(); x.roundRect(80, y, W - 160, h, 48); x.fill(); x.stroke(); };
  x.fillStyle = '#a2e6c3'; x.beginPath(); x.roundRect(80, 120, 84, 84, 24); x.fill();
  x.strokeStyle = '#0d2a1f'; x.lineWidth = 12; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(102, 164); x.lineTo(118, 180); x.lineTo(146, 146); x.stroke();
  x.fillStyle = '#f4f7fc'; x.font = F(800, 40); x.fillText('I N T I Z O M', 192, 176);
  x.fillStyle = '#9fb0c4'; x.font = F(600, 40); x.fillText(name + ' · haftalik natija', 80, 300);
  card(360, 760);
  x.fillStyle = '#f4f7fc'; x.font = F(800, 200); x.fillText(`${activeDays}/7`, 140, 600);
  x.fillStyle = '#b6d8c6'; x.font = F(600, 44); x.fillText('kun intizom bilan', 150, 680);
  const max = Math.max(1, ...days.map((d) => d.v)); const bw = 90, gap = (W - 320 - 7 * bw) / 6;
  days.forEach((d, i) => { const h = Math.max(10, Math.round(220 * d.v / max)); const bx = 160 + i * (bw + gap);
    x.fillStyle = d.v ? '#a2e6c3' : '#2f5a48'; x.beginPath(); x.roundRect(bx, 960 - h, bw, h, 14); x.fill();
    x.fillStyle = '#b6d8c6'; x.font = F(700, 34); x.textAlign = 'center'; x.fillText(d.l, bx + bw / 2, 1020); x.textAlign = 'left'; });
  x.fillStyle = '#ff9a6b'; x.font = F(800, 56); x.fillText(`${streak} kun seriya`, 150, 1090);
  x.fillStyle = '#f5c66b'; x.textAlign = 'right'; x.fillText(`+${coins} coin`, W - 150, 1090); x.textAlign = 'left';
  if (goal) {
    card(1160, 380);
    x.fillStyle = '#b6d8c6'; x.font = F(800, 34); x.fillText('M A Q S A D', 140, 1240);
    x.fillStyle = '#f4f7fc'; x.font = F(800, 64); let y = 1330; for (const l of wrapLines(x, goal.title, W - 280)) { x.fillText(l, 140, y); y += 76; }
    x.fillStyle = '#21453a'; x.beginPath(); x.roundRect(140, 1460, W - 280, 22, 11); x.fill();
    const pct = goal.msTotal ? goal.msDone / goal.msTotal : 0; if (pct) { x.fillStyle = '#a2e6c3'; x.beginPath(); x.roundRect(140, 1460, Math.max(22, (W - 280) * pct), 22, 11); x.fill(); }
    x.fillStyle = '#b6d8c6'; x.font = F(600, 34); x.fillText(`Bosqichlar ${goal.msDone}/${goal.msTotal} · ${goal.daysLeft} kun qoldi`, 140, 1525);
  }
  x.fillStyle = '#f4f7fc'; x.font = F(800, 52); x.fillText('Sen ham qo‘shil', 80, 1700);
  x.fillStyle = '#a2e6c3'; x.font = F(700, 40); x.fillText((origin || '').replace(/^https?:\/\//, '') + (ref ? '/r/' + ref : ''), 80, 1770);
  return await new Promise((r) => c.toBlob(r, 'image/png'));
}
function WeekCard({ d, u, refCode, origin }) {
  const [busy, setBusy] = useState(false);
  const activeDays = d.days.filter((x) => x.habits || x.own || x.subs || x.focus).length;
  const coins = d.days.reduce((s, x) => s + x.coins, 0);
  const days = d.days.map((x) => { const wd = WD[new Date(x.day + 'T12:00:00').getDay()]; return { l: wd.charAt(0).toUpperCase() + wd.slice(1, 2), v: x.habits + x.own + x.subs + (x.focus ? 1 : 0) }; });
  const save = async () => {
    setBusy(true);
    try {
      const blob = await weekCardPng({ name: u.name.split(' ')[0], activeDays, days, streak: d.streak, coins, goal: d.goal, ref: refCode, origin });
      const file = new File([blob], 'intizom-natija.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: 'Mening INTIZOM haftam' }); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'intizom-natija.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Rasm saqlandi ✓'); }
    } catch (e) { if (e && e.name !== 'AbortError') toast('Rasm tayyorlanmadi'); } finally { setBusy(false); }
  };
  return (
    <div className="card hero stack">
      <div className="row tiny b caps" style={{ color: 'var(--heroMute)', justifyContent: 'space-between' }}><span>Ulashish kartasi</span><span>{u.name.split(' ')[0]}</span></div>
      <div className="row" style={{ alignItems: 'baseline', gap: 10 }}><span className="hero-n" style={{ fontSize: 44 }}>{`${activeDays}/7`}</span><span className="small" style={{ color: 'var(--heroMute)' }}>kun intizom bilan</span></div>
      {d.goal ? <div className="small">{'Maqsad: '}<b>{d.goal.title}</b>{` · bosqichlar ${d.goal.msDone}/${d.goal.msTotal}`}</div> : null}
      <div className="small" style={{ color: 'var(--heroMute)' }}>Story yoki Telegram uchun rasm. Do‘stingiz havolangiz orqali qo‘shilsa, sizga +200 coin.</div>
      <button className="btn" type="button" disabled={busy} onClick={save}><Ic n="share" s={18} />{busy ? 'Tayyorlanmoqda…' : 'Rasm sifatida ulashish'}</button>
    </div>
  );
}

// ---------- challenge ----------
export function Challenges() {
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/challenges'));
  const [f, setF] = useState(() => ss('iz_cf') || 'Hammasi');
  if (!d) return <Loading error={error} onRetry={reload} />;
  const active = d.items.filter((c) => c.joined && !c.claimed);
  const cats = ['Hammasi', 'Faol', ...new Set(d.items.map((c) => c.cat))];
  const list = d.items.filter((c) => f === 'Hammasi' || (f === 'Faol' ? c.joined && !c.claimed : c.cat === f));
  const doneN = d.items.filter((c) => c.claimed).length;
  return <>
    <main className="page wide">
      <div className="row"><div className="grow"><h1>Challenge</h1><div className="small mute">20 ta sinov. Har biri tugaganda coin va darajaga hissa.</div></div>
        <div className="chstat"><b>{`${active.length}/5`}</b><span className="tiny mute">faol</span></div></div>
      <div className="card hero row"><span className="tile"><Ic n="medal" s={22} /></span><div className="grow"><b>{doneN ? `${doneN} ta challenge yakunlangan` : 'Birinchi challenge’ingizni tanlang'}</b>
        <div className="small" style={{ color: 'var(--heroMute)' }}>Bir vaqtda 5 tagacha. Kursga bormasangiz ham har kuni o‘sasiz.</div></div></div>
      <div className="chips">{cats.map((k) => <button key={k} type="button" className={'chip' + (f === k ? ' on' : '')} onClick={() => { setF(k); ss('iz_cf', k); }}>{k === 'Faol' ? `Faol · ${active.length}` : k}</button>)}</div>
      <div className="chgrid">{list.length ? list.map((c) => <ChCard key={c.id} c={c} />) : <div className="empty">Hali faol challenge yo‘q. Birini tanlang!</div>}</div>
    </main>
    <Nav active="/challenge" />
  </>;
}

const HOW = { habit: 'Har kuni Bugun ekranida yoki shu yerda belgilang. Har belgi +3 coin, tugatsangiz katta mukofot.', focus: 'Fokus taymerni ishga tushiring. Faqat oxirigacha ishlangan sessiyalar hisoblanadi.',
  subs: 'Ustozingiz vazifalarini isbot bilan topshiring. Har topshirilgan vazifa hisoblanadi.', own: 'Rejangizga bir martalik ishlar qo‘shing va bajaring.',
  streak: 'Har kuni kamida bitta ish bajaring: odat, fokus, vazifa yoki reja.', friends: 'Do‘stlaringizga taklif havolangizni yuboring. Har bir do‘st uchun alohida bonus ham bor.' };

export function Challenge({ id }) {
  const router = useRouter(); const { refresh } = useSession();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/challenges'));
  const a = useAction(); const confirm = useConfirm();
  const c = d && d.items.find((x) => x.id === id);
  useEffect(() => { if (d && !c) { toast('Challenge topilmadi'); router.replace('/challenge'); } }, [d, c, router]);
  if (!d) return <Loading error={error} onRetry={reload} />;
  if (!c) return null;
  let actions;
  if (!c.joined) actions = <button className="btn block" type="button" disabled={a.busy} onClick={() => a.run(async () => { await api('POST', `/api/challenges/${c.id}/join`); toast('Challenge boshlandi! 💪'); await reload(); })}><Ic n="rocket" s={18} />Boshlash</button>;
  else if (c.claimed) actions = <div className="card hero center b">{`Yakunlandi. +${c.reward} coin olindi ✓`}</div>;
  else {
    let main;
    if (c.done) main = <button className="btn block gold" type="button" disabled={a.busy} onClick={() => a.run(async () => { const r = await api('POST', `/api/challenges/${c.id}/claim`); await refresh(); await reload();
      celebrate(<Ic n="medal" s={56} />, 'Challenge yakunlandi! 🏆', `“${c.title}” · +${r.coins} coin`, `Men INTIZOM’da “${c.title}” challenge’ini yakunladim! 🏆 Sen ham sinab ko‘r:`); })}><Ic n="gift" s={18} />{`Mukofotni olish: +${c.reward} coin`}</button>;
    else if (c.kind === 'habit' && c.item_id) main = <button className={'btn block' + (c.today ? ' soft' : '')} type="button" disabled={a.busy} onClick={() => a.run(async () => { const r = await api('POST', `/api/items/${c.item_id}/toggle`); if (r.done && r.coins) toast(`+${r.coins} coin`, true); await reload(); })}><Ic n="check" s={18} />{c.today ? 'Bugun bajarildi ✓ (bekor qilish)' : 'Bugun bajardim'}</button>;
    else if (c.kind === 'focus') main = <Link className="btn block" href="/fokus"><Ic n="clock" s={18} />Fokus taymerni ochish</Link>;
    else if (c.kind === 'friends') main = <Link className="btn block" href="/dostlar"><Ic n="gift" s={18} />Do‘st taklif qilish</Link>;
    else main = <Link className="btn block" href="/"><Ic n="today" s={18} />{c.kind === 'subs' ? 'Vazifalarga o‘tish' : 'Bugungi rejaga o‘tish'}</Link>;
    actions = <>{main}<button className="btn ghost" type="button" disabled={a.busy} onClick={() => a.run(async () => { if (!confirm('leave')) return; await api('POST', `/api/challenges/${c.id}/leave`); toast('Challenge to‘xtatildi'); router.push('/challenge'); })}>Challenge’dan chiqish</button></>;
  }
  return <>
    <main className="page">
      <div className="row"><Back href="/challenge" /><div className="grow"><div className="tiny mute b caps">{c.cat}</div><h1 style={{ fontSize: 22 }}>{c.title}</h1></div></div>
      <div className="card hero stack">
        <div className="row"><div className="ring"><Ring frac={c.pct / 100} /><b>{`${c.pct}%`}<small>bajarildi</small></b></div>
          <div className="grow stack" style={{ gap: 6 }}><div className="row small wrap" style={{ gap: 6 }}><span className="pill gold"><Ic n="coin" s={13} />{`+${c.reward} coin`}</span><span className="pill"><Ic n="users" s={13} />{`${c.people} kishi`}</span></div>
            <b className="big-t">{`${c.progress} / ${c.target} ${UNIT[c.kind]}`}</b>
            {c.daysLeft != null && !c.claimed ? <div className="small" style={{ color: 'var(--heroMute)' }}>{`${c.daysLeft} kun qoldi`}</div> : null}</div></div>
        <div>{c.desc}</div>
      </div>
      {c.kind === 'habit' ? <div className="cells" aria-label={`${c.progress} / ${c.target} kun`}>{Array.from({ length: c.target }, (_, i) => <span key={i} className={i < c.progress ? 'on' : undefined}>{String(i + 1)}</span>)}</div> : null}
      <div className="card small row"><Ic n="spark" s={18} /><span className="grow mute">{HOW[c.kind]}</span></div>
      <Err>{a.err}</Err>
      {actions}
    </main>
    <Nav active="/challenge" />
  </>;
}

// ---------- fokus taymer ----------
const R = 100, CR = 2 * Math.PI * R;
function BigRing({ frac, text, sub }) {
  return (
    <div className="fring">
      <svg viewBox="0 0 240 240" aria-hidden="true">
        <circle cx="120" cy="120" r={R} fill="none" stroke="var(--panel2)" strokeWidth="14" />
        <circle cx="120" cy="120" r={R} fill="none" stroke="var(--acc)" strokeWidth="14" strokeLinecap="round" strokeDasharray={`${(CR * Math.max(0, Math.min(1, frac))).toFixed(1)} ${CR.toFixed(1)}`} transform="rotate(-90 120 120)" />
      </svg>
      <div className="fring-t"><b>{text}</b><span className="small mute">{sub}</span></div>
    </div>
  );
}
const fmt = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${p2(Math.floor(t / 60))}:${p2(t % 60)}`; };
const readCur = () => { try { return JSON.parse(ls('iz_focus') || 'null'); } catch { return null; } };

export function Focus() {
  const { refresh } = useSession();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/today'));
  const [cur, setCur] = useState(null); const [mins, setMins] = useState(25); const [label, setLabel] = useState('');
  const [now, setNow] = useState(() => Date.now()); const a = useAction(); const confirm = useConfirm(); const finishing = useRef(false);
  useEffect(() => { setCur(readCur()); setMins(Number(ls('iz_fm')) || 25); }, []);
  const finish = useCallback(async (c) => {
    if (finishing.current) return; finishing.current = true;
    try {
      const r = await api('POST', `/api/focus/${c.id}/finish`); ls('iz_focus', ''); setCur(null);
      if (r.coins) { coinBurst(r.coins); toast(`Zo‘r! ${r.minutes} daqiqa fokus · +${r.coins} coin`, true); } else toast(`${r.minutes} daqiqa fokus ✓ (bugungi coin chegarasi to‘ldi)`);
      await refresh(); setTimeout(() => reload(), 1300);
    } catch (e) { ls('iz_focus', ''); setCur(null); toast(e.message); } finally { finishing.current = false; }
  }, [refresh, reload]);
  useEffect(() => {
    if (!cur) return undefined;
    const tick = () => { const t = Date.now(); setNow(t); if (cur.ends - t <= 0) finish(cur); };
    tick(); const iv = setInterval(tick, 1000); return () => clearInterval(iv);
  }, [cur, finish]);
  if (!d) return <Loading error={error} onRetry={reload} />;
  let body;
  if (cur && cur.id) {
    const left = cur.ends - now;
    body = <>
      <BigRing frac={1 - left / (cur.minutes * 60000)} text={fmt(left)} sub={cur.label || 'fokusdasiz'} />
      <div className="center small mute">{`${cur.minutes} daqiqalik sessiya · tugasa +${Math.round(cur.minutes / 5)} coin`}</div>
      <Err>{a.err}</Err>
      <button className="btn ghost block" type="button" disabled={a.busy} onClick={() => a.run(async () => { if (!confirm('stop')) return; await api('POST', `/api/focus/${cur.id}/cancel`); ls('iz_focus', ''); setCur(null); toast('Sessiya to‘xtatildi'); })}>To‘xtatish (coin berilmaydi)</button>
    </>;
  } else {
    body = <>
      <BigRing frac={0} text={`${mins}:00`} sub="tayyor" />
      <div className="fpresets">{[15, 25, 50, 90].map((m) => <button key={m} type="button" className={'fpreset' + (mins === m ? ' on' : '')} aria-pressed={String(mins === m)} onClick={() => { setMins(m); ls('iz_fm', String(m)); }}>
        <b>{String(m)}</b><span>daqiqa</span><small>{`+${Math.round(m / 5)} coin`}</small></button>)}</div>
      <input className="input" placeholder="Nima ustida ishlaysiz? (ixtiyoriy)" maxLength={80} aria-label="Mavzu" value={label} onChange={(e) => setLabel(e.target.value)} />
      <Err>{a.err}</Err>
      <button className="btn block" type="button" disabled={a.busy} onClick={() => a.run(async () => {
        const r = await api('POST', '/api/focus/start', { minutes: mins, label }); const c = { id: r.id, ends: r.ends, minutes: mins, label }; ls('iz_focus', JSON.stringify(c)); setNow(Date.now()); setCur(c); })}><Ic n="play" s={18} />Boshlash</button>
      <div className="card small row"><Ic n="phone" s={18} /><span className="grow mute">Telefonni chetga qo‘ying. Taymer oxirigacha ishlasa coin beriladi, erta to‘xtatilsa berilmaydi. Sahifani yopsangiz ham vaqt davom etadi.</span></div>
    </>;
  }
  return <>
    <main className="page">
      <div className="row"><Back href="/" /><div className="grow"><h1>Fokus</h1><div className="small mute">{`Bugun: ${d.focusToday} daqiqa`}</div></div></div>
      <div className="stack">{body}</div>
    </main>
    <Nav active="/" />
  </>;
}

// ---------- haftalik natija ----------
export function Stats() {
  const { me } = useSession(); const u = me.user;
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/stats'));
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(location.origin), []);
  if (!d) return <Loading error={error} onRetry={reload} />;
  const sum = (k) => d.days.reduce((s, x) => s + x[k], 0);
  const coins = sum('coins'); const delta = d.prevCoins ? Math.round(100 * (coins - d.prevCoins) / d.prevCoins) : null;
  const max = Math.max(10, ...d.days.map((x) => x.coins));
  const tiles = [['check', 'Odatlar', sum('habits'), 'marta belgilandi'], ['clock', 'Fokus', sum('focus'), 'daqiqa'], ['camera', 'Vazifalar', sum('subs'), 'topshirildi'],
    ['star', 'O‘rtacha baho', d.avgGrade == null ? '—' : d.avgGrade, d.graded ? `${d.graded} ta baho` : 'hali baho yo‘q'], ['flame', 'Seriya', d.streak, 'kun ketma-ket'], ['today', 'Rejadagi ishlar', sum('own'), 'bajarildi']];
  const report = `📊 ${u.name} — INTIZOM haftalik natija\n• Coin: ${coins}${delta != null ? ` (${delta >= 0 ? '+' : ''}${delta}% o‘tgan haftaga nisbatan)` : ''}\n• Odatlar: ${sum('habits')} marta\n• Fokus: ${sum('focus')} daqiqa\n• Ustoz vazifalari: ${sum('subs')} ta${d.avgGrade ? `, o‘rtacha baho ${d.avgGrade}` : ''}\n• Seriya: ${d.streak} kun · ${d.level.n}-daraja (${d.level.name})` + (d.goal ? `\n• Maqsad: ${d.goal.title} (bosqichlar ${d.goal.msDone}/${d.goal.msTotal}, ${d.goal.daysLeft} kun qoldi)` : '');
  return <>
    <main className="page">
      <div className="row"><Back href="/" /><div className="grow"><h1>Haftalik natija</h1><div className="small mute">Oxirgi 7 kun</div></div></div>
      <div className="card stack">
        <div className="row" style={{ alignItems: 'flex-end' }}><div className="grow"><div className="tiny mute b caps">Kunlik coin</div><div className="hero-n">{String(coins)}<span className="small mute" style={{ fontWeight: 600 }}> jami</span></div></div>
          {delta != null ? <span className={'pill ' + (delta >= 0 ? 'ok' : 'warn')}>{`${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)}% o‘tgan haftaga`}</span> : <span className="tiny mute">birinchi hafta</span>}</div>
        <div className="bars" role="img" aria-label={'Oxirgi 7 kunda kunlik coin: ' + d.days.map((x) => x.coins).join(', ')}>{d.days.map((x, i) => {
          const dt = new Date(x.day + 'T12:00:00'); const wd = WD[dt.getDay()];
          return <div key={x.day} className={'bcol' + (i === 6 ? ' today' : '')} title={`${dayName(dt)}: ${x.coins} coin · ${x.habits} odat · ${x.focus} daq fokus · ${x.subs} vazifa`}>
            <span className="bv">{x.coins ? String(x.coins) : ''}</span><div className="btrack"><i style={{ height: Math.round(100 * x.coins / max) + '%' }} /></div>
            <span className="bl">{i === 6 ? 'Bugun' : wd.charAt(0).toUpperCase() + wd.slice(1, 3)}</span></div>;
        })}</div>
      </div>
      <div className="tiles">{tiles.map(([i, n, v, sub]) => <div key={n} className="card stile"><span className="mi mute small"><Ic n={i} s={15} />{n}</span><b>{String(v)}</b><span className="tiny mute">{sub}</span></div>)}</div>
      <WeekCard d={d} u={u} refCode={me.ref} origin={origin} />
      <LevelCard lv={d.level} />
      <div className="card stack"><b>Ota-onaga yoki ustozga yuborish</b><div className="small mute">Natijangizni bir bosishda ulashing. Yaqinlaringiz rivojingizni ko‘rib turadi.</div>
        <div className="reportbox small">{report}</div>
        <div className="row"><button className="btn ghost sm grow" type="button" onClick={() => copyText(report)}><Ic n="copy" s={16} />Nusxa olish</button>
          <a className="btn blue sm grow" target="_blank" rel="noopener" href={'https://t.me/share/url?url=' + encodeURIComponent(origin) + '&text=' + encodeURIComponent(report)}><Ic n="plane" s={16} />Telegram</a></div></div>
    </main>
    <Nav active="/" />
  </>;
}

// ---------- do'st taklifi ----------
export function Friends() {
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/referral'));
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(location.origin), []);
  if (!d) return <Loading error={error} onRetry={reload} />;
  const rw = d.rewards; const link = origin + '/r/' + d.code;
  const msg = `Men INTIZOM’da har kuni odat, fokus va challenge qilyapman. Qo‘shil, birga bellashamiz! Havola orqali kirsang +${rw.newUser} coin bonus:\n${link}`;
  const steps = [[1, 'Havolani yuborasiz', 'Telegram yoki istalgan joyga'], [2, 'Do‘st havola orqali ro‘yxatdan o‘tadi', `siz +${rw.join}, u +${rw.newUser}`], [3, `${rw.days} kun faol bo‘ladi`, `siz yana +${rw.active}`]];
  return <>
    <main className="page">
      <div className="row"><Back href="/profil" /><h1 className="grow">Do‘st taklif qilish</h1></div>
      <div className="card refhero stack">
        <div className="row"><span className="tile gold"><Ic n="gift" s={24} /></span><div className="grow"><div className="tiny b caps" style={{ color: 'var(--gold)' }}>Har bir do‘st uchun</div><div className="refbig">{`${rw.join + rw.active} coin`}</div></div></div>
        <div className="small mute">{`Do‘stingiz ham +${rw.newUser} coin bilan boshlaydi. Cheklov yo‘q: qancha ko‘p do‘st, shuncha ko‘p coin.`}</div>
        <div className="steps">{steps.map(([n, x, y]) => <div key={n} className="step"><span className="sn">{String(n)}</span><div><b>{x}</b><div className="tiny mute">{y}</div></div></div>)}</div>
      </div>
      <div className="card stack center"><div className="tiny mute b caps">Sizning kodingiz</div><div className="bigcode" style={{ padding: '4px 0' }}>{d.code}</div><div className="small mute" style={{ overflowWrap: 'anywhere' }}>{link}</div>
        <div className="row"><button className="btn ghost sm grow" type="button" onClick={() => copyText(msg)}><Ic n="copy" s={16} />Nusxa olish</button>
          <a className="btn blue sm grow" target="_blank" rel="noopener" href={'https://t.me/share/url?url=' + encodeURIComponent(link) + '&text=' + encodeURIComponent(`INTIZOM’ga qo‘shil, birga bellashamiz! +${rw.newUser} coin bonus`)}><Ic n="plane" s={16} />Telegram</a></div></div>
      <div className="row"><div className="card grow center"><div className="hero-n">{String(d.friends.length)}</div><div className="tiny mute">do‘st qo‘shildi</div></div>
        <div className="card grow center"><div className="hero-n" style={{ color: 'var(--gold)' }}>{String(d.earned)}</div><div className="tiny mute">coin ishlab topildi</div></div></div>
      <div className="sec"><h2>Do‘stlarim</h2></div>
      {d.friends.length ? <div className="card list" style={{ padding: '4px 14px' }}>{d.friends.map((f, i) => (
        <div key={i} className="li"><Av name={f.name} id={i + 3} size={36} />
          <div className="grow"><b>{f.name}</b><div className="tiny mute">{f.paid ? 'Faol do‘st ✓' : `${Math.min(f.active, rw.days)} / ${rw.days} faol kun`}</div></div>
          <span className={'pill ' + (f.paid ? 'ok' : f.joined ? 'gold' : '')}>{`+${f.paid ? rw.join + rw.active : f.joined ? rw.join : 0}`}</span></div>))}</div>
        : <div className="empty">Hali do‘st yo‘q. Birinchi taklifni yuboring!</div>}
      <Link className="card row" href="/challenge/friends3" style={{ textDecoration: 'none', color: 'var(--ink)' }}><span className="tile pink"><Ic n="target" s={20} /></span>
        <span className="grow"><b>“3 do‘stni olib keling” challenge’i</b><div className="small mute">Ustiga yana +300 coin</div></span><Ic n="next" s={18} /></Link>
    </main>
    <Nav active="/profil" />
  </>;
}

// ---------- premium (faqat ko'rgazma, to'lov yoqilmagan) ----------
const PF = [['shield', 'Seriya himoyasi', 'Kasal bo‘lsangiz yoki safarda bo‘lsangiz, seriyangiz uzilmaydi (oyiga 3 kun).'], ['chart', 'Chuqur statistika', 'Oylik grafik, eng samarali soatlaringiz, fanlar bo‘yicha o‘sish.'],
  ['target', 'Cheksiz challenge', 'Bir vaqtda 5 emas, istalgancha. O‘zingiz challenge yaratib, do‘stlarni chaqirasiz.'], ['users', 'Ota-onaga avtomatik hisobot', 'Har yakshanba haftalik natija Telegram orqali boradi.'],
  ['crown', 'Premium nishon va ramka', 'Reytingda ajralib turadigan oltin ramka va maxsus daraja nishoni.'], ['x', 'Reklamasiz', 'Hech qanday reklama bloki yo‘q.']];
export function Premium() {
  return <>
    <main className="page">
      <div className="row"><Back href="/profil" /><h1 className="grow">Premium</h1></div>
      <div className="card premhero stack"><div className="row"><span className="tile gold"><Ic n="crown" s={24} /></span><div className="grow"><b className="big-t">INTIZOM Premium</b><div className="small mute">Natijaga jiddiy intilganlar uchun</div></div></div>
        <div className="row" style={{ alignItems: 'baseline', gap: 6 }}><span className="hero-n" style={{ fontSize: 36 }}>14 900</span><span className="mute">so‘m / oy</span></div>
        <div className="small">14 kun bepul sinov. Istalgan payt bekor qilinadi.</div>
        <span className="pill violet" style={{ alignSelf: 'flex-start' }}>Pilot davomida hammasi bepul</span></div>
      <div className="premgrid">{PF.map(([i, x, y]) => <div key={x} className="card row" style={{ alignItems: 'flex-start' }}><span className="tile gold"><Ic n={i} s={20} /></span><div className="grow"><b>{x}</b><div className="small mute">{y}</div></div></div>)}</div>
      <button className="btn block" type="button" disabled><Ic n="lock" s={18} />Tez orada: to‘lov hali yoqilmagan</button>
      <div className="tiny mute center">Bepul versiyada reja, odat, ustoz vazifalari, 5 ta challenge, fokus va reyting doim qoladi.</div>
    </main>
    <Nav active="/profil" />
  </>;
}

'use client';
// Kirish va ro'yxatdan o'tish
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ls, ss, toast } from '@/lib/client/core';
import { Err, Ic, useAction } from '@/components/ui';

const ROLES = [['student', 'book', 'O‘quvchiman', 'Kurs, DTM, IELTS. Ustoz vazifalari va reja.'], ['self', 'leaf', 'O‘zim uchun', 'Odat, fokus taymer, challenge va reja.'], ['teacher', 'cap', 'Ustozman', 'Vazifa berasiz, isbotlarni tekshirasiz.']];
const FEATS = [['target', '20 ta challenge va fokus taymer', 'Kitob, sport, til, DTM. Kursga bormasangiz ham har kuni o‘sasiz.'],
  ['camera', 'Isbot bilan topshirish', 'Rasm, ovoz, fayl yoki havola. Ustoz bir bosishda baholaydi.'],
  ['trophy', 'Daraja, coin va reyting', 'Do‘stlar, guruh va butun ilova bo‘yicha bellashuv. Coin sovg‘aga almashadi.']];

export default function Auth({ onDone }) {
  const router = useRouter();
  const [refCode] = useState(() => ss('iz_ref'));
  // Shu qurilmada avval kirgan bo'lsa (masalan "Chiqish"dan keyin) darhol "Kirish" oynasi va raqami tayyor turadi
  const [lastPhone] = useState(() => ls('iz_phone') || '');
  const [mode, setModeS] = useState(() => (refCode ? 'reg' : ss('iz_mode') || (lastPhone ? 'login' : 'reg')));
  const [role, setRole] = useState('student');
  const [f, setF] = useState({ name: '', phone: lastPhone, pin: '', code: '', pin2: '' });
  const [forgot, setForgot] = useState(false);
  const { busy, err, setErr, run } = useAction();
  const setMode = (m) => { setModeS(m); ss('iz_mode', m); setErr(''); setForgot(false); };
  const reg = mode === 'reg';

  const submit = (ev) => { ev.preventDefault(); run(async () => {
    const r = reg ? await api('POST', '/api/register', { name: f.name, phone: f.phone, pin: f.pin, role, ref: refCode || undefined })
      : forgot ? await api('POST', '/api/owner/reset-pin', { phone: f.phone, code: f.code, pin: f.pin, pin2: f.pin2 })
      : await api('POST', '/api/login', { phone: f.phone, pin: f.pin });
    if (forgot) toast('Yangi PIN saqlandi', true);
    ss('iz_ref', null); ss('iz_mode', null); ls('iz_phone', r.user.phone);
    const fresh = reg && !r.existing;
    if (r.existing) toast('Hisobingiz topildi, xush kelibsiz!');
    if (fresh && refCode) toast('Xush kelibsiz! +100 coin bonus', true);
    const pending = ss('iz_join');
    // Yangi o'quvchi va "o'zim uchun" foydalanuvchi avval maqsad so'rovnomasidan o'tadi (ustozga ulanish keyin, Bugun ekranidan)
    const to = pending ? '/ulanish/' + pending : fresh && role === 'teacher' ? '/ustoz-kodi' : fresh ? '/maqsad/yangi' : r.user.role === 'teacher' ? '/xabarlar' : '/';
    await onDone(); router.push(to);
  }); };
  const inp = (k, props) => <input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} />;

  return (
    <div className="auth">
      <aside className="auth-brand">
        <div className="brandmark"><span className="logo"><Ic n="check" s={18} /></span>INTIZOM</div>
        <div className="auth-title">Har kuni bir qadam. <span>Isbot bilan.</span></div>
        <div className="auth-sub">O‘quvchi, ustoz va o‘zi uchun intilayotgan har kim uchun reja, odat, challenge va vazifa platformasi.</div>
        <div className="feats">{FEATS.map(([i, a, b]) => <div className="feat" key={i}><span className="tile"><Ic n={i} s={20} /></span><div><b>{a}</b><div className="small mute">{b}</div></div></div>)}</div>
      </aside>
      <form className="page auth-form" onSubmit={submit}>
        <div className="auth-head"><h1>{reg ? 'Hisob yarating' : 'Xush kelibsiz'}</h1><div className="mute">Bir daqiqada. SMS yoki email kerak emas.</div></div>
        <div className="tabs">
          <button type="button" className={reg ? 'on' : undefined} onClick={() => setMode('reg')}>Ro‘yxatdan o‘tish</button>
          <button type="button" className={!reg ? 'on' : undefined} onClick={() => setMode('login')}>Kirish</button>
        </div>
        <div className="stack">
          {reg ? <>
            <div className="stack">{ROLES.map(([k, e, n, d]) => (
              <button key={k} type="button" className={'role' + (role === k ? ' on' : '')} aria-pressed={String(role === k)} onClick={() => setRole(k)}>
                <span className="e"><Ic n={e} s={24} /></span><span className="grow"><b style={{ display: 'block', fontSize: 16 }}>{n}</b><span className="small mute">{d}</span></span>
              </button>))}</div>
            <label className="field">Ismingiz{inp('name', { autoComplete: 'name', placeholder: 'Masalan: Sardor', maxLength: 60 })}</label>
            <label className="field">Telefon raqam{inp('phone', { type: 'tel', autoComplete: 'tel', placeholder: '+998 90 123 45 67', inputMode: 'tel' })}</label>
            <label className="field">PIN kod (kirish uchun){inp('pin', { type: 'password', inputMode: 'numeric', autoComplete: 'new-password', placeholder: '4–6 ta raqam', maxLength: 6 })}</label>
            {refCode ? <div className="card hero small row"><Ic n="gift" s={20} /><span>Do‘stingiz taklif qildi. Ro‘yxatdan o‘tsangiz <b>+100 coin</b> bonus.</span></div> : null}
            {role === 'teacher' ? <div className="card violet small">Ustoz paneli admin bergan kod bilan ochiladi. Kodingiz bo‘lmasa, keyingi qadamda adminga yozasiz.</div> : null}
          </> : <>
            <label className="field">Telefon raqam{inp('phone', { type: 'tel', autoComplete: 'tel', placeholder: '+998 90 123 45 67', inputMode: 'tel' })}</label>
            {forgot ? <>
              <div className="card violet small">Bu yo‘l faqat sayt egasi (admin) uchun. Oddiy foydalanuvchi bo‘lsangiz, admin bilan bog‘laning: u yangi PIN beradi.</div>
              <label className="field">Admin kodi{inp('code', { type: 'password', autoComplete: 'off', placeholder: 'Admin kodingiz', maxLength: 200 })}</label>
              <label className="field">Yangi PIN{inp('pin', { type: 'password', inputMode: 'numeric', autoComplete: 'new-password', placeholder: '4–6 ta raqam', maxLength: 6 })}</label>
              <label className="field">Yangi PIN (yana bir bor){inp('pin2', { type: 'password', inputMode: 'numeric', autoComplete: 'new-password', placeholder: '4–6 ta raqam', maxLength: 6 })}</label>
              <button type="button" className="linkbtn small" onClick={() => { setForgot(false); setErr(''); }}>Orqaga: PIN bilan kirish</button>
            </> : <>
              <label className="field">PIN kod{inp('pin', { type: 'password', inputMode: 'numeric', autoComplete: 'current-password', placeholder: '4–6 ta raqam', maxLength: 6 })}</label>
              <button type="button" className="linkbtn small" onClick={() => { setForgot(true); setErr(''); setF({ ...f, pin: '', pin2: '', code: '' }); }}>PIN esdan chiqdimi?</button>
            </>}
          </>}
        </div>
        <Err>{err}</Err>
        <button className="btn block" type="submit" disabled={busy}>{reg ? 'Davom etish' : forgot ? 'Yangi PIN saqlash' : 'Kirish'}</button>
      </form>
    </div>
  );
}

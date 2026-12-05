'use client';
// Sovg'alar: coin'ni haqiqiy mukofotga almashtirish
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api, when } from '@/lib/client/core';
import { GIFT_CAT_NAMES as NAMES } from '@/lib/client/giftart';
import { Back, celebrate, Err, GiftArt, Ic, Loading, useAction, useLoad } from '@/components/ui';
import { Nav, useSession } from '@/components/session';

const ST = { pending: ['gold', 'Tayyorlanmoqda'], given: ['ok', 'Berildi ✓'], cancelled: ['', 'Bekor, coin qaytdi'] };

function Pic({ p, big }) {
  return <div className={'gpic' + (big ? ' big' : '')}>{p.image ? <img src={`/api/gifts/${p.id}/image`} alt={p.title} loading="lazy" /> : <GiftArt cat={p.cat} title={p.title} />}</div>;
}

function Order({ p, d, f, onClose, onDone }) {
  const [contact, setContact] = useState(''); const a = useAction(); const inp = useRef(null);
  useEffect(() => { if (f.can && inp.current) inp.current.focus(); }, [f.can]);
  return (
    <div className="celeb" role="dialog" aria-modal="true" aria-label={p.title} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="celeb-in pop" style={{ textAlign: 'left', alignItems: 'stretch' }}>
        <Pic p={p} big />
        <div><div className="tiny b caps mute">{NAMES[p.cat] || 'Sovg‘a'}</div><h2 style={{ margin: '2px 0 0' }}>{p.title}</h2>{p.descr ? <div className="small mute">{p.descr}</div> : null}</div>
        <div className="row small" style={{ justifyContent: 'space-between' }}><b className="mi"><Ic n="coin" s={15} />{`${Math.min(d.coins, p.cost)} / ${p.cost}`}</b><span className="tiny mute">{p.left != null ? `${p.left} ta qoldi` : ''}</span></div>
        <div className="bar"><i style={{ width: f.pct + '%' }} /></div>
        {f.can ? <div className="small mute">INTIZOM jamoasi ro‘yxatdagi telefon raqamingiz orqali bog‘lanib, sovg‘ani topshiradi. Qo‘shimcha aloqa yozsangiz, tezroq bo‘ladi.</div>
          : <div className="small mute">{(p.left === 0 ? 'Bu sovg‘a tugadi. Admin yangisini qo‘shsa, shu yerda chiqadi.' : f.need ? `Yana ${f.need} coin kerak${d.rate30 > 0 ? `: hozirgi sur’atingizda ${f.eta}` : ''}. Har kuni odat, fokus va vazifalar coin beradi.` : '')
            + (p.daysLeft ? ` Bu sovg‘a ilovada kamida ${Math.round(p.min_days / 30)} oy bo‘lganlar uchun (yana ${p.daysLeft} kun).` : '')}</div>}
        {f.can ? <input ref={inp} className="input" placeholder="Telegram @username yoki manzil (ixtiyoriy)" maxLength={200} aria-label="Aloqa" value={contact} onChange={(e) => setContact(e.target.value)} /> : null}
        <Err>{a.err}</Err>
        {f.can ? <button className="btn gold block" type="button" disabled={a.busy} onClick={() => a.run(async () => { await api('POST', `/api/prizes/${p.id}/redeem`, { contact }); await onDone();
          celebrate(<Ic n="gift" s={56} />, 'Sovg‘a sizniki! 🎁', `“${p.title}” · tez orada siz bilan bog‘lanamiz`, `INTIZOM’da coin yig‘ib “${p.title}” yutib oldim! 🎁 Sen ham qo‘shil:`); })}><Ic n="check" s={18} />{`Olish · ${p.cost} coin`}</button> : null}
        <button className="btn ghost block" type="button" onClick={onClose}>{f.can ? 'Bekor qilish' : 'Yopish'}</button>
      </div>
    </div>
  );
}

export function Prizes() {
  const { refresh } = useSession();
  const { data: d, error, reload } = useLoad(() => api('GET', '/api/prizes'));
  const [cat, setCat] = useState('all'); const [q, setQ] = useState(''); const [open, setOpen] = useState(null);
  if (!d) return <Loading error={error} onRetry={reload} />;
  const info = (p) => {
    const can = d.coins >= p.cost && p.left !== 0 && !p.daysLeft; const pct = Math.min(100, Math.round(100 * d.coins / p.cost));
    const need = Math.max(0, p.cost - d.coins); const pace = d.rate30 > 0 ? Math.ceil(need / d.rate30) : null;
    const eta = need ? (pace ? `~${pace} oyda` : 'coin yig‘ing') : p.daysLeft ? `${p.daysLeft} kundan keyin` : null;
    return { can, pct, need, eta };
  };
  const counts = {}; for (const p of d.prizes) counts[p.cat || 'uy'] = (counts[p.cat || 'uy'] || 0) + 1;
  const cats = [['all', `Hammasi · ${d.prizes.length}`], ['can', 'Yetadi'], ...Object.keys(NAMES).filter((k) => counts[k]).map((k) => [k, NAMES[k]])];
  const ql = q.trim().toLowerCase();
  const list = d.prizes.slice().sort((x, y) => y.cost - x.cost).filter((p) => (cat === 'all' || (cat === 'can' ? info(p).can : (p.cat || 'uy') === cat))
    && (!ql || (p.title + ' ' + (p.descr || '') + ' ' + (NAMES[p.cat] || '')).toLowerCase().includes(ql)));
  return <>
    <main className="page">
      <div className="row"><Back href="/" /><div className="grow"><h1>Sovg‘alar</h1><div className="small mute">INTIZOM’dan haqiqiy mukofotlar: coin’ingizni almashtiring</div></div></div>
      <div className="card premhero row"><span className="tile gold"><Ic n="coin" s={24} /></span><div className="grow"><div className="tiny b caps" style={{ color: 'var(--gold)' }}>Balansingiz</div><div className="refbig">{`${d.coins} coin`}</div></div>
        <div className="tiny mute" style={{ textAlign: 'right', maxWidth: 130 }}>{d.rate30 ? `Oxirgi 30 kunda +${d.rate30}` : 'Sarflasangiz ham darajangiz tushmaydi'}</div></div>
      {d.prizes.length ? <>
        <div className="card small row"><Ic n="target" s={18} /><span className="grow mute">Katta sovg‘alar uzoq intizom uchun: har kuni odat, fokus, challenge va ustoz vazifalari bilan 3–12 oyda yig‘iladi.</span></div>
        <div className="stack" style={{ gap: 8 }}>
          <input className="input" type="search" placeholder="Sovg‘a qidirish: telefon, kitob, velosiped…" aria-label="Sovg‘a qidirish" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="chips">{cats.map(([k, label]) => <button key={k} type="button" className={'chip' + (k === cat ? ' on' : '')} aria-pressed={String(k === cat)} onClick={() => setCat(k)}>{label}</button>)}</div>
        </div>
        <div className="giftgrid">{list.length ? list.map((p) => { const f = info(p);
          return <button key={p.id} type="button" className="gcard" onClick={() => setOpen(p)}><Pic p={p} />
            {p.stock > 1 && p.left === 1 ? <span className="gtag">Oxirgisi</span> : p.left === 0 ? <span className="gtag off">Tugadi</span> : null}
            <div className="gbody"><b className="gtitle">{p.title}</b><div className="row gcost"><Ic n="coin" s={14} /><b>{p.cost.toLocaleString('ru-RU')}</b>{f.eta ? <span className="tiny mute">{f.eta}</span> : null}</div>
              <div className="bar"><i style={{ width: f.pct + '%' }} /></div>
              {p.daysLeft ? <div className="tiny mute mi"><Ic n="lock" s={11} />{`${Math.round(p.min_days / 30)} oydan keyin`}</div> : f.can ? <div className="tiny b" style={{ color: 'var(--gold)' }}>Olsa bo‘ladi!</div> : null}</div></button>;
        }) : <div className="empty" style={{ gridColumn: '1/-1' }}>{cat === 'can' ? 'Hozircha coin yetadigan sovg‘a yo‘q. Har kuni yig‘ing: eng arzoni ' + Math.min(...d.prizes.map((p) => p.cost)) + ' coin.' : 'Hech narsa topilmadi'}</div>}</div>
      </> : <div className="card stack soon" style={{ alignItems: 'center', textAlign: 'center', padding: '26px 18px' }}><span className="tile gold" style={{ width: 64, height: 64 }}><Ic n="gift" s={34} /></span>
        <h2 style={{ margin: '4px 0 0' }}>Tez orada sovg‘alaringiz joylanadi 🎁</h2>
        <div className="small mute">Telefon, noutbuk, planshet va boshqa haqiqiy sovg‘alar shu yerda chiqadi. Hozircha coin yig‘ib turing: ular yo‘qolmaydi va sovg‘alar chiqqanda hammasi hisobga olinadi.</div>
        <Link className="btn gold" href="/"><Ic n="flame" s={18} />Coin yig‘ishni davom ettirish</Link></div>}
      {d.mine.length ? <><div className="sec"><h2>Mening so‘rovlarim</h2></div><div className="card list" style={{ padding: '4px 14px' }}>{d.mine.map((r) => (
        <div key={r.id} className="li"><div className="grow"><b>{r.title}</b><div className="tiny mute">{`${when(r.created)} · ${r.cost} coin`}</div>{r.admin_note ? <div className="small" style={{ marginTop: 3 }}>{r.admin_note}</div> : null}</div>
          <span className={'pill ' + ST[r.status][0]}>{ST[r.status][1]}</span></div>))}</div></> : null}
    </main>
    {open ? <Order p={open} d={d} f={info(open)} onClose={() => setOpen(null)} onDone={async () => { setOpen(null); await refresh(); await reload(); }} /> : null}
    <Nav active="/profil" />
  </>;
}

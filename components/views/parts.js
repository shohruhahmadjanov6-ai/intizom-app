'use client';
// Bir nechta ekranda ishlatiladigan kartalar: onlayn dars, challenge
import Link from 'next/link';
import { api, hm, MON, toast, untilText } from '@/lib/client/core';
import { Ic } from '@/components/ui';

export const UNIT = { habit: 'kun', focus: 'daq', subs: 'vazifa', own: 'ish', streak: 'kun', friends: 'do‘st' };
export const catCls = (c) => ({ 'Sog‘liq': 'warm', 'O‘qish': 'blue', 'Til': 'violet', 'Fokus': '', 'Odat': 'gold', 'Do‘stlar': 'pink' })[c] || '';

export function lessonWhen(l) {
  const d = new Date(l.starts), e = new Date(l.starts + l.minutes * 60000);
  const day = d.toDateString() === new Date().toDateString() ? 'Bugun' : d.toDateString() === new Date(Date.now() + 864e5).toDateString() ? 'Ertaga' : `${d.getDate()}-${MON[d.getMonth()]}`;
  return `${day}, ${hm(d)}–${hm(e)}`;
}

export function LessonCard({ l }) {
  const live = l.state === 'live';
  const join = live && l.link
    ? <a className={'btn sm' + (l.attended ? ' soft' : '')} href={l.link} target="_blank" rel="noopener" onClick={() => {
        api('POST', `/api/lessons/${l.id}/join`).then((r) => { if (r.coins) toast(`Darsga qo‘shildingiz · +${r.coins} coin`, true); }).catch((e) => toast(e.message)); }}>
        <Ic n="video" s={16} />{l.attended ? 'Qaytish' : 'Qo‘shilish'}</a>
    : <span className="pill" title={'Xona ' + untilText(l.starts - 15 * 60000) + ' ochiladi'}><Ic n="lock" s={13} />{l.starts - Date.now() < 2 * 3600e3 ? untilText(l.starts - 15 * 60000).replace(' daqiqadan keyin', ' daq') : 'Kutilmoqda'}</span>;
  return (
    <div className={'card lesson row' + (live ? ' live' : '')}>
      <span className={'tile ' + (live ? '' : 'blue')}><Ic n="video" s={22} /></span>
      <div className="grow">
        {live ? <div className="livetag"><span className="dot" />JONLI</div> : null}
        <b>{l.title}</b>
        <div className="meta"><span>{l.teacher}</span><span className="mi"><Ic n="clock" s={13} />{lessonWhen(l)}</span>{live && !l.attended ? <span className="mi gold"><Ic n="coin" s={13} />+10</span> : null}</div>
      </div>
      {join}
    </div>
  );
}

export function ChMini({ c }) {
  return (
    <Link className="card chmini" href={'/challenge/' + c.id}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className={'tile sm ' + catCls(c.cat)}><Ic n={c.icon} s={18} /></span>
        {c.done ? <span className="pill gold"><Ic n="gift" s={12} />Oling</span> : c.today ? <span className="pill ok"><Ic n="check" s={12} />bugun</span> : <span className="tiny mute b">{c.pct + '%'}</span>}
      </div>
      <b className="cht">{c.title}</b><div className="bar"><i style={{ width: c.pct + '%' }} /></div><div className="tiny mute">{`${c.progress} / ${c.target} ${UNIT[c.kind]}`}</div>
    </Link>
  );
}

export function ChCard({ c }) {
  const state = c.claimed ? <span className="pill ok"><Ic n="check" s={13} />Yakunlandi</span> : c.done && c.joined ? <span className="pill gold"><Ic n="gift" s={13} />Mukofotni oling</span>
    : c.joined ? <span className="pill violet">{`${c.pct}%`}</span> : <span className="pill gold"><Ic n="coin" s={13} />{'+' + c.reward}</span>;
  return (
    <Link className={'card chcard' + (c.joined && !c.claimed ? ' on' : '') + (c.claimed ? ' fin' : '')} href={'/challenge/' + c.id}>
      <div className="row"><span className={'tile ' + catCls(c.cat)}><Ic n={c.icon} s={22} /></span><div className="grow"><div className="tiny mute b caps">{c.cat}</div><b className="cht">{c.title}</b></div></div>
      <div className="small mute chd">{c.desc}</div>
      {c.joined && !c.claimed ? <div className="bar"><i style={{ width: c.pct + '%' }} /></div> : null}
      <div className="row small" style={{ justifyContent: 'space-between', marginTop: 'auto' }}>
        <span className="mute">{c.joined ? `${c.progress} / ${c.target} ${UNIT[c.kind]}` : `${c.target} ${UNIT[c.kind]} · ${c.people ? c.people + ' kishi' : 'birinchi bo‘ling'}`}</span>{state}
      </div>
    </Link>
  );
}

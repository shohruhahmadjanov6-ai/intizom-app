'use client';
// Foydalanuvchi sessiyasi va ilova qobig'i (kirmagan bo'lsa kirish oynasi, pastki menyu).
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { api, ss } from '@/lib/client/core';
import { Av, Effects, Ic, Toaster } from '@/components/ui';
import Auth from '@/components/views/Auth';

const Ctx = createContext(null);
export const useSession = () => useContext(Ctx);

export function AppShell({ children }) {
  const [me, setMe] = useState(null); const [status, setStatus] = useState('loading');
  const pathname = usePathname();
  const refresh = useCallback(async () => {
    try { const m = await api('GET', '/api/me'); setMe(m); setStatus('in'); return m; } catch (e) { setMe(null); setStatus('out'); throw e; }
  }, []);
  useEffect(() => {
    // Taklif havolalari: ro'yxatdan o'tgandan keyin ham eslab qolinadi
    const m = pathname.match(/^\/(ulanish|taklif)\/([A-Za-z0-9]{4,12})/);
    if (m && m[1] === 'ulanish') ss('iz_join', m[2].toUpperCase());
    if (m && m[1] === 'taklif') ss('iz_ref', m[2].toUpperCase());
    refresh().catch(() => {});
    const out = () => { setMe(null); setStatus('out'); };
    window.addEventListener('iz:logout', out);
    const t = setInterval(() => { if (document.visibilityState === 'visible') api('GET', '/api/me').then(setMe).catch(() => {}); }, 60000);
    return () => { window.removeEventListener('iz:logout', out); clearInterval(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if ((pathname.startsWith('/ulanish/') || pathname.startsWith('/taklif/')) && status === 'out') ss('iz_mode', 'reg'); }, [pathname, status]);

  let body;
  if (status === 'loading') body = <div className="boot">INTIZOM</div>;
  else if (status === 'out') body = <Auth onDone={refresh} />;
  else body = children;
  return (
    <Ctx.Provider value={{ me, refresh, setMe }}>
      <div id="app" aria-live="polite">{body}</div>
      <Toaster />
      <Effects refCode={me && me.ref} />
    </Ctx.Provider>
  );
}

/** Rolga qarab sahifani cheklash: noto'g'ri rol bo'lsa boshqa joyga yuboradi */
export function useRole(need, redirect) {
  const { me } = useSession(); const router = useRouter();
  const teacher = me && me.user.role === 'teacher';
  const ok = need === 'teacher' ? teacher : need === 'student' ? !teacher : true;
  useEffect(() => { if (me && !ok) router.replace(redirect || (teacher ? '/xabarlar' : '/')); }, [me, ok, redirect, router, teacher]);
  return ok;
}

export function Nav({ active: act }) {
  const { me } = useSession();
  const u = me && me.user; if (!u) return null;
  const items = u.role === 'teacher'
    ? [['/xabarlar', 'inbox', 'Xabarlar', me.unread], ['/guruhlar', 'users', 'Guruhlar'], ['/vazifa', 'plus', 'Vazifa'], ['/darslar', 'video', 'Darslar'], ['/chat', 'chat', 'Chatlar'], ['/profil', 'user', 'Profil']]
    : [['/', 'today', 'Bugun'], ['/challenge', 'target', 'Challenge'], ['/chat', 'chat', 'Ustoz', me.unread], ['/reyting', 'trophy', 'Reyting'], ['/profil', 'user', 'Profil']];
  const active = (href) => href === act;
  return (
    <nav className="nav" aria-label="Bo‘limlar">
      <div className="side-brand"><span className="logo"><Ic n="check" s={18} /></span>INTIZOM</div>
      <div className="nav-in">
        {items.map(([href, ico, label, badge]) => (
          <Link key={href} href={href} className={active(href) ? 'on' : undefined} aria-current={active(href) ? 'page' : undefined}>
            <span className="ico"><Ic n={ico} s={22} /></span><span className="lbl">{label}</span>{badge ? <span className="badge">{badge}</span> : null}
          </Link>
        ))}
      </div>
      <div className="side-foot"><Av name={u.name} id={u.id} av={u.av} size={34} /><div className="grow"><b>{u.name}</b><div className="tiny mute">{u.role === 'teacher' ? 'Ustoz ✓' : `${u.coins} coin · ${(u.level || {}).n || 1}-daraja`}</div></div></div>
    </nav>
  );
}

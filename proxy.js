import { NextResponse } from 'next/server';

// Admin panel yashirin manzilda. Ichki sahifa /kp ga to'g'ridan-to'g'ri kirib bo'lmaydi.
// ADMIN_CODE muhitda bo'lsa: ADMIN_PATH (yoki /boshqaruv). Bo'lmasa: /sozlash da yaratilgan /panel-xxxxxxxxxxxxxxxx
// (manzil haqiqiyligini /kp sahifasi bazadan tekshiradi).
const ENV_ADMIN = !!process.env.ADMIN_CODE;
const ADMIN_PATH = (() => { const p = '/' + String(process.env.ADMIN_PATH || '/boshqaruv').replace(/^\/+|\/+$/g, ''); return p === '/' ? '/boshqaruv' : p; })();
const isAdminPath = (p) => (ENV_ADMIN ? p === ADMIN_PATH || p === ADMIN_PATH + '/' : /^\/panel-[0-9a-f]{16}\/?$/.test(p));

// Ichki belgi: server sirlaridan hosil qilinadi (tashqaridan bilib bo'lmaydi)
async function adminKey() {
  const secret = process.env.ADMIN_CODE || process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kp:' + secret));
  return Buffer.from(d).toString('hex');
}

export async function proxy(request) {
  const { pathname } = request.nextUrl;
  let rewrite = null; const key = await adminKey();
  if (isAdminPath(pathname)) rewrite = new URL('/kp', request.url);
  // /kp ga faqat yashirin manzildan qayta yo'naltirilgan so'rov o'tadi (proxy ichki so'rovda ham ishlaydi)
  const inner = pathname === '/kp' || pathname.startsWith('/kp/');
  if (inner && request.headers.get('x-iz-admin') !== key) return new NextResponse('Topilmadi', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' blob: data:", "media-src 'self' blob:", `connect-src 'self'${dev ? ' ws:' : ''}`,
    "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
  ].join('; ');
  const headers = new Headers(request.headers);
  // Ichki admin sahifasi faqat yashirin manzil orqali ochiladi: belgini tashqaridan qo'yib bo'lmaydi
  if (!inner) { headers.delete('x-iz-admin'); headers.delete('x-iz-admin-path'); }
  if (rewrite) { headers.set('x-iz-admin', key); headers.set('x-iz-admin-path', pathname); }
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', csp);
  const res = rewrite ? NextResponse.rewrite(rewrite, { request: { headers } }) : NextResponse.next({ request: { headers } });
  res.headers.set('Content-Security-Policy', csp);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'same-origin');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  if (rewrite) res.headers.set('Cache-Control', 'no-store');
  return res;
}

export const config = {
  matcher: [{ source: '/((?!api|_next/static|_next/image|favicon.ico|icon.svg|healthz|robots.txt).*)' }],
};

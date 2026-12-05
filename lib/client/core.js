'use client';
// Brauzer tomoni uchun umumiy yordamchilar: API, sana, saqlash.

export const COLORS = ['#7cb6ff', '#c3a6ff', '#f0a37a', '#a2e6c3', '#e8d48a', '#f29bc4', '#6fd6d0'];
export const PROOF = { photo: ['camera', 'Rasm'], voice: ['mic', 'Ovoz'], file: ['clip', 'Fayl'], text: ['pen', 'Matn'], link: ['link', 'Havola'], any: ['spark', 'Istalgan'] };
export const LV_NAMES = ['Boshlovchi', 'Harakatda', 'Barqaror', 'Intizomli', 'Usta', 'Namuna'];
export const LV_FROM = [0, 300, 1000, 2500, 5000, 10000];

export const ss = (key, val) => { try { if (val === undefined) return sessionStorage.getItem(key); if (val === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, val); } catch { return null; } return null; };
export const ls = (key, val) => { try { if (val === undefined) return localStorage.getItem(key); localStorage.setItem(key, val); } catch { return null; } return null; };

/** Server API. 401 bo'lsa butun ilova kirish oynasiga qaytadi. */
export async function api(method, url, body, raw) {
  const opt = { method, headers: { 'X-Intizom': '1' }, credentials: 'same-origin' };
  if (raw) { opt.body = raw.blob; opt.headers['Content-Type'] = raw.type; opt.headers['X-File-Name'] = encodeURIComponent(raw.name || ''); }
  else if (body !== undefined) { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
  let r; try { r = await fetch(url, opt); } catch { throw new Error('Internet bilan aloqa yo‘q'); }
  let data = {}; try { data = await r.json(); } catch { /* bo'sh */ }
  if (r.status === 401 && !url.startsWith('/api/login')) window.dispatchEvent(new Event('iz:logout'));
  if (!r.ok) throw new Error(data.error || 'Xato yuz berdi');
  return data;
}

export function toast(text, coin) { window.dispatchEvent(new CustomEvent('iz:toast', { detail: { text, coin } })); }

export const color = (id) => COLORS[Number(id) % COLORS.length];
export const MON = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const WD = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
export const p2 = (n) => String(n).padStart(2, '0');
export const hm = (d) => p2(d.getHours()) + ':' + p2(d.getMinutes());
export const greet = () => { const hr = new Date().getHours(); return hr < 5 ? 'Xayrli tun' : hr < 12 ? 'Xayrli tong' : hr < 18 ? 'Xayrli kun' : 'Xayrli kech'; };
export const dayName = (d) => `${WD[d.getDay()]}, ${d.getDate()}-${MON[d.getMonth()]}`;
export function when(ts) {
  if (!ts) return ''; const d = new Date(ts), n = new Date();
  if (d.toDateString() === n.toDateString()) return hm(d);
  return `${d.getDate()}-${MON[d.getMonth()]} ${hm(d)}`;
}
export function dueText(ts) {
  if (!ts) return 'muddatsiz'; const left = ts - Date.now();
  if (left < 0) return 'muddati o‘tdi';
  if (new Date(ts).toDateString() === new Date().toDateString()) return 'bugun ' + hm(new Date(ts)) + ' gacha';
  return when(ts) + ' gacha';
}
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Nusxa olindi ✓'); return true; } catch { toast('Nusxa olinmadi, qo‘lda belgilang'); return false; }
}
export function shareTg(text, ref) {
  window.open('https://t.me/share/url?url=' + encodeURIComponent(location.origin + (ref ? '/r/' + ref : '')) + '&text=' + encodeURIComponent(text), '_blank', 'noopener');
}
export function applyTheme(k) {
  const t = k === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : k;
  document.documentElement.setAttribute('data-theme', t);
}
export function untilText(ts) { const m = Math.max(0, Math.round((ts - Date.now()) / 60000)); return m < 60 ? `${m} daqiqadan keyin` : m < 1440 ? `${Math.floor(m / 60)} soat ${m % 60} daqiqadan keyin` : `${Math.floor(m / 1440)} kundan keyin`; }

/** Rasmni yuborishdan oldin kichraytirish (1600px, JPEG) */
export async function shrinkImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 900 * 1024 || !window.createImageBitmap) return file;
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
    return blob && blob.size < file.size ? new File([blob], 'rasm.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
export async function upload(file) {
  const f = await shrinkImage(file);
  const type = (f.type || '').split(';')[0] || 'application/octet-stream';
  if (f.size > 15 * 1024 * 1024) throw new Error('Fayl juda katta (15 MB gacha)');
  return api('POST', '/api/upload', undefined, { blob: f, type, name: f.name });
}

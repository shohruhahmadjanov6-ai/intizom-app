// INTIZOM server qismi: API mantiqi (Next.js Route Handler orqali chaqiriladi).
// Ma'lumotlar: PostgreSQL (pg; Vercel'da Neon), fayllar: Vercel Blob (private) yoki DATA_DIR/uploads.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import { put as blobPut, get as blobGet, del as blobDel } from '@vercel/blob';
import { findGoal, habitsOf, goalTitle, stagePlan, MONTHS, MINUTES } from '../goals.js';

const ROOT = process.cwd();
const CFG = {
  port: Number(process.env.PORT || 8080),
  host: process.env.HOST || '127.0.0.1',
  // Vercel'da faqat /tmp yoziladi (vaqtinchalik: sinov uchun yetarli, doimiy saqlash uchun emas)
  dataDir: process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/intizom' : path.join(ROOT, 'data')),
  adminCode: process.env.ADMIN_CODE || '',
  adminPath: normPath(process.env.ADMIN_PATH || '/boshqaruv'),
  adminTelegram: (process.env.ADMIN_TELEGRAM || '').replace(/^@/, ''),
  // Vercel'da (HTTPS) standart yoqilgan; COOKIE_SECURE=0 bilan o'chiriladi
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === '1' : !!process.env.VERCEL,
  tzMin: Number(process.env.TZ_OFFSET_MIN || 300),
  // Vercel funksiyasi so'rov hajmi 4.5 MB bilan cheklangan
  maxUpload: (process.env.VERCEL ? 4 : 15) * 1024 * 1024,
};
function normPath(p) { p = '/' + String(p).replace(/^\/+|\/+$/g, ''); return p === '/' ? '/boshqaruv' : p; }

const LIMITS = { groups: 10, taskCoinsMax: 100, selfCoinsPerDay: 60, habitCoin: 3, streakBonus: 25, ownTaskCoin: 5, joinBonus: 20,
  refNew: 100, refJoin: 200, refActive: 300, refActiveDays: 3, maxFiles: 5, lessonCoin: 10, lessonEarlyMin: 15, habitMiniCoin: 1, milestones: 12 };
// Darajalar: umrbod yig'ilgan coin bo'yicha (sarflansa ham tushmaydi)
const LEVELS = [[0, 'Boshlovchi'], [300, 'Harakatda'], [1000, 'Barqaror'], [2500, 'Intizomli'], [5000, 'Usta'], [10000, 'Namuna']];
function levelOf(total) {
  let i = 0; while (i + 1 < LEVELS.length && total >= LEVELS[i + 1][0]) i++;
  const next = LEVELS[i + 1];
  return { n: i + 1, name: LEVELS[i][1], total, from: LEVELS[i][0], next: next ? next[0] : null, nextName: next ? next[1] : null,
    pct: next ? Math.round(100 * (total - LEVELS[i][0]) / (next[0] - LEVELS[i][0])) : 100 };
}
// 20 ta challenge. kind: habit (har kuni belgilash), focus (daqiqa), subs (isbotli topshiriq), own (rejadagi ish), streak (seriya), friends (taklif)
const CHALLENGES = [
  ['sport7', 'habit', 7, 70, 'flame', 'Sog‘liq', '7 kun ertalabki mashq', 'Har kuni kamida 15 daqiqa jismoniy mashq.'],
  ['read21', 'habit', 21, 250, 'book', 'O‘qish', '21 kun kitob', 'Har kuni 20 daqiqa yoki 15 bet kitob o‘qing.'],
  ['words30', 'habit', 30, 400, 'spark', 'Til', '30 kun: kuniga 10 ta so‘z', 'Chet tilidan har kuni 10 ta yangi so‘z yodlang.'],
  ['early14', 'habit', 14, 150, 'sun', 'Odat', '14 kun erta turish', 'Har kuni soat 6:30 gacha turing.'],
  ['nophone10', 'habit', 10, 120, 'phone', 'Fokus', '10 kun: telefonsiz 1 soat', 'Kuniga 1 soat telefonni boshqa xonada qoldiring.'],
  ['water30', 'habit', 30, 300, 'leaf', 'Sog‘liq', '30 kun: 2 litr suv', 'Har kuni kamida 2 litr suv iching.'],
  ['dtm21', 'habit', 21, 300, 'target', 'O‘qish', '21 kun DTM testi', 'Har kuni 10 ta test yeching va natijani yozing.'],
  ['journal14', 'habit', 14, 150, 'pen', 'Odat', '14 kun kundalik', 'Har kecha kun haqida 5 qator yozing.'],
  ['nosugar7', 'habit', 7, 80, 'leaf', 'Sog‘liq', '7 kun shirinliksiz', 'Bir hafta shirinlik va gazli ichimliksiz.'],
  ['skill30', 'habit', 30, 350, 'cap', 'O‘qish', '30 kun yangi ko‘nikma', 'Har kuni 15 daqiqa yangi ko‘nikma: dasturlash, chizish, musiqa.'],
  ['speak14', 'habit', 14, 200, 'mic', 'Til', '14 kun speaking', 'Har kuni 2 daqiqa chet tilida gapirib, ovozga yozing.'],
  ['steps21', 'habit', 21, 220, 'flame', 'Sog‘liq', '21 kun: 8 000 qadam', 'Har kuni kamida 8 000 qadam yuring.'],
  ['focus300', 'focus', 300, 150, 'clock', 'Fokus', 'Fokus 300', 'Jami 5 soat chalg‘imasdan fokus taymer bilan ishlang.'],
  ['focus1200', 'focus', 1200, 500, 'clock', 'Fokus', 'Fokus marafoni', 'Jami 20 soat fokus. Imtihonga tayyorlanayotganlar uchun.'],
  ['subs10', 'subs', 10, 150, 'camera', 'O‘qish', '10 ta isbotli vazifa', 'Ustozingizga 10 ta vazifani isbot bilan topshiring.'],
  ['subs30', 'subs', 30, 400, 'camera', 'O‘qish', '30 ta isbotli vazifa', 'Bir oyda 30 ta vazifani isbot bilan topshiring.'],
  ['own20', 'own', 20, 120, 'check', 'Odat', '20 ta ish bajarish', 'Rejangizdagi 20 ta bir martalik ishni bajaring.'],
  ['streak7', 'streak', 7, 100, 'flame', 'Odat', '7 kunlik seriya', 'Ketma-ket 7 kun kamida bitta ishni bajaring.'],
  ['streak30', 'streak', 30, 500, 'flame', 'Odat', '30 kunlik seriya', 'Bir oy uzilishsiz. Eng kuchli intizom belgisi.'],
  ['friends3', 'friends', 3, 300, 'users', 'Do‘stlar', '3 do‘stni olib keling', '3 do‘stingiz taklif havolangiz bilan qo‘shilsin.'],
].map(([id, kind, target, reward, icon, cat, title, desc]) => ({ id, kind, target, reward, icon, cat, title, desc }));
const CH = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));
const FOCUS_MIN = [15, 25, 50, 90];
const GRADE_FACTOR = { 5: 1, 4: 0.8, 3: 0.5, 2: 0 };
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif',
  'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/m4a', 'audio/aac', 'audio/wav', 'audio/x-wav',
  'video/mp4', 'video/webm', 'video/quicktime', 'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']);
const INLINE_MIME = /^(image\/(jpeg|png|webp|gif)|audio\/|video\/|application\/pdf)/;

// ---------- ma'lumotlar bazasi (PostgreSQL: Vercel'da Neon) ----------
// Ulanish: DATABASE_URL (Vercel Neon integratsiyasi o'zi qo'yadi). Fayllar: BLOB_READ_WRITE_TOKEN bo'lsa Vercel Blob, aks holda DATA_DIR/uploads.
pg.types.setTypeParser(20, (v) => Number(v));      // bigint (COUNT, SUM, id, vaqt) -> Number
pg.types.setTypeParser(1700, (v) => Number(v));    // numeric (AVG, SUM(bigint)) -> Number
const DB_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
function makePool() {
  if (!DB_URL) throw new Error('DATABASE_URL o‘rnatilmagan');
  const local = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(DB_URL);
  return new pg.Pool({ connectionString: DB_URL, max: Number(process.env.DB_POOL_MAX || 5), idleTimeoutMillis: 10000,
    ssl: local || process.env.DB_SSL === '0' ? false : { rejectUnauthorized: false } });
}
const getPool = () => globalThis.__izPool || (globalThis.__izPool = makePool());
const ID_TABLES = new Set(['users', 'groups_', 'invites', 'tasks', 'items', 'submissions', 'messages', 'coin_log', 'announcements', 'focus', 'lessons', 'gifts', 'gift_orders', 'goals', 'milestones']);
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, pin_hash TEXT NOT NULL,
  role TEXT NOT NULL, wants_teacher INTEGER NOT NULL DEFAULT 0, coins INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0,
  created BIGINT NOT NULL, last_seen BIGINT, total_earned INTEGER NOT NULL DEFAULT 0, ref_code TEXT, ref_by BIGINT, ref_paid INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS admin_sessions(token_hash TEXT PRIMARY KEY, expires BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS teacher_codes(code TEXT PRIMARY KEY, note TEXT, created BIGINT NOT NULL, expires BIGINT NOT NULL, used_by BIGINT REFERENCES users(id), used_at BIGINT);
CREATE TABLE IF NOT EXISTS groups_(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, teacher_id BIGINT NOT NULL REFERENCES users(id), name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, created BIGINT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS members(group_id BIGINT NOT NULL REFERENCES groups_(id), user_id BIGINT NOT NULL REFERENCES users(id), joined BIGINT NOT NULL, PRIMARY KEY(group_id,user_id));
CREATE TABLE IF NOT EXISTS invites(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, group_id BIGINT NOT NULL REFERENCES groups_(id), phone TEXT NOT NULL, created BIGINT NOT NULL, status TEXT NOT NULL DEFAULT 'pending');
CREATE TABLE IF NOT EXISTS tasks(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, group_id BIGINT NOT NULL REFERENCES groups_(id), teacher_id BIGINT NOT NULL REFERENCES users(id), title TEXT NOT NULL,
  details TEXT, proof TEXT NOT NULL, coins INTEGER NOT NULL, due BIGINT, created BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS items(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), title TEXT NOT NULL, kind TEXT NOT NULL, done_day TEXT, created BIGINT NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS habit_logs(item_id BIGINT NOT NULL REFERENCES items(id), day TEXT NOT NULL, PRIMARY KEY(item_id,day));
CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY, owner_id BIGINT NOT NULL REFERENCES users(id), mime TEXT NOT NULL, size INTEGER NOT NULL, name TEXT, created BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS submissions(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, task_id BIGINT NOT NULL REFERENCES tasks(id), user_id BIGINT NOT NULL REFERENCES users(id), kind TEXT NOT NULL,
  body TEXT, file_id TEXT REFERENCES files(id), late INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', grade INTEGER, coins INTEGER NOT NULL DEFAULT 0, created BIGINT NOT NULL, graded_at BIGINT, day TEXT NOT NULL,
  note TEXT, seen_at BIGINT);
CREATE TABLE IF NOT EXISTS messages(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, teacher_id BIGINT NOT NULL REFERENCES users(id), student_id BIGINT NOT NULL REFERENCES users(id), sender_id BIGINT NOT NULL REFERENCES users(id),
  body TEXT, file_id TEXT REFERENCES files(id), submission_id BIGINT REFERENCES submissions(id), created BIGINT NOT NULL, read_at BIGINT);
CREATE TABLE IF NOT EXISTS coin_log(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), amount INTEGER NOT NULL, reason TEXT NOT NULL, ref TEXT, day TEXT NOT NULL, self INTEGER NOT NULL DEFAULT 0, created BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS announcements(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, body TEXT NOT NULL, audience TEXT NOT NULL, created BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_msg ON messages(teacher_id, student_id, id);
CREATE INDEX IF NOT EXISTS ix_sub_task ON submissions(task_id, user_id);
CREATE INDEX IF NOT EXISTS ix_coin ON coin_log(user_id, day);
CREATE TABLE IF NOT EXISTS focus(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), minutes INTEGER NOT NULL, label TEXT, started BIGINT NOT NULL, ended BIGINT, coins INTEGER NOT NULL DEFAULT 0, day TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS user_challenges(user_id BIGINT NOT NULL REFERENCES users(id), ch_id TEXT NOT NULL, joined BIGINT NOT NULL, item_id BIGINT, claimed_at BIGINT, PRIMARY KEY(user_id, ch_id));
CREATE TABLE IF NOT EXISTS lessons(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, teacher_id BIGINT NOT NULL REFERENCES users(id), title TEXT NOT NULL, starts BIGINT NOT NULL, minutes INTEGER NOT NULL, link TEXT NOT NULL, note TEXT, cancelled INTEGER NOT NULL DEFAULT 0, created BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS lesson_groups(lesson_id BIGINT NOT NULL REFERENCES lessons(id), group_id BIGINT NOT NULL REFERENCES groups_(id), PRIMARY KEY(lesson_id, group_id));
CREATE TABLE IF NOT EXISTS lesson_att(lesson_id BIGINT NOT NULL REFERENCES lessons(id), user_id BIGINT NOT NULL REFERENCES users(id), joined BIGINT NOT NULL, PRIMARY KEY(lesson_id, user_id));
CREATE TABLE IF NOT EXISTS gifts(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, title TEXT NOT NULL, descr TEXT, cost INTEGER NOT NULL, stock INTEGER, active INTEGER NOT NULL DEFAULT 1, created BIGINT NOT NULL,
  min_days INTEGER NOT NULL DEFAULT 0, cat TEXT, image TEXT);
CREATE TABLE IF NOT EXISTS gift_orders(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, gift_id BIGINT NOT NULL REFERENCES gifts(id), user_id BIGINT NOT NULL REFERENCES users(id), cost INTEGER NOT NULL, contact TEXT, status TEXT NOT NULL DEFAULT 'pending', admin_note TEXT, created BIGINT NOT NULL, done_at BIGINT);
CREATE TABLE IF NOT EXISTS submission_files(sub_id BIGINT NOT NULL REFERENCES submissions(id), file_id TEXT NOT NULL REFERENCES files(id), PRIMARY KEY(sub_id, file_id));
CREATE UNIQUE INDEX IF NOT EXISTS ix_ref ON users(ref_code);
CREATE INDEX IF NOT EXISTS ix_coin_ref ON coin_log(user_id, ref);
CREATE INDEX IF NOT EXISTS ix_members_user ON members(user_id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT;
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL, created BIGINT NOT NULL);
-- 2026-12: maqsadlar, oraliq bosqichlar, odatning kichik versiyasi va seriyani muzlatish
CREATE TABLE IF NOT EXISTS goals(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id), cat TEXT NOT NULL, gkey TEXT NOT NULL,
  subject TEXT, title TEXT NOT NULL, now_level TEXT, target TEXT NOT NULL, months INTEGER NOT NULL, deadline BIGINT NOT NULL, why TEXT, minutes INTEGER,
  active INTEGER NOT NULL DEFAULT 1, created BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_goals_user ON goals(user_id, active);
CREATE TABLE IF NOT EXISTS milestones(id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY, goal_id BIGINT NOT NULL REFERENCES goals(id), title TEXT NOT NULL,
  due BIGINT, done_at BIGINT, ord INTEGER NOT NULL DEFAULT 0, created BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_ms_goal ON milestones(goal_id);
CREATE TABLE IF NOT EXISTS freezes(user_id BIGINT NOT NULL REFERENCES users(id), day TEXT NOT NULL, created BIGINT NOT NULL, PRIMARY KEY(user_id, day));
ALTER TABLE items ADD COLUMN IF NOT EXISTS goal_id BIGINT;
ALTER TABLE items ADD COLUMN IF NOT EXISTS mini TEXT;
ALTER TABLE habit_logs ADD COLUMN IF NOT EXISTS mini INTEGER NOT NULL DEFAULT 0;
`;
// Bir martalik ma'lumot tuzatishlari (settings dagi belgi bilan, qayta ishlamaydi)
async function migrate(c) {
  // 2026-12: do'st taklifi +200 endi ro'yxatdan o'tishda beriladi. Avval "birinchi ish"ni kutib olmay qolganlarga beriladi.
  await c.query('BEGIN');
  try {
    const m = await c.query("INSERT INTO settings(key,value,created) VALUES('mig_ref_join_200','1',$1) ON CONFLICT (key) DO NOTHING", [Date.now()]);
    if (m.rowCount) {
      const d = new Date(Date.now() + CFG.tzMin * 60000).toISOString().slice(0, 10);
      const due = (await c.query(`SELECT u.id, u.ref_by FROM users u WHERE u.ref_by IS NOT NULL AND u.ref_paid=0
        AND NOT EXISTS(SELECT 1 FROM coin_log l WHERE l.ref='refj' || u.id)`)).rows;
      for (const f of due) {
        await c.query('INSERT INTO coin_log(user_id,amount,reason,ref,day,self,created) VALUES($1,$2,$3,$4,$5,0,$6)', [f.ref_by, LIMITS.refJoin, 'ref_join', 'refj' + f.id, d, Date.now()]);
        await c.query('UPDATE users SET coins=coins+$1, total_earned=total_earned+$1 WHERE id=$2', [LIMITS.refJoin, f.ref_by]);
        await c.query('UPDATE users SET ref_paid=1 WHERE id=$1', [f.id]);
      }
      if (due.length) console.log(`Do'st taklifi: ${due.length} ta yetmagan +${LIMITS.refJoin} coin berildi`);
    }
    await c.query('COMMIT');
  } catch (e) { await c.query('ROLLBACK'); throw e; }
}
// Bitta jarayonda sxema bir marta yaratiladi (bir vaqtda ishga tushgan nusxalar uchun advisory lock)
async function initDb() {
  const c = await getPool().connect();
  try { await c.query('SELECT pg_advisory_lock(727001)'); try { await c.query(SCHEMA); await migrate(c); } finally { await c.query('SELECT pg_advisory_unlock(727001)'); } }
  finally { c.release(); }
}
let dbReady = globalThis.__izReady || null;
function ensureDb() {
  if (!dbReady) dbReady = globalThis.__izReady = initDb().catch((e) => { dbReady = globalThis.__izReady = null; throw e; });
  return dbReady;
}
// SQLite uslubidagi ? belgilarini $1, $2 ... ga aylantiradi (SQL matnlarida ? belgisi ishlatilmaydi)
const sqlCache = new Map();
function pgSql(sql) {
  let r = sqlCache.get(sql); if (r) return r;
  let i = 0; r = sql.replace(/\?/g, () => '$' + (++i));
  const m = /^\s*INSERT\s+INTO\s+(\w+)/i.exec(r);
  if (m && ID_TABLES.has(m[1]) && !/RETURNING/i.test(r)) r += ' RETURNING id';
  sqlCache.set(sql, r); return r;
}
const txStore = new AsyncLocalStorage();
async function exec(sql, a) { const c = txStore.getStore() || getPool(); return c.query(pgSql(sql), a); }
async function one(sql, ...a) { return (await exec(sql, a)).rows[0]; }
async function all(sql, ...a) { return (await exec(sql, a)).rows; }
async function run(sql, ...a) { const r = await exec(sql, a); return { changes: r.rowCount, lastInsertRowid: r.rows[0] ? r.rows[0].id : undefined }; }
async function tx(fn) {
  if (txStore.getStore()) return fn();
  const c = await getPool().connect();
  try {
    await c.query('BEGIN');
    const r = await txStore.run(c, fn);
    await c.query('COMMIT'); return r;
  } catch (e) { try { await c.query('ROLLBACK'); } catch {} throw e; }
  finally { c.release(); }
}

// ---------- fayllar: Vercel Blob (private) yoki mahalliy disk ----------
const USE_BLOB = !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const UP_DIR = path.join(CFG.dataDir, 'uploads');
async function saveFile(id, buf, mime) {
  if (USE_BLOB) { await blobPut('uploads/' + id, buf, { access: 'private', contentType: mime, addRandomSuffix: false, allowOverwrite: true }); return; }
  await fs.promises.mkdir(UP_DIR, { recursive: true }); await fs.promises.writeFile(path.join(UP_DIR, id), buf);
}
async function removeFile(id) {
  try { if (USE_BLOB) await blobDel('uploads/' + id); else await fs.promises.unlink(path.join(UP_DIR, id)); } catch {}
}
// Fayl oqimi (Web ReadableStream) yoki null
async function openFile(id) {
  if (USE_BLOB) { const r = await blobGet('uploads/' + id, { access: 'private' }).catch(() => null); return r && r.statusCode === 200 ? { stream: r.stream, size: r.blob.size } : null; }
  const p = path.join(UP_DIR, id); try { const st = await fs.promises.stat(p); return { stream: Readable.toWeb(fs.createReadStream(p)), size: st.size }; } catch { return null; }
}

// ---------- yordamchilar ----------
const now = () => Date.now();
const today = (t = now()) => new Date(t + CFG.tzMin * 60000).toISOString().slice(0, 10);
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const token = () => crypto.randomBytes(32).toString('base64url');
const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rcode = (n) => Array.from(crypto.randomBytes(n), (b) => ALPH[b % 32]).join('');
function hashPin(pin) { const salt = crypto.randomBytes(16); return salt.toString('hex') + ':' + crypto.scryptSync(String(pin), salt, 32).toString('hex'); }
function checkPin(pin, stored) {
  const [s, h] = String(stored).split(':');
  const got = crypto.scryptSync(String(pin), Buffer.from(s, 'hex'), 32);
  return crypto.timingSafeEqual(got, Buffer.from(h, 'hex'));
}
function normPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  if (d.length < 10 || d.length > 15) return null;
  return '+' + d;
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (msg) => { throw new HttpError(400, msg); };
function str(v, max, name, opt) {
  if (v == null || v === '') { if (opt) return null; bad(name + ' kerak'); }
  v = String(v).trim(); if (!v && !opt) bad(name + ' kerak');
  if (v.length > max) bad(name + ' juda uzun');
  return v || null;
}
const limits = globalThis.__izLimits || (globalThis.__izLimits = new Map());
function rateLimit(key, max, windowMs) {
  const t = now(); let e = limits.get(key);
  if (!e || e.reset < t) { e = { n: 0, reset: t + windowMs }; limits.set(key, e); }
  if (++e.n > max) throw new HttpError(429, 'Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.');
}
if (!globalThis.__izTimer) globalThis.__izTimer = setInterval(async () => { const t = now(); for (const [k, e] of limits) if (e.reset < t) limits.delete(k);
  try { await ensureDb(); await run('DELETE FROM sessions WHERE expires<?', t); await run('DELETE FROM admin_sessions WHERE expires<?', t); } catch (e) { console.error(e); } }, 600000).unref();

function parseCookies(req) {
  const out = {}; for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  } return out;
}
function isSecure(req) { return CFG.cookieSecure || req.headers['x-forwarded-proto'] === 'https'; }
function setCookie(req, res, name, val, maxAgeSec) {
  const c = `${name}=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}` + (isSecure(req) ? '; Secure' : '');
  const prev = res.getHeader('Set-Cookie'); res.setHeader('Set-Cookie', prev ? [].concat(prev, c) : c);
}
function ip(req) { return String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim(); }

async function readBody(req, max) {
  const len = Number(req.headers['content-length'] || 0);
  if (len > max) throw new HttpError(413, 'Fayl juda katta');
  const buf = Buffer.from(await req.web.arrayBuffer());
  if (buf.length > max) throw new HttpError(413, 'Fayl juda katta');
  return buf;
}

const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
  'X-Robots-Tag': 'noindex, nofollow',
  'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()',
};
const APP_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
// ---------- sessiya ----------
async function currentUser(req) {
  const t = parseCookies(req).iz_s; if (!t) return null;
  const s = await one('SELECT user_id, expires FROM sessions WHERE token_hash=?', sha(t));
  if (!s || s.expires < now()) return null;
  const u = await one('SELECT * FROM users WHERE id=?', s.user_id);
  if (!u || u.blocked) return null;
  if (!u.last_seen || now() - u.last_seen > 300000) await run('UPDATE users SET last_seen=? WHERE id=?', now(), u.id);
  return u;
}
async function startSession(req, res, userId) {
  const t = token(); await run('INSERT INTO sessions VALUES(?,?,?)', sha(t), userId, now() + 60 * 864e5);
  setCookie(req, res, 'iz_s', t, 60 * 86400);
}
async function isAdmin(req) {
  const t = parseCookies(req).iz_a; if (!t) return false;
  const s = await one('SELECT expires FROM admin_sessions WHERE token_hash=?', sha(t));
  return !!s && s.expires > now();
}
// ---------- admin sozlamalari ----------
// Muhit o'zgaruvchilari (ADMIN_CODE, ADMIN_PATH, ADMIN_TELEGRAM) bo'lsa o'shalar ishlatiladi.
// Bo'lmasa egasi birinchi marta /sozlash sahifasida kodni kiritadi: kod bazada faqat xesh holida, maxfiy manzil tasodifiy yaratiladi.
async function setting(key) { const r = await one('SELECT value FROM settings WHERE key=?', key); return r ? r.value : null; }
async function adminConfig() {
  if (CFG.adminCode.length >= 10) return { source: 'env', path: CFG.adminPath, telegram: CFG.adminTelegram, hash: null };
  await ensureDb();
  const hash = await setting('admin_code_hash'); if (!hash) return null;
  return { source: 'db', path: await setting('admin_path'), telegram: (await setting('admin_telegram')) || '', hash };
}
const adminEnabled = async () => !!(await adminConfig());
const adminTelegram = async () => { const c = await adminConfig(); return (c && c.telegram) || CFG.adminTelegram || null; };
async function checkAdminCode(code) {
  const c = await adminConfig(); if (!c) return false;
  if (c.source === 'env') return crypto.timingSafeEqual(Buffer.from(sha(String(code))), Buffer.from(sha(CFG.adminCode)));
  try { return checkPin(String(code), c.hash); } catch { return false; }
}
/** Admin sahifasi uchun (app/kp): so'ralgan manzil haqiqiy maxfiy manzilmi */
export async function adminPathOk(p) { const c = await adminConfig(); return !!c && !!c.path && normPath(p) === c.path; }
/** /sozlash sahifasi uchun: admin hali o'rnatilmaganmi */
export async function setupNeeded() { return !(await adminConfig()); }
// Sayt egasi: admin kodini ilova ichidan (Profil → Sozlamalar → Admin) birinchi to'g'ri kiritgan foydalanuvchi.
// Shundan keyin "Admin" bandi faqat unga ko'rinadi.
const ownerId = async () => { const v = await setting('owner_user_id'); return v ? Number(v) : null; };
async function claimOwner(userId) {
  if (!userId) return;
  await run('INSERT INTO settings(key,value,created) VALUES(?,?,?) ON CONFLICT (key) DO NOTHING', 'owner_user_id', String(userId), now());
}
async function startAdminSession(req, res) {
  const t = token(); await run('INSERT INTO admin_sessions VALUES(?,?)', sha(t), now() + 12 * 3600e3);
  setCookie(req, res, 'iz_a', t, 12 * 3600);
}

// ---------- coin ----------
async function addCoins(userId, amount, reason, ref, self) {
  if (!amount) return 0;
  const d = today();
  if (self && amount > 0) {
    const got = (await one('SELECT COALESCE(SUM(amount),0) s FROM coin_log WHERE user_id=? AND day=? AND self=1', userId, d)).s;
    amount = Math.max(0, Math.min(amount, LIMITS.selfCoinsPerDay - got));
    if (!amount) return 0;
  }
  await run('INSERT INTO coin_log(user_id,amount,reason,ref,day,self,created) VALUES(?,?,?,?,?,?,?)', userId, amount, reason, ref || null, d, self ? 1 : 0, now());
  await run('UPDATE users SET coins=GREATEST(0,coins+?), total_earned=GREATEST(0,total_earned+?) WHERE id=?', amount, Math.max(0, amount), userId);
  return amount;
}
async function revokeCoins(userId, ref) {
  const rows = await all('SELECT id, amount FROM coin_log WHERE user_id=? AND ref=?', userId, ref);
  for (const r of rows) { await run('UPDATE users SET coins=GREATEST(0,coins-?), total_earned=GREATEST(0,total_earned-?) WHERE id=?', r.amount, Math.max(0, r.amount), userId); await run('DELETE FROM coin_log WHERE id=?', r.id); }
}
async function activityDays(userId) {
  const rows = await all(`SELECT day FROM habit_logs h JOIN items i ON i.id=h.item_id WHERE i.user_id=?
    UNION SELECT done_day FROM items WHERE user_id=? AND done_day IS NOT NULL UNION SELECT day FROM submissions WHERE user_id=?
    UNION SELECT day FROM focus WHERE user_id=? AND ended IS NOT NULL`, userId, userId, userId, userId);
  return new Set(rows.map((r) => r.day));
}
async function refCheck(userId) {
  // Qoida: do'st ro'yxatdan o'tishi bilan taklif qilganga +200 (register'da), do'st 3 kun faol bo'lganda yana +300
  const u = await one('SELECT ref_by, ref_paid FROM users WHERE id=?', userId);
  if (!u || !u.ref_by || u.ref_paid >= 2) return;
  const days = (await activityDays(userId)).size;
  if (u.ref_paid < 1 && days >= 1) { await run('UPDATE users SET ref_paid=1 WHERE id=?', userId); await addCoins(u.ref_by, LIMITS.refJoin, 'ref_join', 'refj' + userId, false); }
  if (days >= LIMITS.refActiveDays) { await run('UPDATE users SET ref_paid=2 WHERE id=?', userId); await addCoins(u.ref_by, LIMITS.refActive, 'ref_active', 'refa' + userId, false); }
}
async function myRefCode(userId) {
  let c = (await one('SELECT ref_code FROM users WHERE id=?', userId)).ref_code;
  if (!c) { do { c = rcode(6); } while (await one('SELECT 1 FROM users WHERE ref_code=?', c)); await run('UPDATE users SET ref_code=? WHERE id=?', c, userId); }
  return c;
}
async function streakOf(userId) {
  const days = await activityDays(userId); let n = 0; let t = now();
  for (const r of await all('SELECT day FROM freezes WHERE user_id=?', userId)) days.add(r.day); // muzlatilgan kun seriyani uzmaydi
  if (!days.has(today(t))) t -= 864e5; // bugun hali hech narsa qilmagan bo'lsa, kechagidan sanaymiz
  while (days.has(today(t)) && n < 3650) { n++; t -= 864e5; }
  return n;
}
async function habitStreak(itemId) {
  const days = new Set((await all('SELECT day FROM habit_logs WHERE item_id=?', itemId)).map((r) => r.day));
  let n = 0, t = now(); while (days.has(today(t))) { n++; t -= 864e5; } return n;
}
// Seriyani muzlatish: haftasiga 1 ta (dushanbadan yakshanbagacha), faqat bugun uchun
function weekStart(d) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); }
async function freezeInfo(userId) {
  const d = today(); const used = await one('SELECT day FROM freezes WHERE user_id=? AND day>=? ORDER BY day DESC LIMIT 1', userId, weekStart(d));
  return { available: !used, today: !!used && used.day === d };
}
// Faol maqsad va uning qisqa holati (foiz o'rniga: bosqichlar va o'tgan vaqt — halol ko'rsatkichlar)
const activeGoal = (userId) => one('SELECT * FROM goals WHERE user_id=? AND active=1 ORDER BY id DESC LIMIT 1', userId);
async function goalSummary(g) {
  if (!g) return null;
  const ms = await all('SELECT id, title, due, done_at FROM milestones WHERE goal_id=? ORDER BY ord, id', g.id); const t = now();
  return { id: g.id, cat: g.cat, gkey: g.gkey, subject: g.subject, title: g.title, why: g.why, now_level: g.now_level, target: g.target, months: g.months,
    created: g.created, deadline: g.deadline, daysLeft: Math.max(0, Math.ceil((g.deadline - t) / 864e5)),
    timePct: Math.max(0, Math.min(100, Math.round(100 * (t - g.created) / Math.max(1, g.deadline - g.created)))),
    msDone: ms.filter((m) => m.done_at).length, msTotal: ms.length, milestones: ms };
}

// ---------- ruxsat tekshiruvlari ----------
function needUser(ctx) { if (!ctx.user) throw new HttpError(401, 'Avval kiring'); return ctx.user; }
function needTeacher(ctx) { const u = needUser(ctx); if (u.role !== 'teacher') throw new HttpError(403, 'Faqat ustozlar uchun'); return u; }
async function needAdmin(ctx) { if (!await isAdmin(ctx.req)) throw new HttpError(401, 'Admin sifatida kiring'); }
async function ownGroup(teacherId, groupId) {
  const g = await one('SELECT * FROM groups_ WHERE id=? AND teacher_id=? AND archived=0', Number(groupId), teacherId);
  if (!g) throw new HttpError(404, 'Guruh topilmadi'); return g;
}
async function linked(teacherId, studentId) {
  return !!await one('SELECT 1 FROM members m JOIN groups_ g ON g.id=m.group_id WHERE g.teacher_id=? AND m.user_id=? AND g.archived=0', teacherId, studentId);
}
async function pairFor(u, otherId) {
  otherId = Number(otherId);
  if (u.role === 'teacher') { if (!await linked(u.id, otherId)) throw new HttpError(404, 'Bu o‘quvchi guruhlaringizda yo‘q'); return { teacher_id: u.id, student_id: otherId }; }
  if (!await linked(otherId, u.id)) throw new HttpError(404, 'Bu ustoz bilan bog‘lanmagansiz');
  return { teacher_id: otherId, student_id: u.id };
}
async function subFiles(sid) { return await all('SELECT f.id, f.mime, f.name FROM submission_files sf JOIN files f ON f.id=sf.file_id WHERE sf.sub_id=? ORDER BY f.created', sid); }
async function checkFile(u, fileId) {
  if (!fileId) return null;
  const f = await one('SELECT * FROM files WHERE id=?', String(fileId));
  if (!f || f.owner_id !== u.id) bad('Fayl topilmadi');
  return f.id;
}
function publicUser(u) {
  return { id: u.id, name: u.name, phone: u.phone, role: u.role, wants_teacher: !!u.wants_teacher, coins: u.coins, level: levelOf(u.total_earned || 0), av: avTok(u.avatar) };
}
// Profil rasmi: users.avatar = "<fayl id>:<mime>"; mijozga faqat fayl id (versiya sifatida) beriladi
const avTok = (a) => (a ? String(a).split(':')[0] : null);
async function joinGroup(u, g) {
  if (g.teacher_id === u.id) bad('Bu o‘zingizning guruhingiz');
  if (await one('SELECT 1 FROM members WHERE group_id=? AND user_id=?', g.id, u.id)) return { already: true };
  await run('INSERT INTO members VALUES(?,?,?)', g.id, u.id, now());
  await run("UPDATE invites SET status='accepted' WHERE group_id=? AND phone=? AND status='pending'", g.id, u.phone);
  let bonus = 0;
  if (!await one("SELECT 1 FROM coin_log WHERE user_id=? AND reason='join'", u.id)) bonus = await addCoins(u.id, LIMITS.joinBonus, 'join', 'join', false);
  return { joined: true, bonus };
}

// ---------- API ----------
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), handler });

async function adminMenu(u) {
  const cfg = await adminConfig(); const owner = await ownerId();
  return { show: !owner || owner === u.id, configured: !!cfg };
}
route('GET', '/api/config', async () => ({ adminTelegram: await adminTelegram(), limits: LIMITS }));

// --- birinchi sozlash: faqat admin hali yo'q bo'lsa, bir marta ---
route('GET', '/api/setup', async () => ({ needed: await setupNeeded() }));
route('POST', '/api/setup', async (ctx) => {
  rateLimit('setup:' + ip(ctx.req), 10, 3600e3);
  if (!(await setupNeeded())) throw new HttpError(410, 'Admin allaqachon o‘rnatilgan');
  const code = String(ctx.body.code || '');
  if (code.length < 12 || code.length > 100) bad('Admin kodi kamida 12 belgi bo‘lsin');
  if (code !== String(ctx.body.code2 || '')) bad('Kodlar bir xil emas');
  const tg = String(ctx.body.telegram || '').trim().replace(/^@/, '');
  if (tg && !/^[A-Za-z0-9_]{4,32}$/.test(tg)) bad('Telegram username noto‘g‘ri');
  const adminPath = '/panel-' + crypto.randomBytes(8).toString('hex');
  const ok = await tx(async () => {
    // Bir vaqtda ikki kishi yuborsa ham faqat birinchisi o'tadi (PRIMARY KEY)
    const r = await run('INSERT INTO settings(key,value,created) VALUES(?,?,?) ON CONFLICT (key) DO NOTHING', 'admin_code_hash', hashPin(code), now());
    if (!r.changes) return false;
    await run('INSERT INTO settings(key,value,created) VALUES(?,?,?) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value', 'admin_path', adminPath, now());
    await run('INSERT INTO settings(key,value,created) VALUES(?,?,?) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value', 'admin_telegram', tg, now());
    return true;
  });
  if (!ok) throw new HttpError(410, 'Admin allaqachon o‘rnatilgan');
  if (ctx.user) await claimOwner(ctx.user.id);
  return { adminPath };
});

route('POST', '/api/register', async (ctx) => {
  rateLimit('reg:' + ip(ctx.req), 10, 3600e3);
  const b = ctx.body;
  const name = str(b.name, 60, 'Ism');
  const phone = normPhone(b.phone); if (!phone) bad('Telefon raqam noto‘g‘ri');
  const pin = String(b.pin || ''); if (!/^\d{4,6}$/.test(pin)) bad('PIN 4–6 ta raqam bo‘lsin');
  const role = ['student', 'teacher', 'self'].includes(b.role) ? b.role : 'student';
  // Raqam allaqachon bor: PIN to'g'ri bo'lsa o'sha eski hisobga kiradi (yangi hisob ochilmaydi, bonus berilmaydi)
  const old = await one('SELECT * FROM users WHERE phone=?', phone);
  if (old) {
    rateLimit('login:' + phone, 8, 900e3);
    if (!checkPin(pin, old.pin_hash)) throw new HttpError(409, 'Bu raqam ro‘yxatdan o‘tgan. “Kirish”ni bosib, o‘sha PIN kodingizni kiriting.');
    if (old.blocked) throw new HttpError(403, 'Hisob bloklangan. Admin bilan bog‘laning.');
    await startSession(ctx.req, ctx.res, old.id);
    return { user: publicUser(old), existing: true };
  }
  // Ustoz paneli faqat admin kodi bilan ochiladi; shu paytgacha oddiy foydalanuvchi.
  const refCode = String(b.ref || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const inviter = refCode ? await one('SELECT id FROM users WHERE ref_code=? AND blocked=0', refCode) : null;
  const r = await tx(async () => {
    const r = await run('INSERT INTO users(name,phone,pin_hash,role,wants_teacher,created,ref_by) VALUES(?,?,?,?,?,?,?)', name, phone, hashPin(pin), role === 'teacher' ? 'student' : role, role === 'teacher' ? 1 : 0, now(), inviter ? inviter.id : null);
    const id = Number(r.lastInsertRowid);
    if (inviter) {
      await addCoins(id, LIMITS.refNew, 'ref_new', 'refn' + id, false);
      await run('UPDATE users SET ref_paid=1 WHERE id=?', id);
      await addCoins(inviter.id, LIMITS.refJoin, 'ref_join', 'refj' + id, false);
    }
    return r;
  });
  await startSession(ctx.req, ctx.res, Number(r.lastInsertRowid));
  return { user: publicUser(await one('SELECT * FROM users WHERE id=?', r.lastInsertRowid)) };
});
route('POST', '/api/login', async (ctx) => {
  const phone = normPhone(ctx.body.phone); if (!phone) bad('Telefon raqam noto‘g‘ri');
  rateLimit('login:' + phone, 8, 900e3); rateLimit('loginip:' + ip(ctx.req), 30, 900e3);
  const u = await one('SELECT * FROM users WHERE phone=?', phone);
  if (!u || !checkPin(String(ctx.body.pin || ''), u.pin_hash)) throw new HttpError(401, 'Raqam yoki PIN noto‘g‘ri');
  if (u.blocked) throw new HttpError(403, 'Hisob bloklangan. Admin bilan bog‘laning.');
  await startSession(ctx.req, ctx.res, u.id);
  return { user: publicUser(u) };
});
// "PIN esdan chiqdimi?": faqat sayt egasi o'z PIN kodini admin kodi bilan tiklaydi (oddiy foydalanuvchilar adminga yozadi).
// Ega hali belgilanmagan bo'lsa, admin kodini to'g'ri kiritgan kishi shu raqamni ega qiladi (admin kodi egasi baribir panelda istalgan PINni tiklay oladi).
route('POST', '/api/owner/reset-pin', async (ctx) => {
  const cfg = await adminConfig(); if (!cfg) bad('Admin hali o‘rnatilmagan. Adminga yozing.');
  rateLimit('pinr:' + ip(ctx.req), 5, 900e3); rateLimit('pinr:all', 20, 900e3); rateLimit('adm:all', 30, 900e3);
  const phone = normPhone(ctx.body.phone); if (!phone) bad('Telefon raqam noto‘g‘ri');
  rateLimit('pinrp:' + phone, 5, 3600e3);
  const pin = String(ctx.body.pin || ''); if (!/^\d{4,6}$/.test(pin)) bad('Yangi PIN 4–6 ta raqam bo‘lsin');
  if (pin !== String(ctx.body.pin2 ?? pin)) bad('PIN kodlar bir xil emas');
  const codeOk = await checkAdminCode(String(ctx.body.code || '').slice(0, 200));
  const u = await one('SELECT * FROM users WHERE phone=?', phone);
  const owner = await ownerId();
  // Qaysi qismi xato ekanini aytmaymiz (raqam egami, kod to'g'rimi)
  if (!codeOk || !u || (owner && owner !== u.id)) bad('Raqam yoki admin kodi noto‘g‘ri. PIN esdan chiqqan bo‘lsa, adminga yozing.');
  if (u.blocked) throw new HttpError(403, 'Hisob bloklangan.');
  await tx(async () => {
    await run('UPDATE users SET pin_hash=? WHERE id=?', hashPin(pin), u.id);
    await run('DELETE FROM sessions WHERE user_id=?', u.id);
  });
  if (!owner) await claimOwner(u.id);
  limits.delete('login:' + phone);
  await startSession(ctx.req, ctx.res, u.id);
  return { user: publicUser(u) };
});
route('POST', '/api/logout', async (ctx) => {
  const t = parseCookies(ctx.req).iz_s; if (t) await run('DELETE FROM sessions WHERE token_hash=?', sha(t));
  setCookie(ctx.req, ctx.res, 'iz_s', '', 0); return { ok: true };
});
route('GET', '/api/me', async (ctx) => {
  const u = needUser(ctx);
  const aud = u.role === 'teacher' ? 'teachers' : 'students';
  const ann = await one("SELECT id, body, created FROM announcements WHERE (audience='all' OR audience=?) AND created>? ORDER BY id DESC LIMIT 1", aud, now() - 7 * 864e5);
  const unread = u.role === 'teacher'
    ? (await one('SELECT COUNT(*) n FROM messages WHERE teacher_id=? AND sender_id<>? AND read_at IS NULL', u.id, u.id)).n
    : (await one('SELECT COUNT(*) n FROM messages WHERE student_id=? AND sender_id<>? AND read_at IS NULL', u.id, u.id)).n;
  const invites = await all(`SELECT i.id, g.name grp, t.name teacher, (SELECT COUNT(*) FROM members WHERE group_id=g.id) members FROM invites i
    JOIN groups_ g ON g.id=i.group_id JOIN users t ON t.id=g.teacher_id WHERE i.phone=? AND i.status='pending' AND g.archived=0
    AND NOT EXISTS(SELECT 1 FROM members m WHERE m.group_id=g.id AND m.user_id=?)`, u.phone, u.id);
  return { user: publicUser(u), streak: await streakOf(u.id), unread, invites, announcement: ann || null, adminTelegram: await adminTelegram(), admin: await adminMenu(u), ref: await myRefCode(u.id) };
});
route('POST', '/api/teacher/activate', async (ctx) => {
  const u = needUser(ctx);
  rateLimit('act:' + u.id, 10, 3600e3);
  const code = String(ctx.body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const c = await one('SELECT * FROM teacher_codes WHERE code=?', code);
  if (!c || c.used_by || c.expires < now()) bad('Kod noto‘g‘ri yoki ishlatilgan. Admindan yangi kod so‘rang.');
  await tx(async () => { await run('UPDATE teacher_codes SET used_by=?, used_at=? WHERE code=?', u.id, now(), code); await run("UPDATE users SET role='teacher', wants_teacher=0 WHERE id=?", u.id); });
  return { user: publicUser(await one('SELECT * FROM users WHERE id=?', u.id)) };
});

// --- o'quvchi: bugungi reja ---
route('GET', '/api/today', async (ctx) => {
  const u = needUser(ctx); const d = today();
  const own = (await Promise.all((await all('SELECT id, title, kind, done_day, mini, goal_id FROM items WHERE user_id=? AND active=1 AND (kind=\'habit\' OR done_day IS NULL OR done_day=?) ORDER BY id', u.id, d))
    .map(async (i) => { if (i.kind !== 'habit') return { id: i.id, title: i.title, kind: 'task', done: i.done_day === d, goal_id: i.goal_id };
      const log = await one('SELECT mini FROM habit_logs WHERE item_id=? AND day=?', i.id, d);
      return { id: i.id, title: i.title, kind: 'habit', done: !!log, doneMini: !!(log && log.mini), mini: i.mini, goal_id: i.goal_id, streak: await habitStreak(i.id) }; })));
  const tasks = await all(`SELECT t.id, t.title, t.details, t.proof, t.coins, t.due, g.name grp, tu.name teacher, tu.id teacher_id,
      s.id sub_id, s.status, s.grade, s.coins got, s.graded_at, s.note, s.seen_at, s.created sub_at
    FROM tasks t JOIN groups_ g ON g.id=t.group_id JOIN members m ON m.group_id=g.id AND m.user_id=? JOIN users tu ON tu.id=t.teacher_id
    LEFT JOIN submissions s ON s.id=(SELECT id FROM submissions WHERE task_id=t.id AND user_id=? ORDER BY id DESC LIMIT 1)
    WHERE g.archived=0 AND t.created>=m.joined - 14*86400000 AND (s.id IS NULL OR s.status IN ('pending','redo') OR s.graded_at>?)
    AND (t.due IS NULL OR t.due>? OR s.id IS NOT NULL) ORDER BY COALESCE(t.due, 9e15), t.id`, u.id, u.id, now() - 2 * 864e5, now() - 7 * 864e5);
  const teachers = await all(`SELECT DISTINCT tu.id, tu.name FROM members m JOIN groups_ g ON g.id=m.group_id JOIN users tu ON tu.id=g.teacher_id WHERE m.user_id=? AND g.archived=0`, u.id);
  const focusToday = (await one('SELECT COALESCE(SUM(minutes),0) m FROM focus WHERE user_id=? AND day=? AND ended IS NOT NULL', u.id, d)).m;
  const chs = (await Promise.all((await all('SELECT ch_id FROM user_challenges WHERE user_id=? AND claimed_at IS NULL', u.id)).map(async (r) => await chProgress(u.id, CH[r.ch_id], await one('SELECT * FROM user_challenges WHERE user_id=? AND ch_id=?', u.id, r.ch_id))))).filter(Boolean);
  const g = await goalSummary(await activeGoal(u.id)); if (g) delete g.milestones;
  return { day: d, coins: u.coins, streak: await streakOf(u.id), level: levelOf(u.total_earned || 0), own, tasks, teachers, focusToday, challenges: chs.slice(0, 3), lessons: await studentLessons(u, 3),
    goal: g, freeze: await freezeInfo(u.id) };
});
route('POST', '/api/items', async (ctx) => {
  const u = needUser(ctx);
  const title = str(ctx.body.title, 120, 'Nom'); const kind = ctx.body.kind === 'habit' ? 'habit' : 'task';
  if ((await one('SELECT COUNT(*) n FROM items WHERE user_id=? AND active=1', u.id)).n >= 40) bad('Reja juda katta (40 tagacha)');
  const r = await run('INSERT INTO items(user_id,title,kind,created) VALUES(?,?,?,?)', u.id, title, kind, now());
  return { id: Number(r.lastInsertRowid) };
});
route('POST', '/api/items/:id/toggle', async (ctx) => {
  const u = needUser(ctx); const d = today();
  const it = await one('SELECT * FROM items WHERE id=? AND user_id=? AND active=1', Number(ctx.params.id), u.id); if (!it) throw new HttpError(404, 'Topilmadi');
  return await tx(async () => {
    if (it.kind === 'habit') {
      const ref = `h${it.id}:${d}`;
      if (await one('SELECT 1 FROM habit_logs WHERE item_id=? AND day=?', it.id, d)) { await run('DELETE FROM habit_logs WHERE item_id=? AND day=?', it.id, d); await revokeCoins(u.id, ref); return { done: false }; }
      const mini = !!ctx.body.mini && !!it.mini; // kichik versiya: seriya saqlanadi, coin kamroq
      await run('INSERT INTO habit_logs(item_id,day,mini) VALUES(?,?,?)', it.id, d, mini ? 1 : 0);
      let got = await addCoins(u.id, mini ? LIMITS.habitMiniCoin : LIMITS.habitCoin, 'habit', ref, true);
      const st = await habitStreak(it.id); if (st > 0 && st % 7 === 0) got += await addCoins(u.id, LIMITS.streakBonus, 'streak7', ref, false);
      await refCheck(u.id);
      return { done: true, coins: got, streak: st, mini };
    }
    const ref = `t${it.id}`;
    if (it.done_day) { await run('UPDATE items SET done_day=NULL WHERE id=?', it.id); await revokeCoins(u.id, ref); return { done: false }; }
    await run('UPDATE items SET done_day=? WHERE id=?', d, it.id);
    const got = await addCoins(u.id, LIMITS.ownTaskCoin, 'own', ref, true); await refCheck(u.id);
    return { done: true, coins: got };
  });
});
route('DELETE', '/api/items/:id', async (ctx) => {
  const u = needUser(ctx); await run('UPDATE items SET active=0 WHERE id=? AND user_id=?', Number(ctx.params.id), u.id); return { ok: true };
});

// --- maqsad: kirish so'rovnomasi, bosqichlar, muzlatish ---
route('GET', '/api/goal', async (ctx) => {
  const u = needUser(ctx); const g = await activeGoal(u.id); if (!g) return { goal: null, freeze: await freezeInfo(u.id) };
  const days = Array.from({ length: 7 }, (_, i) => today(now() - (6 - i) * 864e5));
  const habits = await all('SELECT id, title, mini FROM items WHERE user_id=? AND goal_id=? AND active=1 AND kind=\'habit\' ORDER BY id', u.id, g.id);
  for (const h of habits) { const done = new Set((await all('SELECT day FROM habit_logs WHERE item_id=? AND day>=?', h.id, days[0])).map((r) => r.day)); h.week = days.map((d) => done.has(d)); h.streak = await habitStreak(h.id); }
  const f = findGoal(g.cat, g.gkey);
  const levels = f ? [...new Set([...f.goal.now, ...f.goal.to])] : [];
  return { goal: await goalSummary(g), habits, levels, nowQ: f ? f.goal.nq : null, freeze: await freezeInfo(u.id) };
});
route('POST', '/api/goal', async (ctx) => {
  const u = needUser(ctx); rateLimit('goal:' + u.id, 20, 3600e3); const b = ctx.body;
  const f = findGoal(b.cat, b.goal); if (!f) bad('Maqsadni tanlang');
  const G = f.goal;
  if (!G.to.includes(b.to)) bad('Qaysi darajaga erishmoqchi ekaningizni tanlang');
  const nowL = b.now == null || b.now === '' ? null : G.now.includes(b.now) ? b.now : bad('Hozirgi daraja noto‘g‘ri');
  const fan = G.fan ? (G.fan.includes(b.fan) ? b.fan : bad(G.fq || 'Tanlang')) : null;
  const months = Number(b.months); if (!MONTHS.some(([m]) => m === months)) bad('Muddatni tanlang');
  const minutes = MINUTES.some(([m]) => m === Number(b.minutes)) ? Number(b.minutes) : null;
  const why = str(b.why, 300, 'Sabab', true);
  const hab = habitsOf(f.cat, G)[Number(b.habit)]; if (!hab) bad('Birinchi odatni tanlang');
  const title = goalTitle(G, b.to, fan); const t = now(); const deadline = t + Math.round(months * 30.44 * 864e5);
  return await tx(async () => {
    if ((await one('SELECT COUNT(*) n FROM items WHERE user_id=? AND active=1', u.id)).n >= 40) bad('Reja juda katta (40 tagacha). Avval bir nechtasini o‘chiring.');
    await run('UPDATE goals SET active=0 WHERE user_id=? AND active=1', u.id);
    const gid = Number((await run('INSERT INTO goals(user_id,cat,gkey,subject,title,now_level,target,months,deadline,why,minutes,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
      u.id, f.cat.key, G.key, fan, title, nowL, b.to, months, deadline, why, minutes, t)).lastInsertRowid);
    let ord = 0; for (const s of stagePlan(hab[0], title)) await run('INSERT INTO milestones(goal_id,title,due,ord,created) VALUES(?,?,?,?,?)', gid, s.title, Math.round(t + s.at * (deadline - t)), ord++, t);
    const item = await one("SELECT id FROM items WHERE user_id=? AND active=1 AND kind='habit' AND title=?", u.id, hab[0]);
    let itemId;
    if (item) { itemId = item.id; await run('UPDATE items SET goal_id=?, mini=COALESCE(mini,?) WHERE id=?', gid, hab[1], itemId); }
    else itemId = Number((await run("INSERT INTO items(user_id,title,kind,created,goal_id,mini) VALUES(?,?,'habit',?,?,?)", u.id, hab[0], t, gid, hab[1])).lastInsertRowid);
    return { id: gid, title, item_id: itemId };
  });
});
route('POST', '/api/goal/level', async (ctx) => {
  const u = needUser(ctx); const g = await activeGoal(u.id); if (!g) throw new HttpError(404, 'Maqsad topilmadi');
  const f = findGoal(g.cat, g.gkey); const lv = String(ctx.body.level || '');
  if (!f || ![...f.goal.now, ...f.goal.to].includes(lv)) bad('Darajani tanlang');
  await run('UPDATE goals SET now_level=? WHERE id=?', lv, g.id); return { ok: true };
});
route('POST', '/api/goal/milestones', async (ctx) => {
  const u = needUser(ctx); const g = await activeGoal(u.id); if (!g) throw new HttpError(404, 'Maqsad topilmadi');
  const title = str(ctx.body.title, 140, 'Bosqich nomi');
  const c = await one('SELECT COUNT(*) n, COALESCE(MAX(ord),0) m FROM milestones WHERE goal_id=?', g.id);
  if (c.n >= LIMITS.milestones) bad(`Ko‘pi bilan ${LIMITS.milestones} ta bosqich`);
  const due = ctx.body.due ? Number(new Date(ctx.body.due)) : null; if (ctx.body.due && !Number.isFinite(due)) bad('Sana noto‘g‘ri');
  const r = await run('INSERT INTO milestones(goal_id,title,due,ord,created) VALUES(?,?,?,?,?)', g.id, title, due, c.m + 1, now());
  return { id: Number(r.lastInsertRowid) };
});
async function ownMilestone(u, id) {
  const m = await one('SELECT m.* FROM milestones m JOIN goals g ON g.id=m.goal_id WHERE m.id=? AND g.user_id=?', Number(id), u.id);
  if (!m) throw new HttpError(404, 'Bosqich topilmadi'); return m;
}
route('POST', '/api/goal/milestones/:id/toggle', async (ctx) => {
  const u = needUser(ctx); const m = await ownMilestone(u, ctx.params.id);
  await run('UPDATE milestones SET done_at=? WHERE id=?', m.done_at ? null : now(), m.id); return { done: !m.done_at };
});
route('DELETE', '/api/goal/milestones/:id', async (ctx) => {
  const u = needUser(ctx); const m = await ownMilestone(u, ctx.params.id); await run('DELETE FROM milestones WHERE id=?', m.id); return { ok: true };
});
route('POST', '/api/freeze', async (ctx) => {
  const u = needUser(ctx); const d = today();
  if ((await activityDays(u.id)).has(d)) bad('Bugun allaqachon bajargansiz, muzlatish shart emas');
  const fi = await freezeInfo(u.id); if (fi.today) return { ok: true, already: true };
  if (!fi.available) bad('Bu haftaning muzlatishi ishlatilgan. Keyingisi dushanbadan.');
  const st = await streakOf(u.id); if (!st) bad('Saqlanadigan seriya yo‘q');
  await run('INSERT INTO freezes(user_id,day,created) VALUES(?,?,?) ON CONFLICT DO NOTHING', u.id, d, now());
  return { ok: true, streak: st };
});

// --- guruhga qo'shilish ---
route('POST', '/api/join', async (ctx) => {
  const u = needUser(ctx); rateLimit('join:' + u.id, 20, 3600e3);
  const code = String(ctx.body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const g = await one('SELECT * FROM groups_ WHERE code=? AND archived=0', code); if (!g) bad('Bunday guruh kodi yo‘q. Ustozingizdan tekshirib oling.');
  const r = await joinGroup(u, g);
  return { ...r, group: g.name, teacher: (await one('SELECT name FROM users WHERE id=?', g.teacher_id)).name };
});
route('POST', '/api/invites/:id/:act', async (ctx) => {
  const u = needUser(ctx);
  const inv = await one("SELECT * FROM invites WHERE id=? AND phone=? AND status='pending'", Number(ctx.params.id), u.phone); if (!inv) throw new HttpError(404, 'Taklif topilmadi');
  if (ctx.params.act === 'accept') { const g = await one('SELECT * FROM groups_ WHERE id=?', inv.group_id); return await tx(async () => await joinGroup(u, g)); }
  await run("UPDATE invites SET status='declined' WHERE id=?", inv.id); return { ok: true };
});

// --- fayl yuklash ---
route('POST', '/api/upload', async (ctx) => {
  const u = needUser(ctx); rateLimit('up:' + u.id, 60, 3600e3);
  const mime = String(ctx.req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_MIME.has(mime)) bad('Bu turdagi fayl qabul qilinmaydi');
  const buf = await readBody(ctx.req, CFG.maxUpload); if (!buf.length) bad('Fayl bo‘sh');
  const id = crypto.randomBytes(16).toString('hex');
  await saveFile(id, buf, mime);
  const name = String(decodeURIComponent(ctx.req.headers['x-file-name'] || '')).slice(0, 120) || null;
  await run('INSERT INTO files VALUES(?,?,?,?,?,?)', id, u.id, mime, buf.length, name, now());
  return { id, mime, size: buf.length };
});
route('GET', '/api/files/:id', async (ctx) => {
  const u = needUser(ctx); const f = await one('SELECT * FROM files WHERE id=?', String(ctx.params.id));
  if (!f) throw new HttpError(404, 'Topilmadi');
  const ok = f.owner_id === u.id || await one('SELECT 1 FROM messages WHERE file_id=? AND (teacher_id=? OR student_id=?)', f.id, u.id, u.id)
    || await one('SELECT 1 FROM submission_files sf JOIN submissions s ON s.id=sf.sub_id JOIN tasks t ON t.id=s.task_id WHERE sf.file_id=? AND (t.teacher_id=? OR s.user_id=?)', f.id, u.id, u.id);
  if (!ok) throw new HttpError(404, 'Topilmadi');
  const fo = await openFile(f.id); if (!fo) throw new HttpError(404, 'Topilmadi');
  const disp = INLINE_MIME.test(f.mime) ? 'inline' : 'attachment; filename="fayl"';
  return fileOut(fo.stream, { 'Content-Type': f.mime, 'Content-Length': String(f.size), 'Content-Disposition': disp,
    'Cache-Control': 'private, max-age=86400', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; sandbox" });
});

// --- profil rasmi (avatar) ---
// Mijoz rasmni 256x256 qilib kichraytirib yuboradi; server 1 MB gacha jpeg/png/webp qabul qiladi
const AV_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
route('POST', '/api/me/avatar', async (ctx) => {
  const u = needUser(ctx); rateLimit('av:' + u.id, 20, 3600e3);
  const mime = String(ctx.req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!AV_MIME.has(mime)) bad('Faqat JPG, PNG yoki WEBP rasm');
  const buf = await readBody(ctx.req, 1024 * 1024); if (!buf.length) bad('Fayl bo‘sh');
  const id = 'av' + crypto.randomBytes(12).toString('hex');
  await saveFile(id, buf, mime);
  const old = (await one('SELECT avatar FROM users WHERE id=?', u.id)).avatar;
  await run('UPDATE users SET avatar=? WHERE id=?', id + ':' + mime, u.id);
  if (old) await removeFile(old.split(':')[0]);
  return { av: id };
});
route('DELETE', '/api/me/avatar', async (ctx) => {
  const u = needUser(ctx); const old = (await one('SELECT avatar FROM users WHERE id=?', u.id)).avatar;
  if (old) { await run('UPDATE users SET avatar=NULL WHERE id=?', u.id); await removeFile(old.split(':')[0]); }
  return { ok: true };
});
// Rasmni ilovaga kirgan har kim ko'ra oladi (reyting, chat); manzil versiyali, shuning uchun uzoq keshlanadi
route('GET', '/api/avatars/:id', async (ctx) => {
  if (!ctx.user && !(await isAdmin(ctx.req))) throw new HttpError(401, 'Kiring');
  const a = (await one('SELECT avatar FROM users WHERE id=? AND blocked=0', Number(ctx.params.id)) || {}).avatar;
  if (!a) throw new HttpError(404, 'Topilmadi');
  const [fid, mime] = a.split(':'); const fo = await openFile(fid); if (!fo) throw new HttpError(404, 'Topilmadi');
  return fileOut(fo.stream, { 'Content-Type': mime, 'Content-Length': String(fo.size), 'Cache-Control': 'private, max-age=31536000, immutable',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; sandbox" });
});

// --- vazifa topshirish ---
route('POST', '/api/tasks/:id/submit', async (ctx) => {
  const u = needUser(ctx); rateLimit('sub:' + u.id, 60, 3600e3);
  const t = await one(`SELECT t.* FROM tasks t JOIN members m ON m.group_id=t.group_id AND m.user_id=? JOIN groups_ g ON g.id=t.group_id AND g.archived=0 WHERE t.id=?`, u.id, Number(ctx.params.id));
  if (!t) throw new HttpError(404, 'Vazifa topilmadi');
  const last = await one('SELECT * FROM submissions WHERE task_id=? AND user_id=? ORDER BY id DESC LIMIT 1', t.id, u.id);
  if (last && last.status === 'graded') bad('Bu vazifa baholangan. Ustozga chatda yozing.');
  const kind = ['photo', 'voice', 'file', 'text', 'link'].includes(ctx.body.kind) ? ctx.body.kind : 'text';
  const body = str(ctx.body.body, 2000, 'Izoh', true);
  const ids = [...new Set([].concat(ctx.body.file_ids || [], ctx.body.file_id || []).filter(Boolean).map(String))];
  if (ids.length > LIMITS.maxFiles) bad(`Ko‘pi bilan ${LIMITS.maxFiles} ta fayl`);
  const fileIds = (await Promise.all(ids.map(async (f) => await checkFile(u, f)))); const fileId = fileIds[0] || null;
  if (!fileId && !body) bad('Isbot sifatida fayl yoki matn yuboring');
  if (kind === 'link' && body && !/^https?:\/\/\S+$/i.test(body)) bad('Havola http:// yoki https:// bilan boshlansin');
  const late = t.due && now() > t.due ? 1 : 0;
  return await tx(async () => {
    if (last && (last.status === 'pending' || last.status === 'redo')) await run("UPDATE submissions SET status='replaced' WHERE id=?", last.id);
    const r = await run('INSERT INTO submissions(task_id,user_id,kind,body,file_id,late,created,day) VALUES(?,?,?,?,?,?,?,?)', t.id, u.id, kind, body, fileId, late, now(), today());
    const sid = Number(r.lastInsertRowid);
    for (const f of fileIds) await run('INSERT INTO submission_files VALUES(?,?)', sid, f);
    await run('INSERT INTO messages(teacher_id,student_id,sender_id,body,file_id,submission_id,created) VALUES(?,?,?,?,?,?,?)', t.teacher_id, u.id, u.id, body, fileId, sid, now());
    await refCheck(u.id);
    return { id: sid, late: !!late, files: fileIds.length };
  });
});

// --- shaxsiy chat ---
route('GET', '/api/chats', async (ctx) => {
  const u = needUser(ctx);
  const rows = u.role === 'teacher'
    ? await all(`SELECT DISTINCT s.id, s.name, s.avatar, (SELECT string_agg(g2.name, ', ') FROM members m2 JOIN groups_ g2 ON g2.id=m2.group_id WHERE m2.user_id=s.id AND g2.teacher_id=? AND g2.archived=0) grp
        FROM members m JOIN groups_ g ON g.id=m.group_id JOIN users s ON s.id=m.user_id WHERE g.teacher_id=? AND g.archived=0`, u.id, u.id)
    : await all(`SELECT DISTINCT t.id, t.name, t.avatar, (SELECT string_agg(g2.name, ', ') FROM members m2 JOIN groups_ g2 ON g2.id=m2.group_id WHERE m2.user_id=? AND g2.teacher_id=t.id AND g2.archived=0) grp
        FROM members m JOIN groups_ g ON g.id=m.group_id JOIN users t ON t.id=g.teacher_id WHERE m.user_id=? AND g.archived=0`, u.id, u.id);
  for (const r of rows) {
    r.av = avTok(r.avatar); delete r.avatar;
    const pair = u.role === 'teacher' ? [u.id, r.id] : [r.id, u.id];
    const last = await one('SELECT body, submission_id, file_id, created, sender_id FROM messages WHERE teacher_id=? AND student_id=? ORDER BY id DESC LIMIT 1', ...pair);
    r.last = last ? (last.submission_id ? '📎 Isbot' : last.file_id ? '📎 Fayl' : last.body) : null;
    r.at = last ? last.created : 0;
    r.unread = (await one('SELECT COUNT(*) n FROM messages WHERE teacher_id=? AND student_id=? AND sender_id<>? AND read_at IS NULL', ...pair, u.id)).n;
  }
  rows.sort((a, b) => b.at - a.at || a.name.localeCompare(b.name));
  return { chats: rows };
});
route('GET', '/api/chat/:other', async (ctx) => {
  const u = needUser(ctx); const p = await pairFor(u, ctx.params.other);
  const other = await one('SELECT id, name, avatar FROM users WHERE id=?', Number(ctx.params.other)); if (other) { other.av = avTok(other.avatar); delete other.avatar; }
  const msgs = (await all(`SELECT m.id, m.sender_id, m.body, m.file_id, f.mime, m.created, m.submission_id, s.status, s.grade, s.coins, s.late, s.kind, s.note, s.seen_at, t.title task
    FROM messages m LEFT JOIN files f ON f.id=m.file_id LEFT JOIN submissions s ON s.id=m.submission_id LEFT JOIN tasks t ON t.id=s.task_id
    WHERE m.teacher_id=? AND m.student_id=? ORDER BY m.id DESC LIMIT 200`, p.teacher_id, p.student_id)).reverse();
  for (const m of msgs) if (m.submission_id) m.files = await subFiles(m.submission_id);
  await run('UPDATE messages SET read_at=? WHERE teacher_id=? AND student_id=? AND sender_id<>? AND read_at IS NULL', now(), p.teacher_id, p.student_id, u.id);
  const openTasks = u.role === 'teacher' ? [] : await all(`SELECT t.id, t.title, t.coins, t.due, t.proof FROM tasks t JOIN members m ON m.group_id=t.group_id AND m.user_id=? JOIN groups_ g ON g.id=t.group_id AND g.archived=0
    WHERE t.teacher_id=? AND NOT EXISTS(SELECT 1 FROM submissions s WHERE s.task_id=t.id AND s.user_id=? AND s.status IN ('pending','graded')) ORDER BY t.id DESC LIMIT 10`, u.id, p.teacher_id, u.id);
  return { me: u.id, other, messages: msgs, openTasks };
});
route('POST', '/api/chat/:other', async (ctx) => {
  const u = needUser(ctx); rateLimit('msg:' + u.id, 120, 3600e3);
  const p = await pairFor(u, ctx.params.other);
  const body = str(ctx.body.body, 2000, 'Xabar', true); const fileId = await checkFile(u, ctx.body.file_id);
  if (!body && !fileId) bad('Xabar bo‘sh');
  const r = await run('INSERT INTO messages(teacher_id,student_id,sender_id,body,file_id,created) VALUES(?,?,?,?,?,?)', p.teacher_id, p.student_id, u.id, body, fileId, now());
  return { id: Number(r.lastInsertRowid) };
});

// --- ustoz ---
route('GET', '/api/teacher/groups', async (ctx) => {
  const u = needTeacher(ctx);
  const groups = await all(`SELECT g.id, g.name, g.code, (SELECT COUNT(*) FROM members WHERE group_id=g.id) members,
    (SELECT COUNT(*) FROM submissions s JOIN tasks t ON t.id=s.task_id WHERE t.group_id=g.id AND s.status='pending') pending
    FROM groups_ g WHERE teacher_id=? AND archived=0 ORDER BY id`, u.id);
  return { groups, max: LIMITS.groups };
});
route('POST', '/api/teacher/groups', async (ctx) => {
  const u = needTeacher(ctx); const name = str(ctx.body.name, 60, 'Guruh nomi');
  if ((await one('SELECT COUNT(*) n FROM groups_ WHERE teacher_id=? AND archived=0', u.id)).n >= LIMITS.groups) bad(`Ko‘pi bilan ${LIMITS.groups} ta guruh ochish mumkin`);
  let code; do { code = rcode(6); } while (await one('SELECT 1 FROM groups_ WHERE code=?', code));
  const r = await run('INSERT INTO groups_(teacher_id,name,code,created) VALUES(?,?,?,?)', u.id, name, code, now());
  return { id: Number(r.lastInsertRowid), code };
});
route('GET', '/api/teacher/groups/:id', async (ctx) => {
  const u = needTeacher(ctx); const g = await ownGroup(u.id, ctx.params.id);
  const tasks = await all('SELECT id, title, coins, due, proof, created FROM tasks WHERE group_id=? ORDER BY id DESC LIMIT 30', g.id);
  const members = await all(`SELECT s.id, s.name, s.coins, m.joined, split_part(s.avatar, ':', 1) av,
      (SELECT COUNT(*) FROM tasks t WHERE t.group_id=? AND t.created>=m.joined-14*86400000) assigned,
      (SELECT COUNT(DISTINCT s2.task_id) FROM submissions s2 JOIN tasks t2 ON t2.id=s2.task_id WHERE t2.group_id=? AND s2.user_id=s.id AND s2.status IN ('pending','graded')) done
    FROM members m JOIN users s ON s.id=m.user_id WHERE m.group_id=? ORDER BY s.name`, g.id, g.id, g.id);
  for (const m of members) m.streak = await streakOf(m.id);
  const invites = await all("SELECT id, phone, status, created FROM invites WHERE group_id=? ORDER BY id DESC LIMIT 20", g.id);
  return { group: { id: g.id, name: g.name, code: g.code }, tasks, members, invites };
});
route('POST', '/api/teacher/groups/:id/rename', async (ctx) => {
  const u = needTeacher(ctx); const g = await ownGroup(u.id, ctx.params.id);
  await run('UPDATE groups_ SET name=? WHERE id=?', str(ctx.body.name, 60, 'Guruh nomi'), g.id); return { ok: true };
});
route('POST', '/api/teacher/groups/:id/newcode', async (ctx) => {
  const u = needTeacher(ctx); const g = await ownGroup(u.id, ctx.params.id);
  let code; do { code = rcode(6); } while (await one('SELECT 1 FROM groups_ WHERE code=?', code));
  await run('UPDATE groups_ SET code=? WHERE id=?', code, g.id); return { code };
});
route('POST', '/api/teacher/groups/:id/archive', async (ctx) => {
  const u = needTeacher(ctx); const g = await ownGroup(u.id, ctx.params.id); await run('UPDATE groups_ SET archived=1 WHERE id=?', g.id); return { ok: true };
});
route('POST', '/api/teacher/groups/:id/remove/:uid', async (ctx) => {
  const u = needTeacher(ctx); const g = await ownGroup(u.id, ctx.params.id);
  await run('DELETE FROM members WHERE group_id=? AND user_id=?', g.id, Number(ctx.params.uid)); return { ok: true };
});
route('POST', '/api/teacher/groups/:id/invite', async (ctx) => {
  const u = needTeacher(ctx); const g = await ownGroup(u.id, ctx.params.id); rateLimit('inv:' + u.id, 100, 3600e3);
  const phone = normPhone(ctx.body.phone); if (!phone) bad('Telefon raqam noto‘g‘ri');
  const s = await one('SELECT id FROM users WHERE phone=?', phone);
  if (s && await one('SELECT 1 FROM members WHERE group_id=? AND user_id=?', g.id, s.id)) bad('Bu o‘quvchi allaqachon guruhda');
  if (!await one("SELECT 1 FROM invites WHERE group_id=? AND phone=? AND status='pending'", g.id, phone)) await run('INSERT INTO invites(group_id,phone,created) VALUES(?,?,?)', g.id, phone, now());
  return { registered: !!s, phone };
});
route('POST', '/api/teacher/tasks', async (ctx) => {
  const u = needTeacher(ctx); const b = ctx.body;
  const ids = [].concat(b.group_ids || b.group_id || []).map(Number); if (!ids.length) bad('Guruhni tanlang');
  const groups = (await Promise.all(ids.map(async (id) => await ownGroup(u.id, id))));
  const title = str(b.title, 140, 'Vazifa nomi'); const details = str(b.details, 2000, 'Izoh', true);
  const proof = ['photo', 'voice', 'file', 'text', 'link', 'any'].includes(b.proof) ? b.proof : 'any';
  const coins = Math.round(Number(b.coins)); if (!(coins >= 0 && coins <= LIMITS.taskCoinsMax)) bad(`Coin 0–${LIMITS.taskCoinsMax} oralig‘ida bo‘lsin`);
  let due = b.due ? Number(new Date(b.due)) : null; if (b.due && !Number.isFinite(due)) bad('Muddat noto‘g‘ri');
  const created = await tx(async () => (await Promise.all(groups.map(async (g) => Number((await run('INSERT INTO tasks(group_id,teacher_id,title,details,proof,coins,due,created) VALUES(?,?,?,?,?,?,?,?)', g.id, u.id, title, details, proof, coins, due, now())).lastInsertRowid)))));
  return { ids: created };
});
route('DELETE', '/api/teacher/tasks/:id', async (ctx) => {
  const u = needTeacher(ctx); const t = await one('SELECT * FROM tasks WHERE id=? AND teacher_id=?', Number(ctx.params.id), u.id);
  if (!t) throw new HttpError(404, 'Topilmadi');
  if (await one('SELECT 1 FROM submissions WHERE task_id=?', t.id)) bad('Topshirilgan vazifani o‘chirib bo‘lmaydi');
  await run('DELETE FROM tasks WHERE id=?', t.id); return { ok: true };
});
route('GET', '/api/teacher/inbox', async (ctx) => {
  const u = needTeacher(ctx);
  const subs = await all(`SELECT s.id, s.task_id, s.kind, s.body, s.file_id, f.mime, s.late, s.status, s.grade, s.coins, s.created, s.graded_at, s.seen_at, t.title task, t.coins max, st.id student_id, st.name student, split_part(st.avatar, ':', 1) av, g.name grp,
      (SELECT COUNT(*) FROM submission_files WHERE sub_id=s.id) nfiles
    FROM submissions s JOIN tasks t ON t.id=s.task_id JOIN users st ON st.id=s.user_id JOIN groups_ g ON g.id=t.group_id LEFT JOIN files f ON f.id=s.file_id
    WHERE t.teacher_id=? AND (s.status='pending' OR (s.status='graded' AND s.graded_at>?)) ORDER BY s.status='pending' DESC, s.created DESC LIMIT 200`, u.id, now() - 864e5);
  const questions = await all(`SELECT m.student_id, st.name student, split_part(st.avatar, ':', 1) av, COUNT(*) n, MAX(m.created) at,
      (SELECT body FROM messages x WHERE x.teacher_id=m.teacher_id AND x.student_id=m.student_id AND x.sender_id=m.student_id AND x.submission_id IS NULL ORDER BY x.id DESC LIMIT 1) last
    FROM messages m JOIN users st ON st.id=m.student_id WHERE m.teacher_id=? AND m.sender_id=m.student_id AND m.read_at IS NULL AND m.submission_id IS NULL GROUP BY m.student_id, st.name, st.avatar, m.teacher_id ORDER BY at DESC`, u.id);
  const gradedToday = (await one('SELECT COUNT(*) n FROM submissions s JOIN tasks t ON t.id=s.task_id WHERE t.teacher_id=? AND s.status=\'graded\' AND s.graded_at>?', u.id, Date.parse(today() + 'T00:00:00Z') - CFG.tzMin * 60000)).n;
  return { submissions: subs, questions, gradedToday };
});
route('POST', '/api/teacher/submissions/:id/grade', async (ctx) => {
  const u = needTeacher(ctx);
  const s = await one(`SELECT s.*, t.coins max, t.title FROM submissions s JOIN tasks t ON t.id=s.task_id WHERE s.id=? AND t.teacher_id=? AND s.status IN ('pending','graded','redo')`, Number(ctx.params.id), u.id);
  if (!s) throw new HttpError(404, 'Topilmadi');
  const grade = Number(ctx.body.grade); if (!(grade in GRADE_FACTOR)) bad('Baho 2–5');
  let coins = Math.round(s.max * GRADE_FACTOR[grade]); if (s.late) coins = Math.floor(coins / 2);
  const note = str(ctx.body.note, 1000, 'Izoh', true);
  return await tx(async () => {
    await revokeCoins(s.user_id, 'sub' + s.id);
    await addCoins(s.user_id, coins, 'grade', 'sub' + s.id, false);
    await run("UPDATE submissions SET status='graded', grade=?, coins=?, graded_at=?, note=?, seen_at=COALESCE(seen_at,?) WHERE id=?", grade, coins, now(), note, now(), s.id);
    const text = `✅ “${s.title}” — baho ${grade}` + (coins ? `, +${coins} coin` : '') + (s.late ? ' (kechikkan, coin yarmi)' : '') + (note ? `\n${note}` : '');
    await run('INSERT INTO messages(teacher_id,student_id,sender_id,body,created) VALUES(?,?,?,?,?)', u.id, s.user_id, u.id, text, now());
    return { grade, coins };
  });
});

// --- reyting ---
const shortName = (n) => { const p = String(n).trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0]; };
route('GET', '/api/rating', async (ctx) => {
  const u = needUser(ctx);
  const scope = ['friends', 'group', 'all'].includes(ctx.url.searchParams.get('scope')) ? ctx.url.searchParams.get('scope') : 'group';
  const period = ctx.url.searchParams.get('period') === 'month' ? 'month' : 'week';
  const since = today(now() - (period === 'month' ? 29 : 6) * 864e5);
  let ids;
  if (scope === 'group') ids = (await all('SELECT DISTINCT b.user_id id FROM members a JOIN members b ON b.group_id=a.group_id WHERE a.user_id=?', u.id)).map((r) => r.id);
  else if (scope === 'friends') ids = (await all('SELECT id FROM users WHERE ref_by=? UNION SELECT ref_by FROM users WHERE id=? AND ref_by IS NOT NULL UNION SELECT id FROM users WHERE ref_by=(SELECT ref_by FROM users WHERE id=?) AND ref_by IS NOT NULL', u.id, u.id, u.id)).map((r) => r.id);
  else ids = (await all('SELECT user_id id FROM coin_log WHERE day>=? AND amount>0 GROUP BY user_id ORDER BY SUM(amount) DESC LIMIT 100', since)).map((r) => r.id);
  if (!ids.includes(u.id)) ids.push(u.id);
  const rows = (await Promise.all(ids.map(async (id) => {
    const x = await one('SELECT id, name, total_earned, blocked, avatar FROM users WHERE id=?', id); if (!x || x.blocked) return null;
    return { id: x.id, name: x.id === u.id ? x.name : shortName(x.name), score: (await one('SELECT COALESCE(SUM(amount),0) s FROM coin_log WHERE user_id=? AND day>=? AND amount>0', x.id, since)).s,
      level: levelOf(x.total_earned || 0), streak: await streakOf(x.id), me: x.id === u.id, av: avTok(x.avatar) };
  }))).filter(Boolean).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { r.rank = i + 1; });
  const me = rows.find((r) => r.me);
  const ahead = me && me.rank > 1 ? rows[me.rank - 2] : null;
  return { scope, period, rows: rows.slice(0, 50), me, gap: ahead ? ahead.score - me.score + 1 : 0, total: rows.length };
});

// --- fokus taymer ---
route('POST', '/api/focus/start', async (ctx) => {
  const u = needUser(ctx); rateLimit('fs:' + u.id, 40, 3600e3);
  const minutes = Number(ctx.body.minutes); if (!FOCUS_MIN.includes(minutes)) bad('Daqiqa: 15, 25, 50 yoki 90');
  await run('DELETE FROM focus WHERE user_id=? AND ended IS NULL', u.id);
  const r = await run('INSERT INTO focus(user_id,minutes,label,started,day) VALUES(?,?,?,?,?)', u.id, minutes, str(ctx.body.label, 80, 'Nom', true), now(), today());
  return { id: Number(r.lastInsertRowid), ends: now() + minutes * 60000 };
});
route('POST', '/api/focus/:id/finish', async (ctx) => {
  const u = needUser(ctx);
  const f = await one('SELECT * FROM focus WHERE id=? AND user_id=? AND ended IS NULL', Number(ctx.params.id), u.id); if (!f) throw new HttpError(404, 'Sessiya topilmadi');
  if (now() < f.started + f.minutes * 60000 - 5000) { await run('DELETE FROM focus WHERE id=?', f.id); bad('Taymer tugamasdan to‘xtatildi, coin berilmadi'); }
  const coins = await addCoins(u.id, Math.round(f.minutes / 5), 'focus', 'f' + f.id, true);
  await run('UPDATE focus SET ended=?, coins=?, day=? WHERE id=?', now(), coins, today(), f.id); await refCheck(u.id);
  return { coins, minutes: f.minutes };
});
route('POST', '/api/focus/:id/cancel', async (ctx) => { const u = needUser(ctx); await run('DELETE FROM focus WHERE id=? AND user_id=? AND ended IS NULL', Number(ctx.params.id), u.id); return { ok: true }; });

// --- haftalik natija ---
route('GET', '/api/stats', async (ctx) => {
  const u = needUser(ctx); const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = today(now() - i * 864e5);
    days.push({ day: d,
      habits: (await one('SELECT COUNT(*) n FROM habit_logs h JOIN items i ON i.id=h.item_id WHERE i.user_id=? AND h.day=?', u.id, d)).n,
      own: (await one('SELECT COUNT(*) n FROM items WHERE user_id=? AND done_day=?', u.id, d)).n,
      subs: (await one("SELECT COUNT(*) n FROM submissions WHERE user_id=? AND day=? AND status<>'replaced'", u.id, d)).n,
      focus: (await one('SELECT COALESCE(SUM(minutes),0) m FROM focus WHERE user_id=? AND day=? AND ended IS NOT NULL', u.id, d)).m,
      coins: (await one('SELECT COALESCE(SUM(amount),0) s FROM coin_log WHERE user_id=? AND day=? AND amount>0', u.id, d)).s });
  }
  const prevSince = today(now() - 13 * 864e5), prevTo = today(now() - 7 * 864e5);
  const prevCoins = (await one('SELECT COALESCE(SUM(amount),0) s FROM coin_log WHERE user_id=? AND day>=? AND day<=? AND amount>0', u.id, prevSince, prevTo)).s;
  const grades = await one("SELECT AVG(grade) a, COUNT(*) n FROM submissions WHERE user_id=? AND status='graded' AND day>=?", u.id, days[0].day);
  const goal = await goalSummary(await activeGoal(u.id)); if (goal) delete goal.milestones;
  return { days, prevCoins, avgGrade: grades.n ? Math.round(grades.a * 10) / 10 : null, graded: grades.n, streak: await streakOf(u.id), level: levelOf(u.total_earned || 0), goal };
});

// --- challenge ---
async function chProgress(userId, c, uc) {
  if (!c) return null;
  const since = uc ? uc.joined : now(); const sinceDay = today(since);
  let p = 0;
  if (!uc) p = 0;
  else if (c.kind === 'habit') p = uc.item_id ? (await one('SELECT COUNT(*) n FROM habit_logs WHERE item_id=? AND day>=?', uc.item_id, sinceDay)).n : 0;
  else if (c.kind === 'focus') p = (await one('SELECT COALESCE(SUM(minutes),0) m FROM focus WHERE user_id=? AND ended IS NOT NULL AND started>=?', userId, since)).m;
  else if (c.kind === 'subs') p = (await one("SELECT COUNT(DISTINCT task_id) n FROM submissions WHERE user_id=? AND created>=? AND status<>'replaced'", userId, since)).n;
  else if (c.kind === 'own') p = (await one("SELECT COUNT(*) n FROM items WHERE user_id=? AND kind='task' AND done_day>=?", userId, sinceDay)).n;
  else if (c.kind === 'streak') p = await streakOf(userId);
  else if (c.kind === 'friends') p = (await one('SELECT COUNT(*) n FROM users WHERE ref_by=? AND created>=?', userId, since)).n;
  const daysLeft = c.kind === 'habit' && uc ? Math.max(0, c.target - Math.floor((now() - uc.joined) / 864e5)) : null;
  return { ...c, joined: uc ? uc.joined : null, claimed: uc ? !!uc.claimed_at : false, progress: Math.min(p, c.target), pct: Math.min(100, Math.round(100 * p / c.target)),
    done: p >= c.target, daysLeft, people: (await one('SELECT COUNT(*) n FROM user_challenges WHERE ch_id=?', c.id)).n,
    today: c.kind === 'habit' && uc && uc.item_id ? !!await one('SELECT 1 FROM habit_logs WHERE item_id=? AND day=?', uc.item_id, today()) : null, item_id: uc ? uc.item_id : null };
}
route('GET', '/api/challenges', async (ctx) => {
  const u = needUser(ctx);
  const mine = new Map((await all('SELECT * FROM user_challenges WHERE user_id=?', u.id)).map((r) => [r.ch_id, r]));
  return { items: (await Promise.all(CHALLENGES.map(async (c) => await chProgress(u.id, c, mine.get(c.id))))) };
});
route('POST', '/api/challenges/:id/join', async (ctx) => {
  const u = needUser(ctx); const c = CH[ctx.params.id]; if (!c) throw new HttpError(404, 'Challenge topilmadi');
  if (await one('SELECT 1 FROM user_challenges WHERE user_id=? AND ch_id=?', u.id, c.id)) return { already: true };
  if ((await one('SELECT COUNT(*) n FROM user_challenges WHERE user_id=? AND claimed_at IS NULL', u.id)).n >= 5) bad('Bir vaqtda ko‘pi bilan 5 ta challenge. Avval birini tugating.');
  return await tx(async () => {
    let itemId = null;
    if (c.kind === 'habit') itemId = Number((await run('INSERT INTO items(user_id,title,kind,created) VALUES(?,?,?,?)', u.id, c.title, 'habit', now())).lastInsertRowid);
    await run('INSERT INTO user_challenges(user_id,ch_id,joined,item_id) VALUES(?,?,?,?)', u.id, c.id, now(), itemId);
    return { joined: true, item_id: itemId };
  });
});
route('POST', '/api/challenges/:id/leave', async (ctx) => {
  const u = needUser(ctx); const uc = await one('SELECT * FROM user_challenges WHERE user_id=? AND ch_id=? AND claimed_at IS NULL', u.id, String(ctx.params.id));
  if (!uc) throw new HttpError(404, 'Topilmadi');
  await tx(async () => { if (uc.item_id) await run('UPDATE items SET active=0 WHERE id=?', uc.item_id); await run('DELETE FROM user_challenges WHERE user_id=? AND ch_id=?', u.id, uc.ch_id); });
  return { ok: true };
});
route('POST', '/api/challenges/:id/claim', async (ctx) => {
  const u = needUser(ctx); const c = CH[ctx.params.id]; if (!c) throw new HttpError(404, 'Topilmadi');
  const uc = await one('SELECT * FROM user_challenges WHERE user_id=? AND ch_id=?', u.id, c.id); if (!uc) bad('Avval challenge’ga qo‘shiling');
  if (uc.claimed_at) bad('Mukofot olingan');
  const pr = await chProgress(u.id, c, uc); if (!pr.done) bad(`Hali tugamadi: ${pr.progress} / ${c.target}`);
  return await tx(async () => { await run('UPDATE user_challenges SET claimed_at=? WHERE user_id=? AND ch_id=?', now(), u.id, c.id); if (uc.item_id) await run('UPDATE items SET active=0 WHERE id=?', uc.item_id);
    return { coins: await addCoins(u.id, c.reward, 'challenge', 'ch' + c.id, false) }; });
});

// --- do'st taklifi ---
route('GET', '/api/referral', async (ctx) => {
  const u = needUser(ctx); const code = await myRefCode(u.id);
  const friends = (await Promise.all((await all('SELECT id, name, created, ref_paid FROM users WHERE ref_by=? ORDER BY created DESC LIMIT 50', u.id))
    .map(async (f) => ({ name: shortName(f.name), created: f.created, active: (await activityDays(f.id)).size, joined: f.ref_paid >= 1, paid: f.ref_paid >= 2 }))));
  const earned = (await one("SELECT COALESCE(SUM(amount),0) s FROM coin_log WHERE user_id=? AND reason IN ('ref_join','ref_active')", u.id)).s;
  return { code, friends, earned, rewards: { newUser: LIMITS.refNew, join: LIMITS.refJoin, active: LIMITS.refActive, days: LIMITS.refActiveDays } };
});

// --- ustoz: vazifa tafsiloti va isbotni tekshirish ---
route('GET', '/api/teacher/tasks/:id', async (ctx) => {
  const u = needTeacher(ctx);
  const t = await one('SELECT t.*, g.name grp FROM tasks t JOIN groups_ g ON g.id=t.group_id WHERE t.id=? AND t.teacher_id=?', Number(ctx.params.id), u.id); if (!t) throw new HttpError(404, 'Topilmadi');
  const rows = await all(`SELECT st.id, st.name, split_part(st.avatar, ':', 1) av, s.id sub_id, s.status, s.grade, s.late, s.created FROM members m JOIN users st ON st.id=m.user_id
    LEFT JOIN submissions s ON s.id=(SELECT id FROM submissions WHERE task_id=? AND user_id=st.id AND status<>'replaced' ORDER BY id DESC LIMIT 1)
    WHERE m.group_id=? ORDER BY s.status IS NULL DESC, st.name`, t.id, t.group_id);
  const c = (st) => rows.filter((r) => r.status === st).length;
  return { task: t, rows, counts: { total: rows.length, pending: await c('pending'), graded: await c('graded'), redo: await c('redo'), missing: rows.filter((r) => !r.status).length } };
});
route('POST', '/api/teacher/tasks/:id/remind', async (ctx) => {
  const u = needTeacher(ctx); rateLimit('rem:' + u.id, 20, 3600e3);
  const t = await one('SELECT * FROM tasks WHERE id=? AND teacher_id=?', Number(ctx.params.id), u.id); if (!t) throw new HttpError(404, 'Topilmadi');
  const miss = await all(`SELECT m.user_id FROM members m WHERE m.group_id=? AND NOT EXISTS(SELECT 1 FROM submissions s WHERE s.task_id=? AND s.user_id=m.user_id AND s.status IN ('pending','graded'))`, t.group_id, t.id);
  const text = `⏰ Eslatma: “${t.title}” vazifasini topshirishni unutmang.` + (t.due ? ` Muddat: ${new Date(t.due + CFG.tzMin * 60000).toISOString().slice(0, 16).replace('T', ' ')}.` : '');
  for (const m of miss) await run('INSERT INTO messages(teacher_id,student_id,sender_id,body,created) VALUES(?,?,?,?,?)', u.id, m.user_id, u.id, text, now());
  return { sent: miss.length };
});
route('GET', '/api/teacher/submissions/:id', async (ctx) => {
  const u = needTeacher(ctx);
  const s = await one(`SELECT s.*, t.title task, t.coins max, t.due, t.details, t.proof, st.name student, st.id student_id, split_part(st.avatar, ':', 1) av, g.name grp FROM submissions s JOIN tasks t ON t.id=s.task_id
    JOIN users st ON st.id=s.user_id JOIN groups_ g ON g.id=t.group_id WHERE s.id=? AND t.teacher_id=?`, Number(ctx.params.id), u.id);
  if (!s) throw new HttpError(404, 'Topilmadi');
  if (!s.seen_at) await run('UPDATE submissions SET seen_at=? WHERE id=?', now(), s.id);
  const files = await subFiles(s.id); if (!files.length && s.file_id) files.push(await one('SELECT id, mime, name FROM files WHERE id=?', s.file_id));
  const history = await one("SELECT COUNT(*) n, AVG(grade) a FROM submissions s JOIN tasks t ON t.id=s.task_id WHERE s.user_id=? AND t.teacher_id=? AND s.status='graded'", s.user_id, u.id);
  const queue = (await all(`SELECT s.id FROM submissions s JOIN tasks t ON t.id=s.task_id WHERE t.teacher_id=? AND s.status='pending' ORDER BY s.created`, u.id)).map((r) => r.id);
  return { sub: s, files, history: { graded: history.n, avg: history.n ? Math.round(history.a * 10) / 10 : null, streak: await streakOf(s.user_id) }, queue };
});
route('POST', '/api/teacher/submissions/:id/redo', async (ctx) => {
  const u = needTeacher(ctx);
  const s = await one(`SELECT s.*, t.title FROM submissions s JOIN tasks t ON t.id=s.task_id WHERE s.id=? AND t.teacher_id=? AND s.status='pending'`, Number(ctx.params.id), u.id);
  if (!s) throw new HttpError(404, 'Topilmadi');
  const note = str(ctx.body.note, 1000, 'Izoh');
  await tx(async () => { await run("UPDATE submissions SET status='redo', note=?, seen_at=COALESCE(seen_at,?) WHERE id=?", note, now(), s.id);
    await run('INSERT INTO messages(teacher_id,student_id,sender_id,body,created) VALUES(?,?,?,?,?)', u.id, s.user_id, u.id, `↩️ “${s.title}” — qayta ishlab yuboring:\n${note}`, now()); });
  return { ok: true };
});

// --- sovg'alar: ilova (admin) beradi, hamma foydalanuvchi coin bilan oladi ---
const giftLeft = async (g) => (g.stock == null ? null : Math.max(0, g.stock - (await one("SELECT COUNT(*) n FROM gift_orders WHERE gift_id=? AND status<>'cancelled'", g.id)).n));
route('GET', '/api/prizes', async (ctx) => {
  const u = needUser(ctx);
  const age = Math.floor((now() - u.created) / 864e5);
  const prizes = (await Promise.all((await all('SELECT id, title, descr, cost, stock, min_days, cat, image FROM gifts WHERE active=1 ORDER BY cost')).map(async (g) => ({ ...g, image: g.image ? 1 : 0, left: await giftLeft(g), daysLeft: Math.max(0, g.min_days - age) }))));
  const rate30 = (await one('SELECT COALESCE(SUM(amount),0) s FROM coin_log WHERE user_id=? AND amount>0 AND created>?', u.id, now() - 30 * 864e5)).s;
  const mine = await all(`SELECT o.id, o.status, o.cost, o.created, o.done_at, o.admin_note, g.title FROM gift_orders o JOIN gifts g ON g.id=o.gift_id WHERE o.user_id=? ORDER BY o.id DESC LIMIT 30`, u.id);
  return { coins: u.coins, prizes, mine, rate30, age };
});
route('POST', '/api/prizes/:id/redeem', async (ctx) => {
  const u = needUser(ctx); rateLimit('rd:' + u.id, 20, 3600e3);
  const g = await one('SELECT * FROM gifts WHERE id=? AND active=1', Number(ctx.params.id)); if (!g) throw new HttpError(404, 'Sovg‘a topilmadi');
  const contact = str(ctx.body.contact, 200, 'Aloqa', true);
  return await tx(async () => {
    const me = await one('SELECT coins FROM users WHERE id=?', u.id);
    if (me.coins < g.cost) bad(`Yana ${g.cost - me.coins} coin kerak`);
    const age = Math.floor((now() - u.created) / 864e5); if (age < g.min_days) bad(`Bu sovg‘a ilovada ${g.min_days} kun bo‘lganlar uchun. Yana ${g.min_days - age} kun`);
    if (await giftLeft(g) === 0) bad('Bu sovg‘a tugadi');
    if ((await one("SELECT COUNT(*) n FROM gift_orders WHERE user_id=? AND status='pending'", u.id)).n >= 3) bad('Avvalgi so‘rovlaringiz bajarilishini kuting (3 tagacha)');
    const id = Number((await run('INSERT INTO gift_orders(gift_id,user_id,cost,contact,created) VALUES(?,?,?,?,?)', g.id, u.id, g.cost, contact, now())).lastInsertRowid);
    await addCoins(u.id, -g.cost, 'gift', 'gift' + id, false);
    return { id, coins: (await one('SELECT coins FROM users WHERE id=?', u.id)).coins };
  });
});

// --- onlayn dars xonasi ---
// Video tashqi xizmatda (Jitsi / Google Meet / Zoom / Telegram). Bizda: jadval, xabar, qo'shilish tugmasi va davomat.
function lessonLink(v) {
  const l = String(v || '').trim();
  if (!l) return 'https://meet.jit.si/intizom-' + crypto.randomBytes(9).toString('hex');
  if (l.length > 300 || !/^https:\/\/[^\s<>"']+$/i.test(l)) bad('Havola https:// bilan boshlansin (Zoom, Google Meet, Jitsi yoki Telegram)');
  return l;
}
const lessonState = (l) => (l.cancelled ? 'cancelled' : now() > l.starts + l.minutes * 60000 ? 'ended' : now() >= l.starts - LIMITS.lessonEarlyMin * 60000 ? 'live' : 'soon');
async function lessonOut(l, extra) {
  return { id: l.id, title: l.title, starts: l.starts, minutes: l.minutes, note: l.note, state: lessonState(l), teacher: l.teacher, teacher_id: l.teacher_id,
    groups: await all('SELECT g.id, g.name FROM lesson_groups lg JOIN groups_ g ON g.id=lg.group_id WHERE lg.lesson_id=?', l.id), ...extra };
}
async function studentLessons(u, limit) {
  return (await Promise.all((await all(`SELECT DISTINCT l.*, tu.name teacher FROM lessons l JOIN lesson_groups lg ON lg.lesson_id=l.id JOIN members m ON m.group_id=lg.group_id AND m.user_id=?
      JOIN groups_ g ON g.id=lg.group_id AND g.archived=0 JOIN users tu ON tu.id=l.teacher_id
    WHERE l.cancelled=0 AND l.starts + l.minutes*60000 > ? ORDER BY l.starts LIMIT ?`, u.id, now(), limit))
    .map(async (l) => { const st = lessonState(l); return await lessonOut(l, { link: st === 'live' ? l.link : null, attended: !!await one('SELECT 1 FROM lesson_att WHERE lesson_id=? AND user_id=?', l.id, u.id) }); })));
}
route('POST', '/api/teacher/lessons', async (ctx) => {
  const u = needTeacher(ctx); const b = ctx.body; rateLimit('les:' + u.id, 30, 3600e3);
  const ids = [...new Set([].concat(b.group_ids || []).map(Number))]; if (!ids.length) bad('Guruhni tanlang');
  const groups = (await Promise.all(ids.map(async (id) => await ownGroup(u.id, id))));
  const title = str(b.title, 120, 'Dars mavzusi'); const note = str(b.note, 500, 'Izoh', true);
  const starts = Number(new Date(b.starts)); if (!Number.isFinite(starts)) bad('Vaqt noto‘g‘ri');
  if (starts < now() - 10 * 60000 || starts > now() + 60 * 864e5) bad('Vaqt hozirdan 60 kungacha bo‘lsin');
  const minutes = Number(b.minutes); if (![30, 45, 60, 90, 120].includes(minutes)) bad('Davomiylik: 30, 45, 60, 90 yoki 120 daqiqa');
  const link = lessonLink(b.link);
  const id = await tx(async () => {
    const id = Number((await run('INSERT INTO lessons(teacher_id,title,starts,minutes,link,note,created) VALUES(?,?,?,?,?,?,?)', u.id, title, starts, minutes, link, note, now())).lastInsertRowid);
    const when = new Date(starts + CFG.tzMin * 60000).toISOString().slice(0, 16).replace('T', ' ');
    const studs = new Set();
    for (const g of groups) { await run('INSERT INTO lesson_groups VALUES(?,?)', id, g.id); (await all('SELECT user_id FROM members WHERE group_id=?', g.id)).forEach((m) => studs.add(m.user_id)); }
    for (const sid of studs) await run('INSERT INTO messages(teacher_id,student_id,sender_id,body,created) VALUES(?,?,?,?,?)', u.id, sid, u.id, `📹 Onlayn dars: “${title}”\n${when}, ${minutes} daqiqa. Qo‘shilish tugmasi Bugun ekranida chiqadi.`, now());
    return id;
  });
  return { id, link, notified: true };
});
route('GET', '/api/teacher/lessons', async (ctx) => {
  const u = needTeacher(ctx);
  const rows = await all('SELECT l.*, ?::text teacher FROM lessons l WHERE teacher_id=? AND cancelled=0 AND starts > ? ORDER BY starts DESC LIMIT 60', u.name, u.id, now() - 30 * 864e5);
  return { lessons: (await Promise.all(rows.map(async (l) => await lessonOut(l, { link: l.link, attended: (await one('SELECT COUNT(*) n FROM lesson_att WHERE lesson_id=?', l.id)).n,
    invited: (await one('SELECT COUNT(DISTINCT m.user_id) n FROM lesson_groups lg JOIN members m ON m.group_id=lg.group_id WHERE lg.lesson_id=?', l.id)).n })))) };
});
route('GET', '/api/teacher/lessons/:id', async (ctx) => {
  const u = needTeacher(ctx); const l = await one('SELECT l.*, ?::text teacher FROM lessons l WHERE id=? AND teacher_id=?', u.name, Number(ctx.params.id), u.id); if (!l) throw new HttpError(404, 'Topilmadi');
  const rows = await all(`SELECT DISTINCT s.id, s.name, split_part(s.avatar, ':', 1) av, a.joined FROM lesson_groups lg JOIN members m ON m.group_id=lg.group_id JOIN users s ON s.id=m.user_id
    LEFT JOIN lesson_att a ON a.lesson_id=lg.lesson_id AND a.user_id=s.id WHERE lg.lesson_id=? ORDER BY a.joined, s.name`, l.id);
  return { lesson: await lessonOut(l, { link: l.link }), rows };
});
route('POST', '/api/teacher/lessons/:id/cancel', async (ctx) => {
  const u = needTeacher(ctx); const l = await one('SELECT * FROM lessons WHERE id=? AND teacher_id=? AND cancelled=0', Number(ctx.params.id), u.id); if (!l) throw new HttpError(404, 'Topilmadi');
  await tx(async () => { await run('UPDATE lessons SET cancelled=1 WHERE id=?', l.id);
    const studs = await all('SELECT DISTINCT m.user_id FROM lesson_groups lg JOIN members m ON m.group_id=lg.group_id WHERE lg.lesson_id=?', l.id);
    for (const s of studs) await run('INSERT INTO messages(teacher_id,student_id,sender_id,body,created) VALUES(?,?,?,?,?)', u.id, s.user_id, u.id, `❌ “${l.title}” onlayn darsi bekor qilindi.`, now()); });
  return { ok: true };
});
route('GET', '/api/lessons', async (ctx) => ({ lessons: await studentLessons(needUser(ctx), 30) }));
route('POST', '/api/lessons/:id/join', async (ctx) => {
  const u = needUser(ctx);
  const l = await one(`SELECT DISTINCT l.* FROM lessons l JOIN lesson_groups lg ON lg.lesson_id=l.id JOIN members m ON m.group_id=lg.group_id AND m.user_id=? WHERE l.id=? AND l.cancelled=0`, u.id, Number(ctx.params.id));
  if (!l) throw new HttpError(404, 'Dars topilmadi');
  const st = lessonState(l);
  if (st === 'soon') bad(`Xona dars boshlanishidan ${LIMITS.lessonEarlyMin} daqiqa oldin ochiladi`);
  if (st === 'ended') bad('Dars tugagan');
  let coins = 0;
  await tx(async () => { if (!await one('SELECT 1 FROM lesson_att WHERE lesson_id=? AND user_id=?', l.id, u.id)) { await run('INSERT INTO lesson_att VALUES(?,?,?)', l.id, u.id, now()); coins = await addCoins(u.id, LIMITS.lessonCoin, 'lesson', 'les' + l.id, false); } });
  await refCheck(u.id);
  return { link: l.link, coins };
});

// --- admin ---
route('POST', '/api/admin/login', async (ctx) => {
  if (!(await adminEnabled())) throw new HttpError(503, 'Admin hali o‘rnatilmagan');
  rateLimit('adm:' + ip(ctx.req), 5, 900e3); rateLimit('adm:all', 30, 900e3);
  if (!(await checkAdminCode(ctx.body.code || ''))) throw new HttpError(401, 'Kod noto‘g‘ri');
  await startAdminSession(ctx.req, ctx.res);
  if (ctx.user) await claimOwner(ctx.user.id);
  return { ok: true };
});
// Ilova ichidan admin panelga kirish (Profil → Sozlamalar → Admin). 401 qaytarmaydi: ilova uni "chiqish" deb tushunadi.
route('GET', '/api/owner', async (ctx) => {
  const u = needUser(ctx); const cfg = await adminConfig(); const owner = await ownerId();
  if (!cfg) return { configured: false };
  if (owner && owner !== u.id) throw new HttpError(404, 'Topilmadi');
  return { configured: true, open: await isAdmin(ctx.req) && owner === u.id ? cfg.path : null };
});
route('POST', '/api/owner/enter', async (ctx) => {
  const u = needUser(ctx); const cfg = await adminConfig(); if (!cfg) bad('Admin hali o‘rnatilmagan');
  const owner = await ownerId(); if (owner && owner !== u.id) throw new HttpError(404, 'Topilmadi');
  rateLimit('adm:' + ip(ctx.req), 5, 900e3); rateLimit('admu:' + u.id, 5, 900e3); rateLimit('adm:all', 30, 900e3);
  if (!(await checkAdminCode(ctx.body.code || ''))) bad('Kod noto‘g‘ri');
  await startAdminSession(ctx.req, ctx.res); await claimOwner(u.id);
  return { path: cfg.path };
});
route('POST', '/api/admin/logout', async (ctx) => {
  const t = parseCookies(ctx.req).iz_a; if (t) await run('DELETE FROM admin_sessions WHERE token_hash=?', sha(t));
  setCookie(ctx.req, ctx.res, 'iz_a', '', 0); return { ok: true };
});
route('GET', '/api/admin/stats', async (ctx) => {
  await needAdmin(ctx); const dayStart = Date.parse(today() + 'T00:00:00Z') - CFG.tzMin * 60000;
  const c = async (sql, ...a) => (await one(sql, ...a)).n;
  return {
    users: await c('SELECT COUNT(*) n FROM users'), students: await c("SELECT COUNT(*) n FROM users WHERE role='student'"),
    teachers: await c("SELECT COUNT(*) n FROM users WHERE role='teacher'"), self: await c("SELECT COUNT(*) n FROM users WHERE role='self'"),
    wantTeacher: await c('SELECT COUNT(*) n FROM users WHERE wants_teacher=1'),
    activeToday: await c('SELECT COUNT(*) n FROM users WHERE last_seen>?', dayStart), newToday: await c('SELECT COUNT(*) n FROM users WHERE created>?', dayStart),
    groups: await c('SELECT COUNT(*) n FROM groups_ WHERE archived=0'), tasks: await c('SELECT COUNT(*) n FROM tasks'),
    subsToday: await c('SELECT COUNT(*) n FROM submissions WHERE created>?', dayStart), pending: await c("SELECT COUNT(*) n FROM submissions WHERE status='pending'"),
    giftsPending: await c("SELECT COUNT(*) n FROM gift_orders WHERE status='pending'"),
    gradedToday: await c("SELECT COUNT(*) n FROM submissions WHERE status='graded' AND graded_at>?", dayStart),
  };
});
route('GET', '/api/admin/teacher-codes', async (ctx) => {
  await needAdmin(ctx);
  return { codes: await all('SELECT c.code, c.note, c.created, c.expires, c.used_at, u.name used_name, u.phone used_phone FROM teacher_codes c LEFT JOIN users u ON u.id=c.used_by ORDER BY c.created DESC LIMIT 100'),
    waiting: await all('SELECT id, name, phone, created FROM users WHERE wants_teacher=1 ORDER BY created DESC LIMIT 100') };
});
route('POST', '/api/admin/teacher-codes', async (ctx) => {
  await needAdmin(ctx); const note = str(ctx.body.note, 120, 'Izoh', true);
  let code; do { code = 'UST' + rcode(8); } while (await one('SELECT 1 FROM teacher_codes WHERE code=?', code));
  await run('INSERT INTO teacher_codes VALUES(?,?,?,?,NULL,NULL)', code, note, now(), now() + 14 * 864e5);
  return { code, pretty: `UST-${code.slice(3, 7)}-${code.slice(7)}` };
});
route('POST', '/api/admin/teacher-codes/:code/revoke', async (ctx) => {
  await needAdmin(ctx); await run('UPDATE teacher_codes SET expires=0 WHERE code=? AND used_by IS NULL', String(ctx.params.code)); return { ok: true };
});
route('GET', '/api/admin/users', async (ctx) => {
  await needAdmin(ctx); const s = '%' + String(ctx.url.searchParams.get('q') || '').slice(0, 40) + '%';
  return { users: await all(`SELECT id, name, phone, role, wants_teacher, coins, blocked, created, last_seen,
      (SELECT COUNT(*) FROM groups_ WHERE teacher_id=users.id AND archived=0) groups FROM users WHERE name ILIKE ? OR phone ILIKE ? ORDER BY id DESC LIMIT 100`, s, s) };
});
route('POST', '/api/admin/users/:id/:act', async (ctx) => {
  await needAdmin(ctx); const id = Number(ctx.params.id);
  if (ctx.params.act === 'block') { await run('UPDATE users SET blocked=1 WHERE id=?', id); await run('DELETE FROM sessions WHERE user_id=?', id); }
  else if (ctx.params.act === 'unblock') await run('UPDATE users SET blocked=0 WHERE id=?', id);
  else if (ctx.params.act === 'unteacher') await run("UPDATE users SET role='student' WHERE id=? AND role='teacher'", id);
  else if (ctx.params.act === 'resetpin') { const pin = String(crypto.randomInt(100000, 999999)); await run('UPDATE users SET pin_hash=? WHERE id=?', hashPin(pin), id); await run('DELETE FROM sessions WHERE user_id=?', id); return { pin }; }
  else bad('Noma’lum amal');
  return { ok: true };
});
route('GET', '/api/admin/gifts', async (ctx) => {
  await needAdmin(ctx);
  const gifts = (await Promise.all((await all('SELECT * FROM gifts WHERE active=1 ORDER BY cost')).map(async (g) => ({ ...g, image: g.image ? 1 : 0, left: await giftLeft(g), taken: (await one("SELECT COUNT(*) n FROM gift_orders WHERE gift_id=? AND status<>'cancelled'", g.id)).n }))));
  const RS = { habit: 'odat', own: 'reja', focus: 'fokus', grade: 'ustoz bahosi', challenge: 'challenge', ref_new: 'taklif', ref_join: 'taklif', ref_active: 'taklif', lesson: 'onlayn dars', join: 'guruh', streak7: 'seriya' };
  const orders = (await Promise.all((await all(`SELECT o.*, g.title, u.name, u.phone, u.created ucreated FROM gift_orders o JOIN gifts g ON g.id=o.gift_id JOIN users u ON u.id=o.user_id
    WHERE o.status='pending' OR o.done_at>? ORDER BY o.status='pending' DESC, o.id DESC LIMIT 200`, now() - 30 * 864e5)).map(async (o) => {
    if (o.status !== 'pending') return o;
    const by = {}; for (const r of await all('SELECT reason, SUM(amount) s FROM coin_log WHERE user_id=? AND amount>0 GROUP BY reason', o.user_id)) { const k = RS[r.reason] || r.reason; by[k] = (by[k] || 0) + r.s; }
    return { ...o, sources: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v}`).join(' · '), days: Math.floor((now() - o.ucreated) / 864e5) };
  })));
  return { gifts, orders };
});
route('POST', '/api/admin/gifts', async (ctx) => {
  await needAdmin(ctx);
  const title = str(ctx.body.title, 80, 'Sovg‘a nomi'); const descr = str(ctx.body.descr, 200, 'Izoh', true);
  const cost = Math.round(Number(ctx.body.cost)); if (!(cost >= 50 && cost <= 100000)) bad('Narx 50 dan 100 000 coin gacha');
  const stock = ctx.body.stock === '' || ctx.body.stock == null ? null : Math.round(Number(ctx.body.stock)); if (stock != null && !(stock >= 1 && stock <= 100000)) bad('Soni noto‘g‘ri');
  const minDays = Math.max(0, Math.min(730, Math.round(Number(ctx.body.min_days) || 0)));
  const cat = GIFT_CATS.includes(ctx.body.cat) ? ctx.body.cat : 'uy';
  return { id: Number((await run('INSERT INTO gifts(title,descr,cost,stock,min_days,cat,created) VALUES(?,?,?,?,?,?,?)', title, descr, cost, stock, minDays, cat, now())).lastInsertRowid) };
});
// Tayyor katalog (catalog/gifts.json, 100+ sovg'a): faol foydalanuvchi oyiga ~3 000 coin yig'adi (o'rtacha ~1 500), narxlar 3–12 oyga mo'ljallangan
const GIFT_CATS = ['telefon', 'noutbuk', 'planshet', 'quloqchin', 'soat', 'kolonka', 'kamera', 'oyin', 'kompyuter', 'kitob', 'kurs', 'sport', 'sumka', 'musiqa', 'sayohat', 'uy'];
const GIFT_PRESET = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog', 'gifts.json'), 'utf8'));
route('POST', '/api/admin/gifts/preset', async (ctx) => {
  await needAdmin(ctx); let n = 0;
  await tx(async () => { for (const g of GIFT_PRESET) if (!await one('SELECT 1 FROM gifts WHERE title=? AND active=1', g.title)) { await run('INSERT INTO gifts(title,descr,cost,stock,min_days,cat,created) VALUES(?,?,?,?,?,?,?)', g.title, g.descr || null, g.cost, g.stock ?? 1, g.min_days, g.cat, now()); n++; } });
  return { added: n, total: GIFT_PRESET.length };
});
// Sovg'a rasmi: admin yuklaydi (jpeg/png/webp, 2 MB gacha). Rasm bo'lmasa ilova toifa rasmini chizadi.
const GIFT_IMG = new Set(['image/jpeg', 'image/png', 'image/webp']);
route('POST', '/api/admin/gifts/:id/image', async (ctx) => {
  await needAdmin(ctx);
  const g = await one('SELECT * FROM gifts WHERE id=?', Number(ctx.params.id)); if (!g) throw new HttpError(404, 'Sovg‘a topilmadi');
  const mime = String(ctx.req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!GIFT_IMG.has(mime)) bad('Faqat JPG, PNG yoki WEBP rasm');
  const buf = await readBody(ctx.req, 2 * 1024 * 1024); if (!buf.length) bad('Fayl bo‘sh');
  const id = 'g' + crypto.randomBytes(12).toString('hex');
  await saveFile(id, buf, mime);
  if (g.image) await removeFile(g.image.split(':')[0]);
  await run('UPDATE gifts SET image=? WHERE id=?', id + ':' + mime, g.id);
  return { ok: true };
});
route('POST', '/api/admin/gifts/:id/image-remove', async (ctx) => {
  await needAdmin(ctx); const g = await one('SELECT * FROM gifts WHERE id=?', Number(ctx.params.id)); if (!g) throw new HttpError(404, 'Sovg‘a topilmadi');
  if (g.image) { await removeFile(g.image.split(':')[0]); await run('UPDATE gifts SET image=NULL WHERE id=?', g.id); }
  return { ok: true };
});
route('GET', '/api/gifts/:id/image', async (ctx) => {
  if (!ctx.user && !await isAdmin(ctx.req)) throw new HttpError(401, 'Kiring');
  const g = await one('SELECT image FROM gifts WHERE id=?', Number(ctx.params.id)); if (!g || !g.image) throw new HttpError(404, 'Topilmadi');
  const [fid, mime] = g.image.split(':'); const fo = await openFile(fid);
  if (!fo) throw new HttpError(404, 'Topilmadi');
  return fileOut(fo.stream, { 'Content-Type': mime, 'Content-Length': String(fo.size), 'Cache-Control': 'private, max-age=86400',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; sandbox" });
});
route('POST', '/api/admin/gifts/:id/archive', async (ctx) => { await needAdmin(ctx); await run('UPDATE gifts SET active=0 WHERE id=?', Number(ctx.params.id)); return { ok: true }; });
route('POST', '/api/admin/gift-orders/:id/:act', async (ctx) => {
  await needAdmin(ctx); const act = ctx.params.act; if (!['give', 'cancel'].includes(act)) throw new HttpError(404, 'Topilmadi');
  const o = await one("SELECT * FROM gift_orders WHERE id=? AND status='pending'", Number(ctx.params.id)); if (!o) throw new HttpError(404, 'Topilmadi');
  const note = str(ctx.body.note, 300, 'Izoh', true);
  await tx(async () => { await run('UPDATE gift_orders SET status=?, admin_note=?, done_at=? WHERE id=?', act === 'give' ? 'given' : 'cancelled', note, now(), o.id); if (act === 'cancel') await revokeCoins(o.user_id, 'gift' + o.id); });
  return { ok: true };
});
route('GET', '/api/admin/announcements', async (ctx) => { await needAdmin(ctx); return { items: await all('SELECT * FROM announcements ORDER BY id DESC LIMIT 20') }; });
route('POST', '/api/admin/announcements', async (ctx) => {
  await needAdmin(ctx); const body = str(ctx.body.body, 500, 'E’lon matni');
  const audience = ['all', 'students', 'teachers'].includes(ctx.body.audience) ? ctx.body.audience : 'all';
  await run('INSERT INTO announcements(body,audience,created) VALUES(?,?,?)', body, audience, now()); return { ok: true };
});


// ---------- Next.js bilan bog'lash ----------
const FILE = Symbol('file');
function fileOut(p, headers) { return { [FILE]: p, headers }; }

/** Route Handler'dan chaqiriladi: Web Request -> Web Response */
export async function handleApi(request) {
  const url = new URL(request.url);
  const p = decodeURIComponent(url.pathname);
  const req = { headers: Object.fromEntries(request.headers), web: request };
  const res = { cookies: [], getHeader() { return this.cookies.length ? this.cookies : undefined; }, setHeader(_n, v) { this.cookies = [].concat(v); } };
  const out = (status, body, headers) => {
    const h = new Headers({ ...SEC_HEADERS, ...headers });
    for (const c of res.cookies) h.append('Set-Cookie', c);
    return new Response(body, { status, headers: h });
  };
  const json = (status, obj) => out(status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  try {
    if (request.method !== 'GET' && req.headers['x-intizom'] !== '1') throw new HttpError(403, 'So‘rov rad etildi');
    const r = routes.find((x) => x.method === request.method && x.re.test(p));
    if (!r) throw new HttpError(404, 'Topilmadi');
    await ensureDb();
    const ctx = { req, res, url, params: p.match(r.re).groups || {}, user: await currentUser(req), body: {} };
    if (request.method !== 'GET' && p !== '/api/upload' && p !== '/api/me/avatar' && !/^\/api\/admin\/gifts\/\d+\/image$/.test(p)) {
      const raw = await readBody(req, 64 * 1024);
      if (raw.length) { try { ctx.body = JSON.parse(raw.toString('utf8')) || {}; } catch { bad('Noto‘g‘ri so‘rov'); } }
    }
    const result = await r.handler(ctx);
    if (result && result[FILE]) return out(200, result[FILE], result.headers);
    return json(200, result ?? {});
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    return json(status, { error: status === 500 ? 'Serverda xato. Birozdan keyin urinib ko‘ring.' : e.message });
  }
}
export { CFG, getPool, adminEnabled };

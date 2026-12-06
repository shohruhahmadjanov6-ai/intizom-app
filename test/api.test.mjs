// Ishga tushirish: npm run build && npm test  (tayyor Next.js serverga haqiqiy HTTP so'rovlar)
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import pg from 'pg';

// Testlar uchun alohida, vaqtinchalik PostgreSQL baza yaratiladi (TEST_DATABASE_URL — server ulanishi, odatda .../postgres)
const ADMIN_DB = process.env.TEST_DATABASE_URL || 'postgres://postgres:pg@127.0.0.1:5432/postgres';
const DB_NAME = 'iz_test_' + process.pid + '_' + Date.now();
const DB_URL = ADMIN_DB.replace(/\/[^/?]*(\?|$)/, '/' + DB_NAME + '$1');
async function adminQuery(sql) { const c = new pg.Client({ connectionString: ADMIN_DB }); await c.connect(); try { await c.query(sql); } finally { await c.end(); } }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iz-'));
const PORT = 18000 + Math.floor(Math.random() * 1000);
const SERVER = path.resolve('.next/standalone/server.js');
if (!fs.existsSync(SERVER)) { console.error('Avval: npm run build'); process.exit(1); }
let proc;
let base;

class Client {
  constructor() { this.cookies = {}; }
  async req(method, url, body, headers = {}) {
    const h = { 'X-Intizom': '1', ...headers };
    const ck = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    if (ck) h.Cookie = ck;
    let b = body;
    if (body !== undefined && !(body instanceof Buffer)) { b = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
    const r = await fetch(base + url, { method, headers: h, body: b, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const [k, v] = kv.split('='); if (v) this.cookies[k] = v; else delete this.cookies[k]; }
    const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: r.status, data, headers: r.headers };
  }
  get(u) { return this.req('GET', u); }
  post(u, b) { return this.req('POST', u, b ?? {}); }
}

test.before(async () => {
  await adminQuery(`CREATE DATABASE ${DB_NAME}`);
  proc = spawn(process.execPath, ['--no-warnings', SERVER], { env: { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', DATA_DIR: dir, DATABASE_URL: DB_URL,
    ADMIN_CODE: 'sinov-admin-kodi-123', ADMIN_PATH: '/maxfiy-panel', NODE_ENV: 'production' }, stdio: ['ignore', 'ignore', 'inherit'] });
  base = 'http://127.0.0.1:' + PORT;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/healthz')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('Server ishga tushmadi');
});
test.after(async () => { proc.kill(); fs.rmSync(dir, { recursive: true, force: true });
  await new Promise((r) => setTimeout(r, 300)); await adminQuery(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`); });

const admin = new Client(), teacher = new Client(), stu = new Client(), stu2 = new Client(), other = new Client();
let gid, gcode, taskId, subId, fileId;

test('bosh sahifada admin havolasi yo‘q, sahifa indekslanmaydi', async () => {
  const r = await new Client().get('/');
  assert.equal(r.status, 200);
  assert.ok(!/maxfiy-panel|boshqaruv|admin/i.test(r.data), 'bosh sahifada admin so‘zi bo‘lmasin');
  assert.match(r.headers.get('x-robots-tag'), /noindex/);
  for (const src of [...r.data.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1])) {
    const js = await new Client().get(src); assert.ok(!/maxfiy-panel|\/api\/admin/.test(js.data), 'bosh sahifa skriptida admin yo‘q: ' + src);
  }
  assert.equal((await new Client().get('/kp')).status, 404, 'ichki admin sahifasiga to‘g‘ridan-to‘g‘ri kirib bo‘lmaydi');
  assert.match(r.headers.get('content-security-policy'), /nonce-/);
  const robots = await new Client().get('/robots.txt'); assert.match(robots.data, /Disallow: \//);
});

test('admin panel faqat to‘g‘ri kod bilan', async () => {
  const page = await new Client().get('/maxfiy-panel'); assert.equal(page.status, 200); assert.match(page.data, /<div id="kp"/);
  assert.equal((await admin.get('/api/admin/stats')).status, 401);
  assert.equal((await admin.post('/api/admin/login', { code: 'xato' })).status, 401);
  assert.equal((await admin.post('/api/admin/login', { code: 'sinov-admin-kodi-123' })).status, 200);
  assert.equal((await admin.get('/api/admin/stats')).status, 200);
});

test('X-Intizom sarlavhasisiz POST rad etiladi (CSRF)', async () => {
  const r = await fetch(base + '/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.equal(r.status, 403);
});

test('ro‘yxatdan o‘tish va kirish', async () => {
  let r = await teacher.post('/api/register', { name: 'Dilnoza', phone: '90 111 22 33', pin: '1234', role: 'teacher' });
  assert.equal(r.status, 200); assert.equal(r.data.user.role, 'student'); assert.equal(r.data.user.wants_teacher, true);
  r = await stu.post('/api/register', { name: 'Sardor', phone: '+998901234567', pin: '5555', role: 'student' }); assert.equal(r.status, 200);
  r = await other.post('/api/register', { name: 'Begona', phone: '+998907777777', pin: '9999', role: 'self' }); assert.equal(r.status, 200);
  assert.equal((await new Client().post('/api/register', { name: 'X', phone: '+998901234567', pin: '1111' })).status, 409);
  assert.equal((await new Client().post('/api/login', { phone: '+998901234567', pin: '0000' })).status, 401);
  assert.equal((await new Client().post('/api/login', { phone: '901234567', pin: '5555' })).status, 200);
  assert.equal((await new Client().post('/api/register', { name: 'Y', phone: '+998905550000', pin: '12' })).status, 400);
});

test('ustoz paneli faqat admin kodi bilan ochiladi', async () => {
  assert.equal((await teacher.get('/api/teacher/groups')).status, 403);
  assert.equal((await teacher.post('/api/teacher/activate', { code: 'UST-AAAA-BBBB' })).status, 400);
  const w = await admin.get('/api/admin/teacher-codes'); assert.equal(w.data.waiting.length, 1);
  const c = await admin.post('/api/admin/teacher-codes', { note: 'Dilnoza · matematika' }); assert.match(c.data.pretty, /^UST-\w{4}-\w{4}$/);
  assert.equal((await new Client().post('/api/admin/teacher-codes', {})).status, 401);
  const r = await teacher.post('/api/teacher/activate', { code: c.data.pretty.toLowerCase() }); assert.equal(r.status, 200); assert.equal(r.data.user.role, 'teacher');
  assert.equal((await stu.post('/api/teacher/activate', { code: c.data.pretty })).status, 400, 'kod bir martalik');
});

test('guruh ochish, 10 ta limit, qo‘shilish', async () => {
  const r = await teacher.post('/api/teacher/groups', { name: 'DTM matematika' }); assert.equal(r.status, 200); gid = r.data.id; gcode = r.data.code;
  for (let i = 2; i <= 10; i++) assert.equal((await teacher.post('/api/teacher/groups', { name: 'G' + i })).status, 200);
  assert.equal((await teacher.post('/api/teacher/groups', { name: 'G11' })).status, 400);
  assert.equal((await stu.post('/api/teacher/groups', { name: 'x' })).status, 403);
  const j = await stu.post('/api/join', { code: gcode.toLowerCase() }); assert.equal(j.status, 200); assert.equal(j.data.bonus, 20);
  const j2 = await stu.post('/api/join', { code: gcode }); assert.equal(j2.data.already, true);
  assert.equal((await stu.post('/api/join', { code: 'ZZZZZZ' })).status, 400);
  const lnk = await new Client().get('/g/' + gcode); assert.equal(lnk.status, 302); assert.match(lnk.headers.get('location'), new RegExp(gcode));
});

test('telefon orqali taklif', async () => {
  await teacher.post(`/api/teacher/groups/${gid}/invite`, { phone: '+998908888888' });
  const r = await stu2.post('/api/register', { name: 'Nigora', phone: '908888888', pin: '4321', role: 'student' }); assert.equal(r.status, 200);
  const me = await stu2.get('/api/me'); assert.equal(me.data.invites.length, 1);
  const a = await stu2.post(`/api/invites/${me.data.invites[0].id}/accept`); assert.equal(a.status, 200); assert.equal(a.data.joined, true);
  assert.equal((await stu2.get('/api/me')).data.invites.length, 0);
});

test('vazifa o‘quvchining Rejasida chiqadi va topshiriladi', async () => {
  assert.equal((await teacher.post('/api/teacher/tasks', { group_ids: [gid], title: 'x', proof: 'photo', coins: 500 })).status, 400);
  const t = await teacher.post('/api/teacher/tasks', { group_ids: [gid], title: '3-mavzu: 15 ta masala', proof: 'photo', coins: 30, due: new Date(Date.now() + 864e5).toISOString() });
  assert.equal(t.status, 200); taskId = t.data.ids[0];
  const today = await stu.get('/api/today'); assert.equal(today.data.tasks.length, 1); assert.equal(today.data.tasks[0].teacher, 'Dilnoza');
  assert.equal((await other.get('/api/today')).data.tasks.length, 0, 'begona foydalanuvchi ko‘rmaydi');
  assert.equal((await other.post(`/api/tasks/${taskId}/submit`, { kind: 'text', body: 'men' })).status, 404);
  const up = await stu.req('POST', '/api/upload', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), { 'Content-Type': 'image/jpeg' }); assert.equal(up.status, 200); fileId = up.data.id;
  assert.equal((await stu.req('POST', '/api/upload', Buffer.from('<script>'), { 'Content-Type': 'text/html' })).status, 400);
  assert.equal((await other.post(`/api/tasks/${taskId}/submit`, { kind: 'photo', file_id: fileId })).status, 404);
  const s = await stu.post(`/api/tasks/${taskId}/submit`, { kind: 'photo', file_id: fileId, body: 'Daftarim' }); assert.equal(s.status, 200); subId = s.data.id;
  assert.equal((await stu.get('/api/today')).data.tasks[0].status, 'pending');
});

test('fayl faqat egasi va ustozga ko‘rinadi', async () => {
  assert.equal((await stu.get('/api/files/' + fileId)).status, 200);
  const f = await teacher.get('/api/files/' + fileId); assert.equal(f.status, 200); assert.match(f.headers.get('content-security-policy'), /sandbox/);
  assert.equal((await other.get('/api/files/' + fileId)).status, 404);
  assert.equal((await stu2.get('/api/files/' + fileId)).status, 404);
});

test('Xabarlar, baholash va coin', async () => {
  const inbox = await teacher.get('/api/teacher/inbox'); assert.equal(inbox.data.submissions.length, 1); assert.equal(inbox.data.submissions[0].student, 'Sardor');
  const before = (await stu.get('/api/me')).data.user.coins;
  assert.equal((await new Client().post(`/api/teacher/submissions/${subId}/grade`, { grade: 5 })).status, 401);
  const g = await teacher.post(`/api/teacher/submissions/${subId}/grade`, { grade: 4 }); assert.equal(g.data.coins, 24);
  assert.equal((await stu.get('/api/me')).data.user.coins, before + 24);
  const g2 = await teacher.post(`/api/teacher/submissions/${subId}/grade`, { grade: 5 }); assert.equal(g2.data.coins, 30);
  assert.equal((await stu.get('/api/me')).data.user.coins, before + 30, 'qayta baholashda coin ikki marta qo‘shilmaydi');
  assert.equal((await stu.post(`/api/tasks/${taskId}/submit`, { kind: 'text', body: 'yana' })).status, 400);
});

test('shaxsiy chat faqat ustoz va o‘z o‘quvchisi orasida', async () => {
  const me = (await teacher.get('/api/me')).data.user.id; const sid = (await stu.get('/api/me')).data.user.id;
  assert.equal((await stu.post('/api/chat/' + me, { body: '12-masalada savol bor' })).status, 200);
  assert.equal((await other.post('/api/chat/' + me, { body: 'salom' })).status, 404);
  assert.equal((await teacher.get('/api/me')).data.unread >= 1, true);
  const c = await teacher.get('/api/chat/' + sid); assert.ok(c.data.messages.some((m) => m.body === '12-masalada savol bor'));
  assert.ok(c.data.messages.some((m) => m.submission_id), 'isbot chatda ko‘rinadi');
  const list = await stu.get('/api/chats'); assert.equal(list.data.chats.length, 1);
});

test('odat coin va kunlik chegara', async () => {
  const it = await other.post('/api/items', { title: 'Kitob o‘qish', kind: 'habit' });
  const r = await other.post(`/api/items/${it.data.id}/toggle`); assert.equal(r.data.coins, 3);
  const un = await other.post(`/api/items/${it.data.id}/toggle`); assert.equal(un.data.done, false);
  assert.equal((await other.get('/api/me')).data.user.coins, 0, 'bekor qilinsa coin qaytadi');
  let total = 0;
  for (let i = 0; i < 12; i++) { const x = await other.post('/api/items', { title: 'Ish ' + i, kind: 'task' }); total += (await other.post(`/api/items/${x.data.id}/toggle`)).data.coins; }
  assert.equal(total, 60, 'o‘zi belgilaydigan coin kuniga 60 tagacha');
});

test('do‘st taklifi: yangi +100, taklif qilgan +200', async () => {
  const ref = await stu.get('/api/referral'); assert.match(ref.data.code, /^[A-Z0-9]{6}$/);
  const lnk = await new Client().get('/r/' + ref.data.code.toLowerCase()); assert.equal(lnk.status, 302); assert.match(lnk.headers.get('location'), new RegExp(ref.data.code));
  const before = (await stu.get('/api/me')).data.user.coins;
  const f = new Client(); const r = await f.post('/api/register', { name: 'Jasur Karimov', phone: '+998903330000', pin: '1111', role: 'self', ref: ref.data.code });
  assert.equal(r.status, 200); assert.equal((await f.get('/api/me')).data.user.coins, 100);
  assert.equal((await stu.get('/api/me')).data.user.coins, before + 200, 'do‘st ro‘yxatdan o‘tishi bilan taklif qilganga +200');
  const it = await f.post('/api/items', { title: 'Kitob', kind: 'habit' }); await f.post(`/api/items/${it.data.id}/toggle`);
  assert.equal((await stu.get('/api/me')).data.user.coins, before + 200, '+200 ikki marta berilmaydi');
  const ref2 = await stu.get('/api/referral'); assert.equal(ref2.data.friends.length, 1); assert.equal(ref2.data.friends[0].name, 'Jasur K.');
  const rt = await stu.get('/api/rating?scope=friends&period=week'); assert.equal(rt.data.rows.length, 2); assert.ok(rt.data.me);
  assert.ok(rt.data.rows[0].level.name);
});

test('challenge: qo‘shilish, odat orqali progress, erta claim rad etiladi', async () => {
  const l = await other.get('/api/challenges'); assert.equal(l.data.items.length, 20);
  const j = await other.post('/api/challenges/sport7/join'); assert.equal(j.data.joined, true);
  assert.equal((await other.post('/api/challenges/sport7/join')).data.already, true);
  await other.post(`/api/items/${j.data.item_id}/toggle`);
  const c = (await other.get('/api/challenges')).data.items.find((x) => x.id === 'sport7'); assert.equal(c.progress, 1); assert.equal(c.today, true);
  assert.equal((await other.post('/api/challenges/sport7/claim')).status, 400);
  assert.equal((await other.post('/api/challenges/yoq/join')).status, 404);
  for (const id of ['read21', 'words30', 'early14', 'nophone10']) assert.equal((await other.post(`/api/challenges/${id}/join`)).status, 200);
  assert.equal((await other.post('/api/challenges/water30/join')).status, 400, '5 tadan ortiq emas');
  assert.equal((await other.post('/api/challenges/read21/leave')).status, 200);
  const t = await other.get('/api/today'); assert.ok(t.data.challenges.length >= 1); assert.ok(t.data.level);
});

test('fokus: muddatidan oldin tugatilsa coin yo‘q', async () => {
  assert.equal((await other.post('/api/focus/start', { minutes: 7 })).status, 400);
  const s = await other.post('/api/focus/start', { minutes: 25, label: 'Matematika' }); assert.equal(s.status, 200);
  assert.equal((await other.post(`/api/focus/${s.data.id}/finish`)).status, 400);
  const s2 = await other.post('/api/focus/start', { minutes: 15 });
  assert.equal((await other.post(`/api/focus/${s2.data.id}/cancel`)).status, 200);
  const st = await other.get('/api/stats'); assert.equal(st.data.days.length, 7); assert.ok(st.data.level);
});

test('ustoz: vazifa holati, eslatma, qayta ishlash, bir nechta fayl', async () => {
  const t = await teacher.post('/api/teacher/tasks', { group_ids: [gid], title: 'Essay', proof: 'photo', coins: 20 }); const tid = t.data.ids[0];
  const d = await teacher.get('/api/teacher/tasks/' + tid); assert.equal(d.data.counts.total, 2); assert.equal(d.data.counts.missing, 2);
  const rem = await teacher.post(`/api/teacher/tasks/${tid}/remind`); assert.equal(rem.data.sent, 2);
  const ups = [];
  for (let i = 0; i < 2; i++) ups.push((await stu.req('POST', '/api/upload', Buffer.from([0x89, 0x50, 0x4e, 0x47, i]), { 'Content-Type': 'image/png' })).data.id);
  assert.equal((await stu.post(`/api/tasks/${tid}/submit`, { kind: 'photo', file_ids: [1, 2, 3, 4, 5, 6].map(String) })).status, 400);
  const s = await stu.post(`/api/tasks/${tid}/submit`, { kind: 'photo', file_ids: ups, body: '2 bet' }); assert.equal(s.data.files, 2);
  const v = await teacher.get('/api/teacher/submissions/' + s.data.id); assert.equal(v.data.files.length, 2); assert.equal(v.data.sub.student, 'Sardor');
  assert.equal((await teacher.get('/api/files/' + ups[1])).status, 200);
  assert.ok((await stu.get('/api/today')).data.tasks.find((x) => x.id === tid).seen_at, 'o‘quvchi “ko‘rildi”ni ko‘radi');
  assert.equal((await teacher.post(`/api/teacher/submissions/${s.data.id}/redo`, { note: '2-betni aniqroq suratga oling' })).status, 200);
  const tt = (await stu.get('/api/today')).data.tasks.find((x) => x.id === tid); assert.equal(tt.status, 'redo'); assert.match(tt.note, /aniqroq/);
  const s2 = await stu.post(`/api/tasks/${tid}/submit`, { kind: 'photo', file_ids: [ups[0]] }); assert.equal(s2.status, 200);
  assert.equal((await teacher.post(`/api/teacher/submissions/${s2.data.id}/grade`, { grade: 5, note: 'Zo‘r!' })).data.coins, 20);
  assert.equal((await teacher.get('/api/teacher/tasks/' + tid)).data.counts.graded, 1);
  assert.equal((await other.get('/api/teacher/submissions/' + s2.data.id)).status, 403);
});

test('onlayn dars: xona, qo‘shilish, davomat va coin', async () => {
  assert.equal((await teacher.post('/api/teacher/lessons', { group_ids: [gid], title: 'X', starts: new Date().toISOString(), minutes: 60, link: 'javascript:alert(1)' })).status, 400);
  const l = await teacher.post('/api/teacher/lessons', { group_ids: [gid], title: 'Qo‘shimcha dars: kasrlar', starts: new Date().toISOString(), minutes: 60 });
  assert.equal(l.status, 200); assert.match(l.data.link, /^https:\/\/meet\.jit\.si\/intizom-/);
  const later = await teacher.post('/api/teacher/lessons', { group_ids: [gid], title: 'Ertangi dars', starts: new Date(Date.now() + 864e5).toISOString(), minutes: 45, link: 'https://meet.google.com/abc-defg-hij' });
  const ls = (await stu.get('/api/today')).data.lessons; assert.equal(ls.length, 2); assert.equal(ls[0].state, 'live'); assert.ok(ls[0].link); assert.equal(ls[1].link, null, 'oldindan havola berilmaydi');
  assert.equal((await stu.post(`/api/lessons/${later.data.id}/join`)).status, 400);
  assert.equal((await other.post(`/api/lessons/${l.data.id}/join`)).status, 404);
  const j = await stu.post(`/api/lessons/${l.data.id}/join`); assert.equal(j.data.coins, 10); assert.equal(j.data.link, l.data.link);
  assert.equal((await stu.post(`/api/lessons/${l.data.id}/join`)).data.coins, 0, 'coin bir marta');
  const d = await teacher.get('/api/teacher/lessons/' + l.data.id); assert.equal(d.data.rows.filter((r) => r.joined).length, 1);
  assert.equal((await teacher.get('/api/teacher/lessons')).data.lessons.length, 2);
  assert.equal((await teacher.post(`/api/teacher/lessons/${later.data.id}/cancel`)).status, 200);
  assert.equal((await stu.get('/api/lessons')).data.lessons.length, 1);
  assert.equal((await stu.post('/api/teacher/lessons', { group_ids: [gid], title: 'x', starts: new Date().toISOString(), minutes: 60 })).status, 403);
});

test('sovg‘alar: admin qo‘yadi, hamma coin bilan oladi, bekor qilinsa qaytadi', async () => {
  assert.equal((await teacher.post('/api/admin/gifts', { title: 'X', cost: 100 })).status, 401, 'ustoz sovg‘a qo‘ya olmaydi');
  assert.equal((await admin.post('/api/admin/gifts', { title: 'Ruchka', cost: 10 })).status, 400);
  const g = await admin.post('/api/admin/gifts', { title: 'INTIZOM daftari', descr: 'Toshkent bo‘ylab yetkazib beriladi', cost: 100, stock: 1 }); assert.equal(g.status, 200);
  const big = await admin.post('/api/admin/gifts', { title: 'Quloqchin', cost: 50000 });
  const l = await other.get('/api/prizes'); assert.equal(l.data.prizes.length, 2, 'ustozsiz foydalanuvchi ham ko‘radi'); assert.equal(l.data.prizes[0].left, 1);
  assert.equal((await stu.post(`/api/prizes/${big.data.id}/redeem`)).status, 400);
  const before = (await stu.get('/api/me')).data.user.coins; const lvl = (await stu.get('/api/me')).data.user.level.total;
  const r = await stu.post(`/api/prizes/${g.data.id}/redeem`, { contact: '@sardor' }); assert.equal(r.status, 200); assert.equal(r.data.coins, before - 100);
  assert.equal((await stu.get('/api/me')).data.user.level.total, lvl, 'sarflash daraja pasaytirmaydi');
  assert.equal((await stu2.post(`/api/prizes/${g.data.id}/redeem`)).status, 400, 'tugadi');
  const q = await admin.get('/api/admin/gifts'); assert.equal(q.data.orders[0].status, 'pending'); assert.equal(q.data.orders[0].contact, '@sardor');
  assert.equal((await admin.get('/api/admin/stats')).data.giftsPending, 1);
  await admin.post(`/api/admin/gift-orders/${r.data.id}/cancel`, { note: 'Omborda qolmadi' });
  assert.equal((await stu.get('/api/me')).data.user.coins, before, 'coin qaytdi');
  assert.equal((await stu.get('/api/prizes')).data.mine[0].admin_note, 'Omborda qolmadi');
  const pr = await admin.post('/api/admin/gifts/preset'); assert.ok(pr.data.added > 100, '100 dan ortiq sovg‘a'); assert.equal(pr.data.added, pr.data.total);
  assert.equal((await admin.post('/api/admin/gifts/preset')).data.added, 0, 'ikki marta qo‘shilmaydi');
  const all = (await stu.get('/api/prizes')).data.prizes; assert.ok(all.filter((x) => x.id > big.data.id).every((x) => x.cat && x.cost >= 9000 && x.cost <= 36000 && x.min_days >= 90));
  const phone = all.find((x) => x.title === 'Smartfon (o‘rta sinf)'); assert.equal(phone.cost, 30000); assert.equal(phone.cat, 'telefon'); assert.ok(phone.daysLeft >= 299); assert.equal(phone.image, 0);
  // rasm: faqat admin yuklaydi, faqat rasm turi, foydalanuvchi ko'ra oladi
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 9, 9]);
  assert.equal((await stu.req('POST', `/api/admin/gifts/${phone.id}/image`, png, { 'Content-Type': 'image/png' })).status, 401);
  assert.equal((await admin.req('POST', `/api/admin/gifts/${phone.id}/image`, Buffer.from('<svg/>'), { 'Content-Type': 'image/svg+xml' })).status, 400);
  assert.equal((await admin.req('POST', `/api/admin/gifts/${phone.id}/image`, png, { 'Content-Type': 'image/png' })).status, 200);
  assert.equal((await stu.get('/api/prizes')).data.prizes.find((x) => x.id === phone.id).image, 1);
  const img = await stu.get(`/api/gifts/${phone.id}/image`); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal((await new Client().get(`/api/gifts/${phone.id}/image`)).status, 401, 'kirmaganlarga yo‘q');
  await admin.post(`/api/admin/gifts/${phone.id}/image-remove`); assert.equal((await stu.get('/api/prizes')).data.prizes.find((x) => x.id === phone.id).image, 0);
  const tiny = await admin.post('/api/admin/gifts', { title: 'Test', cost: 50, min_days: 90 });
  assert.match((await stu.post(`/api/prizes/${tiny.data.id}/redeem`)).data.error, /90 kun/);
});

test('admin: foydalanuvchini bloklash va PIN tiklash', async () => {
  const u = await admin.get('/api/admin/users?q=Begona'); const id = u.data.users[0].id;
  await admin.post(`/api/admin/users/${id}/block`);
  assert.equal((await other.get('/api/me')).status, 401);
  await admin.post(`/api/admin/users/${id}/unblock`);
  const p = await admin.post(`/api/admin/users/${id}/resetpin`); assert.match(p.data.pin, /^\d{6}$/);
  assert.equal((await new Client().post('/api/login', { phone: '+998907777777', pin: p.data.pin })).status, 200);
  const e = await admin.post('/api/admin/announcements', { body: 'Yangi sovg‘alar!', audience: 'students' }); assert.equal(e.status, 200);
  assert.equal((await stu.get('/api/me')).data.announcement.body, 'Yangi sovg‘alar!');
  assert.equal((await teacher.get('/api/me')).data.announcement, null);
});

test('admin kodi juda ko‘p xato kiritilsa bloklanadi', async () => {
  const c = new Client(); let last;
  for (let i = 0; i < 6; i++) last = await c.post('/api/admin/login', { code: 'xato' + i });
  assert.equal(last.status, 429);
});

test('qolgan yo‘llar: savollar, guruh amallari, reyting, chiqish', async () => {
  const q = await teacher.get('/api/teacher/inbox'); assert.equal(q.status, 200); assert.ok(Array.isArray(q.data.questions));
  const sid = (await stu.get('/api/me')).data.user.id;
  assert.equal((await stu.post('/api/chat/' + (await teacher.get('/api/me')).data.user.id, { body: 'Yana savol' })).status, 200);
  const q2 = await teacher.get('/api/teacher/inbox'); assert.ok(q2.data.questions.some((x) => x.student_id === sid && x.last === 'Yana savol'));
  const all = await stu.get('/api/rating?scope=all&period=month'); assert.equal(all.status, 200); assert.ok(all.data.rows.length >= 1);
  const grp = await stu.get('/api/rating?scope=group'); assert.equal(grp.status, 200);
  const g = await teacher.get('/api/teacher/groups/' + gid); assert.equal(g.status, 200); assert.ok(g.data.members.length >= 2);
  assert.equal((await teacher.post(`/api/teacher/groups/${gid}/rename`, { name: 'DTM matematika 2' })).status, 200);
  const nc = await teacher.post(`/api/teacher/groups/${gid}/newcode`); assert.match(nc.data.code, /^[A-Z0-9]{6}$/);
  const g10 = (await teacher.get('/api/teacher/groups')).data.groups.find((x) => x.name === 'G10');
  assert.equal((await teacher.post(`/api/teacher/groups/${g10.id}/archive`)).status, 200);
  assert.equal((await teacher.get('/api/teacher/groups')).data.groups.length, 9);
  const s2id = (await stu2.get('/api/me')).data.user.id;
  assert.equal((await teacher.post(`/api/teacher/groups/${gid}/remove/${s2id}`)).status, 200);
  assert.equal((await stu2.get('/api/today')).data.tasks.length, 0);
  const users = await admin.get('/api/admin/users?q=sardor'); assert.equal(users.data.users.length, 1, 'qidiruv katta-kichik harfga qaramaydi');
  const tc = await admin.post('/api/admin/teacher-codes', {}); assert.equal((await admin.post(`/api/admin/teacher-codes/${tc.data.code}/revoke`)).status, 200);
  assert.equal((await stu2.post('/api/teacher/activate', { code: tc.data.pretty })).status, 400);
  const gift = (await admin.get('/api/admin/gifts')).data.gifts[0];
  assert.equal((await admin.post(`/api/admin/gifts/${gift.id}/archive`)).status, 200);
  assert.equal((await new Client().get('/api/config')).status, 200);
  assert.equal((await stu2.post('/api/logout')).status, 200); assert.equal((await stu2.get('/api/me')).status, 401);
  assert.equal((await admin.post('/api/admin/logout')).status, 200); assert.equal((await admin.get('/api/admin/stats')).status, 401);
});

test('profil rasmi: yuklash, hamma joyda ko‘rinadi, almashtirish va o‘chirish', async () => {
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 7, 7, 7]);
  assert.equal((await stu.req('POST', '/api/me/avatar', Buffer.from('<svg/>'), { 'Content-Type': 'image/svg+xml' })).status, 400);
  assert.equal((await new Client().req('POST', '/api/me/avatar', jpg, { 'Content-Type': 'image/jpeg' })).status, 401);
  const up = await stu.req('POST', '/api/me/avatar', jpg, { 'Content-Type': 'image/jpeg' }); assert.equal(up.status, 200);
  const me = (await stu.get('/api/me')).data.user; assert.equal(me.av, up.data.av);
  const img = await teacher.get(`/api/avatars/${me.id}`); assert.equal(img.status, 200, 'boshqa foydalanuvchi ko‘radi'); assert.equal(img.headers.get('content-type'), 'image/jpeg');
  assert.equal((await new Client().get(`/api/avatars/${me.id}`)).status, 401, 'kirmaganlarga yo‘q');
  assert.ok((await stu.get('/api/rating?scope=group')).data.rows.find((r) => r.id === me.id).av, 'reytingda');
  assert.ok((await teacher.get('/api/chats')).data.chats.find((c) => c.id === me.id).av, 'chatlar ro‘yxatida');
  assert.equal((await teacher.get('/api/chat/' + me.id)).data.other.av, up.data.av, 'chat sarlavhasida');
  assert.ok((await teacher.get('/api/teacher/groups/' + gid)).data.members.find((m) => m.id === me.id).av, 'guruh a’zolarida');
  const up2 = await stu.req('POST', '/api/me/avatar', jpg, { 'Content-Type': 'image/jpeg' }); assert.notEqual(up2.data.av, up.data.av, 'almashtirilsa versiya yangilanadi');
  assert.equal((await stu.req('DELETE', '/api/me/avatar')).status, 200);
  assert.equal((await stu.get('/api/me')).data.user.av, null);
  assert.equal((await teacher.get(`/api/avatars/${me.id}`)).status, 404);
});

test('chiqib, raqam va PIN bilan qayta kirsa o‘sha hisob ochiladi', async () => {
  const c = new Client();
  const reg = await c.post('/api/register', { name: 'Qaytuvchi', phone: '+998 93 444 55 66', pin: '2468', role: 'self' }); assert.equal(reg.status, 200);
  const id = reg.data.user.id;
  const it = await c.post('/api/items', { title: 'Yugurish', kind: 'habit' }); await c.post(`/api/items/${it.data.id}/toggle`);
  const before = (await c.get('/api/me')).data.user; assert.equal(before.coins, 3);
  assert.equal((await c.post('/api/logout')).status, 200);
  assert.equal((await c.get('/api/me')).status, 401, 'chiqqandan keyin sessiya yo‘q');
  // "Kirish" orqali, raqam boshqa ko'rinishda yozilsa ham
  const li = await c.post('/api/login', { phone: '934445566', pin: '2468' }); assert.equal(li.status, 200); assert.equal(li.data.user.id, id);
  const me = (await c.get('/api/me')).data.user; assert.equal(me.coins, 3); assert.equal(me.name, 'Qaytuvchi');
  await c.post('/api/logout');
  // Adashib "Ro'yxatdan o'tish"ga yozsa ham, to'g'ri PIN bilan o'sha hisobga kiradi, yangi hisob ochilmaydi
  const again = await c.post('/api/register', { name: 'Boshqa ism', phone: '+998934445566', pin: '2468', role: 'student' });
  assert.equal(again.status, 200); assert.equal(again.data.existing, true); assert.equal(again.data.user.id, id);
  assert.equal(again.data.user.name, 'Qaytuvchi'); assert.equal(again.data.user.coins, 3, 'bonus yoki yangi hisob yo‘q');
  // Noto'g'ri PIN bilan hisobga kirib bo'lmaydi
  const wrong = await new Client().post('/api/register', { name: 'Begona', phone: '+998934445566', pin: '1357' }); assert.equal(wrong.status, 409);
  assert.equal((await new Client().post('/api/login', { phone: '+998934445566', pin: '1357' })).status, 401);
});

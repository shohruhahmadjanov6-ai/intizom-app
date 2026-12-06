// Birinchi sozlash (ADMIN_CODE muhitda yo'q): kod bazaga xesh holida yoziladi, sahifa bir martalik
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import pg from 'pg';

const ADMIN_DB = process.env.TEST_DATABASE_URL || 'postgres://postgres:pg@127.0.0.1:5432/postgres';
const DB_NAME = 'iz_setup_' + process.pid + '_' + Date.now();
const DB_URL = ADMIN_DB.replace(/\/[^/?]*(\?|$)/, '/' + DB_NAME + '$1');
async function adminQuery(sql) { const c = new pg.Client({ connectionString: ADMIN_DB }); await c.connect(); try { return await c.query(sql); } finally { await c.end(); } }
async function dbQuery(sql) { const c = new pg.Client({ connectionString: DB_URL }); await c.connect(); try { return await c.query(sql); } finally { await c.end(); } }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'iz-'));
const PORT = 19000 + Math.floor(Math.random() * 1000);
const SERVER = path.resolve('.next/standalone/server.js');
let proc, base;
async function startServer() {
  const env = { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', DATA_DIR: dir, DATABASE_URL: DB_URL, NODE_ENV: 'production' };
  delete env.ADMIN_CODE; delete env.ADMIN_PATH; delete env.ADMIN_TELEGRAM;
  proc = spawn(process.execPath, ['--no-warnings', SERVER], { env, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/healthz')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('Server ishga tushmadi');
}
const req = async (method, url, body, cookie) => {
  const h = { 'X-Intizom': '1' }; if (body) h['Content-Type'] = 'application/json'; if (cookie) h.Cookie = cookie;
  const r = await fetch(base + url, { method, headers: h, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; } return { status: r.status, data: d, headers: r.headers };
};

test.before(async () => {
  await adminQuery(`CREATE DATABASE ${DB_NAME}`);
  base = 'http://127.0.0.1:' + PORT;
  await startServer();
});
test.after(async () => { proc.kill(); fs.rmSync(dir, { recursive: true, force: true });
  await new Promise((r) => setTimeout(r, 300)); await adminQuery(`DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`); });

test('birinchi sozlash bir marta ishlaydi, keyin yopiladi', async () => {
  assert.equal((await req('POST', '/api/admin/login', { code: 'nimadir-nimadir' })).status, 503);
  assert.equal((await req('GET', '/sozlash')).status, 200);
  assert.equal((await req('GET', '/api/setup')).data.needed, true);
  assert.equal((await req('GET', '/panel-0123456789abcdef')).status, 404, 'admin yo‘q paytda panel yo‘q');
  assert.equal((await req('POST', '/api/setup', { code: 'qisqa', code2: 'qisqa' })).status, 400);
  assert.equal((await req('POST', '/api/setup', { code: 'uzun-maxfiy-kod-1', code2: 'boshqa-kod-12345' })).status, 400);
  const s = await req('POST', '/api/setup', { code: 'uzun-maxfiy-kod-1', code2: 'uzun-maxfiy-kod-1', telegram: '@intizom_admin' });
  assert.equal(s.status, 200); assert.match(s.data.adminPath, /^\/panel-[0-9a-f]{16}$/);
  assert.equal((await req('POST', '/api/setup', { code: 'boshqa-kod-12345', code2: 'boshqa-kod-12345' })).status, 410, 'ikkinchi marta bo‘lmaydi');
  assert.equal((await req('GET', '/sozlash')).status, 404, 'sozlash sahifasi yopildi');
  assert.equal((await req('GET', '/api/setup')).data.needed, false);
  const rows = (await dbQuery('SELECT key, value FROM settings')).rows; const h = rows.find((r) => r.key === 'admin_code_hash').value;
  assert.ok(!h.includes('uzun-maxfiy-kod-1'), 'kod ochiq saqlanmaydi');
  const page = await req('GET', s.data.adminPath); assert.equal(page.status, 200); assert.match(page.data, /<div id="kp"/);
  assert.equal((await req('GET', '/panel-0123456789abcdef')).status, 404, 'boshqa manzil ishlamaydi');
  assert.equal((await req('GET', '/kp')).status, 404);
  assert.equal((await req('POST', '/api/admin/login', { code: 'xato-kod-xato-kod' })).status, 401);
  const ok = await req('POST', '/api/admin/login', { code: 'uzun-maxfiy-kod-1' }); assert.equal(ok.status, 200);
  const ck = ok.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await req('GET', '/api/admin/stats', null, ck)).status, 200);
  assert.equal((await req('GET', '/api/config')).data.adminTelegram, 'intizom_admin');
});

test('Profil → Sozlamalar → Admin: faqat egaga, kod bilan, manzil har safar', async () => {
  const reg = async (name, phone) => { const r = await req('POST', '/api/register', { name, phone, pin: '1234', role: 'self' }); return r.headers.getSetCookie()[0].split(';')[0]; };
  const owner = await reg('Ega', '+998901110000'), guest = await reg('Mehmon', '+998902220000');
  assert.equal((await req('GET', '/api/me', null, owner)).data.admin.show, true, 'ega hali yo‘q: hammaga ko‘rinadi');
  assert.equal((await req('GET', '/api/owner', null, owner)).data.open, null);
  assert.equal((await req('POST', '/api/owner/enter', { code: 'xato-xato-xato' }, owner)).status, 400, 'xato kod 401 emas (ilovadan chiqarib yubormaydi)');
  const e = await req('POST', '/api/owner/enter', { code: 'uzun-maxfiy-kod-1' }, owner); assert.equal(e.status, 200); assert.match(e.data.path, /^\/panel-[0-9a-f]{16}$/);
  const both = owner + '; ' + e.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await req('GET', '/api/owner', null, both)).data.open, e.data.path, 'admin sessiyasi bo‘lsa to‘g‘ri ochiladi');
  assert.equal((await req('GET', '/api/admin/stats', null, both)).status, 200);
  assert.equal((await req('GET', '/api/me', null, guest)).data.admin.show, false, 'boshqalarga ko‘rinmaydi');
  assert.equal((await req('GET', '/api/owner', null, guest)).status, 404);
  assert.equal((await req('POST', '/api/owner/enter', { code: 'uzun-maxfiy-kod-1' }, guest)).status, 404);
  assert.equal((await req('GET', '/api/owner')).status, 401);
});

test('PIN esdan chiqdimi: faqat ega, admin kodi bilan, urinishlar cheklangan', async () => {
  const R = (b, ip) => fetch(base + '/api/owner/reset-pin', { method: 'POST', headers: { 'X-Intizom': '1', 'Content-Type': 'application/json', 'X-Real-IP': ip || '10.0.0.1' }, body: JSON.stringify(b) })
    .then(async (r) => ({ status: r.status, data: await r.json(), headers: r.headers }));
  const own = { phone: '+998901110000', code: 'uzun-maxfiy-kod-1', pin: '5678', pin2: '5678' };
  const old = await req('POST', '/api/login', { phone: own.phone, pin: '1234' }); const oldCk = old.headers.getSetCookie()[0].split(';')[0];
  assert.equal((await R({ ...own, code: 'xato-kod-xato' })).status, 400, 'xato admin kodi');
  assert.equal((await R({ ...own, phone: '+998902220000' })).status, 400, 'boshqa (ega bo‘lmagan) hisob uchun ishlamaydi');
  assert.equal((await R({ ...own, phone: '+998909999999' })).status, 400, 'yo‘q raqam');
  assert.equal((await R({ ...own, pin: '12', pin2: '12' })).status, 400);
  assert.equal((await R({ ...own, pin2: '0000' })).status, 400, 'PINlar bir xil emas');
  const ok = await R(own, '10.0.0.2'); assert.equal(ok.status, 200); assert.equal(ok.data.user.name, 'Ega');
  assert.match(ok.headers.getSetCookie()[0], /^iz_s=/, 'darhol kiradi');
  assert.equal((await req('GET', '/api/me', null, oldCk)).status, 401, 'eski sessiyalar yopiladi');
  assert.equal((await req('POST', '/api/login', { phone: own.phone, pin: '1234' })).status, 401, 'eski PIN ishlamaydi');
  assert.equal((await req('POST', '/api/login', { phone: own.phone, pin: '5678' })).status, 200, 'yangi PIN ishlaydi');
  assert.equal((await req('POST', '/api/login', { phone: '+998902220000', pin: '1234' })).status, 200, 'mehmon PINi o‘zgarmagan');
  // Brute force: bir IPdan 5 tadan ko'p urinish bloklanadi (to'g'ri kod bilan ham)
  let last; for (let i = 0; i < 6; i++) last = await R({ ...own, code: 'taxmin-' + i }, '10.0.0.3');
  assert.equal(last.status, 429);
  assert.equal((await R(own, '10.0.0.3')).status, 429);
});

test('do‘st taklifi: avval olinmay qolgan +200 bir marta beriladi', async () => {
  const reg = async (b) => { const r = await req('POST', '/api/register', { pin: '1234', role: 'self', ...b }); return r.headers.getSetCookie()[0].split(';')[0]; };
  const inv = await reg({ name: 'Taklifchi', phone: '+998903000001' });
  const code = (await req('GET', '/api/referral', null, inv)).data.code;
  await reg({ name: 'Dost', phone: '+998903000002', ref: code });
  assert.equal((await req('GET', '/api/me', null, inv)).data.user.coins, 200);
  // Eski holatni yasaymiz: +200 berilmagan, ref_paid=0, migratsiya belgisi yo'q
  await dbQuery(`UPDATE users SET coins=coins-200, total_earned=total_earned-200 WHERE phone='+998903000001';
    DELETE FROM coin_log WHERE reason='ref_join'; UPDATE users SET ref_paid=0 WHERE phone='+998903000002'; DELETE FROM settings WHERE key='mig_ref_join_200'`);
  assert.equal((await req('GET', '/api/me', null, inv)).data.user.coins, 0);
  proc.kill(); await new Promise((r) => setTimeout(r, 500)); await startServer();
  assert.equal((await req('GET', '/api/me', null, inv)).data.user.coins, 200, 'qayta ishga tushganda yetmagan coin berildi');
  proc.kill(); await new Promise((r) => setTimeout(r, 500)); await startServer();
  assert.equal((await req('GET', '/api/me', null, inv)).data.user.coins, 200, 'ikki marta berilmaydi');
});

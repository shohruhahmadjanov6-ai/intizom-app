// Maqsad tizimi: so'rovnoma, bosqichlar, odatning kichik versiyasi, seriyani muzlatish.
// Ishga tushirish: npm run build && npm test
import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import pg from 'pg';

const ADMIN_DB = process.env.TEST_DATABASE_URL || 'postgres://postgres:pg@127.0.0.1:5432/postgres';
const DB_NAME = 'iz_goal_' + process.pid + '_' + Date.now();
const DB_URL = ADMIN_DB.replace(/\/[^/?]*(\?|$)/, '/' + DB_NAME + '$1');
async function q(conn, sql, args) { const c = new pg.Client({ connectionString: conn }); await c.connect(); try { return await c.query(sql, args); } finally { await c.end(); } }

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'izg-'));
const PORT = 19000 + Math.floor(Math.random() * 1000);
const SERVER = path.resolve('.next/standalone/server.js');
if (!fs.existsSync(SERVER)) { console.error('Avval: npm run build'); process.exit(1); }
let proc; let base;

class Client {
  constructor() { this.cookies = {}; }
  async req(method, url, body) {
    const h = { 'X-Intizom': '1' }; const ck = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; '); if (ck) h.Cookie = ck;
    let b; if (body !== undefined) { b = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
    const r = await fetch(base + url, { method, headers: h, body: b, redirect: 'manual' });
    for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const [k, v] = kv.split('='); if (v) this.cookies[k] = v; else delete this.cookies[k]; }
    const text = await r.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: r.status, data };
  }
  get(u) { return this.req('GET', u); }
  post(u, b) { return this.req('POST', u, b ?? {}); }
  del(u) { return this.req('DELETE', u); }
}

test.before(async () => {
  await q(ADMIN_DB, `CREATE DATABASE ${DB_NAME}`);
  proc = spawn(process.execPath, ['--no-warnings', SERVER], { env: { ...process.env, PORT: String(PORT), HOSTNAME: '127.0.0.1', DATA_DIR: dir, DATABASE_URL: DB_URL,
    ADMIN_CODE: 'sinov-admin-kodi-123', ADMIN_PATH: '/maxfiy-panel', NODE_ENV: 'production' }, stdio: ['ignore', 'ignore', 'inherit'] });
  base = 'http://127.0.0.1:' + PORT;
  for (let i = 0; i < 100; i++) { try { if ((await fetch(base + '/healthz')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('Server ishga tushmadi');
});
test.after(async () => { proc.kill(); fs.rmSync(dir, { recursive: true, force: true });
  await new Promise((r) => setTimeout(r, 300)); await q(ADMIN_DB, `DROP DATABASE IF EXISTS ${DB_NAME} WITH (FORCE)`); });

const a = new Client(), b = new Client(), c = new Client();
const reg = (cl, name, phone) => cl.post('/api/register', { name, phone, pin: '1234', role: 'self' });
const GOAL = { cat: 'oqish', goal: 'milliy_fan', fan: 'Matematika', now: 'C', to: 'A', months: 6, why: 'Grantga kirish', minutes: 20, habit: 0 };
let itemId, msIds;

test('maqsad yo‘q holat va noto‘g‘ri so‘rovlar', async () => {
  assert.equal((await reg(a, 'Ali', '901110001')).status, 200);
  assert.equal((await a.get('/api/goal')).data.goal, null);
  assert.equal((await a.get('/api/today')).data.goal, null);
  assert.equal((await a.post('/api/goal', { ...GOAL, goal: 'yoq' })).status, 400);
  assert.equal((await a.post('/api/goal', { ...GOAL, to: 'Z' })).status, 400);
  assert.equal((await a.post('/api/goal', { ...GOAL, fan: 'Rassomchilik' })).status, 400);
  assert.equal((await a.post('/api/goal', { ...GOAL, months: 5 })).status, 400);
  assert.equal((await a.post('/api/goal', { ...GOAL, habit: 9 })).status, 400);
});

test('so‘rovnoma maqsad, 3 bosqich va kichik versiyali odat yaratadi', async () => {
  const r = await a.post('/api/goal', GOAL);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.title, 'Matematika: Milliy sertifikat A');
  itemId = r.data.item_id;
  const g = (await a.get('/api/goal')).data;
  assert.equal(g.goal.title, 'Matematika: Milliy sertifikat A');
  assert.equal(g.goal.now_level, 'C');
  assert.equal(g.goal.why, 'Grantga kirish');
  assert.equal(g.goal.msTotal, 3); assert.equal(g.goal.msDone, 0);
  assert.ok(g.goal.daysLeft >= 180 && g.goal.daysLeft <= 184, 'muddat ~6 oy');
  assert.equal(g.habits.length, 1); assert.equal(g.habits[0].title, '10 ta test yechish'); assert.equal(g.habits[0].mini, '3 ta test');
  assert.ok(g.levels.includes('A+'));
  msIds = g.goal.milestones.map((m) => m.id);
  const t = (await a.get('/api/today')).data;
  assert.equal(t.goal.id, g.goal.id); assert.equal(t.goal.milestones, undefined);
  const it = t.own.find((x) => x.id === itemId);
  assert.equal(it.goal_id, g.goal.id); assert.equal(it.mini, '3 ta test'); assert.equal(it.done, false);
});

test('kichik versiya: seriya saqlanadi, coin kamroq', async () => {
  const r = await a.post(`/api/items/${itemId}/toggle`, { mini: true });
  assert.equal(r.data.done, true); assert.equal(r.data.mini, true); assert.equal(r.data.coins, 1);
  const it = (await a.get('/api/today')).data.own.find((x) => x.id === itemId);
  assert.equal(it.done, true); assert.equal(it.doneMini, true);
  assert.equal((await a.get('/api/me')).data.streak, 1);
  // bekor qilish va to'liq bajarish: 3 coin
  assert.equal((await a.post(`/api/items/${itemId}/toggle`)).data.done, false);
  const full = await a.post(`/api/items/${itemId}/toggle`);
  assert.equal(full.data.mini, false); assert.equal(full.data.coins, 3);
});

test('daraja va bosqichlar: faqat egasi o‘zgartiradi', async () => {
  assert.equal((await a.post('/api/goal/level', { level: 'B+' })).status, 200);
  assert.equal((await a.post('/api/goal/level', { level: '7.0' })).status, 400);
  assert.equal((await a.get('/api/goal')).data.goal.now_level, 'B+');
  assert.equal((await a.post(`/api/goal/milestones/${msIds[0]}/toggle`)).data.done, true);
  assert.equal((await a.get('/api/goal')).data.goal.msDone, 1);
  const add = await a.post('/api/goal/milestones', { title: '1-sinov testi' }); assert.equal(add.status, 200);
  assert.equal((await a.get('/api/goal')).data.goal.msTotal, 4);
  assert.equal((await reg(b, 'Bek', '901110002')).status, 200);
  assert.equal((await b.post(`/api/goal/milestones/${msIds[0]}/toggle`)).status, 404);
  assert.equal((await b.del(`/api/goal/milestones/${add.data.id}`)).status, 404);
  assert.equal((await a.del(`/api/goal/milestones/${add.data.id}`)).status, 200);
  assert.equal((await a.get('/api/goal')).data.goal.msTotal, 3);
});

test('yangi maqsad eskisini arxivlaydi, mavjud odat qayta ishlatiladi', async () => {
  const r = await a.post('/api/goal', { cat: 'sport', goal: 'kuch', fan: 'Uyda', to: 'Turnikda 15 marta', months: 3, habit: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.data)); assert.equal(r.data.title, 'Uyda: turnikda 15 marta');
  const g = (await a.get('/api/goal')).data;
  assert.equal(g.goal.title, 'Uyda: turnikda 15 marta'); assert.equal(g.goal.msDone, 0);
  const n = await q(DB_URL, 'SELECT COUNT(*)::int n FROM goals WHERE active=1 AND user_id=(SELECT id FROM users WHERE phone=$1)', ['+998901110001']);
  assert.equal(n.rows[0].n, 1);
  // xuddi shu odatni ikkinchi marta yaratmaydi
  const r2 = await a.post('/api/goal', { cat: 'sport', goal: 'kuch', fan: 'Uyda', to: 'Turnikda 15 marta', months: 3, habit: 1 });
  assert.equal(r2.data.item_id, r.data.item_id);
});

test('seriyani muzlatish: haftasiga 1 marta, faqat seriya bo‘lsa', async () => {
  // a bugun bajargan: muzlatish shart emas
  assert.equal((await a.post('/api/freeze')).status, 400);
  // c: seriyasi yo'q
  assert.equal((await reg(c, 'Sevara', '901110003')).status, 200);
  assert.equal((await c.post('/api/freeze')).status, 400);
  // c kecha odat bajargan (bazaga to'g'ridan-to'g'ri yozamiz)
  const it = (await c.post('/api/items', { title: 'Kitob', kind: 'habit' })).data.id;
  const y = new Date(Date.now() + 300 * 60000 - 864e5).toISOString().slice(0, 10);
  await q(DB_URL, 'INSERT INTO habit_logs(item_id, day) VALUES($1,$2)', [it, y]);
  assert.equal((await c.get('/api/me')).data.streak, 1);
  const fz = await c.post('/api/freeze');
  assert.equal(fz.status, 200, JSON.stringify(fz.data)); assert.equal(fz.data.streak, 1);
  assert.equal((await c.post('/api/freeze')).data.already, true);
  const t = (await c.get('/api/today')).data;
  assert.equal(t.freeze.today, true); assert.equal(t.freeze.available, false);
  assert.equal(t.streak, 2, 'muzlatilgan bugun seriyaga qo‘shiladi');
});

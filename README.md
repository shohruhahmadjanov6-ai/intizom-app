# INTIZOM — Next.js versiyasi

O'quvchi, ustoz va admin uchun intizom ilovasi: vazifalar isbot bilan topshiriladi, coinlar, reyting, challenge, guruh chatlari, onlayn darslar va sovg'alar.

Next.js 16 (App Router), React 19, oddiy JavaScript, `output: 'standalone'`, ma'lumotlar bazasi PostgreSQL (Vercel'da Neon), fayllar Vercel Blob (private) yoki serverda diskda.

## Tuzilma
- `app/`, `components/`, `lib/` — sayt kodi (`lib/server/api.mjs` — API va baza)
- `catalog/gifts.json` — admin paneldagi "Tayyor katalog" sovg'alari
- `test/` — API testlari
- `deploy/` — VPS ga o'rnatish skriptlari:
  - `ornatish.sh` — birinchi marta o'rnatish
  - `yangilash.sh` — yangi versiyani qo'yish (ma'lumotlar saqlanadi, ishlamasa eskisi qaytadi)
  - `kod_ozgartirish.sh` — admin kodini almashtirish
  - `sayt_tayyorla.sh` — yordamchi: tayyor `sayt/` bo'lmasa saytni shu yerda yig'adi
  - `intizom.env.example` — sozlamalar namunasi (haqiqiy qiymatlar faqat serverda)

## Ishlab chiquvchi uchun
PostgreSQL kerak. `DATABASE_URL` ni bering (jadvallar birinchi so'rovda o'zi yaratiladi):
```
npm ci
DATABASE_URL=postgres://user:parol@127.0.0.1:5432/intizom npm run dev   # http://localhost:8080
npm run build && npm test   # testlar vaqtinchalik baza yaratadi: TEST_DATABASE_URL (standart: postgres://postgres:pg@127.0.0.1:5432/postgres)
```

## VPS ga o'rnatish (Ubuntu 22.04 yoki 24.04)
1. Domeningizning A yozuvini VPS IP manziliga ulang.
2. Serverda:
   ```
   apt-get install -y git
   git clone https://github.com/shohruhahmadjanov6-ai/intizom-app.git && cd intizom-app
   sudo bash deploy/ornatish.sh sizning-domeningiz.uz
   ```
   Skript Node.js 22 ni o'rnatadi, saytni yig'adi va **admin kodini so'raydi** (kamida 12 belgi, ekranda ko'rinmaydi).
3. Skript chiqargan **admin panel manzilini** yozib oling (faqat bir marta ko'rsatiladi).
4. HTTPS yoqing: `sudo certbot --nginx -d sizning-domeningiz.uz --redirect`

Admin kodini keyin almashtirish: `sudo bash deploy/kod_ozgartirish.sh`

## Vercel'ga chiqarish
Ma'lumotlar Neon Postgres'da, yuklangan fayllar (isbot rasmlari, ovozlar, sovg'a rasmlari) Vercel Blob'da (Private) saqlanadi.

1. Vercel loyihasida **Storage** bo'limidan Neon (Postgres) va Blob (Private) ni ulang. `DATABASE_URL` va `BLOB_STORE_ID` o'zi qo'shiladi; Blob OIDC orqali ishlaydi, token kerak emas.
2. **Admin sozlash (bir marta):** deploydan keyin darhol `https://SAYT/sozlash` ni oching, admin kodini (kamida 12 belgi) va Telegram username'ni kiriting. Kod bazada faqat xesh holida saqlanadi, admin panelning maxfiy manzili (`/panel-...`) bir marta ko'rsatiladi. Shundan keyin `/sozlash` butunlay yopiladi.
   - Keyin admin panelni ilovaning o'zidan ochasiz: **Profil → Sozlamalar → Admin** (admin kodi so'raladi). Kodni birinchi to'g'ri kiritgan foydalanuvchi sayt egasi bo'ladi va bu band faqat unga ko'rinadi.
   - Muqobil: Environment Variables'da `ADMIN_CODE`, `ADMIN_PATH`, `ADMIN_TELEGRAM` berilsa, ular ustun turadi (masalan, kodni unutsangiz).
   - `COOKIE_SECURE` Vercel'da avtomatik yoqilgan.
3. `main` ga har yangi commitda Vercel saytni o'zi yangilaydi. Jadvallar birinchi so'rovda avtomatik yaratiladi.

Cheklov: Vercel'da bitta fayl 4 MB gacha (Vercel funksiyalari 4.5 MB dan katta so'rov qabul qilmaydi).

## Yangilash
```
cd intizom-app && git pull && sudo bash deploy/yangilash.sh
```
Avval baza zaxiralanadi; yangi versiya ishga tushmasa, eskisi avtomatik qaytadi. Eslatma: eski pilot SQLite bazasidan (`/var/lib/intizom/intizom.db`) PostgreSQL'ga ma'lumot ko'chirish hali yo'q.

## Xavfsizlik
- Admin kodi, admin panel manzili va `.env` fayllari **hech qachon** repoga yuklanmaydi. Ular faqat serverdagi `/etc/intizom/intizom.env` da turadi.
- Admin panel faqat maxfiy `ADMIN_PATH` orqali ochiladi (to'g'ridan-to'g'ri `/kp` — 404).

## Muhim
- Sayt `noindex`: qidiruv tizimlarida chiqmaydi.
- To'lov va AI o'chirilgan.
- Sovg'alar ro'yxati boshida bo'sh. Admin paneldan "Tayyor katalog" bilan 115 ta sovg'ani bir bosishda qo'shasiz.

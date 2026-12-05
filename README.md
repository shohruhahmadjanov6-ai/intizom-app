# INTIZOM — Next.js versiyasi

O'quvchi, ustoz va admin uchun intizom ilovasi: vazifalar isbot bilan topshiriladi, coinlar, reyting, challenge, guruh chatlari, onlayn darslar va sovg'alar.

Next.js 16 (App Router), React 19, oddiy JavaScript, `output: 'standalone'`, ma'lumotlar bazasi `node:sqlite` (Node.js 22.13+).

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
```
npm ci
npm run dev        # http://localhost:8080
npm run build && npm test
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

## Yangilash
```
cd intizom-app && git pull && sudo bash deploy/yangilash.sh
```
Avval baza zaxiralanadi; yangi versiya ishga tushmasa, eskisi avtomatik qaytadi. Pilot versiyasidan o'tishda ham shu buyruq yetarli: baza (`/var/lib/intizom`), sozlamalar va admin manzili saqlanadi.

## Xavfsizlik
- Admin kodi, admin panel manzili va `.env` fayllari **hech qachon** repoga yuklanmaydi. Ular faqat serverdagi `/etc/intizom/intizom.env` da turadi.
- Admin panel faqat maxfiy `ADMIN_PATH` orqali ochiladi (to'g'ridan-to'g'ri `/kp` — 404).

## Muhim
- Sayt `noindex`: qidiruv tizimlarida chiqmaydi.
- To'lov va AI o'chirilgan.
- Sovg'alar ro'yxati boshida bo'sh. Admin paneldan "Tayyor katalog" bilan 115 ta sovg'ani bir bosishda qo'shasiz.

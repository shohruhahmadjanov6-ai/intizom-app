# INTIZOM — Real Platform, 1-bosqich

Bu ZIP haqiqiy Next.js + Supabase loyihasi. Oldingi Premium v5 prototipi `public/demo/` da o‘zgarishsiz saqlangan (`/demo/`). Asosiy `/` sahifada **serverga ulangan** yangi MVP bor. Bu ommaviy ishga tushirishga tayyor, to‘liq yakunlangan mahsulot EMAS.

## Hozir amalga oshirilgan
- Email/parol bilan ro‘yxatdan o‘tish va kirish (Supabase Auth)
- Har bir foydalanuvchiga alohida RLS himoyalangan vazifa va odatlar
- Daromad/xarajatlarni qo‘shish, o‘chirish, oylik balans, kategoriyalar
- Profil nomi, maqsad, rasmni private storage'ga yuklash, tinch vaqt sozlamalari
- Telegram ulash kodi va webhook; `/today` orqali bajarilmagan vazifalar
- Mobil ekranlarga mos yangi dashboard va eski Premium v5 demo
- JSON eksport

## O‘rnatish
1. GitHub akkaunt oching: https://github.com/signup
2. Supabase loyiha oching: https://supabase.com/dashboard ; SQL Editor'da `supabase/schema.sql` ni ishga tushiring.
3. `.env.example` faylini `.env.local` deb nusxalang. `NEXT_PUBLIC_SUPABASE_URL` va `NEXT_PUBLIC_SUPABASE_ANON_KEY` ni Supabase Project Settings > API dan oling.
4. Node.js 20+ o‘rnating. Terminal: `npm install`, so‘ng `npm run dev`. http://localhost:3000 manzilini oching.
5. `npm run build` bilan tekshiring. GitHub'ga yuklang va https://vercel.com/new orqali import qiling. Vercel Environment Variables'ga bir xil qiymatlarni kiriting.
6. Telegram uchun BotFather'da yangi bot oching. `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` va **faqat serverga** `SUPABASE_SERVICE_ROLE_KEY` ni qo‘ying. Tokenlarni hech qachon `NEXT_PUBLIC_` bilan boshlamang yoki GitHub'ga yuklamang.
7. Sayt domeni tayyor bo‘lgach, bot webhookni sozlang (token va secretni URL yoki chatda oshkor qilmang):
   `POST https://api.telegram.org/bot<BOT_TOKEN>/setWebhook` JSON body: `{"url":"https://YOUR_DOMAIN/api/telegram/webhook","secret_token":"YOUR_WEBHOOK_SECRET"}`. Bu buyruqni o‘z kompyuteringizdan maxfiy token bilan yuboring.
8. Supabase Auth > URL Configuration bo‘limida domenni ruxsat etilgan redirect URL sifatida kiriting. Email tasdiqlash sozlamalarini tekshiring.

## Muhim cheklovlar / keyingi bosqich
- Oldingi v5 `demo` lokalStorage ishlatadi va yangi server ma’lumotlari bilan sinxron emas; demo ma’lumotlarini migratsiya qilish kerak.
- Odatlar hozir doimiy checkbox; kunlik reset, streak, 7 vazifa limiti, Challenge/Coin, verification, AI murabbiy, avtomatik eslatmalar va Telegram orqali bajarildi tugmasi **hali yo‘q**.
- Profil rasmi private bucketga yuklanadi, ammo UI'da ko‘rsatish uchun signed URL hali qo‘shilmagan.
- Email rate limiting, captcha, audit, delete account, backup recovery, full test suite va xavfsizlik auditi ommaviy launch oldidan shart.
- Webhook xabarlarida Telegram retry idempotency va rate limitni joriy etish kerak.
- Pul yozuvlari sanasi hozir brauzerning lokal sanasi asosida kiritiladi.
- Platforma hali real Supabase/Vercel credentials bilan end-to-end sinovdan o‘tmagan.

## Brand
Tasdiqlangan INTIZOM logosi: binafsha uch cho‘qqili tog‘, egri chiziq va oq INTIZOM yozuvi. Hozir dashboardda vaqtinchalik vektor tog‘ belgisi bor. Original rasmni `public/logo.png` sifatida joylashtirib, `Logo` komponentini o‘zgartirish kerak.

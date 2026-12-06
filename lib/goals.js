// Maqsadlar katalogi: kirish so'rovnomasi (mijoz) va tekshiruv (server) bir xil ro'yxatdan foydalanadi.
// tpl: maqsad nomi. {to} — tanlangan daraja, {to_l} — kichik harf bilan, {fan} — fan yoki joy.
// hab: [to'liq odat, yomon kun uchun kichik versiya]

export const MONTHS = [[1, '1 oy'], [3, '3 oy'], [6, '6 oy'], [12, '1 yil']];
export const MINUTES = [[10, '10 daq'], [20, '20 daq'], [30, '30 daq'], [60, '1 soat']];

export const CATS = [
  { key: 'til', t: 'Til sertifikati', c: '#a2e6c3', ph: 'Masalan: Koreyada o‘qish uchun',
    why: ['Chet elda o‘qish', 'Grant yutish', 'Yaxshi ish topish', 'OTMga imtiyoz', 'O‘zimga ishonch'],
    hab: [['10 ta yangi so‘z', '2 ta so‘z'], ['2 daqiqa gapirish (ovozga yozib)', '30 soniya gapirish'], ['1 ta o‘qish yoki tinglash mashqi', '5 daqiqa mashq']],
    goals: [
      { key: 'ielts', t: 'IELTS', d: 'Xalqaro imtihon, chet elda o‘qish', nq: 'Hozirgi balingiz?', now: ['Topshirmaganman', '4.5', '5.0', '5.5', '6.0'], tq: 'Qaysi balga?', to: ['5.5', '6.0', '6.5', '7.0', '7.5+'], tpl: 'IELTS {to}' },
      { key: 'cefr', t: 'CEFR', d: 'Ingliz, rus, nemis va boshqa tillar', nq: 'Hozirgi darajangiz?', now: ['A1', 'A2', 'B1', 'B2'], tq: 'Qaysi darajaga?', to: ['B1', 'B2', 'C1', 'C2'], tpl: 'CEFR {to}' },
      { key: 'milliy_til', t: 'Milliy sertifikat (til)', d: 'Chet tili: B1, B2, C1', nq: 'Hozirgi darajangiz?', now: ['Bilmayman', 'A2', 'B1', 'B2'], tq: 'Qaysi darajaga?', to: ['B1', 'B2', 'C1'], tpl: 'Milliy sertifikat {to}' },
      { key: 'topik', t: 'TOPIK', d: 'Koreys tili imtihoni', nq: 'Hozirgi darajangiz?', now: ['Boshlamadim', '1', '2', '3'], tq: 'Qaysi darajaga?', to: ['2', '3', '4', '5', '6'], tpl: 'TOPIK {to}-daraja' },
    ] },
  { key: 'oqish', t: 'O‘qishga kirish', c: '#7db7ff', ph: 'Masalan: tibbiyotga grant bilan kirish',
    why: ['Grantga kirish', 'Oilamni xursand qilish', 'Orzuimdagi kasb', 'Xorijda o‘qish'],
    hab: [['10 ta test yechish', '3 ta test'], ['1 mavzu konspekt', '1 sahifa'], ['25 daqiqa fokus', '10 daqiqa fokus']],
    goals: [
      { key: 'dtm', t: 'Universitet (DTM)', d: 'Test, fanlar, ball', nq: 'Testdagi natijangiz?', now: ['Past', 'O‘rtacha', 'Yaxshi'], tq: 'Maqsad?', to: ['Kontraktga', 'Grantga'], tpl: 'Universitetga {to_l} kirish' },
      { key: 'milliy_fan', t: 'Milliy sertifikat (fan)', d: 'Matematika, ona tili, tarix va boshqalar', fq: 'Qaysi fandan?', fan: ['Matematika', 'Ona tili', 'Tarix', 'Biologiya', 'Kimyo', 'Fizika'],
        nq: 'Hozirgi darajangiz?', now: ['Topshirmaganman', 'C', 'C+', 'B'], tq: 'Qaysi darajaga?', to: ['B', 'B+', 'A', 'A+'], note: 'A va A+: OTMga kirishda shu fandan maksimal ball', tpl: '{fan}: Milliy sertifikat {to}',
        hab: [['10 ta test yechish', '3 ta test'], ['Xatolarni tahlil qilish', '1 ta xato'], ['25 daqiqa fokus', '10 daqiqa fokus']] },
      { key: 'sat', t: 'SAT', d: 'Xorijiy universitetlar', nq: 'Hozirgi balingiz?', now: ['Topshirmaganman', '1000', '1200'], tq: 'Qaysi balga?', to: ['1200', '1350', '1450+'], tpl: 'SAT {to}' },
      { key: 'magistr', t: 'Magistratura', d: 'Imtihon va hujjatlar', nq: 'Hozir qayerdasiz?', now: ['Boshlamadim', 'Tayyorlanyapman'], tq: 'Maqsad?', to: ['Kirish', 'Grant bilan kirish'], tpl: 'Magistratura: {to_l}' },
    ] },
  { key: 'sport', t: 'Sport va sog‘liq', c: '#c3a6ff', ph: 'Masalan: ertalab charchamay turish',
    why: ['Sog‘lom bo‘lish', 'O‘zimga ishonch', 'Ko‘proq energiya', 'Musobaqa'],
    hab: [['20 daqiqa mashq', '5 daqiqa'], ['8 000 qadam', '3 000 qadam'], ['Shirinliksiz kun', 'faqat bitta shirinlik']],
    goals: [
      { key: 'vazn', t: 'Vazn tashlash', d: 'Ovqatlanish, yurish, mashq', nq: 'Hozirgi vazningiz?', now: ['60–75 kg', '75–90 kg', '90–105 kg', '105+ kg'], tq: 'Qancha tashlamoqchisiz?', to: ['3 kg', '5 kg', '10 kg', '15 kg'],
        note: 'Sog‘lom sur’at: haftasiga 0,5–1 kg. Muddatni shunga qarab tanlang.', tpl: '{to} vazn tashlash',
        hab: [['8 000 qadam', '3 000 qadam'], ['Shirinliksiz kun', 'faqat bitta shirinlik'], ['Kechki ovqat 20:00 gacha', 'yengilroq kechki ovqat']] },
      { key: 'kuch', t: 'Kuch va mushak', d: 'Zal, uyda yoki turnikda', fq: 'Qayerda mashq qilasiz?', fan: ['Zalda', 'Uyda', 'Ko‘chada (turnik)'],
        nq: 'Hozir haftada necha marta?', now: ['Umuman', '1–2 marta', '3+ marta'], tq: 'Maqsad?', to: ['Haftada 3 marta mashq', 'Turnikda 15 marta', '50 ta otjimaniya'], tpl: '{fan}: {to_l}',
        hab: [['30 daqiqa mashq', '10 daqiqa'], ['20 ta otjimaniya', '5 ta'], ['Cho‘zilish 10 daqiqa', '3 daqiqa']] },
      { key: 'yugurish', t: 'Yugurish va chidamlilik', d: '5 km dan yarim marafongacha', nq: 'Hozir qancha yugura olasiz?', now: ['Yugurmayman', '1–2 km', '5 km'], tq: 'Qancha masofa?', to: ['5 km', '10 km', '21 km'], tpl: '{to} yugurish',
        hab: [['20 daqiqa yugurish', '5 daqiqa yurish'], ['Haftada 1 uzoq yugurish', '15 daqiqa'], ['8 000 qadam', '3 000 qadam']] },
    ] },
  { key: 'shaxsiy', t: 'Shaxsiy rivojlanish', c: '#f5c66b', ph: 'Masalan: kunimni o‘zim boshqarish',
    why: ['Vaqtimni boshqarish', 'Ko‘proq bilim', 'Telefonga qaram bo‘lmaslik', 'Xotirjamlik'],
    hab: [['20 bet kitob', '2 bet'], ['1 soat telefonsiz', '15 daqiqa'], ['Kechqurun 5 qator kundalik', '1 qator']],
    goals: [
      { key: 'kitob', t: 'Kitobxonlik', d: 'Yiliga ma’lum son kitob', nq: 'O‘tgan yili nechta o‘qidingiz?', now: ['0', '1–5', '6–12'], tq: 'Yiliga nechta?', to: ['12 ta', '24 ta', '52 ta'], tpl: 'Yiliga {to} kitob' },
      { key: 'erta', t: 'Erta turish', d: 'Ertalabki tartib', nq: 'Hozir nechada turasiz?', now: ['09:00', '08:00', '07:00'], tq: 'Nechada turmoqchisiz?', to: ['07:00', '06:30', '06:00'], tpl: '{to} da turish' },
      { key: 'telefon', t: 'Telefonni kamaytirish', d: 'Ekran vaqti', nq: 'Kuniga hozir qancha?', now: ['6+ soat', '4 soat', '3 soat'], tq: 'Qanchagacha?', to: ['3 soat', '2 soat', '1 soat'], tpl: 'Ekran vaqti kuniga {to}' },
    ] },
  { key: 'kasb', t: 'Kasb va ko‘nikma', c: '#ff9a6b', ph: 'Masalan: oilamga yordam berish',
    why: ['Daromad', 'Masofadan ishlash', 'O‘z biznesim', 'Qiziqish'],
    hab: [['1 soat amaliyot', '15 daqiqa'], ['1 ta dars videosi', 'videoning yarmi'], ['Portfolioga 1 ish', '1 eskiz']],
    goals: [
      { key: 'dastur', t: 'Dasturlash', d: 'Veb, mobil, Python', nq: 'Hozir qayerdasiz?', now: ['Noldan', 'Asoslar', 'Kichik loyihalar'], tq: 'Natija?', to: ['Birinchi loyiha', 'Junior ish', 'Freelance buyurtma'], tpl: 'Dasturlash: {to_l}' },
      { key: 'dizayn', t: 'Dizayn', d: 'Grafik, UI, motion', nq: 'Hozir qayerdasiz?', now: ['Noldan', 'Asoslar'], tq: 'Natija?', to: ['Portfolio', 'Birinchi mijoz', 'Doimiy ish'], tpl: 'Dizayn: {to_l}' },
      { key: 'smm', t: 'SMM va marketing', d: 'Kontent, target, sotuv', nq: 'Hozir qayerdasiz?', now: ['Noldan', 'Asoslar'], tq: 'Natija?', to: ['Portfolio', 'Birinchi mijoz', 'Doimiy ish'], tpl: 'SMM: {to_l}' },
    ] },
];

export function findGoal(cat, key) {
  const c = CATS.find((x) => x.key === cat); if (!c) return null;
  const g = c.goals.find((x) => x.key === key); return g ? { cat: c, goal: g } : null;
}
export const habitsOf = (c, g) => g.hab || c.hab;
export function goalTitle(g, to, fan) {
  return g.tpl.replace('{to_l}', String(to).toLowerCase()).replace('{to}', to).replace('{fan}', fan || '');
}
/** Muddat bo'yicha 3 bosqich: 1/3, 2/3 va oxiri */
export function stagePlan(habit, title) {
  return [
    { at: 1 / 3, title: `1-bosqich: har kuni “${habit}” odatini mustahkamlash` },
    { at: 2 / 3, title: '2-bosqich: oraliq sinov va natijani o‘lchash' },
    { at: 1, title: `Natija: ${title}` },
  ];
}

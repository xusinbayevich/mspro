# MS Pro — qolgan ishlar (Gemini / ChatGPT / boshqa agentlar uchun)

> Bu faylni to'liq o'qing va ishni shu yerdan davom ettiring. Interfeys tili — **faqat o'zbek (lotin)**.
> Javob va commit xabarlari ham o'zbekcha.

## 1. Loyiha nima

**MS Pro** — kimyo va biologiya fanlari bo'yicha **Milliy sertifikat (MS, uzbmb.uz)** mocklarini to'liq tekshirish platformasi.
Avval veb-sayt, keyin **Android ilova (Capacitor)**.

- Repo: https://github.com/xusinbayevich/mspro (`main`)
- Lokal papka: `I:\DevProjects\WebApp\mspro`
- Manba loyiha: `I:\DevProjects\WebApp\school.ziyoline.uz` — **unga TEGILMAYDI** (faqat o'qish, kod nusxalash mumkin).

### Foydalanuvchilar
O'quvchi (mock yechadi), o'qituvchi/repetitor, o'quv markaz admini, platforma super-admini.

### Qabul qilingan qarorlar
| Mavzu | Qaror |
|---|---|
| Fanlar | Kimyo, Biologiya faol. Fizika parseri **saqlanadi** (o'chirilmasin) |
| Tekshirish | Onlayn yechish + qog'oz javob varag'ini skanerlash (ikkalasi) |
| Savol turlari | Yopiq A–D, moslashtirish, qisqa javob, yozma ish (41–43), rasmli, kimyoviy formula |
| Baholash | school'dagi tayyor Rasch (o'zgartirmasdan). Rasch — bitta mockni yechgan barcha o'quvchilar bo'yicha |
| Yozma ish (qog'ozda) | Faqat o'qituvchi qo'lda baholaydi |
| AI (Claude) roli | Skanerlangan javob varag'ini o'qish |
| Kontent | Word/PDF'dan import |
| Javob varag'i | Rasmiy MS (DTM) varag'iga o'xshash shablonni biz beramiz |
| Skan manbai | Telefon kamerasi + skaner/PDF (ommaviy) |
| Baza | PostgreSQL, school'dan **alohida** |
| Kirish | Telegram orqali |
| To'lov | Hozircha bepul |
| Domen | mspro.ziyoline.uz (school bilan bitta VPS) |
| Muddat | Shoshilinch emas — sifat muhim |

### MS kimyo/biologiya tuzilishi (43 savol)
- 1–32 yopiq (A–D), 33–35 moslashtirish (A–F), 36–40 qisqa javob (ochiq, bandsiz), 41–43 yozma ish (bandli).
- 1–40 → Rasch test qismi; 41–43 yozma ish alohida, jami 75 ball (`api/_lib/yozmaMezon.ts`, `api/_lib/yozmaRubrika.ts`, MS2025 spetsifikatsiyasi).

## 2. Hozirgi holat (bajarilgan)

- school'dan **faqat kerakli mantiq** ko'chirilgan (import zanjiri bo'yicha), UI ko'chirilmagan:
  - `src/lib/docx/milliy/` — kimyo/biologiya (va fizika) Word parserlari
  - `api/_lib/rasch.ts`, `src/lib/raschDaraja.ts`, `src/lib/raschEksport.ts` — Rasch, daraja, eksport
  - `api/_lib/yozma*.ts` — yozma ish mezoni, rubrika, baholash
  - `api/_lib/grade.ts`, `src/utils/*` — avtomatik tekshirish, savol turlari
  - `api/_lib/auth.ts`, `api/auth/*` — kirish, sessiya, Telegram bot ulash
  - `api/_lib/aiClaude.ts` — Claude klienti
  - `src/lib/ulashishMatni.ts` — natijani ulashish matni
  - `src/data/milliyFanlar.ts` — faol fanlar: `['Kimyo', 'Biologiya']`
- `server/index.ts` — yengil Express server, endpointlar:
  `/api/healthz`, `/api/readyz`, `/api/auth/{login,session,logout,telegram-bot}`, `/api/quizzes`, `/api/quizzes/:id`, `/api/results`, `/api/rasch`, `/api/yozma-ish`.
- PostgreSQL — Docker `mspro-db`, `127.0.0.1:5435` (`compose.yaml`). Sxema `npm run migrate` bilan.
- Frontend — Vite + React 19 + Tailwind 4. Hozir faqat **holat sahifasi** (`src/App.tsx`): API va baza holati.
- Testlar: **196/196 o'tadi**, `tsc --noEmit` toza.

### Ishga tushirish
```
npm install
docker compose up -d     # PostgreSQL
npm run migrate          # sxema
npm run dev              # sahifa http://localhost:3100, API http://127.0.0.1:3101
npm test                 # mantiq testlari
npm run lint             # tsc --noEmit
```

### Sirlar
- `.env` (git'da yo'q): `DATABASE_URL`, `POSTGRES_PASSWORD`, `AUTH_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ANTHROPIC_API_KEY`, `PORT`.
- `env.txt` ham git'da yo'q (`.gitignore`). **Hech qanday kalitni commit qilmang.** `VITE_` prefiksli o'zgaruvchiga sir yozmang.

## 3. Qolgan ishlar (tartib bilan)

### 3.1 O'quv markaz saytlari tahlili → dizayn konsepsiyasi
Foydalanuvchi talabi: *"internetdagi o'quv markaz saytlarini analiz qilib, eng kamchilikli joylarini aniqlash va shular bo'yicha platformani to'g'rilash"*.
- 10–15 ta haqiqiy o'zbek sayti (o'quv markazlar, MS/DTM onlayn mock platformalari; masalan milliymock.uz, examing.uz, sertifikatim.uz, testmakon.uz, mockcenter.uz, uzbmb.uz) — har birining aniq kamchiliklari (mobil, tezlik, natija ko'rinishi, ro'yxatdan o'tish, ishonch, reklama).
- Top-10 kamchilik va har biriga MS Pro yechimi.
- Natija: `docs/DIZAYN_TAHLILI.md` + dizayn tizimi (ranglar, shrift, komponentlar).
- Talablar: kimyo va biologiya **alohida rang/mavzu**; shrift o'zbek lotin harflarini (oʻ, gʻ, ʼ) to'g'ri ko'rsatsin; kimyoviy formula/indekslar (KaTeX mavjud: `src/lib/katex/`).

### 3.2 Yangi frontend (UI noldan)
school UI ko'chirilmaydi — mantiq (`src/lib`, `src/utils`, `src/types.ts`, `src/lib/apiClient.ts`) ustiga yangi UI yoziladi.
Asosiy sahifalar:
1. Kirish (Telegram) va rol tanlash
2. O'quvchi: mocklar katalogi (Kimyo/Biologiya), mock yechish oynasi (43 savol, taymer, navigatsiya, formula), natija (Rasch bali, daraja, OTM bali, savollar tahlili, ulashish, PDF)
3. O'qituvchi: Word'dan mock import (`src/lib/docx/milliy`), yozma ish (41–43) baholash (rubrika), Rasch e'lon qilish
4. O'quv markaz paneli: guruhlar, o'quvchilar, natijalar jadvali va eksport
5. Super-admin
- Mobil birinchi (keyin Capacitor'ga o'raladi).
- Kerakli API'lar yetishmasa — school'dan `api/` handlerini **nusxalab** `server/index.ts` ga ulang (masalan `api/groups`, `api/students`, `api/instructor/*`). Import zanjirini to'liq olib keling.

### 3.3 Telegram orqali kirish
- school oxirgi commiti tashqi kirishni (Google/Telegram) 503 «texnik ishlar» bilan yopgan. mspro'da Telegram kirishni **qayta yoqish** kerak (`api/_lib/auth.ts`, `api/auth/telegram-bot.ts`; school'da `api/auth/tashqi.ts`, `api/_lib/tashqiKirish.ts`).
- Kerak: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` (alohida bot yoki school boti — foydalanuvchidan so'rang).

### 3.4 Qog'oz javob varag'ini skanerlash (AI)
- Rasmiy MS varag'iga o'xshash shablon (PDF, chop etish uchun): ism/ID, variant, 1–32 A–D, 33–35 moslashtirish, 36–40 javob kataklari.
- Yuklash: telefon kamerasi (bitta) va PDF/skaner (ommaviy, markaz admini).
- Claude Vision bilan o'qish (`api/_lib/aiClaude.ts`), natijani o'qituvchi tasdiqlaydi, keyin `grade.ts` orqali baholanadi.
- 41–43 yozma ishni faqat o'qituvchi qo'lda baholaydi.

### 3.5 Server, deploy
- `Dockerfile` + production `compose.yaml` (app + db), nginx, `mspro.ziyoline.uz`, HTTPS, backup.
- `assertProductionSecrets()` talablari: `AUTH_SECRET`, admin paroli ≥12 belgi.

### 3.6 Android ilova
- Capacitor: web build'ni o'rash, kamera plagini (skan uchun), API manzili.

### 3.7 Tozalash
- Matematika va tarix parserlari, ishlatilmaydigan Telegram/kun savoli modullarini olib tashlash (**fizika qoladi**). Har o'chirishdan keyin `npm test` va `npm run lint`.

### Ochiq masala (kodda o'zgartirilmagan)
- Kimyo/biologiya Rasch bali hozir `t-v2` shkalada. Fanga xos `t-fan-v3` profili (fan normasi, OTM bali — `api/_lib/milliyFan.ts`) faqat matematika/fizikada. Kimyo/biologiya uchun rasmiy statistikasiz qo'shilmasin — foydalanuvchidan so'rang.

## 4. Qoidalar
- school.ziyoline.uz papkasiga **yozmang**.
- Har o'zgarishdan keyin: `npm test`, `npm run lint`; UI bo'lsa brauzerda tekshiring.
- Kichik, aniq commitlar; sirlarni commit qilmang.
- Noaniq qaror (dizayn yo'nalishi, bot, Rasch shkalasi) — foydalanuvchidan so'rang.

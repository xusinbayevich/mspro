# MS Pro

Kimyo va biologiya fanlari bo'yicha Milliy sertifikat (MS) mocklarini to'liq tekshirish platformasi. Avval veb-sayt, keyin Android ilova (Capacitor).

## Hozirgi holat

school.ziyoline.uz dan faqat kerakli mantiq ko'chirilgan (UI yo'q, frontend yangidan yoziladi):

- `src/lib/docx/milliy/` — kimyo/biologiya MS Word import parserlari (43 savol: 1–32 yopiq, 33–35 moslashtirish, 36–40 ochiq, 41–43 yozma ish)
- `api/_lib/rasch.ts`, `src/lib/raschEksport.ts`, `src/lib/raschDaraja.ts` — Rasch baholash, daraja, eksport
- `api/_lib/yozma*.ts` — yozma ish mezoni, rubrika (MS2025), o'qituvchi baholashi
- `api/_lib/grade.ts`, `src/utils/` — avtomatik tekshirish, savol turlari
- `api/_lib/auth.ts`, `api/auth/telegram-bot.ts` — Telegram orqali kirish, sessiya
- `api/_lib/aiClaude.ts` — Claude (Anthropic) klienti
- `src/lib/ulashishMatni.ts` — natijani ulashish matni
- `src/data/milliyFanlar.ts` — faol fanlar: Kimyo, Biologiya

## Buyruqlar

```
npm install
docker compose up -d   # PostgreSQL: 127.0.0.1:5435 (mspro-db)
npm run migrate        # sxema
npm run dev            # sahifa http://localhost:3100, API http://127.0.0.1:3101
npm test               # mantiq testlari
npm run lint           # tsc --noEmit
```

Sirlar (`ANTHROPIC_API_KEY`, `TELEGRAM_BOT_TOKEN`, `DATABASE_URL`, ...) faqat `.env` da; namunasi `.env.example`.

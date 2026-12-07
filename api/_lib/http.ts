import type { VercelRequest, VercelResponse } from "./vercel.js";

/** Har bir API javobiga qo‘yiladigan xavfsizlik sarlavhalari. */
function securityHeaders(res: VercelResponse) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
}

export function json(
  res: VercelResponse,
  status: number,
  body: unknown,
  cacheControl = "no-store",
) {
  securityHeaders(res);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cacheControl);
  return res.status(status).json(body);
}

/** Javob kalitlari olib tashlangan, hamma uchun bir xil public ma'lumot. */
export function publicJson(res: VercelResponse, status: number, body: unknown) {
  // Javobda kalitlar bo‘lmasa ham katalog autentifikatsiyaga bog‘liq.
  // Cookie bilan olingan javob umumiy CDN keshiga tushmasin.
  res.setHeader('Vary', 'Authorization, Cookie');
  return json(res, status, body, 'private, no-store');
}

export function methodNotAllowed(res: VercelResponse, allow: string[]) {
  res.setHeader("Allow", allow.join(", "));
  return json(res, 405, { error: "Method not allowed" });
}

export function tooManyRequests(res: VercelResponse, retryAfterSeconds: number, message: string) {
  res.setHeader("Retry-After", String(Math.max(1, retryAfterSeconds)));
  return json(res, 429, { error: message });
}

/** Serverga kelayotgan xatolar client’ga ichki tafsilot sizdirmasin. */
export function serverError(res: VercelResponse, err: unknown, context: string) {
  if (err instanceof Error && 'code' in err && err.code === 'PROFILE_MAINTENANCE') {
    return json(res, 503, { error: err.message, maintenance: true });
  }
  if (err instanceof Error && 'code' in err && err.code === 'ADMIN_TASHQI') {
    return json(res, 403, { error: err.message });
  }
  if (err && typeof err === 'object' && 'code' in err && err.code === 'PROFILE_UNAVAILABLE') {
    return json(res, 403, { error: 'Hisob faol emas. Administratorga murojaat qiling.' });
  }
  if (err && typeof err === 'object' && 'code' in err && err.code === 'TELEGRAM_UNAVAILABLE') {
    res.setHeader('Retry-After', '30');
    return json(res, 503, {
      code: 'TELEGRAM_UNAVAILABLE',
      error: 'Telegram bilan hozir aloqa o‘rnatib bo‘lmadi. Birozdan keyin qayta urinib ko‘ring. Muammo davom etsa administratorga murojaat qiling.',
    });
  }
  if (err instanceof Error && 'code' in err && err.code === 'OBUNA_TUGAGAN') {
    return json(res, 402, { error: err.message, subscriptionExpired: true });
  }
  if (err && typeof err === 'object' && 'code' in err && err.code === '23505') {
    return json(res, 409, { error: 'Bu login yoki yozuv allaqachon band. Boshqa qiymat tanlang.' });
  }
  console.error(`[${context}]`, err);
  return json(res, 500, { error: "Serverda xatolik. Keyinroq urinib ko‘ring." });
}

/* ── Kirish ma’lumotlarini tekshirish ──────────────────────────────────── */

/**
 * Bitta test uchun yuqori chegara (savollar, rasmlar bilan birga).
 *
 * Word manba fayli bu hisobga kirmaydi — u `quiz_sources` jadvalida alohida
 * saqlanadi. Rasmlar import paytida siqiladi, shuning uchun bu chegaraga
 * yetish uchun testda o'nlab yirik rasm bo'lishi kerak.
 */
export const MAX_QUIZ_BYTES = 30 * 1024 * 1024;
export const MAX_STUDENTS_PER_REQUEST = 500;
/** Word manba fayli uchun chegara (base64 bilan birga) — testdan alohida saqlanadi. */
export const MAX_SOURCE_BYTES = 50 * 1024 * 1024;

export function byteSize(value: unknown): number {
  try {
    return Buffer.byteLength(JSON.stringify(value ?? null), "utf8");
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

/** Matnni kesib, bo‘shliqlarni tozalaydi. */
export function cleanString(value: unknown, maxLength: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

/** Vercel (`query`) va Express (`params`) route qiymatini bir xil o‘qiydi. */
export function routeString(req: VercelRequest, name: string, maxLength: number): string {
  const queryValue = cleanString(req.query?.[name], maxLength);
  if (queryValue) return queryValue;
  return cleanString(req.params?.[name], maxLength);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Vercel body’ni JSON qilib bera olmagan holatlarni ham qamrab oladi. */
export function readJsonBody(req: VercelRequest): Record<string, unknown> | null {
  const body = req.body;
  if (isPlainObject(body)) return body;
  if (typeof body === "string") {
    try {
      const parsed = JSON.parse(body);
      return isPlainObject(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Testning yakunlanish vaqtini tekshiradi.
 *
 * Bo'sh, noto'g'ri yoki o'tmishdagi sana `null` bo'ladi: o'tmishga qo'yilgan
 * muddat testni saqlash bilanoq yopib yuborardi, bu esa admin xatosi
 * bo'lishi ehtimoli ko'proq.
 */
/**
 * Testning avtomatik yakunlanish vaqti.
 *
 * Yil oralig'i ataylab tor: `datetime-local` maydoni 6 xonali yilni ham
 * qabul qiladi ("251515-09-19"), shunday qiymat esa jadvaldagi
 * `ends_at` ni amalda cheksiz kelajakka surib, avtomatik yakunlashni
 * ishlamaydigan qilib qo'yardi.
 *
 * Bo'sh yoki yaroqsiz qiymat `null` bo'ladi — bu "muddatsiz" degani.
 *
 * Oraliq client'dagidan (2000-2100) ataylab kengroq: brauzer mahalliy
 * vaqtni yuboradi, server esa UTC da o'qiydi va chegarada bir kunga
 * siljish bo'ladi. Maqsad aniq yilni emas, aql bovar qilmaydigan
 * qiymatni to'sish.
 */
const ENDS_AT_MIN_YIL = 1990;
const ENDS_AT_MAX_YIL = 2200;

export function cleanEndsAt(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;

  const yil = parsed.getUTCFullYear();
  if (yil < ENDS_AT_MIN_YIL || yil > ENDS_AT_MAX_YIL) return null;

  return parsed.toISOString();
}

/**
 * Test hali boshlanmagan bo'lsa — boshlanish vaqti (ISO), aks holda `null`.
 *
 * Boshlanishgacha o'quvchiga savollar berilmaydi va sessiya ochilmaydi
 * (milliy sertifikat: hamma bir vaqtda boshlaydi). Admin va ustoz bu
 * to'siqdan tashqarida — ular testni oldindan ko'radi.
 */
export function testBoshlanmagan(startsAt: unknown, hozir = Date.now()): string | null {
  const iso = cleanEndsAt(startsAt);
  return iso && new Date(iso).getTime() > hozir ? iso : null;
}

/** "Test 20.10, 09:00 da boshlanadi." — Toshkent vaqti bilan. */
export function boshlanishXabari(iso: string): string {
  const vaqt = new Date(iso).toLocaleString("ru-RU", {
    timeZone: "Asia/Tashkent",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `Test ${vaqt} da boshlanadi.`;
}

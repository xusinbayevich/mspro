import { getSql } from "./db.js";

/**
 * Parol terishga qarshi bosqichma-bosqich blok.
 *
 * `consumeRateLimit` sobit oynali: 15 daqiqada N urinish. Bu botni
 * sekinlashtiradi, lekin to'xtatmaydi — oyna tugashi bilan u yana o'sha
 * tezlikda davom etadi. Shu sababli bu yerda daraja saqlanadi: har 5 ta
 * ketma-ket xatodan keyin blok muddati uzayadi.
 *
 * Blok ikki o'lchovda hisoblanadi:
 *   `user` — bitta login nishonga olinganda (parol taxmin qilinmoqda);
 *   `ip`   — bitta manzildan turli loginlar sinab ko'rilganda.
 * Ikkalasi mustaqil: bitta o'quvchi parolini unutsa, boshqa o'quvchilar
 * o'sha maktab internetidan kira oladi, chunki `ip` chegarasi ancha baland.
 */

export type LockoutScope = "user" | "ip";

/** Shuncha xatodan keyin daraja bir pog'ona ko'tariladi. */
const THRESHOLD = 5;

/**
 * Bitta manzil ortida BUTUN MAKTAB turadi (NAT).
 *
 * Ilgari chegara 30 edi va xatolar 24 soat yig'ilardi. Stress-testda bu
 * tasdiqlandi: 30 ta TURLI o'quvchi parolni bir martadan xato tersa,
 * to'g'ri parolli o'quvchi ham bloklanardi — butun maktab 5 daqiqa,
 * keyin 30 daqiqa, so'ng 5 soatga tizimdan chiqib qolardi.
 *
 * Parol taxmin qilishga qarshi asosiy himoya — `user` bo'yicha blok
 * (5 ta xato). IP bloki faqat ko'p hisobni birdan sinab ko'rishni
 * (password spraying) ushlaydi, shuning uchun chegara maktab hajmiga
 * mos: 200 ta xato, hisob 1 soatda tozalanadi, blok ko'pi bilan 30 daqiqa.
 *
 * Maktab kattaroq bo'lsa `LOGIN_IP_FAIL_THRESHOLD` bilan oshiriladi.
 */
function ipThreshold(): number {
  const n = Number(process.env.LOGIN_IP_FAIL_THRESHOLD);
  return Number.isFinite(n) && n >= 10 ? Math.floor(n) : 200;
}

/** IP bloki muddatlari: umumiy manzil uchun yumshoqroq — 5 → 15 → 30 daqiqa. */
const IP_DURATIONS = [5 * 60, 15 * 60, 30 * 60];

/** IP xatolari shuncha jimlikdan keyin nolga qaytadi (kun bo'yi yig'ilmasin). */
const IP_DECAY_SECONDS = 60 * 60;

/**
 * Daraja bo'yicha blok muddati (soniya): 5 daqiqa → 30 daqiqa → 5 soat.
 * Eng yuqori daraja saqlanib qoladi: undan keyingi har 5 xato yana 5 soat.
 */
const DURATIONS = [5 * 60, 30 * 60, 5 * 60 * 60];

/**
 * Oxirgi xatodan keyin shuncha jimlik o'tsa, daraja nolga qaytadi.
 * Bo'lmasa, bir marta bloklangan o'quvchi bir yil o'tib ham uchinchi
 * darajadan boshlagan bo'lardi.
 */
const DECAY_SECONDS = 24 * 60 * 60;

/**
 * Lokal sinov uchun muddatlarni qisqartirish.
 *
 * `LOCKOUT_FAST_MODE=true` bo'lsa 5 daqiqa → 10 soniya, 30 daqiqa → 20
 * soniya, 5 soat → 30 soniya bo'ladi. Ishlab chiqarishda hech qachon
 * yoqilmaydi: `NODE_ENV=production` da bayroq e'tiborsiz qoldiriladi.
 */
function fastMode(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return process.env.LOCKOUT_FAST_MODE === "true";
}

function durations(scope: LockoutScope): number[] {
  if (fastMode()) return [10, 20, 30];
  return scope === "ip" ? IP_DURATIONS : DURATIONS;
}

function decaySeconds(scope: LockoutScope): number {
  if (fastMode()) return 60;
  return scope === "ip" ? IP_DECAY_SECONDS : DECAY_SECONDS;
}

function thresholdFor(scope: LockoutScope): number {
  return scope === "ip" ? ipThreshold() : THRESHOLD;
}

export type LockoutState = {
  locked: boolean;
  /** 0 — blok yo'q, 1–3 — qaysi pog'onada turibdi. */
  level: number;
  retryAfterSeconds: number;
};

const FREE: LockoutState = { locked: false, level: 0, retryAfterSeconds: 0 };

function normalize(scope: LockoutScope, identifier: string): string {
  return scope === "user" ? identifier.trim().toLowerCase() : identifier.trim();
}

/**
 * Login bloki kaliti: login + manzil. Ilgari faqat login edi — begona odam istalgan hisobni (adminni ham)
 * 5 ta xato bilan bloklab qo'ya olardi. Endi bitta manzildan parol terish baribir to'xtaydi, boshqa
 * manzildagi egasi esa kira oladi. Ko'p hisobni sinash `ip` bloki bilan ushlanadi.
 */
export function loginKaliti(username: string, ip: string): string {
  return `${username.trim().toLowerCase()}|${ip.trim()}`;
}

/** Blok hozir kuchdami? Urinishlar hisobini oshirmaydi. */
export async function checkLockout(
  scope: LockoutScope,
  identifier: string,
): Promise<LockoutState> {
  if (!identifier.trim()) return FREE;

  try {
    const sql = getSql();
    const rows = (await sql`
      SELECT
        level,
        GREATEST(0, EXTRACT(EPOCH FROM (locked_until - NOW()))::int) AS retry_after
      FROM login_lockouts
      WHERE scope = ${scope}
        AND identifier = ${normalize(scope, identifier)}
        AND locked_until IS NOT NULL
        AND locked_until > NOW()
      LIMIT 1
    `) as { level: number; retry_after: number }[];

    if (!rows.length) return FREE;
    return {
      locked: true,
      level: rows[0].level,
      retryAfterSeconds: Math.max(1, rows[0].retry_after),
    };
  } catch (err) {
    // Jadval yo'q yoki baza javob bermadi. Bu yerda yopiq turish xavfli:
    // hamma, jumladan admin ham, tizimdan chiqib qolardi.
    console.warn("checkLockout ishlamadi:", err);
    return FREE;
  }
}

/**
 * Noto'g'ri parolni qayd qiladi va kerak bo'lsa blokni yoqadi.
 *
 * Hisob va daraja bitta `INSERT ... ON CONFLICT` ichida yangilanadi:
 * parallel yuborilgan urinishlar hisobni aylanib o'ta olmaydi.
 */
export async function registerFailure(
  scope: LockoutScope,
  identifier: string,
): Promise<LockoutState> {
  if (!identifier.trim()) return FREE;

  const threshold = thresholdFor(scope);
  const [d1, d2, d3] = durations(scope);
  const decay = decaySeconds(scope);

  try {
    const sql = getSql();
    const rows = (await sql`
      INSERT INTO login_lockouts AS l (scope, identifier, fails, level, last_fail_at)
      VALUES (${scope}, ${normalize(scope, identifier)}, 1, 0, NOW())
      ON CONFLICT (scope, identifier) DO UPDATE SET
        fails = CASE
          WHEN l.last_fail_at < NOW() - make_interval(secs => ${decay}) THEN 1
          WHEN l.fails + 1 >= ${threshold} THEN 0
          ELSE l.fails + 1
        END,
        level = CASE
          WHEN l.last_fail_at < NOW() - make_interval(secs => ${decay}) THEN 0
          WHEN l.fails + 1 >= ${threshold} THEN LEAST(l.level + 1, 3)
          ELSE l.level
        END,
        locked_until = CASE
          WHEN l.last_fail_at >= NOW() - make_interval(secs => ${decay})
               AND l.fails + 1 >= ${threshold}
          THEN NOW() + make_interval(
            secs => (ARRAY[${d1}, ${d2}, ${d3}]::int[])[LEAST(l.level + 1, 3)]
          )
          ELSE l.locked_until
        END,
        last_fail_at = NOW()
      RETURNING
        level,
        GREATEST(0, EXTRACT(EPOCH FROM (locked_until - NOW()))::int) AS retry_after
    `) as { level: number; retry_after: number }[];

    // Kalit "login|manzil" bo'lgani uchun qatorlar ko'payadi: ba'zan (~1%) bir kundan eski, blokda bo'lmaganlari tozalanadi.
    if (Math.random() < 0.01) {
      await sql`DELETE FROM login_lockouts WHERE last_fail_at < NOW() - INTERVAL '1 day' AND (locked_until IS NULL OR locked_until < NOW())`;
    }

    const retryAfter = rows[0]?.retry_after ?? 0;
    if (!retryAfter) return { locked: false, level: rows[0]?.level ?? 0, retryAfterSeconds: 0 };

    return {
      locked: true,
      level: rows[0].level,
      retryAfterSeconds: Math.max(1, retryAfter),
    };
  } catch (err) {
    console.warn("registerFailure ishlamadi:", err);
    return FREE;
  }
}

/** Parol to'g'ri kelganda hisob ham, daraja ham o'chiriladi. */
export async function clearLockout(
  scope: LockoutScope,
  identifier: string,
): Promise<void> {
  if (!identifier.trim()) return;
  try {
    const sql = getSql();
    // Login bo'yicha tozalash (parol tiklash, login almashtirish) shu loginning barcha "login|manzil" bloklarini ham oladi.
    const kalit = normalize(scope, identifier);
    await sql`
      DELETE FROM login_lockouts
      WHERE scope = ${scope} AND (identifier = ${kalit}
        OR (${scope === "user" && !kalit.includes("|")} AND starts_with(identifier, ${kalit + "|"})))
    `;
  } catch {
    // Tozalash muvaffaqiyatsiz bo'lsa ham kirishga to'sqinlik qilmaymiz.
  }
}

/** Blok xabari — o'quvchiga qancha kutishini tushunarli qilib aytadi. */
export function lockoutMessage(state: LockoutState): string {
  const seconds = state.retryAfterSeconds;
  const human =
    seconds >= 3600
      ? `${Math.ceil(seconds / 3600)} soat`
      : seconds >= 60
        ? `${Math.ceil(seconds / 60)} daqiqa`
        : `${seconds} soniya`;

  return (
    `Parol bir necha marta noto'g'ri kiritildi. Kirish ${human}ga ` +
    `vaqtincha to'xtatildi. Parolni eslay olmasangiz, administratorga murojaat qiling.`
  );
}

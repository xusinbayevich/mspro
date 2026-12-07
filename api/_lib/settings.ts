import { getSql } from "./db.js";

/**
 * Admin panelidan boshqariladigan platforma holatlari.
 *
 * Rekonstruksiya rejimi `.env` da emas, bazada turadi: `.env` o'zgarishi
 * container qayta ishga tushishini talab qiladi, ya'ni rejimni yoqish uchun
 * ham, o'chirish uchun ham SSH va ~30 soniya uzilish kerak bo'lardi.
 */

/** Rekonstruksiya rejimida kirishga ruxsat etilgan sinov o'quvchisi. */
export function maintenanceStudentUsername(): string {
  return (process.env.MAINTENANCE_STUDENT_USERNAME || "").trim().toLowerCase();
}

/** To'siq sahifalarida ko'rsatiladigan bog'lanish raqami. */
export function adminContactPhone(): string {
  return (process.env.ADMIN_CONTACT_PHONE || "+998 90 979 07 57").trim();
}

/**
 * Admin Telegram foydalanuvchi nomi.
 *
 * Telefon qo'ng'irog'i har doim ham qulay emas — o'quvchi darsda bo'lishi
 * yoki qo'ng'iroq uchun mablag'i bo'lmasligi mumkin. Boshidagi `@` bo'lsa ham,
 * bo'lmasa ham qabul qilinadi.
 */
export function adminContactTelegram(): string {
  const raw = (process.env.ADMIN_CONTACT_TELEGRAM || "@Ads_Xusinbayevich").trim();
  if (!raw) return "@Ads_Xusinbayevich";
  return raw.startsWith("@") ? raw : `@${raw}`;
}

export type AdminContact = { phone: string; telegram: string };

export function adminContact(): AdminContact {
  return { phone: adminContactPhone(), telegram: adminContactTelegram() };
}

export type MaintenanceState = {
  enabled: boolean;
  message: string;
  since: string | null;
};

const DEFAULT_MESSAGE =
  "Platformada texnik ishlar olib borilmoqda. Tez orada qaytamiz.";

const OFF: MaintenanceState = { enabled: false, message: DEFAULT_MESSAGE, since: null };

export async function getMaintenance(): Promise<MaintenanceState> {
  try {
    const sql = getSql();
    const rows = (await sql`
      SELECT value, updated_at FROM platform_settings WHERE key = 'maintenance' LIMIT 1
    `) as { value: { enabled?: boolean; message?: string }; updated_at: string }[];

    if (!rows.length) return OFF;
    const value = rows[0].value || {};
    return {
      enabled: value.enabled === true,
      message: typeof value.message === "string" && value.message.trim()
        ? value.message.trim()
        : DEFAULT_MESSAGE,
      since: value.enabled === true ? rows[0].updated_at : null,
    };
  } catch (err) {
    // Sozlama o'qilmasa sayt ochiq qoladi: bazadagi nosozlik tufayli
    // butun platformani yopib qo'yish nosozlikning o'zidan qimmatroq.
    console.warn("getMaintenance ishlamadi:", err);
    return OFF;
  }
}

export async function setMaintenance(
  enabled: boolean,
  message: string,
  updatedBy: string,
): Promise<MaintenanceState> {
  const sql = getSql();
  const clean = message.trim().slice(0, 500) || DEFAULT_MESSAGE;

  await sql`
    INSERT INTO platform_settings (key, value, updated_at, updated_by)
    VALUES (
      'maintenance',
      jsonb_build_object('enabled', ${enabled}::boolean, 'message', ${clean}::text),
      NOW(),
      ${updatedBy}
    )
    ON CONFLICT (key) DO UPDATE SET
      value = EXCLUDED.value,
      updated_at = NOW(),
      updated_by = EXCLUDED.updated_by
  `;

  return { enabled, message: clean, since: enabled ? new Date().toISOString() : null };
}

/**
 * Rekonstruksiya rejimida shu foydalanuvchi ishlay oladimi?
 *
 * Admin — har doim. O'quvchilardan faqat `.env` da ko'rsatilgani: sinov
 * aynan o'quvchi ko'zi bilan o'tkaziladi, shuning uchun bitta haqiqiy
 * o'quvchi hisobi ochiq qoldiriladi.
 */
export function allowedDuringMaintenance(
  role: string | undefined,
  username: string | undefined,
): boolean {
  if (role === "teacher") return true;
  /*
   * O'qituvchi texnik ishlar paytida kira olmaydi: uning kabinetidagi
   * ma'lumot o'zgarayotgan jadvallardan (natijalar, biriktirishlar)
   * o'qiladi, ya'ni rekonstruksiya o'rtasida chala rasm ko'rsatardi.
   */
  if (role === "instructor") return false;
  const allowed = maintenanceStudentUsername();
  if (!allowed) return false;
  return (username || "").trim().toLowerCase() === allowed;
}

export type SubscriptionState = {
  /** Obuna amal qiladimi (muddat belgilanmagan bo'lsa ham `false`). */
  active: boolean;
  expiresAt: string | null;
  daysLeft: number;
  /** O'quvchi va admin ekranlariga yuboriladigan tavsif; obuna yo'q bo'lsa `null`. */
  subscription: SubscriptionPayload | null;
};

/**
 * Obunaning ekranlarga yuboriladigan ko'rinishi.
 *
 * O'quvchi paneli ham, admin ro'yxati ham aynan shu ob'ektni oladi — ikkala
 * ekranda bir xil sana va bir xil holat turishi uchun tavsif bitta joyda,
 * bazadagi ustunlardan quriladi.
 */
export type SubscriptionPayload = {
  plan: SubscriptionPlan | null;
  planName: string;
  status: "active" | "expiring" | "expired";
  expiresAt: string;
  daysLeft: number;
};

/** Muddati shu kundan yaqin obuna "tugayapti" deb belgilanadi. */
const EXPIRING_SOON_DAYS = 7;

/**
 * Obunasi bo'lgan hisob turlari.
 *
 * Admin `.env` da turadi va obunasiz ishlaydi, shuning uchun bu ro'yxatda
 * yo'q. Ikkala jadvalda obuna ustunlari bir xil ataladi.
 */
export type AccountKind = "student" | "instructor";

/**
 * Muddat va paketdan obuna tavsifini quradi.
 *
 * Muddat `NULL` bo'lsa `null` qaytadi: bunday hisobga obuna umuman
 * berilmagan, bu muddati tugagan obunadan boshqa holat.
 */
export function describeSubscription(
  expiresAt: string | Date | null,
  plan: string | null,
): SubscriptionPayload | null {
  if (!expiresAt) return null;

  const expiry = new Date(expiresAt);
  if (Number.isNaN(expiry.getTime())) return null;

  const daysLeft = Math.ceil((expiry.getTime() - Date.now()) / 86_400_000);
  const knownPlan = isSubscriptionPlan(plan) ? plan : null;

  return {
    plan: knownPlan,
    // Paket eslab qolinmagan eski yozuvlar uchun umumiy nom.
    planName: knownPlan ? SUBSCRIPTION_PLANS[knownPlan].label : "Obuna",
    status:
      daysLeft <= 0 ? "expired" : daysLeft <= EXPIRING_SOON_DAYS ? "expiring" : "active",
    expiresAt: expiry.toISOString(),
    daysLeft: Math.max(0, daysLeft),
  };
}

/**
 * O'quvchining obuna holati.
 *
 * Muddat belgilanmagan (`NULL`) hisob obunasiz deb qaraladi. Obuna joriy
 * qilinganda mavjud o'quvchilarga migratsiya bir oylik muddat bergani uchun
 * hech kim kutilmaganda chiqib qolmaydi — bu faqat keyin qo'shilganlarga
 * yoki muddati tugaganlarga tegishli.
 */
export async function subscriptionFor(
  username: string,
  kind: AccountKind = "student",
  sql = getSql(),
): Promise<SubscriptionState> {

  /*
   * Jadval nomi so'rov parametri bo'la olmaydi, shuning uchun ikki alohida
   * so'rov. Ustunlar ikkala jadvalda ham bir xil ataladi — qolgan mantiq
   * umumiy.
   */
  const rows = (
    kind === "instructor"
      ? await sql`
          SELECT subscription_expires_at, subscription_plan
          FROM instructors
          WHERE lower(data->>'username') = lower(${username})
          LIMIT 1
        `
      : await sql`
          SELECT subscription_expires_at, subscription_plan
          FROM students
          WHERE lower(data->>'username') = lower(${username})
          LIMIT 1
        `
  ) as { subscription_expires_at: string | null; subscription_plan: string | null }[];

  const subscription = rows.length
    ? describeSubscription(rows[0].subscription_expires_at, rows[0].subscription_plan)
    : null;

  if (!subscription) {
    return { active: false, expiresAt: null, daysLeft: 0, subscription: null };
  }

  return {
    active:
      subscription.status !== "expired" &&
      new Date(subscription.expiresAt).getTime() > Date.now(),
    expiresAt: subscription.expiresAt,
    daysLeft: subscription.daysLeft,
    subscription,
  };
}

/**
 * Obuna paketlari (kunlarda).
 *
 * Bir oy 31 kun hisoblanadi, lekin yillik paket 12×31=372 emas, 365 kun:
 * yil bo'yicha to'lov taqvim yiliga bog'lanadi.
 */
export const SUBSCRIPTION_PLANS = {
  "1m": { days: 31, label: "1 oy" },
  "3m": { days: 93, label: "3 oy" },
  "6m": { days: 186, label: "6 oy" },
  "1y": { days: 365, label: "1 yil" },
} as const;

export type SubscriptionPlan = keyof typeof SUBSCRIPTION_PLANS;

export function isSubscriptionPlan(value: unknown): value is SubscriptionPlan {
  return typeof value === "string" && Object.hasOwn(SUBSCRIPTION_PLANS, value);
}

/**
 * Obunani uzaytiradi va yangi tugash sanasini qaytaradi.
 *
 * Amaldagi obuna tugamagan bo'lsa, kunlar uning ustiga qo'shiladi — to'lovni
 * muddatdan oldin qilgan o'quvchi qolgan kunlaridan ayrilmasin. Muddati o'tib
 * ketgan bo'lsa, hisob bugundan boshlanadi.
 */
export async function extendSubscription(
  username: string,
  plan: SubscriptionPlan,
  kind: AccountKind = "student",
  sql = getSql(),
): Promise<SubscriptionPayload | null> {
  const days = SUBSCRIPTION_PLANS[plan].days;

  const rows = (
    kind === "instructor"
      ? await sql`
          UPDATE instructors
          SET subscription_expires_at =
                GREATEST(COALESCE(subscription_expires_at, NOW()), NOW())
                + make_interval(days => ${days}),
              subscription_plan = ${plan},
              updated_at = NOW()
          WHERE lower(data->>'username') = lower(${username})
          RETURNING subscription_expires_at, subscription_plan
        `
      : await sql`
          UPDATE students
          SET subscription_expires_at =
                GREATEST(COALESCE(subscription_expires_at, NOW()), NOW())
                + make_interval(days => ${days}),
              subscription_plan = ${plan}
          WHERE lower(data->>'username') = lower(${username})
          RETURNING subscription_expires_at, subscription_plan
        `
  ) as { subscription_expires_at: string; subscription_plan: string | null }[];

  if (!rows.length) return null;
  return describeSubscription(rows[0].subscription_expires_at, rows[0].subscription_plan);
}

/**
 * Obunani belgilangan sanaga qo'yadi yoki butunlay olib tashlaydi.
 *
 * Muddat `null` bo'lsa paket ham tozalanadi: obunasi olib tashlangan hisobda
 * "1 oy" yozuvi qolib ketsa, ro'yxatda obunali bo'lib ko'rinardi.
 */
export async function setSubscription(
  username: string,
  expiresAt: string | null,
  kind: AccountKind = "student",
  sql = getSql(),
): Promise<SubscriptionPayload | null> {
  const rows = (
    kind === "instructor"
      ? await sql`
          UPDATE instructors
          SET subscription_expires_at = ${expiresAt}::timestamptz,
              subscription_plan = CASE
                WHEN ${expiresAt}::timestamptz IS NULL THEN NULL
                ELSE subscription_plan
              END,
              updated_at = NOW()
          WHERE lower(data->>'username') = lower(${username})
          RETURNING subscription_expires_at, subscription_plan
        `
      : await sql`
          UPDATE students
          SET subscription_expires_at = ${expiresAt}::timestamptz,
              subscription_plan = CASE
                WHEN ${expiresAt}::timestamptz IS NULL THEN NULL
                ELSE subscription_plan
              END
          WHERE lower(data->>'username') = lower(${username})
          RETURNING subscription_expires_at, subscription_plan
        `
  ) as { subscription_expires_at: string | null; subscription_plan: string | null }[];

  if (!rows.length) return null;
  return describeSubscription(rows[0].subscription_expires_at, rows[0].subscription_plan);
}

/**
 * Landingdagi obuna narxi va "Obuna olish" havolasi.
 *
 * Havola admin panelidan o'zgaradi: obuna boti ochilgach, kodga tegmasdan
 * shaxsiy akkaunt o'rniga bot qo'yiladi.
 */
export type ObunaSozlama = { narx: number; havola: string };

export const OBUNA_ODATIY: ObunaSozlama = { narx: 15000, havola: "https://t.me/Ads_xusinbayevich" };

/** Landingdagi tugmalar uchun xavfsiz havola: http(s) yoki telefon. `javascript:` va boshqalar rad etiladi. */
export function xavfsizHavola(value: unknown): string {
  const v = typeof value === "string" ? value.trim().slice(0, 500) : "";
  if (/^https?:\/\/[^\s]+$/i.test(v)) return v;
  if (/^tel:\+?[\d\s()-]{5,20}$/i.test(v)) return v.replace(/\s/g, "");
  return "";
}

export async function getObuna(): Promise<ObunaSozlama> {
  try {
    const sql = getSql();
    const rows = (await sql`
      SELECT value FROM platform_settings WHERE key = 'obuna' LIMIT 1
    `) as { value: { narx?: unknown; havola?: unknown } }[];
    const v = rows[0]?.value || {};
    const narx = Number(v.narx);
    return {
      narx: Number.isInteger(narx) && narx > 0 ? narx : OBUNA_ODATIY.narx,
      havola: xavfsizHavola(v.havola) || OBUNA_ODATIY.havola,
    };
  } catch (err) {
    console.warn("getObuna ishlamadi:", err);
    return OBUNA_ODATIY;
  }
}

export async function setObuna(s: ObunaSozlama, updatedBy: string): Promise<ObunaSozlama> {
  const sql = getSql();
  await sql`
    INSERT INTO platform_settings (key, value, updated_at, updated_by)
    VALUES ('obuna', jsonb_build_object('narx', ${s.narx}::int, 'havola', ${s.havola}::text), NOW(), ${updatedBy})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW(), updated_by = EXCLUDED.updated_by
  `;
  return s;
}

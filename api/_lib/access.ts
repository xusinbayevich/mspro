import type { VercelRequest } from "./vercel.js";
import { requireStaff } from "./auth.js";
import { getSql, instructorAccountActive } from "./db.js";
import { subscriptionFor } from "./settings.js";
import { milliyTestTayyor } from '../../src/data/milliyFanlar.ts';

/**
 * Testga kirish huquqi — kim qaysi testni ko'radi va yechadi.
 *
 * Qoidaning o'zi bazada (`oquvchi_testni_koradimi`, `db.ts`): test hammaga
 * ochiq ('public') yoki o'quvchi testga biriktirilgan guruh a'zosi, yoki
 * testga alohida biriktirilgan. Bu yerdagi funksiyalar faqat rolga qarab
 * o'sha qoidani chaqiradi.
 *
 * Tekshiruv katalogdagi yashirish bilan cheklanmaydi: testni ochish,
 * boshlash, topshirish va qayta yechish arizasi ham shu yerdan o'tadi —
 * havolani bilgan o'quvchi ham yopiq testga kira olmaydi.
 */

type Foydalanuvchi = { role: string; sid?: string } | null;

/**
 * Bitta testga kirish mumkinmi.
 *
 * - admin (`teacher`) — har doim;
 * - o'quvchi — bazadagi qoida bo'yicha;
 * - ustoz — ochiq test yoki o'ziga biriktirilgan test;
 * - mehmon yoki `sid`siz token — faqat ochiq test.
 *
 * Test topilmasa `false`: chaqiruvchi "topilmadi" deydi, test borligi
 * ham bilinmaydi.
 */
export async function testgaKirishBormi(quizId: string, user: Foydalanuvchi, sql = getSql()): Promise<boolean> {
  if (user?.role === "teacher") return true;
  const [test] = await sql`SELECT data->>'quizType' AS "quizType", data->>'subject' AS subject FROM quizzes WHERE id = ${quizId}` as { quizType?: string; subject?: string }[];
  if (!test || !milliyTestTayyor(test)) return false;

  if (user?.role === "student" && user.sid) {
    const rows = (await sql`
      SELECT oquvchi_testni_koradimi(${quizId}, ${user.sid}) AS ok
    `) as { ok: boolean }[];
    return !!rows[0]?.ok;
  }

  if (user?.role === "instructor" && user.sid) {
    const rows = (await sql`
      SELECT (
        q.audience = 'public'
        OR EXISTS (
          SELECT 1 FROM quiz_instructors qi
          WHERE qi.quiz_id = q.id AND qi.instructor_id = ${user.sid}
        )
      ) AS ok
      FROM quizzes q WHERE q.id = ${quizId}
    `) as { ok: boolean }[];
    return !!rows[0]?.ok;
  }

  const rows = (await sql`
    SELECT audience = 'public' AS ok FROM quizzes WHERE id = ${quizId}
  `) as { ok: boolean }[];
  return !!rows[0]?.ok;
}

/** Yopiq test o'quvchiga nega ko'rinadi — kartadagi belgi uchun. */
export type KirishSababi = {
  /** 'guruh' — o'quvchining guruhiga berilgan; 'shaxsiy' — faqat unga alohida. */
  turi: "guruh" | "shaxsiy";
  /** O'quvchi a'zo bo'lgan va testga berilgan guruhlar nomi. */
  guruhlar: string[];
};

/**
 * Katalog uchun: foydalanuvchi ko'ra oladigan YOPIQ ('selected') testlar va
 * ular nega ko'rinishi.
 *
 * Ochiq testlar bu xaritaga kirmaydi — ular hammaga ko'rinadi. Katalog
 * `audience = 'selected'` testni faqat shu xaritada bo'lsa qoldiradi.
 * Admin uchun `null` — cheklov yo'q.
 */
export async function korinadiganYopiqTestlar(
  user: Foydalanuvchi,
): Promise<Map<string, KirishSababi | null> | null> {
  if (user?.role === "teacher") return null;
  const sql = getSql();

  if (user?.role === "student" && user.sid) {
    const rows = (await sql`
      SELECT
        q.id,
        COALESCE((
          SELECT array_agg(g.name ORDER BY g.name)
          FROM quiz_groups qg
          JOIN group_members gm ON gm.group_id = qg.group_id AND gm.student_id = ${user.sid}
          JOIN groups g ON g.id = qg.group_id AND g.archived_at IS NULL
          WHERE qg.quiz_id = q.id
        ), '{}') AS guruhlar
      FROM quizzes q
      WHERE q.audience = 'selected' AND oquvchi_testni_koradimi(q.id, ${user.sid})
    `) as { id: string; guruhlar: string[] }[];
    return new Map(
      rows.map((r) => [
        r.id,
        r.guruhlar?.length
          ? { turi: "guruh" as const, guruhlar: r.guruhlar }
          : { turi: "shaxsiy" as const, guruhlar: [] },
      ]),
    );
  }

  if (user?.role === "instructor" && user.sid) {
    const rows = (await sql`
      SELECT q.id FROM quizzes q
      JOIN quiz_instructors qi ON qi.quiz_id = q.id AND qi.instructor_id = ${user.sid}
      WHERE q.audience = 'selected'
    `) as { id: string }[];
    return new Map(rows.map((r) => [r.id, null]));
  }

  return new Map();
}

/**
 * Admin yoki FAOL o'qituvchi.
 *
 * `requireStaff` kirish sessiyasini tekshiradi; hisob holati ham yangidan tekshiriladi.
 * Admin ustozni to'xtatgach (status `inactive`) eski token bilan o'quvchilar
 * natijalari, testlar va tavsiyalar ochilib qolardi — `auth/session` uni
 * chiqarib yuborsa ham, API'ga to'g'ridan-to'g'ri so'rov o'tardi (Broken
 * Access Control). Shuning uchun ustoz hisobi har so'rovda bazadan tekshiriladi.
 */
export async function faolXodim(req: VercelRequest) {
  const staff = (await requireStaff(req));
  if (!staff) return null;
  if (staff.role === "instructor" && !(await instructorAccountActive(staff.u, staff))) return null;
  // Obunasi tugagan ustoz faqat o‘qiydi; barcha yozish yo‘llari shu to‘siqdan o‘tadi.
  if (staff.role === "instructor" && !["GET", "HEAD", "OPTIONS"].includes(req.method || "")) {
    const sub = await subscriptionFor(staff.u, "instructor");
    if (!sub.active) throw Object.assign(new Error('Obunangiz tugagan. Hozir faqat ma’lumotlarni ko‘rishingiz mumkin.'), { code: 'OBUNA_TUGAGAN', expiresAt: sub.expiresAt });
  }
  return staff;
}

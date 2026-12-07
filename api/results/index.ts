import { javobXatosi, javoblarniTozala } from '../_lib/javoblar.js';
import { muddatOtganmi } from '../_lib/muddat.js';
import type { VercelRequest, VercelResponse } from "../_lib/vercel.js";
import { randomUUID } from "node:crypto";
import { clientIp, requireStudent, requireTeacher, requireUser } from "../_lib/auth.js";
import { consumeRateLimit, ensureSchema, getSql, studentAccountActive } from "../_lib/db.js";
import { testgaKirishBormi } from "../_lib/access.js";
import { urinishSiyosati, BIR_URINISH_XABARI } from "../_lib/attempts.js";
import { testYechishMumkin } from '../../src/utils/bepulTest.ts';
import { natijaTartibiniOl } from '../_lib/bepulTartib.js';
import { adminContact, subscriptionFor } from "../_lib/settings.js";
import { QOLDA_MODEL, gradeQuiz, resultForStudent, type ServerQuiz } from "../_lib/grade.js";
import { raschBaholash, type RaschParametrlar } from "../_lib/rasch.js";
import { raschBaholariniAjrat } from '../_lib/yozmaMezon.js';
import { yozmaniYakunla } from '../_lib/yozmaIsh.js';
import {raschNatijalarniTekshir} from '../_lib/raschNatijalar.js';
import {
  boshlanishXabari,
  cleanString,
  json,
  methodNotAllowed,
  readJsonBody,
  serverError,
  testBoshlanmagan,
  tooManyRequests,
} from "../_lib/http.js";

/**
 * Topshirish chegarasi O'QUVCHI bo'yicha, IP bo'yicha emas.
 *
 * Ilgari bitta IP uchun daqiqasiga 200 ta edi. Stress-testda bitta maktab
 * WiFi'si (NAT) ortidan 300 o'quvchi test oxirida birdan topshirganda
 * 100 tasi 429 oldi — "Natija saqlanmadi". Bundan tashqari, hamma
 * topshirish `rate_limits` dagi bitta qatorni yangilab, bir-birini kutardi.
 *
 * Endi har o'quvchiga daqiqasiga 20 ta (tarmoq uzilib qayta yuborishlar
 * ham sig'adi). IP chegarasi faqat toshqinga qarshi va maktab hajmidan
 * ancha baland; `SUBMIT_IP_LIMIT` bilan sozlanadi.
 */
const SUBMIT_USER_LIMIT = 20;
const SUBMIT_IP_LIMIT = (() => {
  const n = Number(process.env.SUBMIT_IP_LIMIT);
  return Number.isFinite(n) && n >= 200 ? Math.floor(n) : 3000;
})();
const SUBMIT_WINDOW_SECONDS = 60;
const MAX_TIME_SECONDS = 24 * 60 * 60;
/** Heartbeat'lar orasidagi eng katta hisoblanadigan bo‘shliq (api/sessions bilan bir xil). */
const ACTIVE_GAP_SECONDS = 90;

/*
 * Testning video yechimi natijaga saqlanmaydi — har o'qishda testdan olinadi:
 * admin havolani keyinroq qo'shsa ham eski natijalarda ko'rinadi.
 *
 * O'quvchiga faqat javoblar ochilganda (test yopilgach) beriladi: video
 * to'g'ri javoblarni aytib beradi, shuning uchun qoidasi ham ular bilan bir.
 */
function videoBilan(
  result: Record<string, unknown>,
  videoUrl: string | null | undefined,
): Record<string, unknown> {
  const havola = typeof videoUrl === "string" ? videoUrl.trim() : "";
  return havola ? { ...result, videoSolutionUrl: havola } : result;
}

/**
 * AI tahlil va ustoz izohini testning hozirgi savollaridan qo'shish.
 *
 * Natija topshirilgan paytdagi holatida saqlanadi. AI tahlil yoki izoh testga
 * keyinroq yozilsa (yoki yangilansa), eski natijalarda bo'sh qolardi. Bo'sh
 * joylar ko'rsatish paytida to'ldiriladi — natija yozuvining o'ziga tegilmaydi.
 * O'quvchiga faqat javoblar ochilganda beriladi (`videoBilan` bilan bir qoida).
 */
type SavolIzohi = { ai?: string | null; izoh?: string | null; qolda?: boolean | null };

function izohlarBilan(
  result: Record<string, unknown>,
  izohlar: Record<string, SavolIzohi> | null | undefined,
): Record<string, unknown> {
  if (!izohlar || !Array.isArray(result.evaluations)) return result;
  const bosh = (v: unknown) => !String(v ?? "").trim();
  return {
    ...result,
    evaluations: (result.evaluations as unknown[]).map((e) => {
      if (!e || typeof e !== "object") return e;
      const ev = e as Record<string, unknown>;
      const q = izohlar[String(ev.questionId ?? "")];
      if (!q) return ev;
      const yangi = { ...ev };
      if (q.ai && bosh(ev.aiExplanation)) yangi.aiExplanation = q.ai;
      // Yechim muallifi testdagi joriy yechimdan olinadi (keyin qo'lda yozilgan bo'lishi mumkin).
      if (q.ai && yangi.aiExplanation === q.ai) yangi.yechimQolda = q.qolda ? true : undefined;
      if (q.izoh && bosh(ev.explanation)) yangi.explanation = q.izoh;
      return yangi;
    }),
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    await ensureSchema();
    const sql = getSql();

    if (req.method === "GET") {
      const user = (await requireUser(req));

      // O‘quvchi o‘zi qaysi testlarni yechganini va urinishlar sonini so‘raydi.
      if (String(req.query.mine || "") === "1") {
        if (!user) return json(res, 401, { error: "Avval tizimga kiring" });
        const rows = (await sql`
          SELECT quiz_id, count(*)::int as count
          FROM results
          WHERE lower(student_username) = lower(${user.u})
          GROUP BY quiz_id
        `) as { quiz_id: string; count: number }[];

        const attemptsMap: Record<string, number> = {};
        for (const r of rows) {
          attemptsMap[r.quiz_id] = r.count;
        }

        return json(res, 200, {
          quizIds: rows.map((r) => r.quiz_id),
          attemptsMap,
        });
      }

      // Admin: har test bo'yicha barcha o'quvchilarning jami urinishlari (katalogdagi hisoblagich).
      if (String(req.query.jami || "") === "1") {
        if (!(await requireTeacher(req))) return json(res, 401, { error: "Faqat admin uchun" });
        const rows = (await sql`
          SELECT quiz_id, count(*)::int AS count
          FROM results
          GROUP BY quiz_id
        `) as { quiz_id: string; count: number }[];
        const attemptsMap: Record<string, number> = {};
        for (const r of rows) attemptsMap[r.quiz_id] = r.count;
        return json(res, 200, { attemptsMap });
      }

      const teacher = (await requireTeacher(req));
      const quizId = cleanString(req.query.quizId, 120);
      if (!teacher && !user) return json(res, 401, { error: 'Tizimga kiring' });
      const pageSize = Math.max(1, Math.min(1000, Math.floor(Number(req.query.limit) || 500)));
      let cursorTime = '1970-01-01T00:00:00Z', cursorId = '';
      const rawCursor = cleanString(req.query.cursor, 2000);
      if (rawCursor) {
        try {
          const c = JSON.parse(Buffer.from(rawCursor, 'base64url').toString('utf8'));
          if (typeof c.t !== 'string' || !Number.isFinite(Date.parse(c.t)) || typeof c.id !== 'string' || !c.id || c.id.length > 200) throw new Error();
          cursorTime = c.t; cursorId = c.id;
        } catch { return json(res, 400, { error: 'Sahifa ko‘rsatkichi noto‘g‘ri.' }); }
      }
      const [count] = await sql`SELECT count(*)::int AS total FROM results r
        WHERE (${!!teacher} OR lower(r.student_username) = lower(${user?.u || ''}))
          AND (${!quizId} OR r.quiz_id = ${quizId})` as { total: number }[];
      const pagination = (rows: { cursor_time?: string; cursor_id?: string }[]) => {
        const hasMore = !quizId && rows.length > pageSize;
        const last = rows[Math.min(pageSize, rows.length) - 1];
        return { total: Number(count.total), hasMore, nextCursor: hasMore && last ? Buffer.from(JSON.stringify({ t: last.cursor_time, id: last.cursor_id })).toString('base64url') : null };
      };


      if (!teacher) {
        if (!user) return json(res, 401, { error: "Tizimga kiring" });
        /*
         * Ro‘yxatga savol-javob tafsilotlari kirmaydi.
         *
         * `evaluations` ichida har savolning matni, variantlari va rasmlari
         * takrorlanadi — bitta urinish ~1 MB, o‘ntasi esa sahifani
         * o‘nlab soniyaga to‘xtatadi. Tafsilotlar natija ochilganda
         * `?quizId=` bilan alohida olinadi.
         */
        const rows = quizId
          ? ((await sql`
              SELECT r.data, q.status as quiz_status, q.data->>'videoSolutionUrl' AS video_url,
                     milliy_kutilmoqda(r.quiz_id) AS kutilmoqda,
                     (SELECT jsonb_object_agg(e->>'id', jsonb_build_object('ai', e->>'aiExplanation', 'izoh', e->>'explanation', 'qolda', (e->'aiMeta'->>'model') = ${QOLDA_MODEL}))
                      FROM jsonb_array_elements(COALESCE(q.data->'questions', '[]'::jsonb)) e
                      WHERE length(btrim(COALESCE(e->>'aiExplanation', ''))) > 0
                         OR length(btrim(COALESCE(e->>'explanation', ''))) > 0) AS izohlar
              FROM results r
              LEFT JOIN quizzes q ON q.id = r.quiz_id
              WHERE r.quiz_id = ${quizId} AND lower(r.student_username) = lower(${user.u})
              ORDER BY r.created_at DESC
            `) as { cursor_time?: string; cursor_id?: string; data: Record<string, unknown>; quiz_status?: string; kutilmoqda?: boolean; video_url?: string | null; izohlar?: Record<string, SavolIzohi> | null }[])
          : ((await sql`
              SELECT r.created_at::text AS cursor_time, r.id AS cursor_id, (r.data - 'evaluations') AS data, q.status as quiz_status, milliy_kutilmoqda(r.quiz_id) AS kutilmoqda
              FROM results r
              LEFT JOIN quizzes q ON q.id = r.quiz_id
              WHERE lower(r.student_username) = lower(${user.u})
                AND (${!rawCursor} OR (r.created_at, r.id) < (${cursorTime}::timestamptz, ${cursorId}))
              ORDER BY r.created_at DESC, r.id DESC LIMIT ${pageSize + 1}
            `) as { cursor_time?: string; cursor_id?: string; data: Record<string, unknown>; quiz_status?: string; kutilmoqda?: boolean; video_url?: string | null; izohlar?: Record<string, SavolIzohi> | null }[]);

        const tuzatilgan=await raschNatijalarniTekshir(sql,rows.map(r=>r.data));
        rows.forEach((r,i)=>{r.data=tuzatilgan[i];});
        const mashqRuxsat = user.role !== 'student' || (await subscriptionFor(user.u, 'student', sql)).active;
        const tartiblar = new Map<string, Awaited<ReturnType<typeof natijaTartibiniOl>>>();
        for (const id of new Set(rows.map(r => String(r.data.quizId || quizId || '')))) tartiblar.set(id, await natijaTartibiniOl(id, user.u, sql));
        const studentResults = (quizId ? rows : rows.slice(0, pageSize)).map((r) => {
          const natija = resultForStudent(r.data, r.quiz_status, r.kutilmoqda === true, mashqRuxsat, tartiblar.get(String(r.data.quizId || quizId || '')));
          return natija.answersReleased === true ? izohlarBilan(videoBilan(natija, r.video_url), r.izohlar) : natija;
        });
        return json(res, 200, { results: studentResults, ...pagination(rows) });
      }

      const rows = quizId
        ? ((await sql`
            SELECT r.data, q.status as quiz_status, q.data->>'videoSolutionUrl' AS video_url,
                     (SELECT jsonb_object_agg(e->>'id', jsonb_build_object('ai', e->>'aiExplanation', 'izoh', e->>'explanation', 'qolda', (e->'aiMeta'->>'model') = ${QOLDA_MODEL}))
                      FROM jsonb_array_elements(COALESCE(q.data->'questions', '[]'::jsonb)) e
                      WHERE length(btrim(COALESCE(e->>'aiExplanation', ''))) > 0
                         OR length(btrim(COALESCE(e->>'explanation', ''))) > 0) AS izohlar
            FROM results r
            LEFT JOIN quizzes q ON q.id = r.quiz_id
            WHERE r.quiz_id = ${quizId}
            ORDER BY r.created_at DESC
          `) as { cursor_time?: string; cursor_id?: string; data: Record<string, unknown>; quiz_status?: string; video_url?: string | null; izohlar?: Record<string, SavolIzohi> | null }[])
        : ((await sql`
            SELECT r.created_at::text AS cursor_time, r.id AS cursor_id, (r.data - 'evaluations') AS data, q.status as quiz_status
            FROM results r
            LEFT JOIN quizzes q ON q.id = r.quiz_id
            WHERE (${!rawCursor} OR (r.created_at, r.id) < (${cursorTime}::timestamptz, ${cursorId}))
            ORDER BY r.created_at DESC, r.id DESC LIMIT ${pageSize + 1}
          `) as { cursor_time?: string; cursor_id?: string; data: Record<string, unknown>; quiz_status?: string; video_url?: string | null; izohlar?: Record<string, SavolIzohi> | null }[]);

      const tuzatilgan=await raschNatijalarniTekshir(sql,rows.map(r=>r.data));
      rows.forEach((r,i)=>{r.data=tuzatilgan[i];});
      const teacherResults = (quizId ? rows : rows.slice(0, pageSize)).map((r) =>
        izohlarBilan(videoBilan({ ...r.data, quizStatus: r.quiz_status || "published" }, r.video_url), r.izohlar),
      );
      return json(res, 200, { results: teacherResults, ...pagination(rows) });
    }

    if (req.method === "POST") {
      /*
       * Natijani faqat o'quvchi topshiradi.
       *
       * Admin yoki o'qituvchi nomidan kelgan natija o'quvchilar
       * statistikasini buzardi: topshirganlar soni va o'rtacha ball
       * haqiqiy sinfni aks ettirmay qolardi.
       */
      const user = (await requireStudent(req));
      if (!user) {
        return json(res, 403, {
          error: "Testni faqat o'quvchi yecha oladi.",
        });
      }
      if (user.role === "student" && !(await studentAccountActive(user.u, user))) {
        return json(res, 403, {
          error: "Hisobingiz faol emas. Administratorga murojaat qiling.",
        });
      }

      const limit = await consumeRateLimit(
        `submit:u:${user.u.toLowerCase()}`,
        SUBMIT_USER_LIMIT,
        SUBMIT_WINDOW_SECONDS,
      );
      const verdict = limit.allowed
        ? await consumeRateLimit(`submit:${clientIp(req)}`, SUBMIT_IP_LIMIT, SUBMIT_WINDOW_SECONDS)
        : limit;
      if (!verdict.allowed) {
        return tooManyRequests(
          res,
          verdict.retryAfterSeconds,
          "Juda ko‘p so‘rov. Bir daqiqadan so‘ng urinib ko‘ring.",
        );
      }

      const body = readJsonBody(req);
      const quizId = cleanString(body?.quizId, 120);
      if (!quizId) return json(res, 400, { error: "quizId kerak" });

      const timeSpentSeconds = Math.max(
        0,
        Math.min(MAX_TIME_SECONDS, Math.floor(Number(body?.timeSpentSeconds) || 0)),
      );
      const answerError = javobXatosi(body?.answers);
      if (answerError) return json(res, 400, { error: answerError });
      const answers = javoblarniTozala(body?.answers);
      const rawIdempotencyKey = req.headers["idempotency-key"];
      const idempotencyKey = cleanString(
        Array.isArray(rawIdempotencyKey) ? rawIdempotencyKey[0] : rawIdempotencyKey,
        120,
      );
      if (idempotencyKey && !/^[A-Za-z0-9._:-]{8,120}$/.test(idempotencyKey)) {
        return json(res, 400, { error: "Idempotency-Key formati noto'g'ri" });
      }

      const resultId = `res_${randomUUID()}`;
      const submissionKey = idempotencyKey || resultId;
      type Outcome =
        | { kind: "error"; status: number; body: unknown }
        | { kind: "existing" | "inserted"; data: Record<string, unknown>; attemptNumber: number; quizStatus: string; kutilmoqda: boolean };

      const outcome = await sql.begin<Outcome>(async (tx) => {
        // Close FOR UPDATE bilan shu satrni oladi. Barcha oqimlarda tartib: quiz -> student.
        const quizzes = (await tx`
          SELECT data, status, archived_at, ends_at FROM quizzes WHERE id = ${quizId} FOR SHARE
        `) as { data: ServerQuiz; status: string; archived_at: string | null; ends_at: string | null }[];
        if (!quizzes.length) return { kind: "error", status: 404, body: { error: "Test topilmadi" } };
        const quiz = quizzes[0];
        /*
         * Milliy sertifikat imtihoni: e'lon bo'lmasa natija kutiladi; e'londan keyin
         * (test qayta ochilib) yechgan o'quvchi qotirilgan o'lchov bilan
         * darhol baholanadi — e'lon qilingan baholar o'zgarmaydi. Mashq rejimida
         * natija darhol ko'rinadi; e'lon bo'lsa, unga ham Rasch bali qo'shiladi.
         */
        const milliy = quiz.data.quizType === "milliy_sertifikat";
        const elon = milliy
          ? ((await tx`SELECT data FROM rasch_elonlari WHERE quiz_id = ${quizId}`) as { data: RaschParametrlar }[])[0]
          : undefined;
        const kutilmoqda = milliy && quiz.data.milliyRejim === "imtihon" && !elon;
        await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`${quizId}:${user.u.toLowerCase()}`}, 0))`;

        const existing = (await tx`
          SELECT data, attempt_number FROM results WHERE quiz_id = ${quizId}
            AND lower(student_username) = lower(${user.u}) AND idempotency_key = ${submissionKey}
          LIMIT 1
        `) as { data: Record<string, unknown>; attempt_number: number }[];
        // Muvaffaqiyatli retry sessiya o'chirilgach yoki test yopilgach ham ishlaydi.
        if (existing[0]) return {
          kind: "existing", data: existing[0].data,
          attemptNumber: existing[0].attempt_number, quizStatus: quiz.status, kutilmoqda,
        };
        // Obunasi yo'q yoki muddati o'tgan o'quvchi natijani topshira olmaydi
        if (user.role !== "teacher") {
          const sub = await subscriptionFor(user.u, "student", tx);
          const [sanog] = await tx`SELECT count(*)::int AS soni FROM results WHERE quiz_id = ${quizId} AND lower(student_username) = lower(${user.u})`;
          if (!testYechishMumkin(quiz.data, Number(sanog?.soni || 0), sub.active)) {
            return {
              kind: "error",
              status: 402,
              body: {
                error: sub.expiresAt
                  ? "Obunangiz tugagan. Natijani saqlash uchun administratorga murojaat qiling."
                  : "Natijani saqlash uchun obuna kerak. Administratorga murojaat qiling.",
                subscriptionExpired: true,
                expiresAt: sub.expiresAt,
                contact: adminContact(),
              },
            };
          }
        }


        if (quiz.archived_at) return { kind: "error", status: 403, body: { error: "Bu test arxivga olingan." } };
        if (quiz.status === "draft") return { kind: "error", status: 403, body: { error: "Bu test chop etilmagan." } };
        if (quiz.status === "closed") return { kind: "error", status: 403, body: { error: "Bu test admin tomonidan yakunlangan. Yangi urinishlar qabul qilinmaydi." } };
        if (!(await testgaKirishBormi(quizId, user, tx))) return { kind: "error", status: 404, body: { error: "Test topilmadi" } };
        // Boshlanmagan testga natija qabul qilinmaydi (savollar ham hali berilmagan).
        const boshlanadi = testBoshlanmagan(quiz.data.startsAt);
        if (boshlanadi) return { kind: "error", status: 403, body: { error: boshlanishXabari(boshlanadi), boshlanmagan: true } };

        const stats = (await tx`
          SELECT count(*)::int AS count,
            GREATEST(count(*), COALESCE(MAX(attempt_number), 0))::int + 1 AS next_attempt
          FROM results WHERE quiz_id = ${quizId} AND lower(student_username) = lower(${user.u})
        `) as { count: number; next_attempt: number }[];
        const attemptsCount = stats[0]?.count ?? 0;
        const nextAttempt = stats[0]?.next_attempt ?? 1;
        const siyosat = urinishSiyosati(quiz.data);
        if (siyosat.birMartalik && attemptsCount >= 1) return { kind: 'error', status: 403, body: { error: BIR_URINISH_XABARI, singleAttempt: true } };
        let approvedRequestId: string | null = null;
        if (attemptsCount >= siyosat.limit) {
          const approved = (await tx`
            SELECT id FROM test_retake_requests WHERE quiz_id = ${quizId}
              AND lower(student_username) = lower(${user.u}) AND status = 'approved'
            ORDER BY reviewed_at DESC NULLS LAST, requested_at DESC LIMIT 1 FOR UPDATE
          `) as { id: string }[];
          if (!approved.length) {
            const pending = (await tx`
              SELECT 1 FROM test_retake_requests WHERE quiz_id = ${quizId}
                AND lower(student_username) = lower(${user.u}) AND status = 'pending' LIMIT 1
            `) as unknown[];
            return { kind: "error", status: 403, body: {
              error: pending.length ? "So‘rovingiz adminga yuborilgan — javobni kuting."
                : `Urinishlar tugadi (${attemptsCount}/${siyosat.limit}). Qayta yechish uchun ruxsat so‘rang.`,
              attemptsCount, maxFreeAttempts: siyosat.limit,
              requiresRequest: !pending.length, hasPendingRequest: !!pending.length,
            } };
          }
          approvedRequestId = approved[0].id;
        }

        const sessions = (await tx`
          SELECT answers, time_spent_seconds + LEAST(${ACTIVE_GAP_SECONDS}::int,
            GREATEST(0, EXTRACT(EPOCH FROM (NOW() - last_heartbeat_at))::int)) AS elapsed
          FROM quiz_sessions WHERE quiz_id = ${quizId} AND student_username = lower(${user.u})
          FOR UPDATE
        `) as { elapsed: number; answers: unknown }[];
        if (!sessions.length) return { kind: "error", status: 403, body: {
          error: "Sessiya topilmadi — avval testni boshlang.", requiresSession: true,
        } };
        // Obuna boshlanishda tekshirilgan; test o'rtasida tugasa yakunlashga to'sqinlik qilmaydi.
        const elapsed = Math.max(0, sessions[0].elapsed);
        const duration = Math.max(0, Number(quiz.data.durationMinutes) || 0);
        const deadlinePassed = muddatOtganmi(elapsed, duration, quiz.ends_at);
        const gradedAnswers = deadlinePassed ? javoblarniTozala(sessions[0].answers) : answers;
        const result = {
          ...gradeQuiz({ quiz: { ...quiz.data, id: quizId }, answers: gradedAnswers,
            studentName: user.name || user.u, studentUsername: user.u, studentGroup: user.grp,
            timeSpentSeconds: Math.min(MAX_TIME_SECONDS, elapsed), resultId }),
          overtime: deadlinePassed,
          studentId: user.sid,
          clientTimeSpentSeconds: timeSpentSeconds,
        };
        const baholangan = elon ? { ...result, rasch: raschBaholash(raschBaholariniAjrat(result.evaluations, quiz.data), elon.data) } : result;
        const inserted = (await tx`
          INSERT INTO results (id, quiz_id, student_username, attempt_number, idempotency_key, data)
          VALUES (${resultId}, ${quizId}, lower(${user.u}), ${nextAttempt}, ${submissionKey},
            ${baholangan as never}::jsonb || jsonb_build_object('attemptNumber', ${nextAttempt}::int))
          RETURNING data, attempt_number
        `) as { data: Record<string, unknown>; attempt_number: number }[];
        const yozma = await yozmaniYakunla(tx, { ...quiz.data, id: quizId }, resultId, user.u, nextAttempt);
        if (yozma) inserted[0].data.yozma = yozma;
        if (approvedRequestId) await tx`
          UPDATE test_retake_requests SET status = 'used', reviewed_at = COALESCE(reviewed_at, NOW())
          WHERE id = ${approvedRequestId}
        `;
        await tx`DELETE FROM quiz_sessions WHERE quiz_id = ${quizId} AND student_username = lower(${user.u})`;
        return { kind: "inserted", data: inserted[0].data, attemptNumber: inserted[0].attempt_number, quizStatus: quiz.status, kutilmoqda };
      });

      if (outcome.kind === "error") return json(res, outcome.status, outcome.body);
      const [tuzatilgan]=await raschNatijalarniTekshir(sql,[outcome.data]);
      return json(res, 200, {
        result: resultForStudent(tuzatilgan, outcome.quizStatus, outcome.kutilmoqda, (await subscriptionFor(user.u, 'student', sql)).active, await natijaTartibiniOl(quizId, user.u, sql)),
        attemptNumber: outcome.attemptNumber, alreadySubmitted: outcome.kind === "existing",
      });
    }

    if (req.method === "DELETE") {
      // O‘qituvchi zarur bo‘lsa noto‘g‘ri yoki texnik urinishni o‘chirishi mumkin.
      const teacher = (await requireTeacher(req));
      if (!teacher) return json(res, 401, { error: "Admin token kerak" });
      const id = cleanString(req.query.id, 200);
      if (!id) return json(res, 400, { error: "Natija id si kerak" });
      await sql`DELETE FROM results WHERE id = ${id}`;
      return json(res, 200, { ok: true });
    }

    return methodNotAllowed(res, ["GET", "POST", "DELETE"]);
  } catch (err) {
    return serverError(res, err, "results/index");
  }
}

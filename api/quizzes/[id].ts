import type { VercelRequest, VercelResponse } from "../_lib/vercel.js";
import { yozmaBelgila, type YozmaTest } from '../_lib/yozmaMezon.js';
import { requireAnyRole, requireTeacher, requireUser } from "../_lib/auth.js";
import { closeQuiz } from "../_lib/autoClose.js";
import { ensureSchema, getSql } from "../_lib/db.js";
import { faolXodim, testgaKirishBormi } from "../_lib/access.js";
import { quizOutline, stripQuizAnswers } from "../_lib/grade.js";
import { validateQuiz } from "../_lib/quizValidation.js";
import { quizniSaqlash, sanasizImtihonTahriri } from '../_lib/quizSaqlash.js';
import { milliyChopXatosi, milliyTestTayyor } from '../../src/data/milliyFanlar.ts';
import { adminContact, subscriptionFor } from "../_lib/settings.js";

import {
  boshlanishXabari,
  cleanEndsAt,
  testBoshlanmagan,
  MAX_QUIZ_BYTES,
  byteSize,
  json,
  methodNotAllowed,
  publicJson,
  readJsonBody,
  routeString,
  serverError,
} from "../_lib/http.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    await ensureSchema();
    const sql = getSql();
    // Vercel dinamik route parametrini `req.query.id` orqali beradi, Express esa
    // `/api/quizzes/:id` qiymatini `req.params.id` ichiga joylaydi. Production
    // serverda faqat query tekshirilsa DELETE/PATCH 400 bilan tugab, test bazada
    // qolib ketadi.
    const id = routeString(req, "id", 120);
    if (!id) return json(res, 400, { error: "id kerak" });

    if (req.method === "GET") {
      // Test ma'lumoti faqat tizimga kirganlarga.
      if (!(await requireAnyRole(req))) return json(res, 401, { error: "Avval tizimga kiring." });
      const rows = await sql`
        SELECT data, status, archived_at, audience FROM quizzes WHERE id = ${id} LIMIT 1
      `;
      if (!rows.length) return json(res, 404, { error: "Topilmadi" });
      const teacher = (await requireTeacher(req));
      const quiz = {
        ...(rows[0].data as object),
        status: rows[0].status,
        archivedAt: rows[0].archived_at ?? null,
        audience: rows[0].audience || "public",
      } as Record<string, unknown>;

      if (teacher) {
        return json(res, 200, { quiz });
      }
      if(!milliyTestTayyor(quiz))return json(res,404,{error:'Topilmadi'});

      const staff = await faolXodim(req);
      if (staff?.role === "instructor") {
        const instructorId = staff.sid;
        if (!instructorId) return json(res, 404, { error: "Topilmadi" });
        const assigned = (await sql`
          SELECT 1 FROM quiz_instructors
          WHERE quiz_id = ${id} AND instructor_id = ${instructorId}
          LIMIT 1
        `) as unknown[];
        if (!assigned.length) {
          return json(res, 404, { error: "Topilmadi" });
        }
        return publicJson(res, 200, { quiz: quizOutline(quiz) });
      }

      /*
       * Arxivlangan test o'quvchi uchun mavjud emas — xuddi qoralama
       * kabi. "Arxivda" deyish o'rniga 404: testning borligi ham
       * ochilmaydi.
       */
      if (rows[0].archived_at) return json(res, 404, { error: "Topilmadi" });
      if (quiz.status === "draft") return json(res, 404, { error: "Topilmadi" });
      const user = (await requireUser(req));
      /*
       * Yopiq test faqat unga biriktirilgan o'quvchiga ochiladi. Boshqasiga
       * 404 — "ruxsat yo'q" emas: test borligi ham bilinmasin.
       */
      if (!(await testgaKirishBormi(id, user))) {
        return json(res, 404, { error: "Topilmadi" });
      }
      const tugagan = quiz.status === 'closed' || (typeof quiz.endsAt === 'string' && Date.parse(quiz.endsAt) <= Date.now());
      if (user?.role === 'student' && tugagan) {
        const obuna = await subscriptionFor(user.u, 'student', sql);
        if (!obuna.active) return json(res, 404, { error: 'Topilmadi' });
        const qatnashgan = await sql`SELECT 1 FROM results WHERE quiz_id = ${id} AND lower(student_username) = lower(${user.u}) LIMIT 1`;
        if (!qatnashgan.length) return json(res, 404, { error: 'Topilmadi' });
      }

      /*
       * Boshlanish vaqti kelmagan — savollar berilmaydi. Javob umumiy keshga
       * tushmasin (`json`): aks holda boshlanganidan keyin ham shu rad javobi qolardi.
       */
      const boshlanadi = testBoshlanmagan(quiz.startsAt);
      if (boshlanadi) {
        return json(res, 403, { error: boshlanishXabari(boshlanadi), startsAt: boshlanadi, boshlanmagan: true });
      }

      /*
       * Obunasi yo'q yoki muddati tugagan o'quvchiga test savollari berilmaydi.
       * Yangi testni boshlash ham, to'xtatilgan testni davom ettirish ham obunasiz yopiq.
       */
      if (user?.role === "student") {
        const sub = await subscriptionFor(user.u, "student", sql);
        if (!sub.active && quiz.isFree !== true) {
          return json(res, 402, {
            error: sub.expiresAt
              ? "Obunangiz muddati tugagan. Test savollarini olish va yechish uchun administratorga murojaat qiling."
              : "Test yechish uchun obuna talab etiladi. Administratorga murojaat qiling.",
            subscriptionExpired: true,
            expiresAt: sub.expiresAt,
            contact: adminContact(),
          });
        }
      }

      const javob = { quiz: user ? stripQuizAnswers(quiz) : quizOutline(quiz) };
      // Yopiq testning javobi shaxsiy — umumiy keshga tushmasin.
      return rows[0].audience === "selected" ? json(res, 200, javob) : publicJson(res, 200, javob);
    }

    if (req.method === "PUT") {
      const teacher = (await requireTeacher(req));
      if (!teacher) return json(res, 401, { error: "Admin token kerak" });
      const quiz = readJsonBody(req);
      if (!quiz) return json(res, 400, { error: "Body kerak" });
      if (!Array.isArray(quiz.questions)) {
        return json(res, 400, { error: "Savollar ro‘yxati kerak" });
      }
      const status = quiz.status === "draft" ? "draft" : quiz.status === "closed" ? "closed" : "published";
      quiz.questions = yozmaBelgila(quiz as YozmaTest,true).questions;
      const jadvalIxtiyoriy = quiz.quizType === 'milliy_sertifikat' && quiz.milliyRejim === 'imtihon' && await sanasizImtihonTahriri(sql, id);
      const validationError = milliyChopXatosi(quiz, status) || validateQuiz(quiz, status !== "draft", { jadvalIxtiyoriy });
      if (validationError) return json(res, 400, { error: validationError });

      // Manba fayl `quiz_sources` jadvalida, test yozuvida emas. `aiCount` —
      // katalogda savollardan hisoblanadi, saqlansa eskirib qolardi.
      const { sourceDocx: _ignoredSource, aiCount: _hisoblanadi, ...quizData } = quiz as Record<string, unknown>;
      const quizBytes = byteSize(quizData);
      if (quizBytes > MAX_QUIZ_BYTES) {
        const mb = (quizBytes / (1024 * 1024)).toFixed(1);
        const limit = Math.round(MAX_QUIZ_BYTES / (1024 * 1024));
        return json(res, 413, {
          error:
            `Savollar hajmi ${mb} MB — ruxsat etilgani ${limit} MB. ` +
            "Testdagi rasmlarni kamaytiring yoki testni ikkiga bo'ling.",
        });
      }
      // Vaqtlar bitta ko'rinishda (ISO) saqlanadi: to'siq va taymer shularga tayanadi.
      const data = {
        ...quizData,
        questions: yozmaBelgila(quizData as YozmaTest).questions,
        id,
        status,
        isCustom: true,
        startsAt: cleanEndsAt(quizData.startsAt),
        endsAt: cleanEndsAt(quizData.endsAt),
      };
      const saqlashXatosi = await quizniSaqlash(sql,data);
      if (saqlashXatosi) return json(res,409,{error:saqlashXatosi});
      return json(res, 200, { quiz: data });
    }

    if (req.method === "PATCH") {
      const teacher = (await requireTeacher(req));
      if (!teacher) return json(res, 401, { error: "Admin token kerak" });
      const body = readJsonBody(req);
      const newStatus = body?.status;
      if (newStatus !== "draft" && newStatus !== "published" && newStatus !== "closed") {
        return json(res, 400, { error: "Noto'g'ri status" });
      }

      const rows = (await sql`SELECT data FROM quizzes WHERE id = ${id} LIMIT 1`) as { data: Record<string, unknown> }[];
      if (!rows.length) return json(res, 404, { error: "Test topilmadi" });

      /*
       * Yopish oddiy holat almashtirish emas: o‘sha paytda test yechayotgan
       * o‘quvchilar bor bo‘lishi mumkin va ularning javoblari sessiyada
       * turadi. `closeQuiz` ularni baholab, natija sifatida yozadi — aks
       * holda yechilgan ish yo‘qolardi.
       */
      if (newStatus === "closed") {
        const outcome = await closeQuiz(id);
        const closed = (await sql`
          SELECT data FROM quizzes WHERE id = ${id} LIMIT 1
        `) as { data: Record<string, unknown> }[];
        return json(res, 200, {
          quiz: closed[0]?.data ?? {},
          gradedSessions: outcome.gradedSessions,
        });
      }

      // Qayta ochish va avtomatik yopish bir xil satr qulfidan o'tadi.
      const natija = await sql.begin(async tx => {
        const locked = (await tx`SELECT data, status, ends_at FROM quizzes WHERE id = ${id} FOR UPDATE`) as {
          data: Record<string, unknown>; status: string; ends_at: string | Date | null;
        }[];
        if (!locked.length) return { status: 404, body: { error: 'Test topilmadi' } };
        const { closedAt: _yopilganSana, ...currentData } = locked[0].data || {};
        const tugagan = locked[0].status === 'closed' ||
          [currentData.endsAt, locked[0].ends_at].some(s => s != null && Date.parse(String(s)) <= Date.now());
        const qaytaOchish = newStatus === 'published' && tugagan;
        const updatedData: Record<string, unknown> = {
          ...currentData,
          // Qayta ochish eski jadvaldan mustaqil. Davomiylik va urinishlar
          // shu testning o‘zida saqlanadi; yangi sana belgilash majburiy emas.
          ...(qaytaOchish ? { startsAt: null, endsAt: null } : {}),
          status: newStatus,
          updatedAt: new Date().toISOString(),
        };
        // Savollar katalog nusxasidan emas, bazadagi to'liq testdan tekshiriladi.
        if (newStatus === 'published') {
          const jadvalIxtiyoriy = qaytaOchish || (currentData.quizType === 'milliy_sertifikat' && currentData.milliyRejim === 'imtihon' && await sanasizImtihonTahriri(tx, id));
          const xato = milliyChopXatosi(updatedData, newStatus) || validateQuiz(updatedData, true, { jadvalIxtiyoriy });
          if (xato) return { status: 400, body: { error: xato } };
          if (!currentData.publishedAt) updatedData.publishedAt = updatedData.updatedAt;
        }
        if (newStatus === 'draft') delete updatedData.publishedAt;
        await tx`
          UPDATE quizzes SET data = ${updatedData as never}, status = ${newStatus},
            ends_at = ${cleanEndsAt(updatedData.endsAt)}, updated_at = NOW()
          WHERE id = ${id}
        `;
        return { status: 200, body: { quiz: updatedData } };
      });
      return json(res, natija.status, natija.body);
    }

    if (req.method === "DELETE") {
      const teacher = (await requireTeacher(req));
      if (!teacher) return json(res, 401, { error: "Admin token kerak" });
      await sql.transaction([
        sql`DELETE FROM test_retake_requests WHERE quiz_id = ${id}`,
        sql`DELETE FROM results WHERE quiz_id = ${id}`,
        sql`DELETE FROM rasch_elonlari WHERE quiz_id = ${id}`,
        sql`DELETE FROM quizzes WHERE id = ${id}`,
      ]);
      return json(res, 200, { ok: true });
    }

    return methodNotAllowed(res, ["GET", "PUT", "PATCH", "DELETE"]);
  } catch (err) {
    return serverError(res, err, "quizzes/[id]");
  }
}

import { quizniSaqlash, sanasizImtihonTahriri } from '../_lib/quizSaqlash.js';
import type { VercelRequest, VercelResponse } from "../_lib/vercel.js";
import { yozmaBelgila, type YozmaTest } from '../_lib/yozmaMezon.js';
import { requireAnyRole, requireTeacher, requireUser } from "../_lib/auth.js";
import { ensureSchema, getSql } from "../_lib/db.js";
import { korinadiganYopiqTestlar } from "../_lib/access.js";
import { quizOutline, stripQuizAnswers } from "../_lib/grade.js";
import { subscriptionFor } from "../_lib/settings.js";
import { validateQuiz } from "../_lib/quizValidation.js";
import { milliyChopXatosi, milliyTestTayyor } from '../../src/data/milliyFanlar.ts';
import {
  cleanEndsAt,
  testBoshlanmagan,
  MAX_QUIZ_BYTES,
  MAX_SOURCE_BYTES,
  byteSize,
  cleanString,
  json,
  methodNotAllowed,
  publicJson,
  readJsonBody,
  serverError,
} from "../_lib/http.js";

type QuizRow = {
  data: Record<string, unknown>;
  status: string;
  archived_at: string | null;
  audience: string;
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    await ensureSchema();
    const sql = getSql();

    if (req.method === "GET") {
      // Testlar ro'yxati faqat tizimga kirganlarga: mehmon uni umuman topa olmasin.
      if (!(await requireAnyRole(req))) return json(res, 401, { error: "Avval tizimga kiring." });
      const teacher = (await requireTeacher(req));
      const user = (await requireUser(req));
      const publishedOnly = String(req.query.publishedOnly || "") === "1";
      /*
       * Katalog uchun savollar mazmuni bazadan ham tortilmaydi.
       *
       * Ilgari butun `data` o‘qilardi — savollar, ulardagi base64 rasmlar
       * bilan birga 3.7 MB. Uni JS tomonida qisqartirish kech bo‘lardi:
       * hajm allaqachon bazadan tarmoq orqali kelib bo‘lgan bo‘lardi.
       * Shuning uchun savollar SQL ichida qisqartiriladi va faqat id, tur va
       * ball qoladi.
       */
      const full = !!teacher && String(req.query.full || "") === "1";

      /*
       * Arxiv ro'yxati alohida so'raladi: `?archived=1`.
       *
       * Sukut bo'yicha katalog FAQAT faol testlarni beradi — arxivlangan
       * test o'quvchi ro'yxatidan butunlay chiqib ketishi kerak. Admin esa
       * arxivni ko'rmoqchi bo'lsa shu bayroq bilan so'raydi; boshqa rol
       * uchun bayroq e'tiborga olinmaydi.
       */
      const arxivSoraldi = String(req.query.archived || "") === "1";
      const arxiv = arxivSoraldi && !!teacher;

      const rows = full
        ? ((await sql`
            SELECT
              q.data,
              q.status,
              q.archived_at,
              NOT milliy_kutilmoqda(q.id) AS natija_tayyor,
              q.audience,
              (s.quiz_id IS NOT NULL) AS has_source,
              COALESCE((
                SELECT COUNT(*)::int
                FROM jsonb_array_elements(
                  CASE WHEN jsonb_typeof(q.data->'questions') = 'array' THEN q.data->'questions' ELSE '[]'::jsonb END
                ) e
                WHERE length(btrim(COALESCE(e->>'aiExplanation', ''))) > 0
              ), 0) AS ai_count
            FROM quizzes q
            LEFT JOIN quiz_sources s ON s.quiz_id = q.id
            WHERE ${arxiv} = (q.archived_at IS NOT NULL)
            ORDER BY q.updated_at DESC
          `) as (QuizRow & { has_source: boolean; ai_count: number; natija_tayyor: boolean })[])
        : ((await sql`
            SELECT
              (q.data - 'questions' - 'sourceDocx') || jsonb_build_object(
                'questions',
                COALESCE((
                  SELECT jsonb_agg(jsonb_build_object(
                    'id', e->'id',
                    'type', e->'type',
                    'points', e->'points'
                  ))
                  FROM jsonb_array_elements(q.data->'questions') e
                ), '[]'::jsonb)
              ) AS data,
              q.status,
              q.archived_at,
              NOT milliy_kutilmoqda(q.id) AS natija_tayyor,
              q.audience,
              (s.quiz_id IS NOT NULL) AS has_source,
              COALESCE((
                SELECT COUNT(*)::int
                FROM jsonb_array_elements(
                  CASE WHEN jsonb_typeof(q.data->'questions') = 'array' THEN q.data->'questions' ELSE '[]'::jsonb END
                ) e
                WHERE length(btrim(COALESCE(e->>'aiExplanation', ''))) > 0
              ), 0) AS ai_count
            FROM quizzes q
            LEFT JOIN quiz_sources s ON s.quiz_id = q.id
            WHERE ${arxiv} = (q.archived_at IS NOT NULL)
            ORDER BY q.updated_at DESC
          `) as (QuizRow & { has_source: boolean; ai_count: number; natija_tayyor: boolean })[]);

      let quizzes = rows.map((r) => ({
        ...(r.data as object),
        status: r.status || (r.data as { status?: string }).status || "published",
        // Manba faylning o'zi emas, faqat mavjudligi: yuklab olish alohida
        // so'rov bilan bajariladi.
        hasSourceDocx: r.has_source === true,
        /*
         * AI yechimi yozilgan savollar soni — kartochkadagi "AI" belgisi.
         * Alohida bayroq saqlanmaydi: u savollardan ajralib ketardi (yechim
         * o'chirilsa belgi qolardi). Har so'rovda savollarning o'zidan sanaladi.
         */
        aiCount: Number(r.ai_count) || 0,
        resultsAnnounced: r.status === 'closed' && r.natija_tayyor === true,
        archivedAt: r.archived_at ?? null,
        audience: r.audience || "public",
      })) as Record<string, unknown>[];

      if (!teacher || publishedOnly) {
        quizzes = quizzes.filter((q) => q.status !== "draft");
      }
      if (!teacher) quizzes = quizzes.filter(milliyTestTayyor);

      /*
       * Yopiq test ('selected') faqat unga biriktirilganlarga ko'rinadi:
       * guruh a'zosi, alohida tanlangan o'quvchi yoki testning ustozi.
       * Boshqalar ro'yxatida u umuman yo'q. Admin hammasini ko'radi.
       */
      const yopiqlar = teacher ? null : await korinadiganYopiqTestlar(user);
      if (yopiqlar) {
        quizzes = quizzes.filter((q) => q.audience !== "selected" || yopiqlar.has(String(q.id)));
      }

      /*
       * Katalogga savol mazmuni kirmaydi — faqat sarlavha, vaqt va savollar
       * soni.
       *
       * Ilgari bu yerda barcha testlar savollari va ulardagi base64
       * rasmlari bilan birga qaytarilardi: javob 3.7 MB ga yetib, sahifa
       * ochilishi 5–6 soniya cho‘zilardi. Savollarning o‘zi endi test
       * boshlanganda yoki tahrirga ochilganda `GET /api/quizzes/:id` orqali
       * olinadi.
       *
       * `full=1` — eski mijozlar va admin uchun to‘liq ro‘yxat kerak
       * bo‘lgan holatlar uchun zaxira yo‘l.
       */
      if (!full && !teacher) {
        // Mehmon uchun sarlavha va tavsif ham yopiq bo‘lishi kerak emas,
        // lekin qolgan maydonlar allaqachon SQL da qisqargan.
        quizzes = quizzes.map(quizOutline);
      } else if (full && !teacher) {
        // To‘g‘ri javoblar, izohlar va Word manbasi o‘quvchiga yuborilmaydi.
        // Boshlanmagan test savollari ham berilmaydi — faqat qisqa ko'rinishi.
        quizzes = user
          ? quizzes.map((q) => (testBoshlanmagan(q.startsAt) ? quizOutline(q) : stripQuizAnswers(q)))
          : quizzes.map(quizOutline);
      }

      /*
       * O'quvchiga: har test uchun uning o'z ustozi (testga ham, o'quvchiga
       * ham biriktirilgan o'qituvchi). Kabinetda "Ustoz: Ism" yozuvi va
       * biriktirilgan testlarni birinchi qo'yish shunga tayanadi.
       *
       * Javob shaxsiy bo'lib qoladi — umumiy (CDN) keshga qo'yilmaydi.
       */
      if (!teacher && user?.role === "student" && user.sid) {
        const obuna = await subscriptionFor(user.u, 'student', sql);
        // Yakunlangan test faqat uni topshirgan o‘quvchining katalogida qoladi.
        // Davom etayotgan sessiya hali topshirilgan natija hisoblanmaydi.
        const qatnashuv = await sql`SELECT DISTINCT quiz_id FROM results WHERE lower(student_username) = lower(${user.u})`;
        const qatnashgan = new Set(qatnashuv.map(r => String(r.quiz_id)));
        const hozir = Date.now();
        quizzes = quizzes.filter(q => {
          const tugagan = q.status === 'closed' || (typeof q.endsAt === 'string' && Date.parse(q.endsAt) <= hozir);
          return !tugagan || (obuna.active && qatnashgan.has(String(q.id)));
        }).map(q => ({ ...q, qatnashgan: qatnashgan.has(String(q.id)) }));
        const ustozlar = (await sql`
          SELECT qi.quiz_id, MIN(i.data->>'fullName') AS ism
          FROM quiz_instructors qi
          JOIN instructor_students ist
            ON ist.instructor_id = qi.instructor_id AND ist.student_id = ${user.sid}
          JOIN instructors i ON i.id = qi.instructor_id
          GROUP BY qi.quiz_id
        `) as { quiz_id: string; ism: string | null }[];
        const ustozi = new Map(ustozlar.map((r) => [r.quiz_id, r.ism]));
        quizzes = quizzes.map((q) => {
          const ism = ustozi.get(String(q.id));
          // Yopiq test nega ko'rinadi — kartada "7-A sinf testi" / "Shaxsiy topshiriq".
          const kirish = yopiqlar?.get(String(q.id)) ?? null;
          return {
            ...q,
            ...(ism ? { ustoz: { ism } } : {}),
            ...(kirish ? { kirish } : {}),
          };
        });
        return json(res, 200, { quizzes });
      }

      return teacher
        ? json(res, 200, { quizzes })
        : publicJson(res, 200, { quizzes });
    }

    if (req.method === "POST") {
      const teacher = (await requireTeacher(req));
      if (!teacher) return json(res, 401, { error: "Admin token kerak" });

      const quiz = readJsonBody(req);
      const id = cleanString(quiz?.id, 120);
      if (!quiz || !id) return json(res, 400, { error: "Quiz id kerak" });
      if (!Array.isArray(quiz.questions)) {
        return json(res, 400, { error: "Savollar ro‘yxati kerak" });
      }
      const status = quiz.status === "draft" ? "draft" : quiz.status === "closed" ? "closed" : "published";
      quiz.questions = yozmaBelgila(quiz as YozmaTest,true).questions;
      const jadvalIxtiyoriy = quiz.quizType === 'milliy_sertifikat' && quiz.milliyRejim === 'imtihon' && await sanasizImtihonTahriri(sql, id);
      const validationError = milliyChopXatosi(quiz, status) || validateQuiz(quiz, status !== "draft", { jadvalIxtiyoriy });
      if (validationError) return json(res, 400, { error: validationError });

      // Word manba fayli testdan ajratiladi: u base64 ko'rinishida o'nlab
      // megabayt bo'lishi mumkin va test yozuvini shishirib yuboradi.
      // `aiCount` katalogda savollardan hisoblanadi — saqlansa eskirib qolardi.
      const { sourceDocx, aiCount: _hisoblanadi, ...quizData } = quiz as Record<string, unknown> & {
        sourceDocx?: { fileName?: unknown; dataUrl?: unknown };
      };

      // Chegara savollar uchun: manba fayl alohida jadvalda va o'z chegarasiga
      // ega, shuning uchun u bu hisobga kirmaydi.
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
      const sourceUrl = typeof sourceDocx?.dataUrl === "string" ? sourceDocx.dataUrl : "";
      if (sourceUrl && Buffer.byteLength(sourceUrl, "utf8") > MAX_SOURCE_BYTES) {
        return json(res, 413, { error: "Word manba fayli juda katta (25 MB dan oshdi)." });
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

      if (typeof sourceDocx?.dataUrl === "string" && sourceDocx.dataUrl) {
        await sql`
          INSERT INTO quiz_sources (quiz_id, file_name, data_url, uploaded_at)
          VALUES (
            ${id},
            ${cleanString(sourceDocx.fileName, 260) || "manba.docx"},
            ${sourceDocx.dataUrl},
            NOW()
          )
          ON CONFLICT (quiz_id) DO UPDATE SET
            file_name = EXCLUDED.file_name,
            data_url = EXCLUDED.data_url,
            uploaded_at = NOW()
        `;
      }

      return json(res, 200, { quiz: data });
    }

    return methodNotAllowed(res, ["GET", "POST"]);
  } catch (err) {
    return serverError(res, err, "quizzes/index");
  }
}

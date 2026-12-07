import { randomUUID } from "node:crypto";
import { getSql } from "./db.js";
import { gradeQuiz, type ServerQuiz, type SubmittedAnswer } from "./grade.js";
import type { SqlClient } from "./pgSql.js";
import { urinishSiyosati } from "./attempts.js";
import { raschBaholash, type RaschParametrlar } from "./rasch.js";
import { raschBaholariniAjrat } from './yozmaMezon.js';
import { yozmaniYakunla } from './yozmaIsh.js';
import { MUDDAT_GRACE_SECONDS } from './muddat.js';

type SessionRow = {
  student_username: string;
  answers: Record<string, SubmittedAnswer>;
  time_spent_seconds: number;
  attempt_number: number | null;
};
export type CloseOutcome = { quizId: string; gradedSessions: number };

/** Close, heartbeat va submit quiz satrini birinchi bo'lib lock qiladi. */
async function closeLocked(tx: SqlClient, quizId: string): Promise<CloseOutcome> {
  const rows = (await tx`
    SELECT data, status FROM quizzes WHERE id = ${quizId} FOR UPDATE
  `) as { data: ServerQuiz; status: string }[];
  if (!rows.length || rows[0].status === "closed") return { quizId, gradedSessions: 0 };
  const quiz = { ...rows[0].data, id: quizId };
  const siyosat = urinishSiyosati(quiz);
  const sessions = (await tx`
    SELECT student_username, answers, time_spent_seconds, attempt_number
    FROM quiz_sessions WHERE quiz_id = ${quizId} FOR UPDATE
  `) as SessionRow[];
  // E'londan keyin qayta ochilgan milliy test: yopilishda ham qotirilgan o'lchov bilan baholanadi.
  const elon = quiz.quizType === "milliy_sertifikat" && sessions.length
    ? ((await tx`SELECT data FROM rasch_elonlari WHERE quiz_id = ${quizId}`) as { data: RaschParametrlar }[])[0]
    : undefined;
  let graded = 0;
  for (const session of sessions) {
    if (!session.answers || Object.keys(session.answers).length === 0) {
      const rasm = await tx`SELECT 1 FROM yozma_ishlar WHERE quiz_id = ${quizId} AND student_username = ${session.student_username}
        AND attempt_number = ${session.attempt_number ?? 1} AND jsonb_array_length(rasmlar) > 0 AND result_id IS NULL LIMIT 1`;
      if (!rasm.length && !siyosat.birMartalik) continue;
    }
    const username = session.student_username;
    const students = (await tx`
      SELECT data->>'fullName' AS full_name, data->>'group' AS grp
      FROM students WHERE lower(data->>'username') = ${username} LIMIT 1
    `) as { full_name: string | null; grp: string | null }[];
    const result = gradeQuiz({
      quiz, answers: session.answers,
      studentName: students[0]?.full_name || username,
      studentUsername: username, studentGroup: students[0]?.grp || undefined,
      timeSpentSeconds: Math.max(0, session.time_spent_seconds || 0),
      resultId: `res_${randomUUID()}`,
    });
    const baholangan = elon ? { ...result, rasch: raschBaholash(raschBaholariniAjrat(result.evaluations, quiz), elon.data) } : result;
    const stats = (await tx`
      SELECT GREATEST(COUNT(*), COALESCE(MAX(attempt_number), 0))::int + 1 AS next
      FROM results WHERE quiz_id = ${quizId} AND lower(student_username) = ${username}
    `) as { next: number }[];
    const attempt = stats[0].next;
    if (siyosat.birMartalik && attempt > 1) continue;
    await tx`
      INSERT INTO results (id, quiz_id, student_username, attempt_number, idempotency_key, data)
      VALUES (${result.id}, ${quizId}, ${username}, ${attempt},
        ${`autoclose:${quizId}:${username}:${attempt}`},
        ${baholangan as never}::jsonb || jsonb_build_object('attemptNumber', ${attempt}::int, 'autoClosed', true))
    `;
    await yozmaniYakunla(tx, quiz, result.id, username, attempt);
    // Bir martalik qayta yechish ruxsati auto-close'da ham sarflanadi.
    if (attempt > siyosat.limit) await tx`
      UPDATE test_retake_requests SET status = 'used', reviewed_at = COALESCE(reviewed_at, NOW())
      WHERE id = (SELECT id FROM test_retake_requests WHERE quiz_id = ${quizId}
        AND lower(student_username) = ${username} AND status = 'approved'
        ORDER BY reviewed_at DESC NULLS LAST, requested_at DESC LIMIT 1)
    `;
    graded++;
  }
  // Har qanday INSERT/grade xatosi butun tranzaksiyani qaytaradi: javoblar yo'qolmaydi.
  await tx`DELETE FROM quiz_sessions WHERE quiz_id = ${quizId}`;
  await tx`
    UPDATE quizzes SET status = 'closed',
      data = data || jsonb_build_object('status', 'closed', 'closedAt', NOW()), updated_at = NOW()
    WHERE id = ${quizId}
  `;
  // Milliy sertifikat e'loni avtomatik emas: Rasch bo'limi oldindan hisoblab ko'rsatadi, admin ko'rib chiqib o'zi e'lon qiladi.
  return { quizId, gradedSessions: graded };
}

export async function closeQuiz(quizId: string): Promise<CloseOutcome> {
  return getSql().begin((tx) => closeLocked(tx, quizId));
}

export async function sweepExpiredQuizzes(): Promise<CloseOutcome[]> {
  const sql = getSql();
  // Claim va close bir tranzaksiyada; boshqa sweep shu testni o'tkazib yuboradi.
  const outcomes: CloseOutcome[] = [];
  const tekshirilgan: string[] = [];
  for (let i = 0; i < 20; i++) {
    try {
      const result = await sql.begin(async (tx) => {
        const due = (await tx`
          SELECT id FROM quizzes WHERE ends_at IS NOT NULL AND ends_at <= NOW() - ${MUDDAT_GRACE_SECONDS}::int * interval '1 second'
            AND status = 'published' AND NOT (id = ANY(${tekshirilgan}::text[])) ORDER BY ends_at LIMIT 1 FOR UPDATE SKIP LOCKED
        `) as { id: string }[];
        if (!due[0]) return null;
        tekshirilgan.push(due[0].id);
        return closeLocked(tx, due[0].id);
      });
      if (!result) break;
      outcomes.push(result);
    } catch (err) {
      console.error("autoClose: yopish qaytarildi, sessiyalar saqlandi", err);
      // Xatoli test saqlanadi; shu siklda qolgan testlarga o‘tiladi.
    }
  }
  return outcomes;
}

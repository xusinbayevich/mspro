import { randomUUID } from 'node:crypto';
import type { SqlClient } from './pgSql.js';
import { yozmaMezon, yozmaSavollar, yozmaNatija, type YozmaTest } from './yozmaMezon.js';
import {yozmaBahoniOl,yozmaJavobBormi} from './yozmaJavob.js';
import {yozmaAvtoBahoniOl} from './yozmaAvto.js';
import {yozmaYakuniniHisobla} from './sertifikatYakun.js';
import type {RaschNatija} from './rasch.js';

/** Har urinishning rasmlari alohida. Tugatishda bo'sh ishlar 0 bilan qotiriladi. */
export async function yozmaniYakunla(sql: SqlClient, quiz: YozmaTest & { id: string }, resultId: string, username: string, attempt: number) {
  const mezon = yozmaMezon(quiz);
  if (!mezon) return null;
  const [result]=await sql`SELECT data FROM results WHERE id = ${resultId}` as {data:{evaluations?:unknown}}[];
  for (const q of yozmaSavollar(quiz)) {
    const javobBor=yozmaJavobBormi(yozmaBahoniOl(result?.data.evaluations,q.questionId));
    const avtomatik=yozmaAvtoBahoniOl(result?.data.evaluations,q.questionId);
    const avtoBall=javobBor?avtomatik?.ball??null:null;
    await sql`
      INSERT INTO yozma_ishlar (id, quiz_id, student_id, student_username, attempt_number, question_id, raqam, maksimal, ball, result_id)
      SELECT ${randomUUID()}, ${quiz.id}, s.id, lower(${username}), ${attempt}, ${q.questionId}, ${q.raqam}, ${q.ball}, ${javobBor?avtoBall:0}::numeric, ${resultId}
      FROM students s WHERE lower(s.data->>'username') = lower(${username})
      ON CONFLICT (quiz_id, student_id, attempt_number, question_id) DO UPDATE
      SET result_id = EXCLUDED.result_id, student_username = EXCLUDED.student_username,
          ball = CASE WHEN yozma_ishlar.baholagan IS NOT NULL THEN yozma_ishlar.ball
            WHEN jsonb_array_length(yozma_ishlar.rasmlar) = 0 AND NOT ${javobBor} THEN 0
            WHEN ${avtoBall}::numeric IS NOT NULL AND yozma_ishlar.ball IS NULL THEN ${avtoBall}::numeric
            ELSE yozma_ishlar.ball END
    `;
  }
  return yozmaNatijaniSaqlash(sql, resultId, mezon.fan);
}

export async function yozmaNatijaniSaqlash(sql: SqlClient, resultId: string, fan: string) {
  const [result]=await sql`SELECT data FROM results WHERE id = ${resultId}` as {data:{evaluations?:unknown;rasch?:RaschNatija}}[];
  const rows = await sql`
    SELECT question_id, raqam, maksimal::float8 AS maksimal, ball::float8 AS ball,
      band_baholari,
      jsonb_array_length(rasmlar)::int AS soni FROM yozma_ishlar WHERE result_id = ${resultId} ORDER BY raqam
  ` as { question_id: string; raqam: number; maksimal: number; ball: number | null; soni: number; band_baholari: import('./yozmaBandBaho').YozmaBandBahosi | null }[];
  const yigindi = yozmaNatija(fan, rows.map(q => ({ questionId: q.question_id, raqam: q.raqam, maksimal: q.maksimal, ball: q.ball, rasmlarSoni: q.soni,
    javobBor:yozmaJavobBormi(yozmaBahoniOl(result?.data.evaluations,q.question_id)),
    bandBaholari:q.band_baholari??undefined,
    avtomatik:yozmaAvtoBahoniOl(result?.data.evaluations,q.question_id)??undefined })));
  // Qayta ochilgan testdagi yangi ishtirokchi allaqachon qotirilgan Rasch
  // o'lchovida baholanadi. Oxirgi yozma baho bilan umumiy ball ham birga saqlansin.
  const natija=result?.data.rasch?yozmaYakuniniHisobla(yigindi,result.data.rasch):yigindi;
  await sql`UPDATE results SET data = data || jsonb_build_object('yozma', ${natija as never}::jsonb) WHERE id = ${resultId}`;
  if (!natija.baholanmagan) await sql`
    UPDATE yozma_ishlar y SET qotirilgan_at = COALESCE(qotirilgan_at, NOW())
    WHERE result_id = ${resultId} AND EXISTS (SELECT 1 FROM rasch_elonlari e WHERE e.quiz_id = y.quiz_id)
  `;
  return natija;
}

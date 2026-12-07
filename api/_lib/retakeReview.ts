import { isAdminUsername } from './auth.js';
import { subscriptionFor } from './settings.js';
import type { SqlClient } from './pgSql.js';
import { urinishSiyosati, BIR_URINISH_XABARI, type TestSiyosati } from './attempts.js';

export type RetakeActor = { role: 'teacher' | 'instructor'; sid?: string; u: string; name?: string };
/** Sayt va bot bir xil test + o'z o'quvchisi chegarasidan foydalanadi. */
export async function retakeRuxsati(id: string, actor: RetakeActor, sql: SqlClient) {
  if (actor.role === 'teacher') return isAdminUsername(actor.u);
  const rows = await sql`SELECT 1 FROM test_retake_requests r
    JOIN quiz_instructors qi ON qi.quiz_id=r.quiz_id AND qi.instructor_id=${actor.sid}
    JOIN instructors i ON i.id=qi.instructor_id
    WHERE r.id=${id} AND lower(i.data->>'username')=lower(${actor.u})
      AND COALESCE(i.data->>'status','')<>'inactive'
      AND EXISTS(SELECT 1 FROM students s WHERE lower(s.data->>'username')=lower(r.student_username)
        AND ustoz_oquvchisimi(i.id,s.id)) LIMIT 1`;
  return rows.length > 0;
}
export async function retakeQarori(id: string, status: 'approved' | 'rejected', actor: RetakeActor,
  sql: SqlClient, options: { pendingOnly?: boolean; note?: string } = {}) {
  return sql.begin(async tx => {
    if (!await retakeRuxsati(id, actor, tx)) return { code: 403, error: 'Bu so‘rovga ruxsatingiz yo‘q.' };
    const [test] = await tx`SELECT q.data FROM quizzes q JOIN test_retake_requests r ON r.quiz_id=q.id WHERE r.id=${id} FOR SHARE OF q`;
    if (!test || !urinishSiyosati(test.data as TestSiyosati).qaytaSorov) return { code: 403, error: BIR_URINISH_XABARI };
    if (actor.role === 'instructor' && !(await subscriptionFor(actor.u,'instructor',tx)).active)
      return { code: 402, error: 'Ustoz obunasi tugagan. Qarorni platformada obunani yangilagach yuboring.' };
    const row=(await tx`SELECT status FROM test_retake_requests WHERE id=${id} FOR UPDATE`)[0];
    if (!row || row.status==='used' || options.pendingOnly && row.status!=='pending')
      return { code: 409, error: 'So‘rov allaqachon ko‘rib chiqilgan yoki ishlatilgan. Yangilangan holatni platformada ko‘ring.' };
    const reviewer=actor.name ? `${actor.name} (${actor.u})` : actor.u;
    await tx`UPDATE test_retake_requests SET status=${status}, reviewed_at=NOW(), reviewed_by=${reviewer},
      note=COALESCE(${options.note || null},note) WHERE id=${id}`;
    return { code: 200 };
  });
}

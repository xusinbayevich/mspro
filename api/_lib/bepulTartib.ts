import { getSql } from './db.js';
import { bepulNatijaTartibi, type BepulTestTavsifi } from '../../src/utils/bepulTest.ts';

export async function natijaTartibiniOl(quizId: string, username: string, sql = getSql()) {
  const rows = await sql`SELECT q.data, (SELECT count(*)::int FROM results r WHERE r.quiz_id = q.id AND lower(r.student_username) = lower(${username})) AS urinishlar FROM quizzes q WHERE q.id = ${quizId}`;
  const quiz = (rows[0]?.data || {}) as BepulTestTavsifi;
  return { ...bepulNatijaTartibi(quiz, Number(rows[0]?.urinishlar || 0)), quizType: quiz.quizType, oddiyRejim: quiz.oddiyRejim, milliyRejim: quiz.milliyRejim };
}

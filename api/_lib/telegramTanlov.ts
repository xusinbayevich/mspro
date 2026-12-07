import type { SqlClient } from './pgSql.js';
import { botXabarGuruhi } from '../../shared/telegramXabar.js';

/** Tanlov faqat shu hisobga tegishli. Umumiy bot opt-in bundan oldin tekshiriladi. */
export async function botXabarRejimi(hisobId:string,turi:string,manba:string,sql:SqlClient) {
  const guruh=botXabarGuruhi(turi);
  const [q]=await sql`SELECT CASE WHEN ${guruh}='natija' THEN (SELECT quiz_id FROM results WHERE id=${manba})
    WHEN ${guruh}='retake' THEN (SELECT quiz_id FROM test_retake_requests WHERE id=${manba})
    WHEN ${guruh}=ANY(ARRAY['test','biriktirish','hisob']) THEN ${manba} ELSE '' END AS id`;
  const quizId=String(q?.id || '');
  const [tanlov]=await sql`SELECT rejim FROM telegram_xabar_tanlovlari WHERE hisob_id=${hisobId}
    AND quiz_id=ANY(${quizId?['',quizId]:['']}::text[]) AND turi=ANY(${['barchasi',guruh]}::text[])
    ORDER BY (quiz_id<>'') DESC,(turi<>'barchasi') DESC LIMIT 1`;
  // Standart hamma rol uchun `darhol`: admin jamlamani o'zi tanlaydi (deploydan keyin natija xabarlari yo'qolmasin).
  return String(tanlov?.rejim || 'darhol');
}

import type { SqlClient } from './pgSql.js';
import { urinishSiyosati, type TestSiyosati } from './attempts.js';

/** Qayta ochilgan sanasiz imtihon tahriri. Qaror mijoz bayrog‘idan emas, bazadan olinadi. */
export async function sanasizImtihonTahriri(sql: SqlClient, id: string): Promise<boolean> {
  const [old] = await sql`SELECT data, status, ends_at FROM quizzes WHERE id = ${id}` as {
    data: Record<string, unknown>; status: string; ends_at: string | Date | null;
  }[];
  return !!old && (old.status === 'published' || old.status === 'closed') &&
    old.data?.quizType === 'milliy_sertifikat' && old.data?.milliyRejim === 'imtihon' &&
    !old.data.startsAt && !old.data.endsAt && old.ends_at == null;
}

/**
 * Yopish faqat PATCH → `closeQuiz` orqali (ochiq sessiyalar baholanadi), qayta
 * ochish ham faqat PATCH orqali. Shu sabab saqlashda yopiq test yopiq qoladi,
 * ochiq test esa saqlash bilan yopilmaydi — eski tahrir oynasi ham buzolmaydi.
 */
export function saqlanadiganHolat(eski: string | undefined, yangi: string): string | null {
  // Qoralama tekshiruvi yumshoq: yopiq testni u orqali chala holda yozib bo‘lmasin.
  if (eski === 'closed') return yangi === 'draft' ? null : 'closed';
  return yangi === 'closed' ? (eski ?? 'draft') : yangi;
}

/** POST va PUT bir xil satr qulfidan o‘tadi; sessiya ochilishi bilan poyga yo‘q. Xato bo‘lsa matnini qaytaradi. */
export async function quizniSaqlash(sql:SqlClient,data:Record<string,unknown>):Promise<string|null> {
  const id=String(data.id);
  return sql.begin(async tx=>{
    const [old]=await tx`SELECT data, status FROM quizzes WHERE id=${id} FOR UPDATE`;
    const holat=saqlanadiganHolat(old?.status as string|undefined,String(data.status));
    if(!holat)return 'Yakunlangan testni qoralamaga o‘tkazib bo‘lmaydi. Sahifani yangilab, qayta oching.';
    data.status=holat;
    if(old?.status==='closed')data.closedAt=(old.data as Record<string,unknown>)?.closedAt;
    if(old&&urinishSiyosati(old.data as TestSiyosati).birMartalik!==urinishSiyosati(data as TestSiyosati).birMartalik){
      const [started]=await tx`SELECT (EXISTS(SELECT 1 FROM results WHERE quiz_id=${id}) OR EXISTS(SELECT 1 FROM quiz_sessions WHERE quiz_id=${id})) AS bor`;
      if(started.bor)return 'Topshirish boshlangan testning urinish rejimini o‘zgartirib bo‘lmaydi. Yangi test yarating.';
    }
    await tx`INSERT INTO quizzes(id,data,status,ends_at,updated_at,created_at)
      VALUES(${id},${data as never},${String(data.status)},${typeof data.endsAt==='string'?data.endsAt:null},NOW(),NOW())
      ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data,status=EXCLUDED.status,ends_at=EXCLUDED.ends_at,updated_at=NOW()`;
    return null;
  });
}

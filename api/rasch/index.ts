import type { VercelRequest, VercelResponse } from "../_lib/vercel.js";
import { requireTeacher } from "../_lib/auth.js";
import { ensureSchema, getSql } from "../_lib/db.js";
import { cleanString, json, methodNotAllowed, readJsonBody, serverError } from "../_lib/http.js";
import { raschBaholariniAjrat, yozmaMezon, type YozmaTest } from '../_lib/yozmaMezon.js';
import {milliyNatijalarniHisobla,milliyNatijalarniYakunla,kutilayotganYozma,natijaIzi,raschniHisobla,raschTayanchiniOl} from '../_lib/milliyYakun.js';
import {
  RASMIY_SAVOLLAR,
  raschBaholash,
  type RaschNatija,
  type RaschParametrlar,
} from "../_lib/rasch.js";

/**
 * Milliy sertifikat natijalarini Rasch bilan hisoblash va e'lon qilish.
 *
 * Faqat admin: testni u yopadi va e'lon hamma ustozlarning o'quvchilariga
 * birdan ta'sir qiladi (ball butun qatnashchilarga nisbatan hisoblanadi).
 *
 *   GET  ?quizId=  — ro'yxat: test davomida jonli taxminiy hisob, "hisoblash"dan keyin muzlatilgan hisob, e'londan keyin e'londagi baholar
 *   POST {quizId, amal:'hisobla'} — aniq hisob muzlatiladi (o'quvchiga ko'rinmaydi)
 *   POST {quizId, amal:'elon'}    — muzlatilgan hisob e'lon qilinadi: o'lchov qotiriladi, har natijaga `rasch` yoziladi
 */

/** E'lon qaytarib bo'lmaydi: faqat aniq `elon` e'lon qiladi; noma'lum yoki yo'q `amal` rad etiladi. */
export function raschAmali(v: unknown): 'hisobla' | 'elon' | null {
  return v === 'hisobla' || v === 'elon' ? v : null;
}

/** Bir test uchun hisoblash xatosi xabari 10 daqiqada bir marta (qayta bosishlar spam bo'lmasin). */
export function hisobXatoKaliti(quizId: string, now = Date.now()): string {
  return `hisob-xato:${quizId}:${Math.floor(now / 600_000)}`;
}

type NatijaQatori = {
  id: string;
  student_username: string | null;
  attempt_number: number | null;
  created_at: string;
  data: Record<string, unknown>;
};

async function testniOl(sql: ReturnType<typeof getSql>, quizId: string) {
  const rows = (await sql`
    SELECT data, data->>'title' AS title, data->>'quizType' AS quiz_type, status,
           jsonb_array_length(COALESCE(data->'questions', '[]'::jsonb)) AS savollar
    FROM quizzes WHERE id = ${quizId}
  `) as { data: YozmaTest; title: string | null; quiz_type: string | null; status: string; savollar: number }[];
  return rows[0];
}

const natijalarniOl = (sql: ReturnType<typeof getSql>, quizId: string) =>
  sql`
    SELECT id, student_username, attempt_number, created_at, data
    FROM results WHERE quiz_id = ${quizId}
    ORDER BY created_at DESC
  ` as unknown as Promise<NatijaQatori[]>;

const oquvchiKaliti = (r: NatijaQatori) =>
  String(r.student_username || r.data.studentUsername || r.data.studentName || r.id).toLowerCase();

function qatorlar(rows: NatijaQatori[], baholar: Record<string, RaschNatija>) {
  const oxirgi = new Set<string>();
  return rows.map((r) => {
    const kalit = oquvchiKaliti(r);
    const songgi = !oxirgi.has(kalit);
    oxirgi.add(kalit);
    return {
      resultId: r.id,
      ism: String(r.data.studentName || r.student_username || ""),
      guruh: String(r.data.studentGroup || ""),
      urinish: r.attempt_number ?? 1,
      songgi,
      vaqt: r.created_at,
      foiz: Number(r.data.percentage) || 0,
      xomBall: Number(r.data.totalEarnedPoints) || 0,
      maxBall: Number(r.data.maxPoints) || 0,
      rasch: baholar[r.id] ?? null,
      yozma: r.data.yozma ?? null,
    };
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    await ensureSchema();
    const sql = getSql();
    const admin = (await requireTeacher(req));
    if (!admin) return json(res, 401, { error: "Faqat admin uchun" });

    if (req.method === "GET") {
      const quizId = cleanString(req.query.quizId, 120);
      if (!quizId) return json(res, 400, { error: "quizId kerak" });
      const quiz = await testniOl(sql, quizId);
      if (!quiz) return json(res, 404, { error: "Test topilmadi" });
      if (quiz.quiz_type !== "milliy_sertifikat") return json(res, 400, { error: "Bu milliy sertifikat testi emas" });

      const [elonlar, hisoblar, rows] = await Promise.all([
        sql`SELECT data, created_by, created_at FROM rasch_elonlari WHERE quiz_id = ${quizId}` as unknown as Promise<
          { data: RaschParametrlar; created_by: string; created_at: string }[]
        >,
        sql`SELECT data, baholar, iz, created_by, created_at FROM rasch_hisoblari WHERE quiz_id = ${quizId}` as unknown as Promise<
          { data: RaschParametrlar; baholar: Record<string, RaschNatija>; iz: string; created_by: string; created_at: string }[]
        >,
        natijalarniOl(sql, quizId),
      ]);
      const elon = elonlar[0], hisob = elon ? undefined : hisoblar[0];
      const yozmaKutilmoqda=quiz.status==='closed'&&!elon&&yozmaMezon(quiz.data)?await kutilayotganYozma(sql,quizId):0;
      const holat=quiz.status!=='closed'?'topshirish':yozmaKutilmoqda?'yozma':elon?'tayyor':hisob?'hisoblandi':rows.length?'baholash':'bosh';

      /*
       * Uch bosqich: test davomida (va hisoblanmagan yopiq testda) — jonli taxminiy hisob, faqat adminga;
       * "Natijalarni hisoblash"dan keyin — muzlatilgan aniq hisob; e'londan keyin — qotirilgan o'lchov.
       */
      let parametrlar: RaschParametrlar;
      let baholar: Record<string, RaschNatija>;
      let jonli = false;
      const tayanch = await raschTayanchiniOl(sql, quizId, quiz.data);
      if (elon) {
        parametrlar = elon.data;
        baholar = Object.fromEntries(
          rows.map((r) => [r.id, raschBaholash(raschBaholariniAjrat(r.data.evaluations, quiz.data), elon.data)]),
        );
      } else if (hisob) {
        parametrlar = hisob.data;
        baholar = hisob.baholar;
      } else if (rows.length) {
        ({ parametrlar, baholar } = raschniHisobla(rows, quiz.data, tayanch));
        jonli = true;
      } else {
        parametrlar = { qiyinliklar: {}, ortacha: 0, tafovut: 0, qatnashchilar: 0, bandlar: 0, taxminiy: true, shkala: 't-v2' };
        baholar = {};
      }
      const { qiyinliklar: _q, ...olchov } = parametrlar;

      return json(res, 200, {
        quiz: { id: quizId, title: quiz.title, status: quiz.status, savollar: quiz.savollar, rasmiySavollar: yozmaMezon(quiz.data) ? 43 : RASMIY_SAVOLLAR },
        elon: elon ? { at: elon.created_at, by: elon.created_by } : null,
        hisob: hisob ? { at: hisob.created_at, by: hisob.created_by, eskirgan: hisob.iz !== natijaIzi(rows, tayanch) } : null,
        holat,yozmaKutilmoqda,jonli,
        olchov,
        qatorlar: qatorlar(rows, baholar),
      });
    }

    if (req.method === "POST") {
      const body = readJsonBody(req);
      const quizId = cleanString(body?.quizId, 120);
      if (!quizId) return json(res, 400, { error: "quizId kerak" });

      // 1-bosqich `hisobla`: aniq hisob muzlatiladi (o'quvchiga ko'rinmaydi); 2-bosqich `elon`: aynan shu hisob e'lon qilinadi.
      const amal = raschAmali(body?.amal);
      if (!amal) return json(res, 400, { error: "amal 'hisobla' yoki 'elon' bo‘lishi kerak" });
      type Natija = { status: number; body: unknown };
      const natija = await sql.begin<Natija>(async (tx) => {
        const r = amal === 'hisobla' ? await milliyNatijalarniHisobla(tx, quizId, admin.u) : await milliyNatijalarniYakunla(tx, quizId, admin.u);
        if(r.holat==='topilmadi')return {status:404,body:{error:'Test topilmadi'}};
        if(r.holat==='boshqa')return {status:400,body:{error:'Bu milliy sertifikat testi emas'}};
        if(r.holat==='ochiq')return {status:409,body:{error:'Avval testni yakunlang. Test davomida bu yerda taxminiy natija ko‘rinadi.'}};
        if(r.holat==='bosh')return {status:409,body:{error:'Bu testni hali hech kim yechmagan.'}};
        if(r.holat==='bor')return {status:409,body:{error:'Natijalar allaqachon e’lon qilingan.'}};
        if(r.holat==='yozma')return {status:409,body:{error:`${r.yozmaKutilmoqda} ta yozma ish baholanishi kutilmoqda. Hammasi baholangach natijalarni hisoblaysiz.`,yozmaKutilmoqda:r.yozmaKutilmoqda}};
        if(r.holat==='hisobYoq')return {status:409,body:{error:'Avval natijalarni hisoblang, keyin e’lon qiling.'}};
        if(r.holat==='eskirgan')return {status:409,body:{error:'Hisoblashdan keyin natijalar o‘zgargan — avval qayta hisoblang.',eskirgan:true}};
        return {status:200,body:{ok:true,holat:r.holat,qatnashchilar:r.qatnashchilar,taxminiy:r.taxminiy}};
      }).catch(async(err:unknown)=>{
        if(amal==='hisobla')try {
          await sql`INSERT INTO telegram_hodisalar(turi,manba,data,kalit)
            SELECT 'hisob_xato',id,jsonb_build_object('at',NOW()),${hisobXatoKaliti(quizId)}
            FROM quizzes WHERE id=${quizId} AND data->>'quizType'='milliy_sertifikat' ON CONFLICT(kalit) DO NOTHING`;
        }catch{/* Xabar xatosi asl hisoblash xatosini almashtirmaydi. */}
        throw err;
      });
      return json(res, natija.status, natija.body);
    }

    return methodNotAllowed(res, ["GET", "POST"]);
  } catch (err) {
    return serverError(res, err, "rasch/index");
  }
}

import type { VercelRequest, VercelResponse } from '../_lib/vercel.js';
import { randomUUID } from 'node:crypto';
import { requireAnyRole } from '../_lib/auth.js';
import { faolXodim, testgaKirishBormi } from '../_lib/access.js';
import { ensureSchema, getSql, studentAccountActive } from '../_lib/db.js';
import { subscriptionFor } from '../_lib/settings.js';
import { byteSize, cleanString, json, methodNotAllowed, readJsonBody, serverError } from '../_lib/http.js';
import { yozmaBallTogrimi, yozmaMezon, yozmaSavollar, type YozmaTest } from '../_lib/yozmaMezon.js';
import { yozmaNatijaniSaqlash } from '../_lib/yozmaIsh.js';
import {kutilayotganYozma} from '../_lib/milliyYakun.js';
import {yozmaBahoniOl,yozmaJavobBormi,yozmaKalitniSolishtir} from '../_lib/yozmaJavob.js';
import {isAnswerAccepted} from '../_lib/grade.js';
import { muddatOtganmi } from '../_lib/muddat.js';
import {yozmaAvtoBahoniOl} from '../_lib/yozmaAvto.js';
import {yozmaBaholashAsosi,yozmaBandBahola,type YozmaBandBahosi} from '../_lib/yozmaBandBaho.js';
import {rubrikaJadvallari,rubrikaTaqsimoti,rubrikaBahoXatosi,rubrikaMos,type YozmaRubrika} from '../_lib/yozmaRubrika.js';

const RASM_MAX = 3 * 1024 * 1024;
const RASM_RE = /^data:image\/(?:webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!['GET', 'PUT', 'PATCH'].includes(req.method ?? '')) return methodNotAllowed(res, ['GET', 'PUT', 'PATCH']);
  try {
    await ensureSchema();
    const sql = getSql();
    const user = (await requireAnyRole(req));
    if (!user) return json(res, 401, { error: 'Avval tizimga kiring.' });
    const oquvchi = user.role === 'student';
    if (oquvchi ? !(await studentAccountActive(user.u, user)) : !(await faolXodim(req))) {
      return json(res, 403, { error: 'Hisob faol emas.' });
    }
    const body = req.method === 'GET' ? req.query : readJsonBody(req);
    const ishId = cleanString(body?.ishId, 120);
    // Rasm va baholashda test id si bazadan: mijoz boshqa testni ko'rsatib huquqni chetlab o'tolmaydi.
    const ish = ishId ? (await sql`SELECT quiz_id, student_id, question_id FROM yozma_ishlar WHERE id = ${ishId}` as { quiz_id: string; student_id: string; question_id:string }[])[0] : null;
    const quizId = ish?.quiz_id ?? cleanString(body?.quizId, 120);
    if (!quizId || (ishId && !ish)) return json(res, 404, { error: 'Yozma ish topilmadi.' });
    if (!oquvchi && user.role !== 'teacher') {
      const ruxsat = await sql`SELECT 1 FROM quiz_instructors WHERE quiz_id = ${quizId} AND instructor_id = ${user.sid ?? ''}`;
      if (!ruxsat.length) return json(res, 404, { error: 'Test sizga biriktirilmagan.' });
    }
    const ustozId = user.role === 'instructor' ? user.sid! : null;
    if (ish && (oquvchi || ustozId)) {
      const ruxsat = await sql`
        SELECT 1 FROM students s WHERE s.id = ${ish.student_id} AND
        ((${oquvchi} AND lower(s.data->>'username') = lower(${user.u})) OR
         (${ustozId}::text IS NOT NULL AND ustoz_oquvchisimi(${ustozId}, s.id)))
      `;
      if (!ruxsat.length) return json(res, 404, { error: 'Yozma ish topilmadi.' });
    }

    if (req.method === 'GET') {
      if (ish) {
        const [qator] = await sql`SELECT rasmlar, band_baholari, maksimal::float8 AS maksimal FROM yozma_ishlar WHERE id = ${ishId}` as { rasmlar: string[]; band_baholari: YozmaBandBahosi | null; maksimal: number }[];
        if(oquvchi)return json(res,200,{rasmlar:qator.rasmlar});
        const [data]=await sql`SELECT r.data AS natija, q.data AS test, y.question_id FROM yozma_ishlar y
          JOIN results r ON r.id=y.result_id JOIN quizzes q ON q.id=y.quiz_id WHERE y.id=${ishId}` as {natija:{evaluations?:unknown};test:YozmaTest;question_id:string}[];
        // Surat urinish tugashidan oldin ham mavjud bo‘ladi; hali natija yo‘q.
        if(!data)return json(res,409,{error:'Avval o‘quvchi urinishni yakunlasin.'});
        const savol=data?.test.questions?.find(q=>q.id===data.question_id);
        const tekshiruv=yozmaKalitniSolishtir(savol,yozmaBahoniOl(data?.natija.evaluations,data?.question_id??''),isAnswerAccepted);
        tekshiruv.avtomatik=yozmaAvtoBahoniOl(data?.natija.evaluations,data?.question_id??'')??undefined;
        const qoida=yozmaSavollar(data.test).find(q=>q.questionId===data.question_id);
        const [rubrika]=await sql`SELECT data FROM yozma_mezonlar WHERE quiz_id=${quizId} AND question_id=${data.question_id}` as {data:YozmaRubrika}[];
        const [baholangan]=await sql`SELECT EXISTS (SELECT 1 FROM yozma_ishlar WHERE quiz_id=${quizId} AND question_id=${data.question_id} AND band_baholari->'mezon'->>'id' IS NOT NULL) AS bor` as {bor:boolean}[];
        const asos=qoida&&savol?.yozmaBaholash!=='javob'?yozmaBaholashAsosi(savol,qator.maksimal,qoida.arifmetika):undefined;
        const jadvallar=asos&&qoida?rubrikaJadvallari(yozmaMezon(data.test)?.fan??'',qoida.raqam,asos.bandlar.length):[];
        return json(res, 200, {rasmlar:qator.rasmlar,tekshiruv,bandBaholari:qator.band_baholari,
          baholash:asos,topshiriq:savol,rubrika:{jadvallar,tasdiqlangan:rubrika?.data??null,qotirilgan:baholangan?.bor??false}});
      }
      const [quiz] = await sql`SELECT data FROM quizzes WHERE id = ${quizId}` as { data: YozmaTest }[];
      if (!quiz || !yozmaMezon(quiz.data)) return json(res, 404, { error: 'Bu testda yozma ish yo‘q.' });
      if (oquvchi) {
        if (!(await testgaKirishBormi(quizId, user, sql))) return json(res, 404, { error: 'Test topilmadi.' });
        const rows = await sql`
          SELECT y.question_id, y.rasmlar FROM yozma_ishlar y
          JOIN quiz_sessions s ON s.quiz_id = y.quiz_id AND s.student_username = y.student_username
            AND COALESCE(s.attempt_number, 1) = y.attempt_number
          WHERE y.quiz_id = ${quizId} AND y.student_username = lower(${user.u}) AND y.result_id IS NULL
        ` as { question_id: string; rasmlar: string[] }[];
        return json(res, 200, { ishlar: rows });
      }
      const rows = await sql`
        SELECT y.id, y.result_id, y.question_id, y.raqam, y.maksimal::float8 AS maksimal, y.ball::float8 AS ball,
          jsonb_array_length(y.rasmlar)::int AS rasmlar_soni, y.attempt_number,
          r.data->>'studentName' AS ism, r.data->>'studentGroup' AS guruh, y.baholagan, y.baholangan_at,
          (y.qotirilgan_at IS NOT NULL) AS qotirilgan, r.data->'evaluations' AS baholar
        FROM yozma_ishlar y JOIN results r ON r.id = y.result_id
        WHERE y.quiz_id = ${quizId} AND (${ustozId}::text IS NULL OR ustoz_oquvchisimi(${ustozId}, y.student_id))
        ORDER BY r.created_at DESC, y.raqam
      `;
      return json(res, 200, { mezon: yozmaMezon(quiz.data), ishlar: rows.map(({baholar,...r})=>({...r,javob_bor:yozmaJavobBormi(yozmaBahoniOl(baholar,String(r.question_id))),avtomatik_ball:yozmaAvtoBahoniOl(baholar,String(r.question_id))?.ball??null})) });
    }

    const natija = await sql.begin(async tx => {
      const locked = req.method==='PUT'
        ? await tx`SELECT data,status,archived_at,ends_at FROM quizzes WHERE id=${quizId} FOR SHARE`
        : await tx`SELECT data,status,archived_at,ends_at FROM quizzes WHERE id=${quizId} FOR UPDATE`;
      const [quiz] = locked as {
        data: YozmaTest & { durationMinutes?: number; startsAt?: string }; status: string; archived_at: string | null; ends_at: string | null;
      }[];
      if (!quiz || !yozmaMezon(quiz.data)) return { status: 404, body: { error: 'Yozma ish topilmadi.' } };
      if (req.method === 'PUT') {
        if (!oquvchi) return { status: 403, body: { error: 'Rasmni faqat o‘quvchi yuklaydi.' } };
        if (!(await testgaKirishBormi(quizId, user, tx))) return { status: 404, body: { error: 'Test topilmadi.' } };
        const [urinishlar] = await tx`SELECT count(*)::int AS soni FROM results WHERE quiz_id = ${quizId} AND lower(student_username) = lower(${user.u})`;
        if (!(await subscriptionFor(user.u, 'student', tx)).active && !((quiz.data as { isFree?: boolean }).isFree === true && Number(urinishlar?.soni || 0) < 2)) return { status: 402, body: { error: 'Faol obuna kerak.' } };
        if (quiz.status !== 'published' || quiz.archived_at || muddatOtganmi(0, 0, quiz.ends_at) ||
          (quiz.data.startsAt && Date.parse(quiz.data.startsAt) > Date.now())) return { status: 409, body: { error: 'Testda rasm yuklash vaqti tugagan yoki test boshlanmagan.' } };
        await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`${quizId}:${user.u.toLowerCase()}`}, 0))`;
        const [sessiya] = await tx`
          SELECT attempt_number, time_spent_seconds, EXTRACT(EPOCH FROM (NOW() - last_heartbeat_at))::float8 AS tanaffus
          FROM quiz_sessions WHERE quiz_id = ${quizId} AND student_username = lower(${user.u}) FOR UPDATE
        ` as { attempt_number: number; time_spent_seconds: number; tanaffus: number }[];
        if (!sessiya) return { status: 409, body: { error: 'Urinish yakunlangan yoki boshlanmagan.' } };
        const sarf = sessiya.time_spent_seconds + Math.min(90, Math.max(0, sessiya.tanaffus));
        if ((quiz.data.durationMinutes ?? 0) > 0 && sarf >= quiz.data.durationMinutes! * 60) return { status: 409, body: { error: 'Ajratilgan vaqt tugagan.' } };
        const savol = yozmaSavollar(quiz.data).find(q => q.questionId === body?.questionId);
        const rasmlar = body?.rasmlar;
        if (!savol || !Array.isArray(rasmlar) || rasmlar.length > 3 || rasmlar.some(r => typeof r !== 'string' || byteSize(r) > RASM_MAX || !RASM_RE.test(r))) {
          return { status: 400, body: { error: 'Topshiriq yoki rasmlar noto‘g‘ri. Ko‘pi bilan 3 ta WebP, JPEG yoki PNG (har biri 3 MB gacha).' } };
        }
        const [talaba] = await tx`SELECT id FROM students WHERE lower(data->>'username') = lower(${user.u})` as { id: string }[];
        await tx`
          INSERT INTO yozma_ishlar (id, quiz_id, student_id, student_username, attempt_number, question_id, raqam, maksimal, rasmlar)
          VALUES (${randomUUID()}, ${quizId}, ${talaba.id}, lower(${user.u}), ${sessiya.attempt_number ?? 1}, ${savol.questionId}, ${savol.raqam}, ${savol.ball}, ${JSON.stringify(rasmlar)}::jsonb)
          ON CONFLICT (quiz_id, student_id, attempt_number, question_id) DO UPDATE
          SET rasmlar = EXCLUDED.rasmlar, ball = NULL, band_baholari = NULL, baholagan = NULL, baholangan_at = NULL, ozgargan_at = NOW()
          WHERE yozma_ishlar.result_id IS NULL
        `;
        return { status: 200, body: { ok: true } };
      }
      if (oquvchi || !ishId) return { status: 403, body: { error: 'Baholash faqat ustoz va admin uchun.' } };
      // Mezonni o‘zgartirish bilan shu topshiriqni baholash o‘zaro poygaga kirmaydi.
      await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`${quizId}:${ish!.question_id}:yozma-mezon`},0))`;
      // Bir natijaning turli topshiriqlarini parallel baholashda jami ball yo'qolmasin.
      await tx`SELECT r.id FROM results r JOIN yozma_ishlar y ON y.result_id = r.id WHERE y.id = ${ishId} FOR UPDATE OF r`;
      const [yozuv] = await tx`SELECT maksimal::float8 AS maksimal, ball::float8 AS ball, result_id, qotirilgan_at,
        band_baholari,
        jsonb_array_length(rasmlar)::int AS soni FROM yozma_ishlar WHERE id = ${ishId} FOR UPDATE` as {
          maksimal: number; ball: number | null; result_id: string | null; qotirilgan_at: string | null; soni: number; band_baholari: YozmaBandBahosi | null;
        }[];
      if (!yozuv?.result_id) return { status: 409, body: { error: 'Avval o‘quvchi urinishni yakunlasin.' } };
      if (yozuv.qotirilgan_at) return { status: 409, body: { error: 'E’lon qilingan bahoni o‘zgartirib bo‘lmaydi.' } };
      const [result]=await tx`SELECT r.data, y.question_id FROM results r JOIN yozma_ishlar y ON y.result_id=r.id WHERE y.id=${ishId}` as {data:{evaluations?:unknown};question_id:string}[];
      const javobBor=yozmaJavobBormi(yozmaBahoniOl(result?.data.evaluations,result?.question_id??''));
      const qoida=yozmaSavollar(quiz.data).find(q=>q.questionId===result.question_id);
      const savol=quiz.data.questions?.find(q=>q.id===result.question_id);
      if(!qoida||!savol)return {status:409,body:{error:'Topshiriq mezoni topilmadi. Sahifani yangilang.'}};
      const asos=yozmaBaholashAsosi(savol,yozuv.maksimal,qoida.arifmetika);
      const [rubrikaQatori]=await tx`SELECT data FROM yozma_mezonlar WHERE quiz_id=${quizId} AND question_id=${result.question_id}` as {data:YozmaRubrika}[];
      const rubrika=rubrikaQatori?.data??null;
      const jadvallar=savol.yozmaBaholash==='javob'?[]:rubrikaJadvallari(yozmaMezon(quiz.data)!.fan,qoida.raqam,asos.bandlar.length);
      if(body?.amal==='mezon'){
        const [ishlatilgan]=await tx`SELECT 1 FROM yozma_ishlar WHERE quiz_id=${quizId} AND question_id=${result.question_id} AND band_baholari->'mezon'->>'id' IS NOT NULL LIMIT 1`;
        if(ishlatilgan)return {status:409,body:{error:'Baholash boshlangan. Barcha o‘quvchilarga bir xil mezon saqlanishi uchun uni o‘zgartirib bo‘lmaydi.'}};
        const jadval=jadvallar.find(j=>j.turi===body.turi);
        if(!jadval)return {status:400,body:{error:'Fan, topshiriq turi va bandlar soniga mos jadvalni tanlang.'}};
        const r=rubrikaTaqsimoti(body.bandlar,jadval,asos);if(r.xato!==null)return {status:400,body:{error:r.xato}};
        const saved:YozmaRubrika={id:randomUUID(),manba:'MS2025',fan:jadval.fan,raqam:jadval.raqam,turi:jadval.turi,nom:jadval.nom,sahifa:jadval.sahifa,maksimal:jadval.maksimal,bandlar:r.bandlar,tasdiqlagan:user.u,tasdiqlanganAt:new Date().toISOString()};
        await tx`INSERT INTO yozma_mezonlar (quiz_id,question_id,data) VALUES (${quizId},${result.question_id},${JSON.stringify(saved)}::jsonb)
          ON CONFLICT (quiz_id,question_id) DO UPDATE SET data=EXCLUDED.data,updated_at=NOW()`;
        return {status:200,body:{ok:true,mezon:saved}};
      }
      if(!rubrika&&jadvallar.length)return {status:409,body:{error:'Avval bu topshiriqning umumiy baholash mezonini tasdiqlang.'}};
      let yangiBall:unknown=body?.ball;
      let bandBaholari:YozmaBandBahosi|null=null;
      if(body?.bandlar!==undefined){
        if(rubrika){
          if(body.mezonId!==rubrika.id||!rubrikaMos(rubrika,asos))return {status:409,body:{error:'Mezon yoki test bandlari yangilangan. Ishni qayta oching.'}};
          const jadval=jadvallar.find(j=>j.turi===rubrika.turi);
          if(jadval&&rubrikaTaqsimoti(rubrika.bandlar,jadval,asos).xato!==null)return {status:409,body:{error:'Saqlangan mezon amaldagi MS2025 jadvaliga mos emas. Administrator mezonni tekshirishi kerak.'}};
          const xato=rubrikaBahoXatosi(body.bandlar,rubrika);if(xato)return {status:400,body:{error:xato}};
          for(const b of Array.isArray(body.bandlar)?body.bandlar:[]){
            if(!b||!['yechim','faqat_javob','bosh'].includes(b.dalil))return {status:400,body:{error:'Har bir bandda yechim holatini belgilang.'}};
            if((b.m+b.a)<(b.mMaks+b.aMaks)&&!(typeof b.izoh==='string'&&b.izoh.trim()))return {status:400,body:{error:'Qisman yoki 0 ball uchun qisqa asos yozing.'}};
          }
        }
        const hisob=yozmaBandBahola(body.bandlar,asos);
        if(hisob.xato!==null)return {status:400,body:{error:hisob.xato}};
        bandBaholari={...hisob.baho,...(rubrika?{mezon:rubrika}:{})};yangiBall=hisob.baho.ball;
        if(body.ball!==undefined&&body.ball!==yangiBall)return {status:400,body:{error:'Jami ball bandlar yig‘indisiga mos emas.'}};
      }else if(yozuv.band_baholari||rubrika)return {status:409,body:{error:'Bu ish M/A bo‘yicha baholanadi. Bandlar bahosini tahrirlang.'}};
      if (!yozmaBallTogrimi(yangiBall, yozuv.maksimal) || (yozuv.soni === 0 && !javobBor && yangiBall !== 0)) return { status: 400, body: { error: `Ball 0–${yozuv.maksimal} oralig‘ida bo‘lishi kerak. Yechim yoki yozilgan javobi bo‘lmagan ish — 0.` } };
      await tx`INSERT INTO yozma_baholar_tarixi (ish_id, oldingi_ball, yangi_ball, baholagan, oldingi_band_baholari, yangi_band_baholari)
        VALUES (${ishId}, ${yozuv.ball}, ${yangiBall}, ${user.u}, ${yozuv.band_baholari?JSON.stringify(yozuv.band_baholari):null}::jsonb, ${bandBaholari?JSON.stringify(bandBaholari):null}::jsonb)`;
      await tx`UPDATE yozma_ishlar SET ball = ${yangiBall}, band_baholari = ${bandBaholari?JSON.stringify(bandBaholari):null}::jsonb, baholagan = ${user.u}, baholangan_at = NOW() WHERE id = ${ishId}`;
      const yozma = await yozmaNatijaniSaqlash(tx, yozuv.result_id, yozmaMezon(quiz.data)!.fan);
      // E'lon avtomatik emas: barcha yozma ish baholangach admin Rasch bo'limida o'zi e'lon qiladi.
      return { status: 200, body: { ok: true, yozma, natijalarTayyor: (await kutilayotganYozma(tx, quizId)) === 0 } };
    });
    return json(res, natija.status, natija.body);
  } catch (err) { return serverError(res, err, 'yozma-ish/index'); }
}

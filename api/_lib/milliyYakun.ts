import {createHash} from 'node:crypto';
import type {SqlClient} from './pgSql.js';
import {raschHisobla,raschHisoblaFan,bandVaznlari,type RaschKirish,type RaschNatija,type RaschParametrlar,type RaschTayanch} from './rasch.js';
import {milliyFanProfili} from './milliyFan.ts';
import {bandXaritasi,diagnostikaQosh} from './msDiagnostika.ts';
import {raschBaholariniAjrat,yozmaMezon,type YozmaTest} from './yozmaMezon.js';
import {yozmaniYakunla} from './yozmaIsh.js';
import {yozmaYakuniniHisobla} from './sertifikatYakun.js';
import type {YozmaNatija} from './yozmaMezon.js';

type Qator={id:string;student_username:string|null;attempt_number:number|null;created_at:string;data:Record<string,unknown>};
export type MilliyYakun = {
  holat:'topilmadi'|'boshqa'|'ochiq'|'bosh'|'yozma'|'bor'|'hisoblandi'|'hisobYoq'|'eskirgan'|'tayyor';
  qatnashchilar:number; taxminiy?:boolean; yozmaKutilmoqda?:number;
};
export async function kutilayotganYozma(sql:SqlClient,quizId:string):Promise<number> {
  const [r]=await sql`SELECT count(*)::int AS soni FROM yozma_ishlar WHERE quiz_id=${quizId} AND result_id IS NOT NULL AND ball IS NULL` as {soni:number}[];
  return Number(r?.soni)||0;
}
const oquvchiKaliti=(r:Qator)=>String(r.student_username||r.data.studentUsername||r.data.studentName||r.id).toLowerCase();

/** Taxminiy ko'rinish, hisoblash va e'lon — bitta hisob yo'li (matematika/fizika — fan normasi t-fan-v3). */
type Shablon=Parameters<typeof bandXaritasi>[0];
/** Testning tashqi kalibrlashi (`rasch_tayanchlari`): band yorlig'i → kalit. Shablonga mos kelmasa yoki yo'q bo'lsa — null. */
export async function raschTayanchiniOl(sql:SqlClient,quizId:string,quiz:YozmaTest):Promise<RaschTayanch|null> {
  type Qator={manba:string;qatnashchilar:number|null;qiyinliklar:Record<string,number>};
  // Jadval hali yaratilmagan muhitda (AUTO_MIGRATE=false) hisob to'xtamasin. Xatoni ushlash emas — tranzaksiya ichida
  // xato bergan so'rov butun tranzaksiyani buzadi; shuning uchun avval jadval borligi so'raladi.
  const [bor]=await sql`SELECT to_regclass('public.rasch_tayanchlari') IS NOT NULL AS bor` as {bor:boolean}[];
  if(!bor?.bor)return null;
  const [t]=await sql`SELECT manba,qatnashchilar,qiyinliklar FROM rasch_tayanchlari WHERE quiz_id=${quizId}` as Qator[];
  if(!t)return null;
  const xarita=bandXaritasi(quiz.questions as Shablon);
  // Faqat haqiqiy son: null, "" yoki true yashirincha 0/1 bo'lib qolmasin.
  const qiyinliklar=Object.fromEntries([...xarita].filter(([,o])=>{const x=t.qiyinliklar?.[o.yorliq];return typeof x==='number'&&Number.isFinite(x);}).map(([kalit,o])=>[kalit,t.qiyinliklar[o.yorliq]]));
  return Object.keys(qiyinliklar).length?{manba:t.manba,qatnashchilar:t.qatnashchilar,qiyinliklar}:null;
}

export function raschniHisobla(rows:Qator[],quiz:YozmaTest,tayanch?:RaschTayanch|null):{parametrlar:RaschParametrlar;baholar:Record<string,RaschNatija>} {
  const kirish:RaschKirish[]=rows.map(r=>({id:r.id,oquvchi:oquvchiKaliti(r),vaqt:new Date(r.created_at).toISOString(),evaluations:raschBaholariniAjrat(r.data.evaluations,quiz)}));
  const profil=milliyFanProfili(quiz);
  if(!profil)return raschHisobla(kirish);
  const natija=raschHisoblaFan(kirish,profil.kod,bandVaznlari(quiz as Parameters<typeof bandVaznlari>[0]),tayanch);
  diagnostikaQosh(natija,kirish,profil.kod,quiz.questions as Parameters<typeof diagnostikaQosh>[3]);
  return natija;
}

/** Natijalar to'plamining izi: hisobdan keyin test qayta ochilib kimdir qo'shilsa yoki qayta baholansa, eski hisob e'lon qilinmaydi. */
export function natijaIzi(rows:Pick<Qator,'id'|'data'>[],tayanch?:RaschTayanch|null):string {
  const juft=rows.map(r=>[r.id,r.data.totalEarnedPoints??null]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])));
  // Tashqi kalibrlash ham izga kiradi: hisobdan keyin o'zgarsa eski hisob e'lon qilinmaydi. Tayanchsiz testda iz avvalgidek.
  const asos=tayanch?[juft,tayanch.manba,Object.entries(tayanch.qiyinliklar).sort(([a],[b])=>a.localeCompare(b))]:juft;
  return createHash('sha256').update(JSON.stringify(asos)).digest('hex');
}

type Tayyor={quiz:{data:YozmaTest};rows:Qator[];qatnashchilar:number};
/** Hisoblash ham, e'lon ham bitta quiz qulfi va bir xil shartlardan o'tadi. Tashqi xabar yuborilmaydi: results triggerlari sayt/Telegram navbatini yozadi. */
async function tayyorla(sql:SqlClient,quizId:string):Promise<Tayyor|MilliyYakun> {
  const [quiz]=await sql`SELECT data,status FROM quizzes WHERE id=${quizId} FOR UPDATE` as {data:YozmaTest;status:string}[];
  if(!quiz)return {holat:'topilmadi',qatnashchilar:0};
  if(quiz.data.quizType!=='milliy_sertifikat')return {holat:'boshqa',qatnashchilar:0};
  if(quiz.status!=='closed')return {holat:'ochiq',qatnashchilar:0};
  const [bor]=await sql`SELECT data FROM rasch_elonlari WHERE quiz_id=${quizId}` as {data:RaschParametrlar}[];
  if(bor)return {holat:'bor',qatnashchilar:bor.data.qatnashchilar,taxminiy:bor.data.taxminiy};
  const rows=await sql`SELECT id,student_username,attempt_number,created_at,data FROM results WHERE quiz_id=${quizId} ORDER BY created_at DESC,id DESC` as Qator[];
  if(!rows.length)return {holat:'bosh',qatnashchilar:0};
  const qatnashchilar=new Set(rows.map(oquvchiKaliti)).size;
  if(yozmaMezon(quiz.data)) {
    for(const r of rows) {
      const yozma=await yozmaniYakunla(sql,{...quiz.data,id:quizId},r.id,r.student_username??'',r.attempt_number??1);
      if(yozma)r.data.yozma=yozma;
    }
    const pending=await kutilayotganYozma(sql,quizId);
    if(pending)return {holat:'yozma',qatnashchilar,yozmaKutilmoqda:pending};
  }
  return {quiz,rows,qatnashchilar};
}

/** 1-bosqich: aniq hisob muzlatib saqlanadi. O'quvchilar hali ko'rmaydi — ko'rinish faqat `rasch_elonlari` ga bog'liq. */
export async function milliyNatijalarniHisobla(sql:SqlClient,quizId:string,kim:string):Promise<MilliyYakun> {
  const t=await tayyorla(sql,quizId);
  if('holat' in t)return t;
  const tayanch=await raschTayanchiniOl(sql,quizId,t.quiz.data);
  const {parametrlar,baholar}=raschniHisobla(t.rows,t.quiz.data,tayanch);
  await sql`INSERT INTO rasch_hisoblari(quiz_id,data,baholar,iz,created_by) VALUES(${quizId},${parametrlar as never}::jsonb,${baholar as never}::jsonb,${natijaIzi(t.rows,tayanch)},${kim})
    ON CONFLICT (quiz_id) DO UPDATE SET data=EXCLUDED.data,baholar=EXCLUDED.baholar,iz=EXCLUDED.iz,created_by=EXCLUDED.created_by,created_at=NOW()`;
  return {holat:'hisoblandi',qatnashchilar:parametrlar.qatnashchilar,taxminiy:parametrlar.taxminiy};
}

/** 2-bosqich (e'lon): admin ko'rib chiqqan muzlatilgan hisob aynan o'zi e'lon qilinadi, qaytadan hisoblanmaydi. */
export async function milliyNatijalarniYakunla(sql:SqlClient,quizId:string,kim:string):Promise<MilliyYakun> {
  const t=await tayyorla(sql,quizId);
  if('holat' in t)return t;
  const [h]=await sql`SELECT data,baholar,iz FROM rasch_hisoblari WHERE quiz_id=${quizId}` as {data:RaschParametrlar;baholar:Record<string,RaschNatija>;iz:string}[];
  if(!h)return {holat:'hisobYoq',qatnashchilar:t.qatnashchilar};
  if(h.iz!==natijaIzi(t.rows,await raschTayanchiniOl(sql,quizId,t.quiz.data)))return {holat:'eskirgan',qatnashchilar:t.qatnashchilar};
  await sql`INSERT INTO rasch_elonlari(quiz_id,data,created_by) VALUES(${quizId},${h.data as never}::jsonb,${kim})`;
  const yangilanish=Object.fromEntries(t.rows.map(r=>[r.id,{rasch:h.baholar[r.id],...(r.data.yozma?{yozma:yozmaYakuniniHisobla(r.data.yozma as YozmaNatija,h.baholar[r.id])}:{})}]));
  await sql`UPDATE results r SET data=r.data||m.value
    FROM jsonb_each(${yangilanish as never}::jsonb) m WHERE r.id=m.key AND r.quiz_id=${quizId}`;
  await sql`UPDATE yozma_ishlar SET qotirilgan_at=COALESCE(qotirilgan_at,NOW()) WHERE quiz_id=${quizId} AND result_id IS NOT NULL AND ball IS NOT NULL`;
  return {holat:'tayyor',qatnashchilar:h.data.qatnashchilar,taxminiy:h.data.taxminiy};
}

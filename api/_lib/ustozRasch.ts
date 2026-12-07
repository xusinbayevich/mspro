import type {SqlClient} from './pgSql.js';
import type {RaschNatija, RaschParametrlar} from './rasch.ts';
import {raschOlchovBilanTekshir} from './raschNatijalar.ts';
import type {YozmaNatija} from './yozmaMezon.ts';

/** Faqat ruxsatli natijalar o'tadi; kalitlar va kalibrlash parametrlarini chiqarmaydi. */
export async function ustozRaschMaydonlari(sql:SqlClient, rows:{id:string;quiz_id:string;data:{rasch?:RaschNatija;yozma?:YozmaNatija}}[]) {
  const ids=[...new Set(rows.map(r=>r.quiz_id))];
  const quizzes=ids.length ? (await sql`SELECT q.id, q.status, q.data->>'quizType' AS tur, e.data AS parametr
    FROM quizzes q LEFT JOIN rasch_elonlari e ON e.quiz_id=q.id WHERE q.id=ANY(${ids}::text[])`) as {id:string;status:string;tur:string;parametr:RaschParametrlar|null}[] : [];
  const xarita=new Map(quizzes.map(q=>[q.id,q]));
  return new Map(rows.map(r=>{
    const q=xarita.get(r.quiz_id);
    if(q?.tur!=='milliy_sertifikat')return [r.id, {quizType:q?.tur}];
    const kut=q.status!=='closed'||!q.parametr||!r.data.rasch;
    const rasch=!kut ? raschOlchovBilanTekshir(r.data.rasch!,q.parametr!) : null;
    const y=!kut?r.data.yozma:null;
    return [r.id,{quizType:q.tur,natijaKutilmoqda:!!kut,...(y?{yozma:{ball:y.ball,maksimal:y.maksimal,baholanmagan:y.baholanmagan,yakuniyBall:y.yakuniyBall,yakuniyDaraja:y.yakuniyDaraja,yakuniyUsul:y.yakuniyUsul,topshiriqlar:[],fan:y.fan}}:{}),rasch:rasch&&{
      ball:rasch.ball,daraja:rasch.daraja,shkala:rasch.shkala,taxminiy:rasch.taxminiy,sabab:rasch.sabab,
    }}];
  }));
}

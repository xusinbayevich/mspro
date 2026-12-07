import type {SqlClient} from './pgSql.js';
import {RASCH_MIN_QATNASHCHI,raschNatijaniTekshir,type RaschNatija,type RaschParametrlar} from './rasch.ts';

/** Eski e’londa tafovut=0 bo‘lsa ham 50/C+ yozilgan bo‘lishi mumkin.
 * O‘qishda qotirilgan o‘lchovni tekshiramiz; haqiqiy yozuvlar o‘zgartirilmaydi. */
export function raschOlchovBilanTekshir(r:RaschNatija,p:RaschParametrlar):RaschNatija {
  if(Object.keys(p.qiyinliklar??{}).length<2||!Number.isFinite(p.tafovut)||p.tafovut<=1e-9||!Number.isFinite(p.ortacha)) {
    return {...r,ball:null,theta:null,daraja:null,taxminiy:true,sabab:'Kalibrlash uchun ma’lumot yetarli emas. Xom ball saqlangan, daraja berilmadi.'};
  }
  // t-fan-v3: qatnashchi kam bo‘lsa ham daraja beriladi (fan normasi); «taxminiy» faqat belgi.
  if(p.shkala==='t-fan-v3')return raschNatijaniTekshir({...r,shkala:'t-fan-v3',taxminiy:!!r.taxminiy||p.taxminiy});
  return raschNatijaniTekshir({...r,shkala:p.shkala==='t-v2'?'t-v2':undefined,taxminiy:!!r.taxminiy||p.taxminiy||p.qatnashchilar<RASCH_MIN_QATNASHCHI});
}
export async function raschNatijalarniTekshir<T extends Record<string,unknown>>(sql:SqlClient,natijalar:T[]):Promise<T[]> {
  const ids=[...new Set(natijalar.filter(r=>r.rasch&&typeof r.rasch==='object').map(r=>String(r.quizId??'')).filter(Boolean))];
  if(!ids.length)return natijalar;
  const rows=await sql`SELECT quiz_id,data FROM rasch_elonlari WHERE quiz_id=ANY(${ids}::text[])` as {quiz_id:string;data:RaschParametrlar}[];
  const parametrlar=new Map(rows.map(r=>[r.quiz_id,r.data]));
  return natijalar.map(r=>{
    if(!r.rasch||typeof r.rasch!=='object')return r;
    const p=parametrlar.get(String(r.quizId??'')),rasch=r.rasch as RaschNatija;
    return {...r,rasch:p?raschOlchovBilanTekshir(rasch,p):raschNatijaniTekshir({...rasch,taxminiy:true})};
  });
}

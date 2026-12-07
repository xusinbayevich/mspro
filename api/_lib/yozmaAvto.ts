/** Javob asosidagi platforma rejimi. Rasmiy M/A ekspert bahosi bilan aralashtirilmaydi. */
export type YozmaAvtoBaho={ball:number;maksimal:number;bandlar:{id:string;label:string;ball:number;maksimal:number;mos:boolean}[]};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const round=(v:number)=>Math.round(v*1e6)/1e6;
export function yozmaAvtoXatosi(q:unknown,maksimal:number):string|null {
  if(!object(q)||q.yozmaBaholash!=='javob')return null;
  const cs=Array.isArray(q.conditions)?q.conditions:[];
  if(!cs.length)return 'Avtomatik yozma baholash uchun kamida bitta band kerak.';
  const ids=new Set<string>();let jami=0;
  for(const c of cs){
    if(!object(c)||typeof c.id!=='string'||!c.id.trim()||ids.has(c.id))return 'Yozma bandlar identifikatori alohida bo‘lishi kerak.';
    ids.add(c.id);
    if(typeof c.points!=='number'||!Number.isFinite(c.points)||c.points<=0||c.points>maksimal)return 'Har bir yozma bandning musbat ballini kiriting.';
    if(!Array.isArray(c.acceptedAnswers)||!c.acceptedAnswers.some(a=>typeof a==='string'&&!!a.trim()))return 'Har bir avtomatik yozma bandning javob kalitini kiriting.';
    jami+=c.points;
  }
  return Math.abs(round(jami)-maksimal)>1e-6?`Bandlar jami ${round(jami)} ball; topshiriq mezoni ${maksimal} ball bo‘lishi kerak.`:null;
}
export function yozmaAvtomatikBahola(q:unknown,javoblar:unknown,maksimal:number,solishtir:(javob:string,kalit:string[])=>boolean):YozmaAvtoBaho|null {
  if(!object(q)||q.yozmaBaholash!=='javob'||yozmaAvtoXatosi(q,maksimal))return null;
  const a=object(javoblar)?javoblar:{};
  const bandlar=(q.conditions as Record<string,unknown>[]).map(c=>{
    const id=String(c.id),qiymat=Object.hasOwn(a,id)?a[id]:undefined,javob=typeof qiymat==='string'?qiymat:'';
    const mos=!!javob.trim()&&solishtir(javob,(c.acceptedAnswers as unknown[]).filter((a):a is string=>typeof a==='string'));
    return {id,label:String(c.label??''),maksimal:Number(c.points),ball:mos?Number(c.points):0,mos};
  });
  return {ball:round(bandlar.reduce((s,b)=>s+b.ball,0)),maksimal,bandlar};
}
/** Faqat server baholagan natijadagi snapshot. Mijoz javobidan ball olinmaydi. */
export function yozmaAvtoBahoniOl(evaluations:unknown,id:string):YozmaAvtoBaho|null {
  const e=Array.isArray(evaluations)?evaluations.find(e=>object(e)&&e.questionId===id):null;
  const a=object(e)?e.yozmaAvto:null;
  return object(a)&&typeof a.ball==='number'&&Number.isFinite(a.ball)&&typeof a.maksimal==='number'&&a.ball>=0&&a.ball<=a.maksimal&&Array.isArray(a.bandlar)?a as YozmaAvtoBaho:null;
}

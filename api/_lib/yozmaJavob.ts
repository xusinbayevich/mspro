/** Yozilgan javob yordamchi kalit bilan solishtiriladi; bu yakuniy ekspert bahosi emas. */
export type YozmaJavob = {yozmaJavoblar?:Record<string,string>;yozmaMatn?:string;yozmaYechimlar?:Record<string,string>;yozmaYechim?:string};
export type YozmaTekshiruv = {bandlar:{id:string;label:string;title:string;javob:string;kalit:string[];mos:boolean|null;yechim?:string}[];matn:string;yechim?:string;avtomatik?:import('./yozmaAvto').YozmaAvtoBaho};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export function yozmaJavobniOl(answer:unknown):YozmaJavob {
  if(!object(answer))return {};
  const yozmaJavoblar=Object.fromEntries(object(answer.conditionAnswers)?Object.entries(answer.conditionAnswers)
    .filter(([id,v])=>id.length<=160&&typeof v==='string'&&v.trim()).map(([id,v])=>[id,(v as string).slice(0,8000)]):[]);
  const text=typeof answer.textAnswer==='string'?answer.textAnswer.trim().slice(0,8000):'';
  const yechimlar=Object.fromEntries(object(answer.conditionSolutions)?Object.entries(answer.conditionSolutions).filter(([id,v])=>id.length<=120&&!['__proto__','prototype','constructor'].includes(id)&&typeof v==='string'&&v.trim()).map(([id,v])=>[id,(v as string).slice(0,8000)]):[]);
  const yechim=typeof answer.solutionText==='string'?answer.solutionText.trim().slice(0,8000):'';
  return {...(Object.keys(yozmaJavoblar).length?{yozmaJavoblar}:{}),...(text&&!/^Yozma ish surati yuklangan$/i.test(text)?{yozmaMatn:text}:{}),...(Object.keys(yechimlar).length?{yozmaYechimlar:yechimlar}:{}),...(yechim?{yozmaYechim:yechim}:{})};
}
export function yozmaJavobBormi(e:unknown):boolean {
  return object(e)&&(!!(typeof e.yozmaMatn==='string'&&e.yozmaMatn.trim())||
    (object(e.yozmaJavoblar)&&Object.values(e.yozmaJavoblar).some(v=>typeof v==='string'&&!!v.trim()))||
    (typeof e.yozmaYechim==='string'&&!!e.yozmaYechim.trim())||
    (object(e.yozmaYechimlar)&&Object.values(e.yozmaYechimlar).some(v=>typeof v==='string'&&!!v.trim())));
}
export function yozmaBahoniOl(evaluations:unknown,id:string):YozmaJavob {
  const e=Array.isArray(evaluations)?evaluations.find(e=>object(e)&&e.questionId===id):null;
  return object(e)?{yozmaJavoblar:object(e.yozmaJavoblar)?e.yozmaJavoblar as Record<string,string>:undefined,yozmaMatn:typeof e.yozmaMatn==='string'?e.yozmaMatn:undefined,yozmaYechimlar:object(e.yozmaYechimlar)?e.yozmaYechimlar as Record<string,string>:undefined,yozmaYechim:typeof e.yozmaYechim==='string'?e.yozmaYechim:undefined}:{};
}
export function yozmaKalitniSolishtir(q:unknown,e: YozmaJavob,solishtir:(javob:string,kalit:string[])=>boolean):YozmaTekshiruv {
  const conditions=object(q)&&Array.isArray(q.conditions)&&q.conditions.length?q.conditions:
    object(q)&&Array.isArray(q.acceptedAnswers)&&q.acceptedAnswers.length?[{id:q.id,label:'',title:q.text,acceptedAnswers:q.acceptedAnswers}]:[];
  return {matn:e.yozmaMatn??'',...(e.yozmaYechim?{yechim:e.yozmaYechim}:{}),bandlar:conditions.filter(object).map(c=>{
    const id=String(c.id??''),kalit=Array.isArray(c.acceptedAnswers)?c.acceptedAnswers.filter((v):v is string=>typeof v==='string'&&!!v.trim()):[];
    const qiymat=object(q)&&Array.isArray(q.conditions)&&q.conditions.length?e.yozmaJavoblar?.[id]:e.yozmaMatn,javob=typeof qiymat==='string'?qiymat:'';
    return {id,label:String(c.label??''),title:String(c.title??''),javob,kalit,mos:kalit.length?solishtir(javob,kalit):null,...(e.yozmaYechimlar?.[id]?{yechim:e.yozmaYechimlar[id]}:{})};
  })};
}

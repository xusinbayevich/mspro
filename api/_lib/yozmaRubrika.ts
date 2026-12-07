/** Foydalanuvchi yuborgan MS2025 jadvallari: Kimyo 6–9, Biologiya 10–13-betlar. */
import type {YozmaBaholashAsosi,YozmaBandKiritish} from './yozmaBandBaho.js';
export type Oraliq=readonly [number,number];
type Katak={m:Oraliq;a:Oraliq};
export type RubrikaTuri='umumiy'|'organik'|'anorganik'|'tahlil'|'biologiya';
export type RubrikaJadvali={turi:RubrikaTuri;nom:string;fan:string;raqam:number;soni:number;maksimal:number;mJami:Oraliq;aJami:Oraliq;sahifa:number;bandlar:Katak[]};
export type RubrikaBand={bandId:string;label:string;title:string;mMaks:number;aMaks:number;mIzoh:string;aIzoh:string};
export type YozmaRubrika={id:string;manba:'MS2025';fan:string;raqam:number;turi:RubrikaTuri;nom:string;sahifa:number;maksimal:number;bandlar:RubrikaBand[];tasdiqlagan:string;tasdiqlanganAt:string};
export type RubrikaHolati={jadvallar:RubrikaJadvali[];tasdiqlangan:YozmaRubrika|null;qotirilgan:boolean};
const zero:Oraliq=[0,0],r=(min:number,max=min):Oraliq=>[min,max],m=(min:number,max=min):Katak=>({m:r(min,max),a:zero}),a=(min:number,max=min):Katak=>({m:zero,a:r(min,max)});
const ma=(mn:number,mx:number,an:number,ax:number):Katak=>({m:r(mn,mx),a:r(an,ax)});
export const YOZMA_RUBRIKA_JADVALLARI:RubrikaJadvali[]=[];
const add=(fan:string,raqam:number,turi:RubrikaTuri,nom:string,maksimal:number,sahifa:number,mJami:Oraliq,aJami:Oraliq,bandlar:Katak[])=>YOZMA_RUBRIKA_JADVALLARI.push({fan,raqam,turi,nom,maksimal,sahifa,mJami,aJami,soni:bandlar.length,bandlar});
for(const raqam of [41,43])for(const soni of [3,4,5]){
 const rows=[ma(soni===3?7:6,soni===3?10:8,3,5),ma(soni===5?1:2,4,1,3),ma(2,5,2,4)];
 if(soni>=4)rows.push(ma(soni===5?1:2,4,1,3));if(soni===5)rows.push(ma(2,5,1,2));
 add('Kimyo',raqam,raqam===41?'umumiy':'anorganik',raqam===41?'Umumiy kimyo':'Anorganik kimyo',25,raqam===41?6:8,r(13,15),r(10,12),rows);
}
add('Kimyo',42,'organik','Organik kimyo',25,7,r(25),zero,[m(11,13),m(8,10),m(3,5)]);
add('Kimyo',42,'organik','Organik kimyo',25,7,r(25),zero,[m(11,13),m(8,10),m(2,3),m(2,3)]);
add('Kimyo',42,'organik','Organik kimyo',25,7,r(25),zero,Array.from({length:7},()=>m(3,5)));
add('Kimyo',43,'tahlil','Kimyoviy tahlil',25,9,r(22,23),r(2,3),[ma(11,13,2,3),m(5,7),m(3,5)]);
add('Kimyo',43,'tahlil','Kimyoviy tahlil',25,9,r(23,25),r(1,2),[ma(8,11,1,2),m(2,5),m(7,10),m(2,4)]);
add('Kimyo',43,'tahlil','Kimyoviy tahlil',25,9,r(23,25),r(1,2),[ma(6,8,1,2),m(4,6),m(2,4),m(2,4),m(3,5)]);
add('Biologiya',41,'biologiya','Umumbiologik qonuniyatlar',30,10,r(12,15),r(15,18),[m(12,15),a(3,6),a(3,6),a(3,6)]);
add('Biologiya',41,'biologiya','Umumbiologik qonuniyatlar',30,10,r(12,15),r(15,18),[m(3,5),m(8,12),a(3,6),a(3,6),a(3,6)]);
add('Biologiya',41,'biologiya','Umumbiologik qonuniyatlar',30,10,r(12,15),r(15,18),[m(2,4),m(8,10),a(3,6),a(3,5),a(3,5),a(3,5)]);
add('Biologiya',42,'biologiya','Umumbiologik qonuniyatlar',35,11,r(15,18),r(17,20),[m(4,6),m(8,12),a(3,6),a(3,6),a(3,6)]);
add('Biologiya',42,'biologiya','Umumbiologik qonuniyatlar',35,11,r(15,18),r(17,20),[m(3,6),m(8,12),a(3,6),a(3,6),a(3,6),a(3,6)]);
add('Biologiya',42,'biologiya','Umumbiologik qonuniyatlar',35,11,r(15,18),r(17,20),[m(1,3),m(3,5),m(8,10),a(3,5),a(3,5),a(3,5),a(3,5)]);
add('Biologiya',43,'biologiya','Umumbiologik qonuniyatlar',10,12,r(4,6),r(4,6),[m(4,6),a(2,4),a(2,4)]);
add('Biologiya',43,'biologiya','Umumbiologik qonuniyatlar',10,12,r(4,6),r(4,6),[m(3,6),a(1,3),a(1,3),a(1,3)]);
add('Biologiya',43,'biologiya','Umumbiologik qonuniyatlar',10,12,r(4,6),r(4,6),[m(1,3),m(2,4),a(1,2),a(1,2),a(1,2)]);
export function rubrikaJadvallari(fan:string,raqam:number,soni:number){
 return YOZMA_RUBRIKA_JADVALLARI.filter(j=>fan.toLowerCase().includes(j.fan.toLowerCase())&&j.raqam===raqam&&j.soni===soni);
}
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const ichida=(v:unknown,[min,max]:Oraliq):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=min&&v<=max;
/** Maksimumlar jadvallardan tanlanadi; bu yerda o‘quvchining olingan bali tanlanmaydi. */
export function rubrikaTaqsimoti(raw:unknown,j:RubrikaJadvali,asos:YozmaBaholashAsosi):{xato:string;bandlar?:never}|{xato:null;bandlar:RubrikaBand[]}{
 if(j.maksimal!==asos.maksimal||!Array.isArray(raw)||raw.length!==j.soni||raw.length!==asos.bandlar.length)return {xato:'Mezon topshiriq va bandlar soniga mos emas.'};
 const bandlar:RubrikaBand[]=[];const ids=new Set<string>();
 for(let i=0;i<asos.bandlar.length;i++){
  const b=raw.find(b=>object(b)&&b.bandId===asos.bandlar[i].id),c=asos.bandlar[i],limit=j.bandlar[i];
  if(!object(b)||ids.has(String(b.bandId)))return {xato:'Har bir band mezonini bir marta kiriting.'};ids.add(String(b.bandId));
  if(!ichida(b.mMaks,limit.m)||!ichida(b.aMaks,limit.a))return {xato:`${c.label}) Maksimumlar MS2025 jadvalidagi M ${limit.m.join('–')}, A ${limit.a.join('–')} oralig‘idan tanlansin.`};
  for(const k of ['mIzoh','aIzoh'])if(b[k]!==undefined&&(typeof b[k]!=='string'||(b[k] as string).length>1500))return {xato:'Mezon izohi 1500 belgigacha bo‘lsin.'};
  bandlar.push({bandId:c.id,label:c.label,title:c.title,mMaks:b.mMaks,aMaks:b.aMaks,mIzoh:typeof b.mIzoh==='string'?b.mIzoh.trim():'',aIzoh:typeof b.aIzoh==='string'?b.aIzoh.trim():''});
 }
 const M=bandlar.reduce((s,b)=>s+b.mMaks,0),A=bandlar.reduce((s,b)=>s+b.aMaks,0);
 if(!ichida(M,j.mJami)||!ichida(A,j.aJami)||M+A!==j.maksimal)return {xato:`Mezon jami ${j.maksimal}; M jami ${j.mJami.join('–')}, A jami ${j.aJami.join('–')} bo‘lsin.`};
 return {xato:null,bandlar};
}
export function rubrikaMos(r:YozmaRubrika,asos:YozmaBaholashAsosi){return r.maksimal===asos.maksimal&&r.bandlar.length===asos.bandlar.length&&r.bandlar.every((b,i)=>b.bandId===asos.bandlar[i].id);}
/** Tasdiqlangan maksimumlar yuborilgan baholash shakli bilan aynan bir xil bo‘lsin. */
export function rubrikaBahoXatosi(raw:unknown,r:YozmaRubrika):string|null{
 if(!Array.isArray(raw)||raw.length!==r.bandlar.length)return 'Barcha bandlarni tasdiqlangan mezon bo‘yicha baholang.';
 for(const b of r.bandlar){const input=raw.find(c=>object(c)&&c.bandId===b.bandId);if(!object(input)||input.mMaks!==b.mMaks||input.aMaks!==b.aMaks)return 'Maksimumlarni baholash vaqtida o‘zgartirib bo‘lmaydi. Tasdiqlangan mezondan foydalaning.';}
 return null;
}
/** Jadval ichidagi yaroqli taklif. Ustoz tasdiqlamaguncha umumiy mezon bo‘lmaydi. */
export function rubrikaTaklifi(j:RubrikaJadvali,asos:YozmaBaholashAsosi):RubrikaBand[]{
 const selected:RubrikaBand[]=[];
 function solve(i:number,M:number,A:number):boolean{
  if(M>j.mJami[1]||A>j.aJami[1]||M+A>j.maksimal)return false;
  if(i===j.soni)return ichida(M,j.mJami)&&ichida(A,j.aJami)&&M+A===j.maksimal;
  const b=asos.bandlar[i],c=j.bandlar[i];
  const ms=Array.from({length:c.m[1]-c.m[0]+1},(_,k)=>c.m[0]+k),as=Array.from({length:c.a[1]-c.a[0]+1},(_,k)=>c.a[0]+k);
  ms.sort((x,y)=>Math.abs(x-(b.mMaks??c.m[0]))-Math.abs(y-(b.mMaks??c.m[0])));as.sort((x,y)=>Math.abs(x-(b.aMaks??c.a[0]))-Math.abs(y-(b.aMaks??c.a[0])));
  for(const mMaks of ms)for(const aMaks of as){selected[i]={bandId:b.id,label:b.label,title:b.title,mMaks,aMaks,mIzoh:b.mIzoh??'',aIzoh:b.aIzoh??''};if(solve(i+1,M+mMaks,A+aMaks))return true;}return false;
 }
 return solve(0,0,0)?selected:[];
}
export type RubrikaliBandKiritish=YozmaBandKiritish&{izoh?:string;dalil?:'yechim'|'faqat_javob'|'bosh'};

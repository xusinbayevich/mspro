import {test} from 'node:test';
import assert from 'node:assert/strict';
import {yozmaYakuniniHisobla,sertifikatYakuniniOl,YOZMA_YAKUN_USULI} from '../api/_lib/sertifikatYakun.ts';
import {natijaMatni} from '../api/_lib/telegramMatn.ts';
import {natijaQiymati,natijaBallYorligi} from '../src/utils/natijaBalli.ts';
import {raschEksportQatorlari,raschExcelQatorlari} from '../src/lib/raschEksport.ts';
import {bestAttempt} from '../src/utils/quizStats.ts';
import {resultForStudent} from '../api/_lib/grade.ts';
const yozma={fan:'Biologiya',ball:57.5,maksimal:75,baholanmagan:0,topshiriqlar:[],yakuniyBall:null,yakuniyDaraja:null};
const rasch={ball:65.94,daraja:'A',taxminiy:false,shkala:'t-v2',togriBand:30,jamiBand:40};
const ready=(t=65.94,w=57.5)=>({rasch:{...rasch,ball:t},yozma:yozmaYakuniniHisobla({...yozma,ball:w},{...rasch,ball:t})});
test('Rasch + yozma: 65.94 va 57.5 natijadan 61.72 B+ chiqadi',()=>{
 const r=ready();assert.equal(r.yozma.yakuniyUsul,YOZMA_YAKUN_USULI);
 assert.deepEqual(sertifikatYakuniniOl(r),{ball:61.72,daraja:'B+',taxminiy:false,testBall:65.94,yozmaBall:57.5});
 assert.equal(natijaQiymati({...r,quizType:'milliy_sertifikat',percentage:99,timeSpentSeconds:1,totalEarnedPoints:99}),61.72);
 assert.match(natijaBallYorligi({...r,percentage:99,timeSpentSeconds:1,totalEarnedPoints:99}),/61.72.*B\+/);
});
for(const [t,w,ball,grade]of [[65,65,65,'A'],[70,70,70,'A+'],[60,60,60,'B+'],[55,55,55,'B'],[50,50,50,'C+'],[46,46,46,'C'],[0,0,0,null],[90,75,82.5,'A+']])test(`Chegara: (${t}+${w})/2 = ${ball}, ${grade}`,()=>{
 const r=ready(t,w);assert.equal(r.yozma.yakuniyBall,ball);assert.equal(r.yozma.yakuniyDaraja,grade);
});
test('Eski e’lon, kutilayotgan ish, noto‘g‘ri yoki soxtalashtirilgan final ochilmaydi',()=>{
 assert.equal(sertifikatYakuniniOl({rasch,yozma}),null);
 for(const r of [{...ready(),natijaKutilmoqda:true},{...ready(),yozma:{...ready().yozma,baholanmagan:1}},{...ready(),yozma:{...ready().yozma,yakuniyBall:NaN}},{...ready(),yozma:{...ready().yozma,yakuniyBall:99}},{...ready(),rasch:{...rasch,sabab:'yetarli emas'}}])assert.equal(sertifikatYakuniniOl(r),null);
 for(const ball of [-1,76,NaN,Infinity])assert.equal(yozmaYakuniniHisobla({...yozma,ball},rasch).yakuniyBall,null);
 const tax=yozmaYakuniniHisobla(yozma,{...rasch,taxminiy:true});assert.equal(tax.yakuniyDaraja,null);assert.equal(sertifikatYakuniniOl({rasch:{...rasch,taxminiy:true},yozma:tax}).daraja,null);
});
test('Telegram umumiy bahoni va ikkala komponentni beradi; kutishda hech qaysi ball yo‘q',()=>{
 const r=ready();const text=natijaMatni({...r,quizTitle:'Sinov'});assert.match(text,/61.72/);assert.match(text,/B\+/);assert.match(text,/65.94/);assert.match(text,/57.5/);
 const pending=natijaMatni({...r,natijaKutilmoqda:true});assert.doesNotMatch(pending,/61.72|65.94|57.5|B\+/);
});
test('Excel umumiy baho bo‘yicha tartiblanadi, Rasch ustuni alohida saqlanadi',()=>{
 const rows=[{...ready(75,20),resultId:'a',ism:'A',guruh:'G',urinish:1,xomBall:20,maxBall:100},{...ready(65,75),resultId:'b',ism:'B',guruh:'G',urinish:1,xomBall:10,maxBall:100}];
 const out=raschEksportQatorlari(rows,'Biologiya',true);assert.equal(out[0].resultId,'b');assert.equal(out[0].yakuniyBall,70);assert.equal(out[0].ball,65);
 assert.equal(raschExcelQatorlari(out)[0]['Umumiy daraja'],'A+');
});
test('Eng yaxshi urinish xom foizga emas, milliy yakuniy ballga qaraydi',()=>{
 const row=(id,t,w,percentage)=>({id,...ready(t,w),quizType:'milliy_sertifikat',percentage,totalEarnedPoints:percentage,timeSpentSeconds:30,completedAt:'2026-11-01T00:00:00Z'});
 assert.equal(bestAttempt([row('xom-yuqori',75,20,95),row('yakun-yuqori',65,75,50)]).id,'yakun-yuqori');
});

for(const mode of ['mashq','imtihon'])test(`Kechikkan yozma ${mode}: eski Rasch mavjud bo‘lsa ham baholash tugamaguncha ball ochilmaydi`,()=>{
 const r=resultForStudent({id:'late',quizId:'bio',quizType:'milliy_sertifikat',milliyRejim:mode,rasch,yozma:{...yozma,ball:null,baholanmagan:1}},'closed',false);
 assert.equal(r.natijaKutilmoqda,true);
 assert.equal(r.rasch,undefined);
 assert.equal(r.yozma,undefined);
 assert.equal(r.answersReleased,false);
 assert.deepEqual(r.evaluations,[]);
});

import test from 'node:test';import assert from 'node:assert/strict';
import {yozmaJavobniOl,yozmaJavobBormi,yozmaKalitniSolishtir} from '../api/_lib/yozmaJavob.ts';
import {gradeQuiz,isAnswerAccepted,stripAnswers,resultForStudent} from '../api/_lib/grade.ts';
import {yozmaNatija} from '../api/_lib/yozmaMezon.ts';
import {raschHisobla,raschNatijaniTekshir} from '../api/_lib/rasch.ts';
import {raschOlchovBilanTekshir} from '../api/_lib/raschNatijalar.ts';
import {javobXatosi,javoblarniTozala} from '../api/_lib/javoblar.ts';

const q={id:'w41',yozmaRaqam:41,type:'open_ended',text:'Yechimni asoslang.',points:25,conditions:[{id:'a',label:'A',title:'Birinchi band',points:0,acceptedAnswers:['2','2,0']},{id:'b',label:'B',title:'Ikkinchi band',points:0,acceptedAnswers:['3']}]};
test('yozma yechimlar sessiya, topshirish va ustoz ko‘rigida javobdan alohida qoladi',()=>{
 const answer={questionId:'w41',conditionAnswers:{a:'2'},conditionSolutions:{a:'Usul: tenglama tuzildi.\nHisob: 4/2 = 2',b:'Faqat yechim bosqichlari'},solutionText:'Umumiy asoslash'};
 assert.equal(javobXatosi({w41:answer}),null);
 const safe=javoblarniTozala({w41:answer});assert.equal(safe.w41.conditionSolutions.a,answer.conditionSolutions.a);
 const r=gradeQuiz({quiz:{id:'q',quizType:'milliy_sertifikat',subject:'Biologiya',questions:[{...q,points:30}]},answers:safe,studentName:'Suniy',timeSpentSeconds:1,resultId:'sinov'});
 const ev=r.evaluations[0];assert.equal(ev.yozmaYechimlar.a,answer.conditionSolutions.a);assert.equal(ev.yozmaYechim,'Umumiy asoslash');assert.equal(r.totalEarnedPoints,0);
 const t=yozmaKalitniSolishtir(q,ev,isAnswerAccepted);assert.equal(t.bandlar[0].javob,'2');assert.equal(t.bandlar[0].yechim,answer.conditionSolutions.a);assert.equal(t.bandlar[0].mos,true);
 assert.equal(t.bandlar[1].javob,'');assert.equal(t.bandlar[1].mos,false);assert.equal('ball' in t,false);
 assert.equal(JSON.stringify(resultForStudent({...r,quizType:'milliy_sertifikat',milliyRejim:'imtihon'},'published')).includes('Umumiy asoslash'),false);
 assert.equal(yozmaJavobBormi(yozmaJavobniOl({conditionSolutions:{a:'Asoslash bor'}})),true);
 assert.equal(yozmaJavobBormi(yozmaJavobniOl({solutionText:'Asoslash bor'})),true);
 assert.equal(yozmaJavobBormi(yozmaJavobniOl({conditionSolutions:{a:'  '}})),false);
});
test('yozma yechimda uzunlik, tur va prototip kalitlari serverda tekshiriladi',()=>{
 assert.ok(javobXatosi({w41:{solutionText:'x'.repeat(8001)}}));
 assert.ok(javobXatosi({w41:{conditionSolutions:{a:'x'.repeat(8001)}}}));
 assert.ok(javobXatosi({w41:{conditionSolutions:{a:22}}}));
 assert.ok(javobXatosi({w41:{conditionSolutions:{constructor:'x'}}}));
 assert.deepEqual(javoblarniTozala({w41:{conditionSolutions:{constructor:'x',a:'usul'},solutionText:'x'.repeat(9000)}}).w41.conditionSolutions,{a:'usul'});
 assert.equal(javoblarniTozala({w41:{solutionText:'x'.repeat(9000)}}).w41.solutionText.length,8000);
});
test('yozma matn va bandlar saqlanadi; rasm holat belgisi javob hisoblanmaydi',()=>{
 assert.equal(yozmaJavobBormi(yozmaJavobniOl({textAnswer:'Yozma ish surati yuklangan'})),false);
 const a=yozmaJavobniOl({textAnswer:'Asoslash',conditionAnswers:{a:'2.0',b:'4',bad:77}});
 assert.equal(yozmaJavobBormi(a),true);assert.deepEqual(a.yozmaJavoblar,{a:'2.0',b:'4'});assert.equal(a.yozmaMatn,'Asoslash');
});
test('muqobil kalit bilan solishtirish ballni avtomatik belgilamaydi',()=>{
 const answer=yozmaJavobniOl({conditionAnswers:{a:'2.0',b:'4'}}),t=yozmaKalitniSolishtir(q,answer,isAnswerAccepted);
 assert.deepEqual(t.bandlar.map(b=>b.mos),[true,false]);assert.equal('ball'in t,false);
 const r=gradeQuiz({quiz:{id:'q',quizType:'milliy_sertifikat',subject:'Kimyo',questions:[q]},answers:{w41:{type:'open_ended',conditionAnswers:{a:'2.0',b:'4'}}},studentName:'Suniy',timeSpentSeconds:1,resultId:'sinov'});
 assert.equal(r.totalEarnedPoints,0);assert.equal(r.evaluations[0].yozmaJavoblar.a,'2.0');assert.equal(r.evaluations[0].conditionEvaluations,undefined);
});
test('kalit o‘quvchi savolida ko‘rinmaydi; baholanmagan ish natijani kutishga qo‘yadi',()=>{
 const safe=stripAnswers(q);assert.equal(JSON.stringify(safe).includes('acceptedAnswers'),false);
 const yozma=yozmaNatija('Kimyo',[{questionId:'w41',raqam:41,maksimal:25,ball:null,rasmlarSoni:0,javobBor:true}]);
 assert.equal(yozma.baholanmagan,1);assert.equal(yozma.ball,null);
 assert.equal(resultForStudent({id:'r',yozma,totalEarnedPoints:100},'closed').natijaKutilmoqda,true);
 const done=yozmaNatija('Kimyo',[{questionId:'w41',raqam:41,maksimal:25,ball:17,rasmlarSoni:0,javobBor:true}]);assert.equal(done.ball,17);assert.equal(done.baholanmagan,0);
});
test('bo‘sh yozma ish 0; kalitsiz band tekshiruv natijasini o‘ylab topmaydi',()=>{
 assert.equal(yozmaNatija('Kimyo',[{questionId:'w41',raqam:41,maksimal:25,ball:null,rasmlarSoni:0}]).ball,0);
 assert.equal(yozmaKalitniSolishtir({conditions:[{id:'constructor',label:'A'}]}, {},isAnswerAccepted).bandlar[0].mos,null);
 assert.equal(yozmaKalitniSolishtir({id:'w',text:'Hisoblang',acceptedAnswers:['0.5','1/2']},{yozmaMatn:'1/2'},isAnswerAccepted).bandlar[0].mos,true);
});
test('20 ta bir xil past natijada ham sun’iy 50/C+ hosil bo‘lmaydi',()=>{
 const input=Array.from({length:20},(_,i)=>({id:'r'+i,oquvchi:'s'+i,vaqt:'2026-10-22',evaluations:Array.from({length:55},(_,j)=>({questionId:'q'+j,isCorrect:j<5}))}));
 const r=raschHisobla(input);assert.ok(Object.values(r.baholar).every(b=>b.ball===null&&b.daraja===null));
 const old=raschNatijaniTekshir({ball:50,daraja:'C+',taxminiy:true});assert.equal(old.daraja,null);
 assert.equal(resultForStudent({rasch:{ball:50,daraja:'C+',taxminiy:true}},'closed').rasch.daraja,null);
 const legacy=raschOlchovBilanTekshir({ball:50,daraja:'C+',theta:0,taxminiy:false,togriBand:5,jamiBand:55},{qiyinliklar:{a:0,b:1},tafovut:0,ortacha:0,qatnashchilar:25,bandlar:55,taxminiy:false});
 assert.equal(legacy.ball,null);assert.equal(legacy.daraja,null);
});

import test from 'node:test';import assert from 'node:assert/strict';
import {yozmaAvtoXatosi,yozmaAvtomatikBahola} from '../api/_lib/yozmaAvto.ts';
import {gradeQuiz,isAnswerAccepted,stripAnswers} from '../api/_lib/grade.ts';
import {validateQuiz} from '../api/_lib/quizValidation.ts';
import {parseBiologiyaDocx} from '../src/lib/docx/milliy/biologiya.ts';
import {matndanDocx} from '../src/lib/docx/buildTemplateDocx.ts';
const q={id:'w',yozmaRaqam:41,yozmaBaholash:'javob',type:'open_ended',text:'Hisoblang',points:30,conditions:[15,5,5,5].map((points,i)=>({id:'c'+i,label:'ABCD'[i],title:'Band',points,acceptedAnswers:['0.5','1/2']}))};
test('Biologiya bandlari noteng vazn va muqobil kalit bilan baholanadi',()=>{
 const r=yozmaAvtomatikBahola(q,{c0:'1/2',c1:'1',c2:'',c3:'0,5'},30,isAnswerAccepted);
 assert.equal(r.ball,20);assert.deepEqual(r.bandlar.map(b=>b.ball),[15,0,0,5]);assert.equal(JSON.stringify(r).includes('acceptedAnswers'),false);
});
test('yozma avtomatik mezonda vazn, yig‘indi, kalit va id tekshiriladi',()=>{
 assert.equal(yozmaAvtoXatosi(q,30),null);
 for(const points of [-1,0,Infinity,'5',31])assert.ok(yozmaAvtoXatosi({...q,conditions:[{...q.conditions[0],points}]},30));
 assert.match(yozmaAvtoXatosi({...q,conditions:q.conditions.slice(1)},30),/jami/);
 assert.match(yozmaAvtoXatosi({...q,conditions:[{...q.conditions[0],acceptedAnswers:[]}]},30),/kalit/);
 assert.match(yozmaAvtoXatosi({...q,conditions:[q.conditions[0],q.conditions[0]]},30),/identifikator/);
});
test('avto ball serverda snapshot qilinadi, yozma Rasch va test xom balliga qo‘shilmaydi',()=>{
 const r=gradeQuiz({quiz:{id:'q',quizType:'milliy_sertifikat',subject:'Biologiya',questions:[q]},answers:{w:{conditionAnswers:{c0:'0.5'},yozmaAvto:{ball:9999}}},studentName:'Suniy',resultId:'r',timeSpentSeconds:1});
 assert.equal(r.totalEarnedPoints,0);assert.equal(r.maxPoints,0);assert.equal(r.evaluations[0].yozmaAvto.ball,15);assert.equal(r.evaluations[0].conditionEvaluations,undefined);
 const safe=stripAnswers(q);assert.equal(safe.yozmaBaholash,'javob');assert.equal(JSON.stringify(safe).includes('acceptedAnswers'),false);
 const manual=gradeQuiz({quiz:{id:'q',quizType:'milliy_sertifikat',subject:'Biologiya',questions:[{...q,yozmaBaholash:'ustoz'}]},answers:{w:{conditionAnswers:{c0:'0.5'}}},studentName:'Suniy',resultId:'r',timeSpentSeconds:1});
 assert.equal(manual.evaluations[0].yozmaAvto,undefined);
});
test('chop etishda noto‘g‘ri avtomatik mezon rad, qoralamada sozlash mumkin',()=>{
 const quiz={id:'q',title:'Namuna',subject:'Biologiya',quizType:'milliy_sertifikat',questions:[{...q,conditions:q.conditions.slice(1)}]};
 assert.match(validateQuiz(quiz,true),/Bandlar jami/);assert.equal(validateQuiz(quiz,false),null);assert.equal(validateQuiz({...quiz,questions:[q]},true),null);
});
test('Word [ball=] vaznlari va o‘nli vergul saqlanadi, shartda marker qolmaydi',async()=>{
 const r=await parseBiologiyaDocx(await matndanDocx('Test nomi: Band\nFan: Biologiya\n41. Masala\nA) [ball=15] Shart\n* 1/2\nB) [ball=4,5] Ikkinchi\n* 2'),{toliqVariant:false});
 assert.equal(r.ok,true,JSON.stringify(r.issues));assert.deepEqual(r.questions.filter(q=>q.partLabel).map(q=>q.bandPoints),[15,4.5]);
 assert.equal(JSON.stringify(r.questions.filter(q=>q.partLabel).map(q=>q.content)).includes('ball='),false);
});

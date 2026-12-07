import {test} from 'node:test';
import assert from 'node:assert/strict';
import {natijaMatni} from '../api/_lib/telegramMatn.ts';
import {ulashishMatni} from '../src/lib/ulashishMatni.ts';
const result={id:'wait',quizId:'q',quizType:'milliy_sertifikat',studentName:'Suniy',quizTitle:'Suniy sinov',completedAt:'2026-11-01T00:00:00Z',quizStatus:'published',natijaKutilmoqda:true,percentage:99,maxPoints:100,totalEarnedPoints:99,totalQuestions:45,evaluations:[{isCorrect:true,questionText:'SECRET_ANSWER'}],rasch:{ball:89.1,daraja:'A+',shkala:'t-v2',taxminiy:false}};
test('Biologiya ulashish matnida Rasch va yozma ball qo‘shib yuborilmaydi',()=>{
 const text=ulashishMatni({toplangan:0,jami:0,foiz:0,testNomi:'Bio',rasch:result.rasch,yozma:{ball:57.5,maksimal:75,baholanmagan:0}});
 assert.match(text,/test qismi: 89.1 \(Rasch\)/);assert.match(text,/57.5 \/ 75/);assert.doesNotMatch(text,/A\+ daraja|146.6/);
 const pending=ulashishMatni({toplangan:0,jami:0,foiz:0,testNomi:'Bio',rasch:result.rasch,yozma:{ball:null,maksimal:75,baholanmagan:1}});assert.doesNotMatch(pending,/89.1|A\+/);
});
test('Biologiya Telegram xabarida ham test qismi va yozma ish alohida',()=>{
 const text=natijaMatni({quizTitle:'Bio',natijaFaqatRasch:true,rasch:result.rasch,yozma:{ball:57.5,maksimal:75,baholanmagan:0}});
 assert.match(text,/Test qismi \(1–40\)/);assert.match(text,/Test qismi darajasi/);assert.match(text,/57.5 \/ 75/);
 const pending=natijaMatni({...result,natijaFaqatRasch:true});assert.doesNotMatch(pending,/89.1|A\+/);
});

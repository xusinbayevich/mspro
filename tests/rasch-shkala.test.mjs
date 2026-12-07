import assert from 'node:assert/strict';
import {test} from 'node:test';
import {ulashishMatni} from '../src/lib/ulashishMatni.ts';
import {raschBaholash,raschHisobla,raschBallMatni,thetaHisobla} from '../api/_lib/rasch.ts';
import {natijaMatni} from '../api/_lib/telegramMatn.ts';
import {raschEksportQatorlari} from '../src/lib/raschEksport.ts';
import {resultForStudent} from '../api/_lib/grade.ts';

const ev=Array.from({length:10},(_,i)=>({questionId:'q'+i,isCorrect:i<8}));
const bs=Array.from({length:10},(_,i)=>(i-4.5)/3);
const theta=thetaHisobla(8,bs);
const p={qiyinliklar:Object.fromEntries(bs.map((b,i)=>['q'+i,b])),ortacha:theta-3.91,tafovut:1,qatnashchilar:30,bandlar:10,taxminiy:false};

test('Yangi mockda 89.10 saqlanadi; 75 yoki 100 da kesilmaydi',()=>{
  const r=raschBaholash(ev,{...p,shkala:'t-v2'});
  assert.equal(r.ball,89.1);assert.equal(r.daraja,'A+');assert.equal(r.shkala,'t-v2');
  assert.equal(raschBallMatni(r),'89.1');
  const high=raschBaholash(ev,{...p,ortacha:theta-6,shkala:'t-v2'});
  assert.equal(high.ball,110);assert.equal(high.daraja,'A+');
});

test('Eski e’lon JSONi va kech kelgan natija avvalgi hisobda qoladi',()=>{
  const frozen=JSON.parse(JSON.stringify(p));
  for(let correct=0;correct<=10;correct++){
    const e=ev.map((q,i)=>({...q,isCorrect:i<correct}));
    const t=50+10*(thetaHisobla(correct,bs)-p.ortacha)/p.tafovut;
    const old=raschBaholash(e,frozen);
    assert.equal(old.ball,Math.round(Math.min(75,Math.max(0,t))*10)/10);
    assert.equal(old.shkala,undefined);
  }
  assert.equal(raschBallMatni(raschBaholash(ev,frozen)),'75 / 75');
  assert.deepEqual(frozen,p);
});

test('Yangi hisob t-v2, eski o‘lchov avvalgicha; 2 xonali aniqlik',()=>{
  const old=raschBaholash(ev,{...p,shkala:'t-75-v1'});
  assert.equal(old.ball,75);
  const precise=raschBaholash(ev,{...p,ortacha:theta-1.496,shkala:'t-v2'});
  assert.equal(precise.ball,64.96);assert.equal(precise.daraja,'B+');
  const results=[{id:'r',oquvchi:'s',vaqt:'2026-10-31',evaluations:ev}];
  assert.equal(raschHisobla(results).parametrlar.shkala,'t-v2');
  assert.equal(raschHisobla(results,'t-75-v1').parametrlar.shkala,'t-75-v1');
});

test('Yangi shkala Telegram va eksportda 89.10 ni 75 ga tushirmaydi',()=>{
  const r=raschBaholash(ev,{...p,shkala:'t-v2'});
  const text=natijaMatni({natijaFaqatRasch:true,rasch:r});
  assert.match(text,/<b>89.1<\/b>/);assert.doesNotMatch(text,/\/ 75|\/ 100/);
  const [exported]=raschEksportQatorlari([{resultId:'r',ism:'Sinov',guruh:'SINOV',urinish:1,rasch:r,xomBall:80,maxBall:100}],'Matematika');
  assert.equal(exported.ball,89.1);assert.equal(exported.sertifikatFoizi,100);assert.equal(exported.dtm1,104);
  const waiting=natijaMatni({natijaKutilmoqda:true,rasch:r});
  assert.doesNotMatch(waiting,/89.1|A\+/);
});

test('O‘quvchi uchun filtr shkala belgisini saqlaydi, mashq javoblarini ochmaydi',()=>{
  for(const milliyRejim of ['mashq','imtihon']){
    const r=resultForStudent({id:'r',quizType:'milliy_sertifikat',milliyRejim,rasch:raschBaholash(ev,{...p,shkala:'t-v2'}),evaluations:ev,totalQuestions:45},'closed',false,true);
    assert.equal(r.rasch.shkala,'t-v2');assert.equal(r.rasch.ball,89.1);
    if(milliyRejim==='mashq'){assert.deepEqual(r.evaluations,[]);assert.equal(r.answersReleased,false);assert.equal(r.rasch.theta,undefined)}
    else assert.equal(r.answersReleased,true);
  }
});

test('Ulashish matni yangi shkalani ko‘rsatadi',()=>{
  const rasch=raschBaholash(ev,{...p,shkala:'t-v2'});
  const shared=ulashishMatni({testNomi:'Mock',toplangan:0,jami:0,foiz:0,rasch});
  assert.match(shared,/89.1 ball/);assert.doesNotMatch(shared,/\/ 75|\/ 100/);
});

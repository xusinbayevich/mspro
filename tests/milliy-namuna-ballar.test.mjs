import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rasmiyBall,rasmiySavolBalliniQoy} from '../src/lib/milliySertifikat.ts';
const samples=JSON.parse(readFileSync(new URL('./fixtures/uzbmb-namuna-ballari.json',import.meta.url),'utf8'));
for(const fan of ['matematika','fizika'])test(fan+': 45 savolning vazni UZBMB namunasiga mos, a/b alohida, jami 100',()=>{
 const sample=samples[fan];let total=0;
 for(let n=1;n<=45;n++){
  if(n<=35){assert.equal(rasmiyBall(n,fan),sample.closed[n-1],`${n}-savol`);total+=Math.round(sample.closed[n-1]*10);}
  else{
   const q=rasmiySavolBalliniQoy({id:'q'+n,type:'open_ended',conditions:[{id:'a',label:'a',points:99},{id:'b',label:'b',points:99}]},n,fan);
   assert.equal(q.conditions[0].points,sample.a);assert.equal(q.conditions[1].points,sample.b);assert.equal(q.points,3.2);total+=Math.round(q.points*10);
  }
 }
 assert.equal(total/10,100);
});

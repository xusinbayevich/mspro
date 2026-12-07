import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {parseMilliyDocx} from '../src/lib/docx/milliy/index.ts';
import {matndanDocx} from '../src/lib/docx/buildTemplateDocx.ts';
import {gradeQuiz} from '../api/_lib/grade.ts';
const bundle=await build({stdin:{contents:"export {importedQuestionsFromParsed,importKamchiliklari} from './src/utils/questionContent.ts';export {addCondition,removeCondition} from './src/utils/openConditions.ts';",resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser'});
const {importedQuestionsFromParsed,importKamchiliklari,addCondition,removeCondition}=await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);
const parse=async(fan,body)=>parseMilliyDocx(await matndanDocx(`Test nomi: Yakka ochiq sinovi\nFan: ${fan}\n${body}`),fan,{toliqVariant:false});

for(const fan of ['Biologiya','Kimyo']){
 test(`${fan}: yozma bandlar fayldagi sonicha — 20 harfli va 32 raqamli band`,async()=>{
  for(const labels of [Array.from({length:20},(_,i)=>String.fromCharCode(65+i)),Array.from({length:32},(_,i)=>String(i+1))]){
   const r=await parse(fan,'41. Masala.\n'+labels.map((label,i)=>`${label}) ${i+1}-band.\n*${i+1}`).join('\n'));
   assert.equal(r.ok,true,JSON.stringify(r.issues));const q=importedQuestionsFromParsed(r,{})[0];
   assert.equal(q.conditions.length,labels.length);assert.deepEqual(q.conditions.map(c=>c.label),labels);
   if(labels.length===32)assert.equal(addCondition(q.conditions).at(-1).label,'33');
  }
 });
 test(`${fan}: 36–40 savollar shartsiz, muqobil va o‘nli vergul saqlanadi`,async()=>{
  const r=await parse(fan,Array.from({length:5},(_,i)=>`${36+i}. Qiymatni toping.\n*54,25\n*54.25`).join('\n'));
  assert.equal(r.ok,true,JSON.stringify(r.issues));const qs=importedQuestionsFromParsed(r,{});
  assert.equal(qs.length,5);for(const q of qs){assert.equal(q.type,'open_ended');assert.equal(q.conditions?.length??0,0);assert.deepEqual(q.acceptedAnswers,['54,25','54.25']);}
  assert.deepEqual(importKamchiliklari(qs),[]);
  const answers=Object.fromEntries(qs.map(q=>[q.id,{textAnswer:'54,25'}]));
  assert.equal(gradeQuiz({quiz:{id:'q',questions:qs},answers,studentName:'Suniy',resultId:'r',timeSpentSeconds:1}).percentage,100);
 });
 test(`${fan}: 36–40 uchun bandli fayl tushunarli xato bilan rad etiladi`,async()=>{
  const r=await parse(fan,'36. Masala.\na) Birinchi shart.\n*1\nb) Ikkinchi shart.\n*2');
  assert.equal(r.ok,false);assert.ok(r.issues.some(e=>e.level==='error'&&/shartsiz|bitta javob/i.test(e.message)));
 });
 for(const marker of [')','.'])test(`${fan}: 41–43 dagi 1${marker}–4${marker} bandlar savol raqamiga aylanmaydi`,async()=>{
  const text=[41,42,43].map(n=>`${n}. Yozma masala.\n`+Array.from({length:4},(_,i)=>`${i+1}${marker} ${i+1}-band sharti.\n*${10+i}\n*${10+i},0`).join('\n')).join('\n');
  const r=await parse(fan,text);assert.equal(r.ok,true,JSON.stringify(r.issues));const qs=importedQuestionsFromParsed(r,{});
  assert.equal(qs.length,3);assert.deepEqual(qs.map(q=>q.yozmaRaqam),[41,42,43]);
  for(const q of qs){assert.deepEqual(q.conditions.map(c=>c.label),['1','2','3','4']);assert.deepEqual(q.conditions[0].acceptedAnswers,['10','10,0']);assert.equal(q.yozmaBaholash,'ustoz');}
  assert.deepEqual(importKamchiliklari(qs),[]);
  const added=addCondition(qs[0].conditions);assert.deepEqual(added.map(c=>c.label),['1','2','3','4','5']);
  assert.deepEqual(removeCondition(added,2).map(c=>c.label),['1','2','3','4']);
 });
 test(`${fan}: kalit bor, band vazni yo‘q yozma ish ustoz rejimida import bo‘ladi`,async()=>{
  const r=await parse(fan,'41. Yozma masala.\nA) Birinchi shart.\n*10\nB) Ikkinchi shart.\n*20');
  const qs=importedQuestionsFromParsed(r,{});assert.equal(qs[0].yozmaBaholash,'ustoz');
  assert.equal(qs[0].conditions.length,2);assert.deepEqual(importKamchiliklari(qs),[]);
 });
 test(`${fan}: musbat vazn va kalitlar berilsa avtomatik yozma rejim saqlanadi`,async()=>{
  const r=await parse(fan,'41. Yozma masala.\nA) [ball=15] Birinchi shart.\n*10\nB) [ball=15] Ikkinchi shart.\n*20');
  const q=importedQuestionsFromParsed(r,{})[0];assert.equal(q.yozmaBaholash,'ustoz');assert.deepEqual(q.conditions.map(c=>c.points),[15,15]);
 });
}

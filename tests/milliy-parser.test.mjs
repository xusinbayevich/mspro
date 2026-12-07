import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMatematikaDocx} from '../src/lib/docx/milliy/matematika.ts';
import {parseFizikaDocx} from '../src/lib/docx/milliy/fizika.ts';
import {parseBiologiyaDocx} from '../src/lib/docx/milliy/biologiya.ts';
import {parseKimyoDocx} from '../src/lib/docx/milliy/kimyo.ts';
import {parseTarixDocx} from '../src/lib/docx/milliy/tarix.ts';
import {parseMilliyDocx, MILLIY_PARSER_FANLARI} from '../src/lib/docx/milliy/index.ts';
import {milliyShablonDocx, milliyShablonMatni} from '../src/lib/docx/milliy/shablon.ts';
import {fanNamunasiniOl} from '../src/lib/docx/shablonSavollari.ts';
import {matndanDocx} from '../src/lib/docx/buildTemplateDocx.ts';
import {parseTestDocx} from '../src/lib/docx/parseTestDocx.ts';
import {build} from 'esbuild';
import JSZip from 'jszip';
import {gradeQuiz} from '../api/_lib/grade.ts';
const bundle = await build({entryPoints:['src/utils/questionContent.ts'], bundle:true, write:false, format:'esm', platform:'browser'});
const {importedQuestionsFromParsed, softenTitleRequirement, matndanSavollar, importFormulalari} = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`);

const parsers = [['Matematika',parseMatematikaDocx,45],['Fizika',parseFizikaDocx,45],['Biologiya',parseBiologiyaDocx,43],['Kimyo',parseKimyoDocx,43],['Tarix',parseTarixDocx,45]];
const errors = r => r.issues.filter(i => i.level === 'error');
for (const [fan,parse,jami] of parsers) {
  test(`${fan}: alohida parser to'liq Word shablonini o'qiydi`, async () => {
    const bytes = await milliyShablonDocx(fan), r = await parse(bytes);
    assert.equal(r.ok,true,JSON.stringify(errors(r)));
    assert.equal(r.milliyParser,fan.toLocaleLowerCase('uz'));
    const out = importedQuestionsFromParsed(r,{});
    assert.equal(out.length,jami);
    assert.equal(out.slice(0,32).every((q,i)=>q.options.length===4&&q.correctOptionIndex===i%4),true);
    assert.deepEqual(out.slice(0,32).map(q=>q.options[q.correctOptionIndex]),fanNamunasiniOl(fan).yopiq.map(q=>q.javob));
    assert.equal(new Set(out.slice(32,35).map(q=>q.matchingGroupId)).size,1);
    assert.equal(out.slice(32,35).every(q=>q.options.length===6),true);
    if(jami===45)assert.equal(out.slice(35).every(q=>q.conditions.length===2),true);
    else assert.deepEqual(out.filter(q=>q.yozmaRaqam).map(q=>q.yozmaRaqam),[41,42,43]);
    const facade = await parseTestDocx(bytes,{format:'milliy-sertifikat',subject:fan});
    assert.equal(facade.milliyParser,r.milliyParser);
    assert.equal(facade.ok,true,JSON.stringify(errors(facade)));
  });
  test(`${fan}: fan noto'g'ri bo'lsa boshqa parserga jim o'tmaydi`, async () => {
    const text=milliyShablonMatni(fan).replace(`Fan: ${fan}`,'Fan: Boshqa fan');
    const r=await parse(await matndanDocx(text));
    assert.equal(r.ok,false);
    assert.ok(errors(r).some(i=>i.where==='Fan'));
  });
  test(`${fan}: yo'qolgan savol va takror raqam aniqlanadi`, async () => {
    let text=milliyShablonMatni(fan).replace(/^2\. /m,'1. ');
    const r=await parse(await matndanDocx(text));
    assert.ok(errors(r).some(i=>/takrorlangan/.test(i.message)));
    assert.ok(errors(r).some(i=>/Yetishmayotgani: 2/.test(i.message)));
  });
}
test('matematika va fizika a/b qismlari; c yoki b takrori rad etiladi',async()=>{
  for(const [fan,parse] of parsers.slice(0,2)) {
    const text=milliyShablonMatni(fan).replace(/^b\) /m,'c) ');
    const r=await parse(await matndanDocx(text));
    assert.ok(errors(r).some(i=>i.where==='36-savol'&&/Aynan a\)/.test(i.message)));
  }
});
test('moslashtirish xatosi sarlavhani yumshatishda ham saqlanadi',async()=>{
  const text=milliyShablonMatni('Fizika').replace(/^F\) /m,'G) ');
  const r=softenTitleRequirement(await parseFizikaDocx(await matndanDocx(text)));
  assert.equal(r.ok,false);
  assert.ok(errors(r).some(i=>/Moslashtirish/.test(i.message)));
});
test("yopiq savolda to'rtta bo'lsa ham A/B/C/E rad etiladi",async()=>{
  const text=milliyShablonMatni('Matematika').replace(/^D\) /m,'E) ');
  const r=await parseMatematikaDocx(await matndanDocx(text));
  assert.ok(errors(r).some(i=>i.where==='1-savol'&&/A, B, C, D/.test(i.message)));
});
test("biologiya va kimyo: yozma ish kalitsiz o'qiladi, oddiy ochiq javob kaliti esa shart",async()=>{
  for(const [fan,parse] of parsers.filter(p=>p[2]===43)) {
    const kalitlar=fanNamunasiniOl(fan).ochiq[0].bandlar[0].javoblar.map(j=>`* ${j}`).join('\n');
    const text=milliyShablonMatni(fan).replace(kalitlar,'');
    const r=await parse(await matndanDocx(text));
    assert.ok(errors(r).some(i=>i.where.startsWith('36-savol')));
    assert.equal(errors(r).some(i=>/^4[123]-savol/.test(i.where)),false,JSON.stringify(errors(r)));
  }
});
test("faqat bo'lak importi ochiq tanlov bilan; to'liq rejim savollar yo'qolishini ushlaydi",async()=>{
  const bytes=await matndanDocx('Test nomi: Qisman kimyo\nFan: Kimyo\n42. Organik birikmaning yechimini yozing.\na) Usulni asoslang.');
  assert.equal((await parseKimyoDocx(bytes)).ok,false);
  assert.equal((await parseKimyoDocx(bytes,{toliqVariant:false})).ok,true);
});
test("matn/TXT ham tanlangan fan parseridan o'tadi",async()=>{
  const r=await matndanSavollar(milliyShablonMatni('Biologiya'),{format:'milliy-sertifikat',subject:'Biologiya'});
  assert.equal(r.questions.length,43);
  assert.equal(r.questions.filter(q=>q.yozmaRaqam).length,3);
  assert.equal(r.issues.some(i=>i.level==='error'),false,JSON.stringify(r.issues));
});
test("oddiy import erkin, tarix esa alohida fan qoidasida tekshiriladi",async()=>{
  const bytes=await matndanDocx('Test nomi: Sinov\n1. Qaysi javob?\n*A) Bir\nB) Ikki');
  assert.equal((await parseTestDocx(bytes,{format:'aralash',subject:'Fizika'})).ok,true);
  assert.equal((await parseMilliyDocx(bytes,'Tarix')).ok,false);
  assert.equal((await parseMilliyDocx(await milliyShablonDocx('Tarix'),'Tarix')).ok,true);
  assert.ok(MILLIY_PARSER_FANLARI.includes('Kimyo'));
  const missing=await parseMilliyDocx(bytes,'constructor');
  assert.equal(missing.ok,false);
  assert.ok(missing.issues.some(i=>i.where==='Fan'));
});
test("formula va kimyoviy indekslar umumiy DOCX qatlamida yo'qolmaydi",async()=>{
  const bytes=await matndanDocx('Test nomi: Kimyo formula\nFan: Kimyo\n36. H₂SO₄ va $\\frac{1}{2}$ ni izohlang.\n* 1');
  const r=importFormulalari(await parseKimyoDocx(bytes,{toliqVariant:false}));
  assert.equal(r.ok,true,JSON.stringify(errors(r)));
  assert.ok(r.questions[0].content.some(s=>s.kind==='latex'&&s.value.includes('frac')));
  assert.ok(r.questions[0].content.some(s=>s.kind==='text'&&s.value.includes('H₂SO₄')));
});
test("to'rtta parser eski .doc fayliga aniq xabar qaytaradi",async()=>{
  const bytes=new Uint8Array([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]);
  for(const [,parse]of parsers){const r=await parse(bytes);assert.equal(r.legacyDoc,true);assert.equal(r.ok,false);}
});

async function wordParagraf(xml) {
  const zip=await JSZip.loadAsync(await matndanDocx('Test nomi: Satr sinovi'));
  const file=zip.file('word/document.xml');
  zip.file('word/document.xml',(await file.async('string')).replace('</w:body>',`${xml}</w:body>`));
  return zip.generateAsync({type:'uint8array'});
}
test('matematika Word: bir paragrafdagi Shift+Enter A–D variantlarini ajratadi',async()=>{
  const xml='<w:p><w:r><w:t>4. Hisoblang.</w:t><w:br/><w:t>A) 20</w:t><w:br/><w:t>*B) 30</w:t><w:br w:type="textWrapping"/><w:t>C) 40</w:t><w:br/><w:t>D) 15</w:t></w:r></w:p>';
  const r=await parseMatematikaDocx(await wordParagraf(xml),{toliqVariant:false});
  assert.equal(r.ok,true,JSON.stringify(errors(r)));
  assert.deepEqual(r.questions[0].options.map(o=>[o.letter,o.isCorrect]),[['A',false],['B',true],['C',false],['D',false]]);
  assert.equal(r.questions[0].content.some(s=>s.kind==='text'&&s.value.includes('30')),false);
});
test('matematika Word: Shift+Enter muqobil javoblari a/b bandlari bilan saqlanadi',async()=>{
  const xml='<w:p><w:r><w:t>36. Qiymatlarni toping.</w:t><w:br/><w:t>a) Birinchi qiymat.</w:t><w:br/><w:t>* 1/2</w:t><w:br/><w:t>* 0,5</w:t><w:br/><w:t>* 0.5</w:t><w:br/><w:t>b) Ikkinchi qiymat.</w:t><w:br/><w:t>* 2</w:t><w:br/><w:t>* 2</w:t></w:r></w:p>';
  const r=await parseMatematikaDocx(await wordParagraf(xml),{toliqVariant:false});
  assert.equal(r.ok,true,JSON.stringify(errors(r)));
  const q=importedQuestionsFromParsed(r,{})[0];
  assert.deepEqual(q.conditions.map(c=>c.acceptedAnswers),[['1/2','0,5','0.5'],['2']]);
  const result=gradeQuiz({quiz:{id:'sinov',questions:[q]},answers:{[q.id]:{conditionAnswers:{[q.conditions[0].id]:'0,5',[q.conditions[1].id]:'2'}}},studentName:'Suniy',timeSpentSeconds:1,resultId:'suniy_natija'});
  assert.equal(result.percentage,100);
});
test('matematika: nuqtadan keyin joy shart emas, shart davomi variantga qo‘shilmaydi',async()=>{
  for(const prefix of ['1.','1. ','1.  ']){
    const r=await parseMatematikaDocx(await wordParagraf(`<w:p><w:r><w:t>${prefix}Birinchi jumla.</w:t><w:br/><w:t>Shartning davomi.</w:t></w:r></w:p><w:p><w:r><w:t>Shartning ikkinchi davomi.</w:t></w:r></w:p><w:p><w:r><w:t>*A) To‘g‘ri</w:t></w:r></w:p><w:p><w:r><w:t>B) Ikki</w:t></w:r></w:p><w:p><w:r><w:t>C) Uch</w:t></w:r></w:p><w:p><w:r><w:t>D) To‘rt</w:t></w:r></w:p>`),{toliqVariant:false});
    assert.equal(r.ok,true,JSON.stringify(errors(r)));
    const q=importedQuestionsFromParsed(r,{})[0];assert.ok(q.text.includes('Shartning davomi.')&&q.text.includes('Shartning ikkinchi davomi.'));
    assert.deepEqual(q.options,['To‘g‘ri','Ikki','Uch','To‘rt']);
  }
});
test('matematika: sarlavhasiz Word o‘qiladi, raqam tartibi buzilsa bildiriladi',async()=>{
  const bytes=await matndanDocx('2.Savol\n*A) Bir\nB) Ikki\nC) Uch\nD) To‘rt\n1.Savol\n*A) Bir\nB) Ikki\nC) Uch\nD) To‘rt');
  const r=await parseMatematikaDocx(bytes,{toliqVariant:false});
  assert.equal(errors(r).some(i=>i.where==='Sarlavha'),false);
  assert.ok(errors(r).some(i=>/ketma-ket/.test(i.message)));
});

test('fizika: Shift+Enter, birlik va muqobil javob o‘z bandida qoladi',async()=>{
 const r=await parseFizikaDocx(await wordParagraf('<w:p><w:r><w:t>36.Tezlikni toping.</w:t><w:br/><w:t>A) Birinchi tezlik.</w:t><w:br/><w:t>* 20 m/s</w:t><w:br/><w:t>* 20</w:t><w:br/><w:t>B) Ikkinchi tezlik.</w:t><w:br/><w:t>* 30 m/s</w:t></w:r></w:p>'),{toliqVariant:false});
 assert.equal(r.ok,true,JSON.stringify(errors(r)));assert.deepEqual(importedQuestionsFromParsed(r,{})[0].conditions.map(c=>c.acceptedAnswers),[['20 m/s','20'],['30 m/s']]);
});
for(const [fan,parse]of parsers.filter(p=>p[2]===43))test(`${fan}: yozmada A–J bandlari va har biridagi muqobillar avtomatik saqlanadi`,async()=>{
 const rows=['Fan: '+fan,'41.Yozma ish sharti.'];
 for(let i=0;i<10;i++)rows.push(`${String.fromCharCode(65+i)}) ${i+1}-band.`,`* ${i+1}`,`* ${i+1},0`);
 const r=await parse(await matndanDocx(rows.join('\n')),{toliqVariant:false});assert.equal(r.ok,true,JSON.stringify(errors(r)));
 const q=importedQuestionsFromParsed(r,{})[0];assert.equal(q.conditions.length,10);assert.equal(q.yozmaRaqam,41);
 q.conditions.forEach((c,i)=>{assert.equal(c.label,String.fromCharCode(65+i));assert.deepEqual(c.acceptedAnswers,[String(i+1),`${i+1},0`]);assert.equal(c.points,0);});
 const dup=await parse(await matndanDocx(rows.join('\n').replace('B) 2-band.','A) 2-band.')),{toliqVariant:false});assert.ok(errors(dup).some(e=>e.message.includes('bandi takrorlangan')));
});
test('tarix: bitta yoki ko‘p bandli ochiq savolni matematikaning a/b cheklovisiz o‘qiydi',async()=>{
 const r=await parseTarixDocx(await matndanDocx('36.Sana yoki shaxsni yozing.\nA) Birinchi band.\n* Birinchi javob\n* Muqobil javob\nB) Ikkinchi band.\n* Ikkinchi javob\nC) Uchinchi band.\n* Uchinchi javob'),{toliqVariant:false});
 assert.equal(r.ok,true,JSON.stringify(errors(r)));assert.equal(importedQuestionsFromParsed(r,{})[0].conditions.length,3);
});

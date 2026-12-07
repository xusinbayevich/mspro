import test from 'node:test';import assert from 'node:assert/strict';
import {YOZMA_RUBRIKA_JADVALLARI,rubrikaJadvallari,rubrikaTaklifi,rubrikaTaqsimoti,rubrikaBahoXatosi,rubrikaMos} from '../api/_lib/yozmaRubrika.ts';
import {yozmaBaholashAsosi,yozmaBandBahola} from '../api/_lib/yozmaBandBaho.ts';
const basis=j=>yozmaBaholashAsosi({id:'w'+j.raqam,conditions:Array.from({length:j.soni},(_,i)=>({id:'b'+i,label:String(i+1),title:'Band '+i}))},j.maksimal,j.aJami[1]>0);
assert.equal(YOZMA_RUBRIKA_JADVALLARI.length,21);
// Mustaqil transkripsiya: foydalanuvchi taqdim etgan Biologiya-MS2025.pdf,
// 10–13-betlar. Bu qiymatlar ishlab turgan jadvaldan hosil qilinmaydi.
test('Biologiya MS2025 asl PDF: 9 ta tuzilishning har bir M/A katagi aynan mos',()=>{
 const zero=[0,0],M=(min,max)=>({m:[min,max],a:zero}),A=(min,max)=>({m:zero,a:[min,max]});
 const expected=[
  [41,4,[M(12,15),A(3,6),A(3,6),A(3,6)]],
  [41,5,[M(3,5),M(8,12),A(3,6),A(3,6),A(3,6)]],
  [41,6,[M(2,4),M(8,10),A(3,6),A(3,5),A(3,5),A(3,5)]],
  [42,5,[M(4,6),M(8,12),A(3,6),A(3,6),A(3,6)]],
  [42,6,[M(3,6),M(8,12),A(3,6),A(3,6),A(3,6),A(3,6)]],
  [42,7,[M(1,3),M(3,5),M(8,10),A(3,5),A(3,5),A(3,5),A(3,5)]],
  [43,3,[M(4,6),A(2,4),A(2,4)]],
  [43,4,[M(3,6),A(1,3),A(1,3),A(1,3)]],
  [43,5,[M(1,3),M(2,4),A(1,2),A(1,2),A(1,2)]],
 ];
 for(const [n,count,rows]of expected)assert.deepEqual(rubrikaJadvallari('Biologiya',n,count)[0].bandlar,rows,`${n}/${count}`);
});
for(const j of YOZMA_RUBRIKA_JADVALLARI)test(`${j.fan} ${j.raqam} ${j.turi} ${j.soni} band: MS2025 taqsimoti, nol va to‘liq baho`,()=>{
 const asos=basis(j),rows=rubrikaTaklifi(j,asos);assert.equal(rows.length,j.soni);assert.equal(rubrikaTaqsimoti(rows,j,asos).xato,null);
 const mezon={id:'r',manba:'MS2025',...j,bandlar:rows};assert.equal(rubrikaMos(mezon,asos),true);
 const full=rows.map(b=>({...b,m:b.mMaks,a:b.aMaks,dalil:'yechim'}));assert.equal(rubrikaBahoXatosi(full,mezon),null);assert.equal(yozmaBandBahola(full,asos).baho.ball,j.maksimal);
 assert.equal(yozmaBandBahola(rows.map(b=>({...b,m:0,a:0,dalil:'faqat_javob',izoh:'Faqat javob'})),asos).baho.ball,0);
 assert.ok(rubrikaTaqsimoti(rows.map((b,i)=>i===0?{...b,mMaks:99}:b),j,asos).xato);
 assert.ok(rubrikaBahoXatosi(full.map((b,i)=>i===0?{...b,aMaks:99}:b),mezon));
});
test('Biologiyada band M yoki A; Kimyo tahlilda A faqat birinchi bandda',()=>{
 for(const j of YOZMA_RUBRIKA_JADVALLARI.filter(j=>j.fan==='Biologiya'))assert.ok(j.bandlar.every(b=>(b.m[1]===0)!==(b.a[1]===0)));
 for(const j of YOZMA_RUBRIKA_JADVALLARI.filter(j=>j.turi==='tahlil'))assert.ok(j.bandlar.slice(1).every(b=>b.a[1]===0));
 assert.equal(rubrikaJadvallari('Kimyo',43,3).length,2);assert.equal(rubrikaJadvallari('Biologiya',41,10).length,0);
});
test('MS2025 kataklari va M/A umumiy limiti alohida tekshiriladi',()=>{
 const j=rubrikaJadvallari('Kimyo',41,4)[0],asos=basis(j);
 const rows=[{mMaks:8,aMaks:5},{mMaks:4,aMaks:1},{mMaks:5,aMaks:1},{mMaks:0,aMaks:1}].map((b,i)=>({bandId:'b'+i,...b}));
 assert.ok(rubrikaTaqsimoti(rows,j,asos).xato);
 const valid=[{mMaks:8,aMaks:4},{mMaks:2,aMaks:2},{mMaks:2,aMaks:2},{mMaks:2,aMaks:3}].map((b,i)=>({bandId:'b'+i,...b}));
 assert.equal(rubrikaTaqsimoti(valid,j,asos).xato,null);
 assert.ok(rubrikaTaqsimoti(valid.map((b,i)=>i===0?{...b,mMaks:7.5}:b),j,asos).xato);
 assert.ok(rubrikaTaqsimoti([valid[0],valid[0],...valid.slice(2)],j,asos).xato);
});
test('Biologiya 42/5: jami to‘g‘ri bo‘lsa ham A uchun 7 ballik maksimum rad',()=>{
 const j=rubrikaJadvallari('Biologiya',42,5)[0],asos=basis(j);
 const rows=[{mMaks:6,aMaks:0},{mMaks:11,aMaks:0},{mMaks:0,aMaks:6},{mMaks:0,aMaks:6},{mMaks:0,aMaks:6}].map((b,i)=>({bandId:'b'+i,...b}));
 assert.equal(rubrikaTaqsimoti(rows,j,asos).xato,null);
 assert.ok(rubrikaTaqsimoti(rows.map((b,i)=>i===2?{...b,aMaks:7}:i===3?{...b,aMaks:5}:b),j,asos).xato);
});
test('faqat javob bilan ijobiy M/A olinmaydi, izoh uzunligi tekshiriladi',()=>{
 const j=rubrikaJadvallari('Kimyo',41,4)[0],asos=basis(j),rows=rubrikaTaklifi(j,asos).map(b=>({...b,m:b.mMaks,a:b.aMaks,dalil:'faqat_javob'}));
 assert.ok(yozmaBandBahola(rows,asos).xato);
 assert.ok(yozmaBandBahola(rows.map(b=>({...b,m:0,a:0,dalil:'yechim',izoh:'x'.repeat(2001)})),asos).xato);
});

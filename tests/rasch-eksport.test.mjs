import assert from 'node:assert/strict';
import {test} from 'node:test';
import {raschEksportQatorlari,raschExcelQatorlari,sertifikatUlushi} from '../src/lib/raschEksport.ts';

const row=(ball,extra={})=>({resultId:'test',ism:'Sun’iy o‘quvchi',guruh:'SINOV',urinish:1,songgi:true,vaqt:'2026-10-31T00:00:00Z',foiz:50,xomBall:50,maxBall:100,rasch:{ball,daraja:'A+',theta:1,togriBand:30,jamiBand:55,taxminiy:false,...extra}});

test('PROMOCK-22 dan mustaqil olingan ball/foiz/DTM namunalari',()=>{
  for(const [ball,grade,percent,dtm]of [[89.10,'A+',100,104],[64.96,'B+',99.94,103.94],[49.99,'C',76.91,82.53],[46.01,'C',70.78,76.83],[45.98,'NC',0,null],[0,'NC',0,null]]){
    const [r]=raschEksportQatorlari([row(ball)],'Matematika');
    assert.equal(r.ball,ball);assert.equal(r.daraja,grade);assert.equal(r.sertifikatFoizi,percent);assert.equal(r.dtm1,dtm);
  }
});

test('65, 46 va 2-fan chegarasi; bu xom foiz emas',()=>{
  assert.equal(sertifikatUlushi(65,true),100);
  assert.equal(sertifikatUlushi(46,true),70.77);
  assert.equal(sertifikatUlushi(45.99,true),0);
  assert.equal(sertifikatUlushi(65,false),null);
  for(const n of [null,NaN,Infinity,-1])assert.equal(sertifikatUlushi(n,true),null);
  const [r]=raschEksportQatorlari([row(65)],'Matematika');
  assert.equal(r.dtm2,74);assert.equal(r.xomBall,50);
});

test('Taxminiy, sababi bor va biologiyaning faqat test qismida imtiyoz berilmaydi',()=>{
  for(const extra of [{taxminiy:true},{sabab:'Kalibr yo‘q'},{ball:null}]){
    const [r]=raschEksportQatorlari([row(89,extra)],'Matematika');
    assert.equal(r.sertifikatFoizi,null);assert.equal(r.dtm1,null);assert.equal(r.dtm2,null);
  }
  const [b]=raschEksportQatorlari([row(75)],'Biologiya',true);
  assert.equal(b.sertifikatFoizi,null);assert.equal(b.dtm1,null);
  const [f]=raschEksportQatorlari([row(75)],'Fizika');
  assert.equal(f.dtm1,null);assert.equal(f.sertifikatFoizi,100);
});

test('Barcha urinishlar eksportda alohida, saralash manbani o‘zgartirmaydi',()=>{
  const source=[row(50),{...row(70),resultId:'r2',urinish:2}];
  const ordered=raschEksportQatorlari(source,'Matematika');
  assert.equal(ordered[0].urinish,2);assert.equal(source[0].rasch.ball,50);
  const cells=raschExcelQatorlari(ordered);
  assert.equal(cells[0]['Rasch balli'],70);assert.equal(cells[0]['Xom maksimal ball'],100);
});

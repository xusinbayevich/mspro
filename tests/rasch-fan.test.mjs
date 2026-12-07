import assert from 'node:assert/strict';
import test from 'node:test';

import {
  bandVaznlari,
  boshlangichQiyinliklar,
  fanNormasi,
  qiyinliklarniTop,
  qiyinliklarniTopMAP,
  raschBaholash,
  raschHisoblaFan,
  raschNatijaniTekshir,
  raschYuqoriChegarasi,
} from '../api/_lib/rasch.ts';

/** Takrorlanadigan tasodifiy sonlar (mulberry32). */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (r) => Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r());

/** Rasmiy shablon kalitlari va vaznlari: 1–35 bitta band, 36–45 a/b. */
const ENGIL = [1, 5, 6, 10, 12, 16, 18, 20, 24, 25];
const KALITLAR = [];
const VAZN = {};
for (let n = 1; n <= 45; n++) {
  if (n <= 35) { KALITLAR.push(`q${n}`); VAZN[`q${n}`] = n <= 32 && ENGIL.includes(n) ? 1.3 : 2.2; }
  else for (const [h, w] of [['a', 1.5], ['b', 1.7]]) { KALITLAR.push(`q${n}:${h}`); VAZN[`q${n}:${h}`] = w; }
}

/** Sun’iy javoblar: θ ~ N(0,1), haqiqiy qiyinliklar berilgan. */
function javoblarYasa(soni, haqiqiyB, seed) {
  const r = rng(seed);
  return Array.from({ length: soni }, () => {
    const theta = normal(r);
    return new Map(KALITLAR.map((k) => [k, r() < 1 / (1 + Math.exp(-(theta - haqiqiyB[k])))]));
  });
}

test('band vaznidan boshlang‘ich qiyinlik: osonroq vazn — pastroq qiyinlik, o‘rtacha 0', () => {
  const b0 = boshlangichQiyinliklar({ a: 1.3, b: 2.2, c: 1.5, d: 1.7 }, ['a', 'b', 'c', 'd']);
  assert.ok(b0.a < b0.c && b0.c < b0.d && b0.d < b0.b);
  assert.ok(Math.abs(Object.values(b0).reduce((s, x) => s + x, 0)) < 1e-9);
});

test('vazni yo‘q yoki 0 bo‘lgan band o‘rtacha vazn oladi', () => {
  const b0 = boshlangichQiyinliklar({ a: 1, b: 3, c: 0 }, ['a', 'b', 'c', 'd']);
  assert.ok(Math.abs(b0.c) < 1e-9 && Math.abs(b0.d) < 1e-9);
});

test('bandVaznlari a/b shartlarni bandlar() kabi alohida kalit qiladi', () => {
  const v = bandVaznlari({ questions: [
    { id: 'q1', points: 1.3 },
    { id: 'q36', points: 3.2, conditions: [{ id: 'a', label: 'A', points: 1.5 }, { id: 'b', label: 'B', points: 1.7 }] },
    { id: 'q2', points: 2.2, conditions: [{ id: 'x', points: 2.2 }] },
  ] });
  assert.deepEqual(v, { q1: 1.3, 'q36:a': 1.5, 'q36:b': 1.7, q2: 2.2 });
});

test('MAP: 1 va 3 qatnashchida ham barcha 55 band chekli qiyinlik oladi', () => {
  const b0 = boshlangichQiyinliklar(VAZN, KALITLAR);
  for (const soni of [1, 3]) {
    const javoblar = javoblarYasa(soni, b0, 7 + soni);
    const b = qiyinliklarniTopMAP(javoblar, KALITLAR, b0);
    assert.equal(Object.keys(b).length, 55);
    assert.ok(Object.values(b).every(Number.isFinite));
  }
});

test('MAP: hamma to‘g‘ri yoki hamma xato javobda ham chekli', () => {
  const b0 = boshlangichQiyinliklar(VAZN, KALITLAR);
  const hammasi = (v) => [new Map(KALITLAR.map((k) => [k, v])), new Map(KALITLAR.map((k) => [k, v]))];
  for (const v of [true, false]) {
    const b = qiyinliklarniTopMAP(hammasi(v), KALITLAR, b0);
    assert.ok(Object.values(b).every(Number.isFinite));
  }
});

test('MAP: 300 qatnashchida oddiy JMLE ga yaqin (|farq| < 0.3)', () => {
  const r = rng(99);
  const haqiqiy = Object.fromEntries(KALITLAR.map((k) => [k, normal(r) * 0.8]));
  const javoblar = javoblarYasa(300, haqiqiy, 123);
  const map = qiyinliklarniTopMAP(javoblar, KALITLAR, boshlangichQiyinliklar(VAZN, KALITLAR));
  const jmle = qiyinliklarniTop(javoblar, KALITLAR);
  const umumiy = Object.keys(jmle);
  assert.ok(umumiy.length > 40);
  for (const k of umumiy) assert.ok(Math.abs(map[k] - jmle[k]) < 0.3, `${k}: ${map[k]} vs ${jmle[k]}`);
});

/** Natija evaluations: 1–35 bitta band, 36–45 a/b qismlar (grade.ts shakli). */
function baholar(togri) {
  return Array.from({ length: 45 }, (_, i) => {
    const n = i + 1;
    if (n <= 35) return { questionId: `q${n}`, isCorrect: togri(`q${n}`) };
    const qismlar = ['a', 'b'].map((h) => ({ conditionId: h, label: h.toUpperCase(), isCorrect: togri(`q${n}:${h}`) }));
    return { questionId: `q${n}`, isCorrect: qismlar.every((c) => c.isCorrect), conditionEvaluations: qismlar };
  });
}
const kirish = (id, togri) => ({ id, oquvchi: id, vaqt: '2026-11-05T10:00:00Z', evaluations: baholar(togri) });
/** Sun’iy guruh: θ ~ N(markaz, 0.5), qiyinliklar b0 atrofida. */
function guruh(soni, markaz, seed, prefiks) {
  const r = rng(seed);
  const b0 = boshlangichQiyinliklar(VAZN, KALITLAR);
  return Array.from({ length: soni }, (_, i) => {
    const theta = markaz + normal(r) * 0.5;
    const javob = new Map(KALITLAR.map((k) => [k, r() < 1 / (1 + Math.exp(-(theta - b0[k])))]));
    return kirish(`${prefiks}${i}`, (k) => javob.get(k));
  });
}

test('norma: qatnashchisiz — rasmiy (mamlakat) norma, taxminiy', () => {
  assert.deepEqual(fanNormasi([], { ortacha: -1.2, tafovut: 0.7 }), { ortacha: -1.2, tafovut: 0.7, normaQatnashchi: 0, taxminiy: true });
});

test('norma: bir xil θ larda ham σ > 0', () => {
  const n = fanNormasi(Array(5).fill(1.2));
  assert.ok(n.tafovut > 0 && Number.isFinite(n.ortacha));
});

test('norma: katta havzada havza qiymatiga yaqin va taxminiy emas', () => {
  const r = rng(5);
  const n = fanNormasi(Array.from({ length: 3000 }, () => 0.5 + normal(r) * 0.8));
  assert.ok(Math.abs(n.ortacha - 0.5) < 0.05, `μ ${n.ortacha}`);
  assert.ok(Math.abs(n.tafovut - 0.8) < 0.05, `σ ${n.tafovut}`);
  assert.equal(n.taxminiy, false);
  assert.equal(n.normaQatnashchi, 3000);
});

test('t-fan-v3: 1 qatnashchida ball chekli, daraja bor, taxminiy, otm bor', () => {
  const r = rng(11);
  const { parametrlar, baholar: b } = raschHisoblaFan([kirish('r1', () => r() < 0.8)], 'matematika', VAZN);
  assert.equal(parametrlar.shkala, 't-fan-v3');
  assert.equal(parametrlar.fan, 'matematika');
  assert.equal(parametrlar.normaQatnashchi, 1);
  const n = b.r1;
  assert.ok(Number.isFinite(n.ball));
  assert.ok(n.daraja !== null, `ball ${n.ball}`);
  assert.equal(n.taxminiy, true);
  assert.ok(n.otm1 !== null && n.otm2 !== null);
  assert.equal(n.shkala, 't-fan-v3');
});

test('t-fan-v3: ball yuqoridan 75 da kesilmaydi va 0,01 gacha yaxlit', () => {
  const { baholar: b } = raschHisoblaFan([kirish('zor', () => true), ...guruh(10, 0, 3, 'g')], 'fizika', VAZN);
  assert.ok(b.zor.ball > 75, `ball ${b.zor.ball}`);
  assert.equal(Math.round(b.zor.ball * 100) / 100, b.zor.ball);
  assert.equal(raschYuqoriChegarasi(b.zor), null);
  assert.equal(b.zor.daraja, 'A+');
});

test('t-fan-v3 mamlakat normasi (qatnashchi kam): 10/55 — sertifikat yo‘q, 12–14 — C, 15 — C+, 45 — A+', () => {
  const { parametrlar } = raschHisoblaFan([kirish('bir', (k) => KALITLAR.indexOf(k) < 20)], 'matematika', VAZN);
  const ball = (r) => raschBaholash(baholar((k) => KALITLAR.indexOf(k) < r), parametrlar).ball;
  assert.ok(ball(10) < 46, `10: ${ball(10)}`);
  for (const r of [12, 13, 14]) assert.ok(ball(r) >= 46 && ball(r) < 50, `${r}: ${ball(r)}`);
  assert.ok(ball(15) >= 50 && ball(15) < 55, `15: ${ball(15)}`);
  assert.ok(ball(45) > 85 && ball(45) < 100, `45: ${ball(45)}`);
});

test('t-fan-v3 rasmiy usul: norma shu test qatnashchilari — kuchli guruhda bir xil javob pastroq ball', () => {
  const r = rng(21);
  const javob = new Map(KALITLAR.map((k) => [k, r() < 0.6]));
  const maqsad = kirish('maqsad', (k) => javob.get(k));
  const kuchli = raschHisoblaFan([maqsad, ...guruh(60, 1.2, 31, 'k')], 'matematika', VAZN);
  const kuchsiz = raschHisoblaFan([maqsad, ...guruh(60, -1.2, 41, 's')], 'matematika', VAZN);
  assert.ok(kuchli.baholar.maqsad.ball < kuchsiz.baholar.maqsad.ball - 5, `${kuchli.baholar.maqsad.ball} vs ${kuchsiz.baholar.maqsad.ball}`);
  assert.equal(kuchli.parametrlar.normaQatnashchi, 61);
  assert.equal(kuchli.parametrlar.taxminiy, false);
});

test('t-fan-v3: qayta topshirgan o‘quvchi norma va kalibrlashda bir marta, oxirgi urinish bilan olinadi', () => {
  const natijalar = guruh(5, 0, 91, 'qayta');
  const eski = { ...kirish('eski', () => false), oquvchi: natijalar[0].oquvchi, vaqt: '2026-11-04T10:00:00Z' };
  for (const fan of ['matematika', 'fizika']) {
    const asos = raschHisoblaFan(natijalar, fan, VAZN);
    for (const royxat of [[eski, ...natijalar], [...natijalar, eski]]) {
      const qayta = raschHisoblaFan(royxat, fan, VAZN);
      assert.deepEqual(qayta.parametrlar, asos.parametrlar);
      assert.equal(qayta.parametrlar.qatnashchilar, 5);
      assert.equal(qayta.parametrlar.normaQatnashchi, 5);
      for (const n of natijalar) assert.deepEqual(qayta.baholar[n.id], asos.baholar[n.id]);
    }
  }
});

test('t-fan-v3: kech yechgan natija qotirilgan o‘lchov bilan bir xil baholanadi', () => {
  const natijalar = guruh(8, 0, 51, 'o');
  const { parametrlar, baholar: b } = raschHisoblaFan(natijalar, 'matematika', VAZN);
  assert.deepEqual(raschBaholash(natijalar[3].evaluations, parametrlar), b.o3);
});

test('t-fan-v3: e’londan keyin bandi yo‘qolgan natija — taxminiy va sabab bilan, o‘chgan band xato sanalmaydi', () => {
  const natijalar = guruh(8, 0, 61, 'p');
  const { parametrlar } = raschHisoblaFan(natijalar, 'matematika', VAZN);
  const toliq = baholar(() => true);
  const qisqa = toliq.filter((e) => e.questionId !== 'q1');
  const xato = baholar((k) => k !== 'q1');
  const r1 = raschBaholash(qisqa, { ...parametrlar, taxminiy: false });
  assert.equal(r1.taxminiy, true);
  assert.match(r1.sabab, /o‘zgargan/);
  assert.ok(r1.ball > raschBaholash(xato, { ...parametrlar, taxminiy: false }).ball);
});

test('o‘qish yo‘li: t-fan-v3 da taxminiy natija darajasini yo‘qotmaydi, t-v2 da yo‘qotadi', () => {
  assert.equal(raschNatijaniTekshir({ shkala: 't-fan-v3', ball: 66, daraja: 'A', taxminiy: true }).daraja, 'A');
  assert.equal(raschNatijaniTekshir({ shkala: 't-v2', ball: 66, daraja: 'A', taxminiy: true }).daraja, null);
});

test('raschOlchovBilanTekshir: t-fan-v3 da kam qatnashchili darajani o‘chirmaydi va otm saqlanadi', async () => {
  const { raschOlchovBilanTekshir } = await import('../api/_lib/raschNatijalar.ts');
  const p = { shkala: 't-fan-v3', fan: 'matematika', qiyinliklar: { a: 0, b: 1 }, ortacha: 0, tafovut: 1, qatnashchilar: 3, normaQatnashchi: 3, bandlar: 2, taxminiy: true };
  const r = raschOlchovBilanTekshir({ shkala: 't-fan-v3', ball: 66, daraja: 'A', theta: 1.6, togriBand: 2, jamiBand: 2, taxminiy: true, otm1: 93, otm2: 63 }, p);
  assert.equal(r.daraja, 'A');
  assert.equal(r.taxminiy, true);
  assert.equal(r.otm1, 93);
  assert.equal(r.shkala, 't-fan-v3');
});

test('raschOlchovBilanTekshir: t-v2 da avvalgidek 20 dan kam qatnashchida daraja yo‘q', async () => {
  const { raschOlchovBilanTekshir } = await import('../api/_lib/raschNatijalar.ts');
  const p = { shkala: 't-v2', qiyinliklar: { a: 0, b: 1 }, ortacha: 0, tafovut: 1, qatnashchilar: 3, bandlar: 2, taxminiy: true };
  const r = raschOlchovBilanTekshir({ shkala: 't-v2', ball: 66, daraja: 'A', theta: 1.6, togriBand: 2, jamiBand: 2, taxminiy: true }, p);
  assert.equal(r.daraja, null);
});

test('raschKorinishi: t-fan-v3 da taxminiy bo‘lsa ham keyingi daraja va OTM bali beriladi', async () => {
  const { raschKorinishi } = await import('../src/lib/milliySertifikat.ts');
  const k = raschKorinishi({ shkala: 't-fan-v3', ball: 62.4, daraja: 'B+', taxminiy: true, otm1: 89.28, otm2: 60.48 });
  assert.equal(k.daraja, 'B+');
  assert.equal(k.keyingi?.kod, 'A');
  assert.equal(k.otm1, 89.28);
  assert.equal(k.otm2, 60.48);
  assert.equal(k.taxminiy, true);
});

test('eksport: fizika t-fan-v3 taxminiy natijasida ham DTM hisobi chiqadi', async () => {
  const { raschEksportQatorlari } = await import('../src/lib/raschEksport.ts');
  const rasch = { shkala: 't-fan-v3', ball: 52, daraja: 'C+', taxminiy: true, togriBand: 30, jamiBand: 55, otm1: 74.4, otm2: 50.4 };
  const [q] = raschEksportQatorlari([{ resultId: 'r', ism: 'Sinov', guruh: 'G', urinish: 1, rasch, xomBall: 60, maxBall: 100 }], 'Fizika');
  assert.equal(q.daraja, 'C+');
  assert.equal(q.sertifikatFoizi, 80);
  assert.equal(q.dtm1, 85.4);
  assert.equal(q.dtm2, 61.4);
});

// Yakuniy tekshiruv topilmalari: t-fan-v3 da «taxminiy» faqat belgi — o‘quvchiga yo‘llar uni yashirmaydi.
const FAN_TAXMINIY = { shkala: 't-fan-v3', ball: 55.68, daraja: 'B', theta: 0.3, togriBand: 30, jamiBand: 55, taxminiy: true, otm1: 79.66, otm2: 53.97 };

test('raschYakuniymi: t-fan-v3 taxminiy ham yakuniy, t-v2 taxminiy emas, ball yo‘q — emas', async () => {
  const { raschYakuniymi } = await import('../api/_lib/rasch.ts');
  assert.equal(raschYakuniymi(FAN_TAXMINIY), true);
  assert.equal(raschYakuniymi({ ...FAN_TAXMINIY, shkala: 't-v2' }), false);
  assert.equal(raschYakuniymi({ ...FAN_TAXMINIY, ball: null }), false);
  assert.equal(raschYakuniymi({ shkala: 't-v2', ball: 60, taxminiy: false }), true);
  assert.equal(raschYakuniymi(null), false);
});

test('resultForStudent: mashqda t-fan-v3 otm1/otm2 o‘quvchiga yetadi', async () => {
  const { resultForStudent } = await import('../api/_lib/grade.ts');
  const r = resultForStudent({ id: 'r', quizType: 'milliy_sertifikat', milliyRejim: 'mashq', rasch: FAN_TAXMINIY, evaluations: [], totalQuestions: 45 }, 'closed', false, true);
  assert.equal(r.rasch.otm1, 79.66);
  assert.equal(r.rasch.otm2, 53.97);
  assert.equal(r.rasch.daraja, 'B');
});

test('resultForStudent: imtihonda taxminiy t-fan-v3 natijada tahlil ochiladi', async () => {
  const { resultForStudent } = await import('../api/_lib/grade.ts');
  const r = resultForStudent({ id: 'r', quizType: 'milliy_sertifikat', milliyRejim: 'imtihon', rasch: FAN_TAXMINIY, evaluations: [{ questionId: 'q1', isCorrect: true }], totalQuestions: 45 }, 'closed', false, true);
  assert.equal(r.answersReleased, true);
  assert.equal(r.rasch.otm1, 79.66);
});

test('reyting va eksport qiymati: taxminiy t-fan-v3 ball yashirilmaydi', async () => {
  const { natijaQiymati } = await import('../src/utils/natijaBalli.ts');
  assert.equal(natijaQiymati({ quizType: 'milliy_sertifikat', rasch: FAN_TAXMINIY, percentage: 0, totalEarnedPoints: 0, timeSpentSeconds: 0 }), 55.68);
  assert.equal(natijaQiymati({ quizType: 'milliy_sertifikat', rasch: { ...FAN_TAXMINIY, shkala: 't-v2' }, percentage: 0, totalEarnedPoints: 0, timeSpentSeconds: 0 }), null);
});

test('Telegram natija matni: taxminiy t-fan-v3 da daraja ko‘rinadi', async () => {
  const { natijaMatni } = await import('../api/_lib/telegramMatn.ts');
  const matn = natijaMatni({ natijaFaqatRasch: true, rasch: FAN_TAXMINIY });
  assert.match(matn, /Daraja: <b>B<\/b>/);
});

test('ulashish matni: taxminiy t-fan-v3 da daraja bor', async () => {
  const { ulashishMatni } = await import('../src/lib/ulashishMatni.ts');
  assert.match(ulashishMatni({ testNomi: 'Mock', toplangan: 0, jami: 0, foiz: 0, rasch: FAN_TAXMINIY }), /B daraja/);
});

test('tabrik: taxminiy t-fan-v3 A+ natijaga tabrik chiqadi, t-v2 taxminiyga chiqmaydi', async () => {
  const { build } = await import('esbuild');
  const b = await build({ stdin: { contents: "export{tabrikMezoni}from'./api/_lib/tabrik.ts'", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'silent' });
  const { tabrikMezoni } = await import(`data:text/javascript,${encodeURIComponent(b.outputFiles[0].text)}`);
  const quiz = { quizType: 'milliy_sertifikat', milliyRejim: 'imtihon' };
  const natija = (rasch) => ({ status: 'completed', quizStatus: 'closed', rasch });
  assert.deepEqual(tabrikMezoni(natija({ shkala: 't-fan-v3', ball: 72.4, daraja: 'A+', taxminiy: true }), quiz), { daraja: 'A+' });
  assert.equal(tabrikMezoni(natija({ shkala: 't-v2', ball: 72.4, daraja: 'A+', taxminiy: true }), quiz), null);
});

test('t-fan-v3 tashqi kalibrlash: hamma band qamralsa qiyinlik tayanchdan (markazlangan), qisman bo‘lsa e’tiborsiz', () => {
  const natijalar = guruh(30, 0, 91, 'k');
  const tayanchQ = Object.fromEntries(KALITLAR.map((k, i) => [k, 0.5 + i / 20]));
  const { parametrlar: p } = raschHisoblaFan(natijalar, 'matematika', VAZN, { manba: 'Sertifikat Pro', qatnashchilar: 1132, qiyinliklar: tayanchQ });
  const ort = KALITLAR.reduce((s, k) => s + tayanchQ[k], 0) / KALITLAR.length;
  for (const k of KALITLAR) assert.ok(Math.abs(p.qiyinliklar[k] - (tayanchQ[k] - ort)) < 1e-12, k);
  assert.deepEqual(p.tayanch, { manba: 'Sertifikat Pro', qatnashchilar: 1132 });
  const qisman = Object.fromEntries(KALITLAR.slice(0, 10).map((k) => [k, 3]));
  const a = raschHisoblaFan(natijalar, 'matematika', VAZN, { manba: 'x', qiyinliklar: qisman }).parametrlar;
  const b = raschHisoblaFan(natijalar, 'matematika', VAZN).parametrlar;
  assert.deepEqual(a.qiyinliklar, b.qiyinliklar);
  assert.equal(a.tayanch, undefined);
});

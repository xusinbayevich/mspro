import assert from "node:assert/strict";
import { test } from "node:test";
import {
  RASCH_DARAJALARI,
  bandlar,
  raschBaholash,
  raschDaraja,
  raschHisobla,
  thetaHisobla,
} from "../api/_lib/rasch.ts";
import { DARAJALAR } from "../src/lib/raschDaraja.ts";

/** Rasmiy 45 savollik shablon: 1–35 bitta band, 36–45 a va b. */
function baholar(togrilar) {
  const t = (k) => togrilar.has(k);
  return Array.from({ length: 45 }, (_, i) => {
    const n = i + 1;
    if (n <= 35) return { questionId: `q${n}`, isCorrect: t(`q${n}`) };
    const qismlar = ["a", "b"].map((h) => ({ conditionId: h, label: h.toUpperCase(), isCorrect: t(`q${n}:${h}`) }));
    return { questionId: `q${n}`, isCorrect: qismlar.every((c) => c.isCorrect), conditionEvaluations: qismlar };
  });
}
const KALITLAR = bandlar(baholar(new Set())).map((b) => b.kalit);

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
function normal(r) {
  return Math.sqrt(-2 * Math.log(r() || 1e-12)) * Math.cos(2 * Math.PI * r());
}
function simulyatsiya(odamlar, seed = 7) {
  const r = rng(seed);
  const b = KALITLAR.map(() => normal(r) * 1.2);
  const natijalar = Array.from({ length: odamlar }, (_, p) => {
    const theta = normal(r);
    const togri = new Set(KALITLAR.filter((_, i) => r() < 1 / (1 + Math.exp(-(theta - b[i])))));
    return { id: `r${p}`, oquvchi: `o${p}`, vaqt: "2026-10-15T10:00:00Z", evaluations: baholar(togri) };
  });
  return { b, natijalar };
}

test("45 savollik shablon — 55 band, qismlar alohida", () => {
  const b = bandlar(baholar(new Set(["q1", "q36:a"])));
  assert.equal(b.length, 55);
  assert.deepEqual(b.filter((x) => x.togri).map((x) => x.kalit), ["q1", "q36:a"]);
  // Bitta qismli savol — bitta band (a/b ga bo'linmagan).
  assert.equal(bandlar([{ questionId: "x", isCorrect: true, conditionEvaluations: [{ conditionId: "c", isCorrect: true }] }]).length, 1);
});

test("darajalar landing bilan bir xil va chegaralar rasmiy", () => {
  assert.deepEqual(RASCH_DARAJALARI.map((d) => [d.kod, d.min]), DARAJALAR.map((d) => [d.kod, d.min]));
  assert.equal(raschDaraja(70), "A+");
  assert.equal(raschDaraja(69.9), "A");
  assert.equal(raschDaraja(46), "C");
  assert.equal(raschDaraja(45.9), null);
});

test("JMLE haqiqiy qiyinliklarni tiklaydi", () => {
  const { b, natijalar } = simulyatsiya(500);
  const { parametrlar } = raschHisobla(natijalar);
  const juft = KALITLAR.map((k, i) => [b[i], parametrlar.qiyinliklar[k]]).filter(([, x]) => x !== undefined);
  assert.ok(juft.length >= 50, `kalibrlangan bandlar: ${juft.length}`);
  const o = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const xs = juft.map((j) => j[0]);
  const ys = juft.map((j) => j[1]);
  const mx = o(xs);
  const my = o(ys);
  const kov = o(juft.map(([x, y]) => (x - mx) * (y - my)));
  const korr = kov / Math.sqrt(o(xs.map((x) => (x - mx) ** 2)) * o(ys.map((y) => (y - my) ** 2)));
  assert.ok(korr > 0.95, `korrelyatsiya ${korr}`);
});

test("T = 50 + 10Z: yangi mockda guruh o'rtachasi 50, yuqori chegara yo'q", () => {
  const { natijalar } = simulyatsiya(300, 11);
  const { parametrlar, baholar: b } = raschHisobla(natijalar);
  const ballar = natijalar.map((n) => b[n.id].ball);
  const ort = ballar.reduce((s, x) => s + x, 0) / ballar.length;
  assert.ok(Math.abs(ort - 50) < 0.6, `o'rtacha ${ort}`);
  assert.ok(ballar.every((x) => x >= 0 && Number.isFinite(x)));
  assert.equal(parametrlar.shkala, 't-v2');
  assert.ok(ballar.some(x => x > 75));
  assert.equal(parametrlar.taxminiy, false);
  assert.equal(parametrlar.bandlar, 55);

  const tartib = [...natijalar].sort((x, y) => b[x.id].togriBand - b[y.id].togriBand);
  const kam = b[tartib[0].id];
  const kop = b[tartib[tartib.length - 1].id];
  assert.ok(kop.ball > kam.ball);
  assert.equal(kop.jamiBand, 55);
});

test("kech yechgan o'quvchi qotirilgan o'lchov bilan bir xil baho oladi", () => {
  const { natijalar } = simulyatsiya(60, 3);
  const { parametrlar, baholar: b } = raschHisobla(natijalar);
  const kech = raschBaholash(natijalar[5].evaluations, parametrlar);
  assert.deepEqual(kech, b[natijalar[5].id]);
  // Hamma band to'g'ri — eng yuqori, hammasi xato — eng past (cheksiz emas).
  const toliq = raschBaholash(baholar(new Set(KALITLAR)), parametrlar);
  const bosh = raschBaholash(baholar(new Set()), parametrlar);
  assert.ok(Number.isFinite(toliq.theta) && Number.isFinite(bosh.theta));
  assert.ok(toliq.ball > bosh.ball);
  assert.equal(toliq.togriBand, 55);
});

test("oxirgi urinish kalibrlashga kiradi, oldingisi ham baholanadi", () => {
  const { natijalar } = simulyatsiya(40, 5);
  const eski = { ...natijalar[0], id: "eski", vaqt: "2026-10-14T10:00:00Z", evaluations: baholar(new Set()) };
  const { parametrlar, baholar: b } = raschHisobla([...natijalar, eski]);
  assert.equal(parametrlar.qatnashchilar, 40);
  assert.ok(b.eski && b[natijalar[0].id]);
});

test("kam qatnashchi — taxminiy; hamma bir xil bo‘lsa soxta 50 va C+ berilmaydi", () => {
  const { natijalar } = simulyatsiya(12, 9);
  assert.equal(raschHisobla(natijalar).parametrlar.taxminiy, true);

  const birXil = [1, 2, 3].map((i) => ({ id: `r${i}`, oquvchi: `o${i}`, vaqt: "2026-10-15", evaluations: baholar(new Set(["q1", "q2"])) }));
  const { baholar: b } = raschHisobla(birXil);
  for (const n of birXil) {
    assert.equal(b[n.id].ball, null);
    assert.equal(b[n.id].daraja, null);
    assert.ok(b[n.id].sabab);
  }
  assert.deepEqual(raschHisobla([]).baholar, {});
});

test("theta: xom ball bo'yicha o'sadi", () => {
  const q = [-1, 0, 1, 0.5, -0.5];
  const t = [0, 1, 2, 3, 4, 5].map((r) => thetaHisobla(r, q));
  for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1]);
});

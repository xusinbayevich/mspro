import assert from "node:assert/strict";
import { test } from "node:test";
import {
  milliyDaraja,
  rasmiyBall,
  rasmiyBallarniQoy,
  rasmiyBallliMi,
  rasmiydanFarqi,
} from "../src/lib/milliySertifikat.ts";

/** Namunaviy Milliy sertifikat: 32 yopiq + 3 moslashtirish + 10 yozma (a, b). */
function namuna() {
  const savollar = [];
  for (let i = 1; i <= 35; i++) {
    savollar.push({ id: `q${i}`, type: "multiple_choice", text: "", explanation: "", points: 2, ...(i >= 33 ? { matchingGroupId: "g" } : {}) });
  }
  for (let i = 36; i <= 45; i++) {
    savollar.push({
      id: `q${i}`,
      type: "open_ended",
      text: "",
      explanation: "",
      points: 4,
      conditions: [
        { id: "a", label: "a", title: "", acceptedAnswers: ["1"], points: 2 },
        { id: "b", label: "b", title: "", acceptedAnswers: ["2"], points: 2 },
      ],
    });
  }
  return savollar;
}

const yigindi = (savollar) => Math.round(savollar.reduce((s, q) => s + q.points, 0) * 100) / 100;

test("uzbmb spetsifikatsiyasi: jami aniq 100 ball", () => {
  let jami = 0;
  for (let n = 1; n <= 45; n++) jami += rasmiyBall(n);
  assert.equal(Math.round(jami * 100) / 100, 100);
  assert.equal(yigindi(rasmiyBallarniQoy(namuna())), 100);
});

test("1,3 ballik savollar — PDF va jadvaldagi 10 tasi", () => {
  const engil = [];
  for (let n = 1; n <= 32; n++) if (rasmiyBall(n) === 1.3) engil.push(n);
  assert.deepEqual(engil, [1, 5, 6, 10, 12, 16, 18, 20, 24, 25]);
  assert.equal(rasmiyBall(2), 2.2);
  assert.equal(rasmiyBall(33), 2.2);
  assert.equal(rasmiyBall(35), 2.2);
  assert.equal(rasmiyBall(36), 3.2);
  assert.equal(rasmiyBall(46), null);
});

test("yozma savol: a) 1,5 va b) 1,7", () => {
  const q = rasmiyBallarniQoy(namuna())[40];
  assert.deepEqual(q.conditions.map((c) => c.points), [1.5, 1.7]);
  assert.equal(q.points, 3.2);
});

test("bo'limlar yig'indisi: 61,4 + 6,6 + 32", () => {
  const s = rasmiyBallarniQoy(namuna());
  assert.equal(yigindi(s.slice(0, 32)), 61.4);
  assert.equal(yigindi(s.slice(32, 35)), 6.6);
  assert.equal(yigindi(s.slice(35)), 32);
});

test("farq sanog'i va qayta qo'yish barqaror", () => {
  const xom = namuna();
  assert.equal(rasmiydanFarqi(xom), 45);
  const togri = rasmiyBallarniQoy(xom);
  assert.equal(rasmiydanFarqi(togri), 0);
  assert.deepEqual(rasmiyBallarniQoy(togri), togri);
});

test("faqat Milliy sertifikat + matematika", () => {
  assert.equal(rasmiyBallliMi({ quizType: "milliy_sertifikat", subject: "Matematika" }), true);
  assert.equal(rasmiyBallliMi({ quizType: "milliy_sertifikat", subject: "Fizika" }), true);
  assert.equal(rasmiyBallliMi({ quizType: "milliy_sertifikat", subject: "Tarix" }), false);
  assert.equal(rasmiyBallliMi({ quizType: "standard", subject: "Matematika" }), false);
});

test("natija darajasi: 100 ballik shkala", () => {
  assert.deepEqual(milliyDaraja(70, 100).daraja, "A+");
  assert.deepEqual(milliyDaraja(61.4, 100), { ball: 61.4, daraja: "B+", keyingi: { kod: "A", kerak: 3.6 } });
  assert.equal(milliyDaraja(45.9, 100).daraja, null);
  assert.equal(milliyDaraja(23, 46).ball, 50);
  assert.equal(milliyDaraja(0, 0).ball, 0);
});

test("fizika: 1,3 ballik savollar namunaviy test bo'yicha, jami 100", () => {
  const engil = [];
  for (let n = 1; n <= 32; n++) if (rasmiyBall(n, "fizika") === 1.3) engil.push(n);
  assert.deepEqual(engil, [1, 2, 3, 11, 12, 16, 17, 18, 26, 29]);
  let jami = 0;
  for (let n = 1; n <= 45; n++) jami += rasmiyBall(n, "fizika");
  assert.equal(Math.round(jami * 100) / 100, 100);
  assert.equal(yigindi(rasmiyBallarniQoy(namuna(), "fizika")), 100);
  assert.equal(rasmiyBallarniQoy(namuna(), "fizika")[1].points, 1.3);
  assert.equal(rasmiyBallarniQoy(namuna())[1].points, 2.2);
});

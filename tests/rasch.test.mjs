import assert from "node:assert/strict";
import { test } from "node:test";
import { darajaTop, keyingiDaraja, logitBall, raschBall, raschEgriChiziq, thetaTop } from "../src/lib/raschDaraja.ts";

test("PhyWebApp jadvali: 45 savolli teng qiyinlikdagi test", () => {
  for (const [togri, ball, daraja] of [
    [20, 43.2, null],
    [25, 50.8, "C+"],
    [28, 55.5, "B"],
    [33, 64.2, "B+"],
    [35, 68.3, "A"],
    [38, 75.8, "A+"],
    [43, 99.2, "A+"],
  ]) {
    const r = raschBall(togri, 45);
    assert.equal(r.ball, ball, `${togri}/45`);
    assert.equal(r.daraja, daraja, `${togri}/45`);
  }
});

test("θ = 0 → 47 ball; ball 0…100 oralig'ida", () => {
  assert.equal(logitBall(0), 47);
  assert.equal(logitBall(-99), 0);
  assert.equal(logitBall(99), 100);
});

test("rasmiy daraja chegaralari va sertifikatsiz", () => {
  assert.equal(darajaTop(70), "A+");
  assert.equal(darajaTop(69.9), "A");
  assert.equal(darajaTop(65), "A");
  assert.equal(darajaTop(60), "B+");
  assert.equal(darajaTop(55), "B");
  assert.equal(darajaTop(50), "C+");
  assert.equal(darajaTop(46), "C");
  assert.equal(darajaTop(45.9), null);
});

test("keyingi darajaga qolgan ball", () => {
  assert.deepEqual(keyingiDaraja(43.2), { kod: "C", kerak: 2.8 });
  assert.deepEqual(keyingiDaraja(68.3), { kod: "A+", kerak: 1.7 });
  assert.equal(keyingiDaraja(75), null);
});

test("chekka natijalar chekli, egri chiziq qat'iy o'sadi", () => {
  assert.ok(Number.isFinite(thetaTop(0, Array(55).fill(0))));
  assert.ok(Number.isFinite(thetaTop(55, Array(55).fill(0))));
  const e = raschEgriChiziq();
  assert.equal(e.length, 56);
  for (let i = 1; i < e.length; i++) assert.ok(e[i] >= e[i - 1], `${i}`);
  assert.equal(raschBall(999).togri, 55);
  assert.equal(raschBall(-3).togri, 0);
});

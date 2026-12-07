import assert from 'node:assert/strict';
import test from 'node:test';

import { milliyFanProfili, otmBali } from '../api/_lib/milliyFan.ts';

test('fan profili faqat MS matematika va fizika uchun', () => {
  assert.equal(milliyFanProfili({ quizType: 'milliy_sertifikat', subject: 'Matematika' })?.kod, 'matematika');
  assert.equal(milliyFanProfili({ quizType: 'milliy_sertifikat', subject: 'Fizika' })?.kod, 'fizika');
  assert.equal(milliyFanProfili({ quizType: 'milliy_sertifikat', subject: 'Fizika' })?.shkala, 't-fan-v3');
  for (const subject of ['Kimyo', 'Biologiya', 'Tarix', undefined]) {
    assert.equal(milliyFanProfili({ quizType: 'milliy_sertifikat', subject }), null);
  }
  assert.equal(milliyFanProfili({ quizType: 'standard', subject: 'Matematika' }), null);
  assert.equal(milliyFanProfili({ quizType: 'dtm_blok', subject: 'Matematika' }), null);
});

test('OTM bali rasmiy jadval bo‘yicha: 1-fan (93)', () => {
  const jadval = [[75, 93], [70, 93], [65, 93], [64.9, 92.86], [60, 85.85], [59.9, 85.7], [55, 78.69],
    [54.9, 78.55], [50, 71.54], [49.9, 71.4], [46, 65.82]];
  for (const [ball, otm] of jadval) assert.equal(otmBali(ball, 1), otm, `ball ${ball}`);
});

test('OTM bali rasmiy jadval bo‘yicha: 2-fan (63)', () => {
  const jadval = [[70, 63], [65, 63], [64.9, 62.9], [60, 58.15], [59.9, 58.06], [55, 53.31],
    [54.9, 53.21], [50, 48.46], [49.9, 48.36], [46, 44.58]];
  for (const [ball, otm] of jadval) assert.equal(otmBali(ball, 2), otm, `ball ${ball}`);
});

test('46 dan past yoki ball yo‘q bo‘lsa OTM bali berilmaydi', () => {
  assert.equal(otmBali(45.9, 1), null);
  assert.equal(otmBali(0, 2), null);
  assert.equal(otmBali(null, 2), null);
  assert.equal(otmBali(Number.NaN, 1), null);
});

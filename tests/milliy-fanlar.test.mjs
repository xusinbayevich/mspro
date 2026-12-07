import test from 'node:test';
import assert from 'node:assert/strict';
import { MILLIY_SERTIFIKAT_FANLARI, MILLIY_PAUSADAGI_FANLAR, milliyChopXatosi, milliyTestTayyor } from '../src/data/milliyFanlar.ts';
import { turgaMos } from '../src/utils/testTuri.ts';
import { yaratilganTestlarniFiltrla } from '../src/utils/yaratilganTestFiltri.ts';

test('MS Pro: faqat kimyo va biologiya chop etiladi, boshqa fanlar qoralamada qoladi', () => {
  assert.deepEqual([...MILLIY_SERTIFIKAT_FANLARI], ['Kimyo', 'Biologiya']);
  assert.deepEqual([...MILLIY_PAUSADAGI_FANLAR], []);
  for (const fan of MILLIY_SERTIFIKAT_FANLARI) assert.equal(milliyChopXatosi({ quizType: 'milliy_sertifikat', subject: ` ${fan.toUpperCase()} ` }, 'published'), null);
  for (const fan of ['Matematika', 'Fizika', 'Tarix', 'Geografiya', '', null]) {
    const quiz = { quizType: 'milliy_sertifikat', subject: fan };
    assert.ok(milliyChopXatosi(quiz, 'published'));
    assert.equal(milliyChopXatosi(quiz, 'draft'), null);
    assert.equal(milliyTestTayyor(quiz), false);
  }
});

test('milliy fanlar chegarasi oddiy, blok va eski oddiy testlarga ta’sir qilmaydi', () => {
  for (const quizType of ['standard', 'block_test', undefined]) {
    assert.equal(milliyChopXatosi({ quizType, subject: 'Kimyo' }, 'published'), null);
    assert.equal(milliyTestTayyor({ quizType, subject: 'Geografiya' }), true);
  }
});

test('arxiv ma’lumotlari bilan fan, milliy turi, rejimi va saralash birga ishlaydi', () => {
  const arxiv = [
    { id: 'ms', title: 'Arxiv fizika', subject: 'Fizika', quizType: 'milliy_sertifikat', milliyRejim: 'imtihon', updatedAt: '2026-03-02' },
    { id: 'oddiy', title: 'Arxiv fizika', subject: 'Fizika', quizType: 'standard', updatedAt: '2026-03-01' },
    { id: 'bio', title: 'Arxiv biologiya', subject: 'Biologiya', quizType: 'milliy_sertifikat', milliyRejim: 'mashq' },
  ];
  const filtrla = (tur, rejim) => yaratilganTestlarniFiltrla(arxiv.filter(q => turgaMos(q, tur, rejim)), 'arxiv', 'Fizika', 'yangi').map(q => q.id);
  assert.deepEqual(filtrla('milliy', 'imtihon'), ['ms']);
  assert.deepEqual(filtrla('milliy', 'mashq'), []);
  assert.deepEqual(filtrla('standart', 'hammasi'), ['oddiy']);
  assert.deepEqual(arxiv.map(q => q.id), ['ms', 'oddiy', 'bio']);
});

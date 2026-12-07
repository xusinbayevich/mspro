import assert from 'node:assert/strict';
import { test } from 'node:test';
import { yozmaMezon, yozmaSavollar, yozmaBelgila, raschBaholariniAjrat, yozmaNatija, yozmaBallTogrimi } from '../api/_lib/yozmaMezon.ts';
import { gradeQuiz, resultForStudent } from '../api/_lib/grade.ts';
import { validateQuiz } from '../api/_lib/quizValidation.ts';
import { bandlar, raschHisobla } from '../api/_lib/rasch.ts';

const testTuz = (subject = 'Biologiya', soni = 43) => ({ id: 'yozma-sinov', quizType: 'milliy_sertifikat', subject,
  questions: Array.from({ length: soni }, (_, i) => ({ id: `id-${i}`, type: i < 35 ? 'multiple_choice' : 'open_ended',
    text: `${i + 1}-savol`, points: 1, options: i < 35 ? ['a', 'b'] : undefined, correctOptionIndex: i < 35 ? 0 : undefined,
    acceptedAnswers: i < 40 ? ['1'] : [] })) });
const bahola = quiz => gradeQuiz({ quiz, answers: Object.fromEntries(quiz.questions.map(q => [q.id, { selectedOption: 0, textAnswer: '1' }])), studentName: 'Sinov', timeSpentSeconds: 1, resultId: 'natija' });

test('yozma mezonlar: biologiya 30/35/10, kimyo 25/25/25; kimyo 42 faqat M', () => {
  assert.deepEqual(yozmaMezon(testTuz()).topshiriqlar.map(q => q.ball), [30, 35, 10]);
  const kimyo = yozmaMezon(testTuz('Kimyo'));
  assert.deepEqual(kimyo.topshiriqlar.map(q => q.ball), [25, 25, 25]);
  assert.equal(kimyo.topshiriqlar[1].arifmetika, false);
  assert.equal(yozmaMezon({ ...testTuz(), quizType: 'standard' }), null);
  assert.equal(yozmaMezon(testTuz('Matematika', 45)), null);
});
test('yozma belgi qayta tartiblashda savol id si bilan saqlanadi', () => {
  const quiz = yozmaBelgila(testTuz());
  quiz.questions.reverse();
  assert.deepEqual(yozmaSavollar(quiz).map(q => [q.questionId, q.raqam]), [['id-42', 43], ['id-41', 42], ['id-40', 41]]);
});
test('yozma baholar Raschga kirmaydi; baholar tartibi va begona id hisobga ta’sir qilmaydi', () => {
  const quiz = yozmaBelgila(testTuz());
  const natija = bahola(quiz);
  const tartibsiz = [...natija.evaluations].reverse().concat({ questionId: 'begona', isCorrect: true });
  const ajrat = raschBaholariniAjrat(tartibsiz, quiz);
  assert.equal(bandlar(ajrat).length, 40);
  assert.equal(ajrat.some(q => ['id-40', 'id-41', 'id-42', 'begona'].includes(q.questionId)), false);
  const hisob = raschHisobla([{ id: 'r', oquvchi: 'a', vaqt: '2026-01-01', evaluations: ajrat }]);
  assert.equal(hisob.baholar.r.jamiBand, 40);
});
test('yozma ish javob kaliti orqali avtomatik to‘g‘ri/xato baholanmaydi', () => {
  const natija = bahola(testTuz());
  assert.equal(natija.maxPoints, 40);
  assert.equal(natija.totalEarnedPoints, 40);
  assert.equal(natija.evaluations.filter(q => q.yozmaRaqam).length, 3);
  assert.equal(natija.openEndedTotal, 5);
});
test('matematikaning 45 savoli avvalgidek baholanadi', () => {
  const quiz = testTuz('Matematika', 45);
  quiz.questions.forEach(q => { q.acceptedAnswers = ['1']; });
  const natija = bahola(quiz);
  assert.equal(natija.maxPoints, 45);
  assert.equal(bandlar(raschBaholariniAjrat(natija.evaluations, quiz)).length, 45);
});
test('yozma ishni javob kalitisiz chop etish mumkin, oddiy ochiq savolni esa mumkin emas', () => {
  assert.equal(validateQuiz({ ...testTuz(), title: 'Yozma sinov' }, true), null);
  assert.match(validateQuiz({ ...testTuz('Matematika'), title: 'Yozma sinov' }, true), /javobi/);
  const quiz = yozmaBelgila(testTuz()); quiz.questions[41].yozmaRaqam = 41;
  assert.match(validateQuiz({ ...quiz, title: 'Yozma sinov' }, true), /takrorlangan/);
});
test('rasmsiz yozma topshiriq 0; yuklangan ish baholanmasa jami kutiladi', () => {
  const ishlar = [{ questionId: 'a', raqam: 41, maksimal: 30, ball: 20, rasmlarSoni: 1 },
    { questionId: 'b', raqam: 42, maksimal: 35, ball: null, rasmlarSoni: 1 },
    { questionId: 'c', raqam: 43, maksimal: 10, ball: null, rasmlarSoni: 0 }];
  assert.equal(yozmaNatija('Biologiya', ishlar).ball, null);
  ishlar[1].ball = 25;
  const natija = yozmaNatija('Biologiya', ishlar);
  assert.equal(natija.ball, 45); assert.equal(natija.maksimal, 75);
  assert.equal(natija.yakuniyBall, null); assert.equal(natija.yakuniyDaraja, null);
});
test('server ball chegaralari: son, chekli, 0..max; nol haqiqiy baho', () => {
  for (const ball of [0, 12.5, 30]) assert.equal(yozmaBallTogrimi(ball, 30), true);
  for (const ball of [-1, 31, '20', null, NaN, Infinity]) assert.equal(yozmaBallTogrimi(ball, 30), false);
});
test('yozma bahosi kutilayotganda avval e’lon qilingan test qismi ham yopiq', () => {
  const result = { ...bahola(testTuz()), yozma: { baholanmagan: 1, ball:null, maksimal:75 }, rasch: { ball: 62, taxminiy:false } };
  const safe = resultForStudent(result, 'closed');
  assert.equal(safe.natijaKutilmoqda, true); assert.equal(safe.rasch, undefined); assert.deepEqual(safe.evaluations, []);
  assert.equal(safe.yozma,undefined);assert.equal(safe.answersReleased,false);
});

for(const milliyRejim of ['mashq','imtihon'])test(`${milliyRejim}: yozma baholash tugagach natija ochiladi, tahlil shartlari saqlanadi`,()=>{
  const result={...bahola(testTuz('Kimyo')),milliyRejim,yozma:{ball:null,maksimal:75,baholanmagan:2,topshiriqlar:[{kalit:'sir'}]},rasch:{ball:65,taxminiy:false}};
  const pending=resultForStudent(result,'closed');
  assert.equal(pending.natijaKutilmoqda,true);assert.equal(pending.rasch,undefined);assert.equal(pending.yozma,undefined);assert.equal(pending.answersReleased,false);
  assert.equal(JSON.stringify(pending).includes('sir'),false);assert.deepEqual(pending.evaluations,[]);
  assert.equal(resultForStudent(result,'published').rasch,undefined);
  assert.equal(resultForStudent(result,'closed',true).rasch,undefined);
  assert.equal(resultForStudent({...result,rasch:undefined},'closed').natijaKutilmoqda,true);
  const graded=resultForStudent({...result,yozma:{...result.yozma,ball:50,baholanmagan:0}},'closed');
  assert.equal(graded.answersReleased,milliyRejim==='imtihon');
});

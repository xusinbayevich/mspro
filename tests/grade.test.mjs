import assert from 'node:assert/strict';
import test from 'node:test';

import {
  gradeQuiz,
  isAnswerAccepted,
  resultForStudent,
  quizOutline,
  stripQuizAnswers,
} from '../api/_lib/grade.ts';

test('numeric answers require the whole answer to be numeric', () => {
  assert.equal(isAnswerAccepted('2', ['2']), true);
  assert.equal(isAnswerAccepted('x = 2,0004', ['2']), true);
  assert.equal(isAnswerAccepted('2abc', ['2']), false);
  assert.equal(isAnswerAccepted('2 ta', ['2']), false);
});

test('kichik sonlar nisbiy aniqlik bilan solishtiriladi', () => {
  assert.equal(isAnswerAccepted('0.0004', ['0.0008']), false);
  assert.equal(isAnswerAccepted('0', ['1.6e-19']), false);
  assert.equal(isAnswerAccepted('9.1e-31', ['1.6e-19']), false);
  assert.equal(isAnswerAccepted('1.6e-19', ['1.6e-19']), true);
  assert.equal(isAnswerAccepted('1.601e-19', ['1.6e-19']), true);
  assert.equal(isAnswerAccepted('0.0', ['0']), true);
  // Oddiy sonlarda avvalgi 0.001 chegarasi saqlanadi.
  assert.equal(isAnswerAccepted('0.333', ['0.3333']), true);
  assert.equal(isAnswerAccepted('2.0004', ['2']), true);
  assert.equal(isAnswerAccepted('2.002', ['2']), false);
});

test('MathLive and admin formula formatting compare consistently', () => {
  assert.equal(isAnswerAccepted('x+7', ['$x+7$']), true);
  assert.equal(isAnswerAccepted('x + 7', ['$x+7$']), true);
  assert.equal(isAnswerAccepted('2x+7', ['$x+7$']), false);
  assert.equal(isAnswerAccepted('\\frac{x}{2}', ['$\\frac{x}{2}$']), true);
  assert.equal(isAnswerAccepted('2 \\cdot x', ['$2\\times x$']), true);
});

test('condition points define the question maximum', () => {
  const result = gradeQuiz({
    quiz: {
      id: 'quiz',
      questions: [
        {
          id: 'q1',
          type: 'open_ended',
          points: 2,
          conditions: [
            { id: 'a', label: 'A', title: 'A', points: 2, acceptedAnswers: ['1'] },
            { id: 'b', label: 'B', title: 'B', points: 2, acceptedAnswers: ['2'] },
          ],
        },
      ],
    },
    answers: { q1: { conditionAnswers: { a: '1', b: '2' } } },
    studentName: 'Student',
    timeSpentSeconds: 10,
    resultId: 'result',
  });

  assert.equal(result.totalEarnedPoints, 4);
  assert.equal(result.maxPoints, 4);
  assert.equal(result.percentage, 100);
});

test('public quiz copies do not expose answer keys', () => {
  const publicQuiz = stripQuizAnswers({
    id: 'quiz',
    sourceDocx: { secret: true },
    questions: [
      {
        id: 'q1',
        type: 'open_ended',
        acceptedAnswers: ['42'],
        hint: 'The answer is 42',
        explanation: 'Because',
        explanationContent: { text: 'Because' },
        conditions: [
          { id: 'a', label: 'A', title: 'Value', acceptedAnswers: ['42'], points: 1 },
        ],
      },
      {
        id: 'q2',
        type: 'multiple_choice',
        options: ['41', '42'],
        correctOptionIndex: 1,
        explanation: 'Second option',
      },
    ],
  });
  const serialized = JSON.stringify(publicQuiz);

  assert.equal(serialized.includes('acceptedAnswers'), false);
  assert.equal(serialized.includes('correctOptionIndex'), false);
  assert.equal(serialized.includes('explanation'), false);
  assert.equal(serialized.includes('hint'), false);
  assert.equal(serialized.includes('sourceDocx'), false);
});

test('video belgisi havolani oshkor qilmaydi va bo‘sh yoki eski bayroqqa aldanmaydi', () => {
  for (const safe of [quizOutline, stripQuizAnswers]) {
    for (const videoSolutionUrl of [undefined, '', '   ', 42]) {
      assert.equal(safe({ videoSolutionUrl, hasVideoSolution: true }).hasVideoSolution, false);
    }
    const quiz = safe({ videoSolutionUrl: 'https://youtu.be/dQw4w9WgXcQ', hasVideoSolution: false });
    assert.equal(quiz.hasVideoSolution, true);
    assert.equal(quiz.videoSolutionUrl, undefined);
    assert.equal(JSON.stringify(quiz).includes('youtu.be'), false);
  }
});

test('published ordinary practice returns matrix status without question or keys', () => {
  const result = resultForStudent({
    id: 'result-1',
    completedAt: '2026-09-18T00:00:00.000Z',
    evaluations: [{
      questionId: 'q1',
      type: 'multiple_choice',
      questionText: 'Qaysi son katta?',
      options: ['41', '42'],
      isCorrect: false,
      selectedOption: 0,
      correctOptionIndex: 1,
      correctAnswerText: 'B) 42',
      explanation: 'Second option',
      aiExplanation: 'Qadam 1: ...',
    }],
  }, 'published');

  assert.equal(result.status, 'completed');
  assert.equal(result.quizStatus, 'published');
  assert.equal(result.answersReleased, false);

  assert.equal(result.evaluations[0].isCorrect,false);assert.equal(result.evaluations[0].answered,true);
  for(const key of ['questionText','options','selectedOption','correctOptionIndex','correctAnswerText','explanation','aiExplanation']) assert.equal(Object.hasOwn(result.evaluations[0],key),false);
  assert.equal(result.mashqTahliliYopiq, true);
});

test('ordinary practice matrix separates wrong and unanswered without exposing answers', () => {
  const result = resultForStudent({
    evaluations: [
      { questionId: 'q1', type: 'multiple_choice', isCorrect: false, selectedOption: -1 },
      { questionId: 'q2', type: 'open_ended', isCorrect: false, userAnswerText: 'Javob yozilmagan' },
      { questionId: 'q3', type: 'open_ended', isCorrect: false, userAnswerText: '180' },
    ],
  }, 'published');

  assert.deepEqual(result.evaluations.map(e=>e.answered),[false,false,true]);
  assert.ok(!JSON.stringify(result).includes('180'));
});

test('closed real exam exposes correct answers and solutions', () => {
  const result = resultForStudent({
    id: 'result-1',
    oddiyRejim: 'imtihon',
    completedAt: '2026-09-18T00:00:00.000Z',
    evaluations: [{
      isCorrect: false,
      selectedOption: 0,
      correctOptionIndex: 1,
      correctAnswerText: 'B) 42',
      explanation: 'Second option',
    }],
  }, 'closed');

  assert.equal(result.answersReleased, true);
  assert.equal(result.evaluations[0].correctOptionIndex, 1);
  assert.equal(result.evaluations[0].correctAnswerText, 'B) 42');
  assert.equal(result.evaluations[0].explanation, 'Second option');
});

test('katalog faqat metama’lumot oladi, savol matni va javobi yashirin', () => {
  const outline = quizOutline({
    id: 'quiz',
    title: 'Algebra',
    subject: 'Matematika',
    durationMinutes: 30,
    blockSubjects: [{ id: 'fizika', name: 'Fizika', isCompulsory: false, questionCount: 30, pointsPerQuestion: 3.1, secret: 'YASHIRIN', questions: [{ text: 'YASHIRIN' }] }, null],
    sourceDocx: { secret: true },
    questions: [
      {
        id: 'q1',
        type: 'multiple_choice',
        points: 1,
        text: 'Poytaxt qayer?',
        options: ['Toshkent', 'Samarqand'],
        optionContents: [{ text: 'Toshkent' }],
        imageUrl: 'data:image/png;base64,AAA',
        correctOptionIndex: 0,
        explanation: 'Chunki',
      },
      { id: 'q2', type: 'open_ended', points: 2, text: 'Yozing', acceptedAnswers: ['42'] },
    ],
  });

  // Katalog kartochkasi uchun kerak bo'lgan ma'lumot qoladi.
  assert.equal(outline.title, 'Algebra');
  assert.equal(outline.durationMinutes, 30);
  assert.equal(outline.blockSubjects.length, 1);
  assert.equal(outline.blockSubjects[0].name, 'Fizika');
  assert.equal(outline.blockSubjects[0].questionCount, 30);
  assert.equal(JSON.stringify(outline.blockSubjects).includes('YASHIRIN'), false);
  assert.equal(outline.questions.length, 2);
  assert.equal(outline.questions[0].type, 'multiple_choice');
  assert.equal(outline.questions[1].points, 2);

  // Savol mazmuni umuman yuborilmaydi.
  const serialized = JSON.stringify(outline);
  assert.equal(serialized.includes('Poytaxt'), false);
  assert.equal(serialized.includes('Toshkent'), false);
  assert.equal(serialized.includes('base64'), false);
  assert.equal(serialized.includes('Chunki'), false);
  assert.equal(serialized.includes('secret'), false);
  assert.equal(serialized.includes('42'), false);
  for (const q of outline.questions) {
    assert.equal(q.text, undefined);
    assert.equal(q.options, undefined);
    assert.equal(q.correctOptionIndex, undefined);
  }
});

test('matching questions with individual points calculate exact total and partial points', () => {
  const result = gradeQuiz({
    quiz: {
      id: 'quiz_matching',
      questions: [
        {
          id: 'm1',
          type: 'multiple_choice',
          points: 1.5,
          matchingGroupId: 'group_1',
          correctOptionIndex: 0,
        },
        {
          id: 'm2',
          type: 'multiple_choice',
          points: 2.1,
          matchingGroupId: 'group_1',
          correctOptionIndex: 1,
        },
        {
          id: 'm3',
          type: 'multiple_choice',
          points: 3.1,
          matchingGroupId: 'group_1',
          correctOptionIndex: 2,
        },
      ],
    },
    answers: {
      m1: { selectedOption: 0 },
      m2: { selectedOption: 3 },
      m3: { selectedOption: 2 },
    },
    studentName: 'Ali',
    timeSpentSeconds: 60,
    resultId: 'res_matching_1',
  });

  assert.equal(result.maxPoints, 6.7);
  assert.equal(result.totalEarnedPoints, 4.6);
  assert.equal(result.evaluations[0].earnedPoints, 1.5);
  assert.equal(result.evaluations[1].earnedPoints, 0);
  assert.equal(result.evaluations[2].earnedPoints, 3.1);
});

test('shartsiz ochiq savol mustaqil ball va tekshiruvi', () => {
  const result = gradeQuiz({
    quiz: {
      id: 'quiz_open_simple',
      questions: [
        {
          id: 'q_simple',
          type: 'open_ended',
          points: 3.3,
          acceptedAnswers: ['42', 'x = 42'],
        },
      ],
    },
    answers: {
      q_simple: { textAnswer: '42' },
    },
    studentName: 'Vali',
    timeSpentSeconds: 15,
    resultId: 'res_simple_1',
  });

  assert.equal(result.maxPoints, 3.3);
  assert.equal(result.totalEarnedPoints, 3.3);
  assert.equal(result.evaluations[0].isCorrect, true);
  assert.equal(result.evaluations[0].earnedPoints, 3.3);
});

test('shartli ochiq savol kichik a, b harflari va mustaqil ballar bo‘yicha baholanadi', () => {
  const result = gradeQuiz({
    quiz: {
      id: 'quiz_open_cond',
      questions: [
        {
          id: 'q_cond',
          type: 'open_ended',
          points: 15,
          conditions: [
            { id: 'c1', label: 'a', title: 'a)', points: 7.5, acceptedAnswers: ['10'] },
            { id: 'c2', label: 'b', title: 'b)', points: 7.5, acceptedAnswers: ['20'] },
          ],
        },
      ],
    },
    answers: {
      q_cond: { conditionAnswers: { c1: '10', c2: '99' } },
    },
    studentName: 'Gani',
    timeSpentSeconds: 45,
    resultId: 'res_cond_1',
  });

  assert.equal(result.maxPoints, 15);
  assert.equal(result.totalEarnedPoints, 7.5);
  assert.equal(result.evaluations[0].conditionEvaluations[0].label, 'a');
  assert.equal(result.evaluations[0].conditionEvaluations[0].isCorrect, true);
  assert.equal(result.evaluations[0].conditionEvaluations[0].earnedPoints, 7.5);
  assert.equal(result.evaluations[0].conditionEvaluations[1].label, 'b');
  assert.equal(result.evaluations[0].conditionEvaluations[1].isCorrect, false);
  assert.equal(result.evaluations[0].conditionEvaluations[1].earnedPoints, 0);
  assert.equal(result.evaluations[0].userAnswerText.includes('a) "10"'), true);
});

test('aralash testda yopiq 5 ball, ochiq shartsiz 3.3 ball va shartli 7.5+7.5 ball integratsiyasi', () => {
  const result = gradeQuiz({
    quiz: {
      id: 'quiz_mixed_presets',
      questions: [
        {
          id: 'q_mc',
          type: 'multiple_choice',
          points: 5,
          options: ['A', 'B'],
          correctOptionIndex: 0,
        },
        {
          id: 'q_simple',
          type: 'open_ended',
          points: 3.3,
          acceptedAnswers: ['50'],
        },
        {
          id: 'q_cond',
          type: 'open_ended',
          points: 15,
          conditions: [
            { id: 'ca', label: 'a', title: 'a)', points: 7.5, acceptedAnswers: ['1'] },
            { id: 'cb', label: 'b', title: 'b)', points: 7.5, acceptedAnswers: ['2'] },
          ],
        },
      ],
    },
    answers: {
      q_mc: { selectedOption: 0 },
      q_simple: { textAnswer: '50' },
      q_cond: { conditionAnswers: { ca: '1', cb: '2' } },
    },
    studentName: 'Salim',
    timeSpentSeconds: 120,
    resultId: 'res_mixed_1',
  });

  assert.equal(result.maxPoints, 23.3);
  assert.equal(result.totalEarnedPoints, 23.3);
  assert.equal(result.percentage, 100);
});

test('DTM / BMBA 5 ta fan, 90 ta savol, 189 ball blok test baholanishi va fanlar statistikasi', () => {
  const blockSubjects = [
    { id: 'ona_tili', name: 'Ona tili', isCompulsory: true, questionCount: 10, pointsPerQuestion: 1.1, startQuestionNumber: 1, endQuestionNumber: 10 },
    { id: 'matematika_majburiy', name: 'Matematika', isCompulsory: true, questionCount: 10, pointsPerQuestion: 1.1, startQuestionNumber: 11, endQuestionNumber: 20 },
    { id: 'tarix_majburiy', name: 'O‘zbekiston tarixi', isCompulsory: true, questionCount: 10, pointsPerQuestion: 1.1, startQuestionNumber: 21, endQuestionNumber: 30 },
    { id: 'fan_1', name: 'Matematika (1-fan)', isCompulsory: false, questionCount: 30, pointsPerQuestion: 3.1, startQuestionNumber: 31, endQuestionNumber: 60 },
    { id: 'fan_2', name: 'Fizika (2-fan)', isCompulsory: false, questionCount: 30, pointsPerQuestion: 2.1, startQuestionNumber: 61, endQuestionNumber: 90 },
  ];

  const questions = [];
  const answers = {};

  // 1-10: Ona tili (1.1 ball)
  for (let i = 1; i <= 10; i++) {
    const id = `q_${i}`;
    questions.push({ id, type: 'multiple_choice', points: 1.1, correctOptionIndex: 0, subject: 'Ona tili', blockSubjectId: 'ona_tili' });
    // 8 ta to'g'ri (1..8)
    if (i <= 8) answers[id] = { selectedOption: 0 };
    else answers[id] = { selectedOption: 1 };
  }

  // 11-20: Matematika majburiy (1.1 ball)
  for (let i = 11; i <= 20; i++) {
    const id = `q_${i}`;
    questions.push({ id, type: 'multiple_choice', points: 1.1, correctOptionIndex: 0, subject: 'Matematika', blockSubjectId: 'matematika_majburiy' });
    // 10 ta to'g'ri
    answers[id] = { selectedOption: 0 };
  }

  // 21-30: O‘zbekiston tarixi (1.1 ball)
  for (let i = 21; i <= 30; i++) {
    const id = `q_${i}`;
    questions.push({ id, type: 'multiple_choice', points: 1.1, correctOptionIndex: 0, subject: 'O‘zbekiston tarixi', blockSubjectId: 'tarix_majburiy' });
    // 7 ta to'g'ri (21..27)
    if (i <= 27) answers[id] = { selectedOption: 0 };
    else answers[id] = { selectedOption: 1 };
  }

  // 31-60: 1-fan Matematika (3.1 ball)
  for (let i = 31; i <= 60; i++) {
    const id = `q_${i}`;
    questions.push({ id, type: 'multiple_choice', points: 3.1, correctOptionIndex: 0, subject: 'Matematika (1-fan)', blockSubjectId: 'fan_1' });
    // 25 ta to'g'ri (31..55)
    if (i <= 55) answers[id] = { selectedOption: 0 };
    else answers[id] = { selectedOption: 1 };
  }

  // 61-90: 2-fan Fizika (2.1 ball)
  for (let i = 61; i <= 90; i++) {
    const id = `q_${i}`;
    questions.push({ id, type: 'multiple_choice', points: 2.1, correctOptionIndex: 0, subject: 'Fizika (2-fan)', blockSubjectId: 'fan_2' });
    // 20 ta to'g'ri (61..80)
    if (i <= 80) answers[id] = { selectedOption: 0 };
    else answers[id] = { selectedOption: 1 };
  }

  const result = gradeQuiz({
    quiz: {
      id: 'dtm_block_mock_1',
      title: 'DTM Mock 1',
      quizType: 'block_test',
      blockSubjects,
      questions,
    },
    answers,
    studentName: 'Temur',
    timeSpentSeconds: 7200,
    resultId: 'res_dtm_1',
  });

  assert.equal(result.totalQuestions, 90);
  assert.equal(result.maxPoints, 189);
  // 8 * 1.1 (8.8) + 10 * 1.1 (11.0) + 7 * 1.1 (7.7) + 25 * 3.1 (77.5) + 20 * 2.1 (42.0) = 147.0
  assert.equal(result.totalEarnedPoints, 147);
  assert.equal(result.multipleChoiceCorrect, 8 + 10 + 7 + 25 + 20); // 70 ta to'g'ri
  assert.equal(result.blockResults?.length, 5);

  const [ot, mm, tm, f1, f2] = result.blockResults;
  assert.equal(ot.subjectName, 'Ona tili');
  assert.equal(ot.correctAnswers, 8);
  assert.equal(ot.earnedPoints, 8.8);
  assert.equal(ot.maxPoints, 11);

  assert.equal(mm.subjectName, 'Matematika');
  assert.equal(mm.correctAnswers, 10);
  assert.equal(mm.earnedPoints, 11);
  assert.equal(mm.maxPoints, 11);

  assert.equal(tm.subjectName, 'O‘zbekiston tarixi');
  assert.equal(tm.correctAnswers, 7);
  assert.equal(tm.earnedPoints, 7.7);
  assert.equal(tm.maxPoints, 11);

  assert.equal(f1.subjectName, 'Matematika (1-fan)');
  assert.equal(f1.correctAnswers, 25);
  assert.equal(f1.earnedPoints, 77.5);
  assert.equal(f1.maxPoints, 93);

  assert.equal(f2.subjectName, 'Fizika (2-fan)');
  assert.equal(f2.correctAnswers, 20);
  assert.equal(f2.earnedPoints, 42);
  assert.equal(f2.maxPoints, 63);
});




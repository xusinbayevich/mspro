import {
  Quiz, 
  UserAnswer, 
  QuizResult, 
  QuestionEvaluation, 
  ConditionEvaluation, 
  SubCondition,
  StudentAccount
} from '../types';
import { randomId } from '../lib/randomId';
import { ASOSIY_FANLAR, fanlarniBirlashtir } from '../data/fanlar.ts';

/**
 * O'quvchi obunasining haqiqatan faol ekanligini bir xil va qat'iy tekshiradi.
 * Obuna bo'lmasa, statusi 'expired' bo'lsa yoki tugash sanasi o'tib ketgan bo'lsa -> false.
 */
export { isStudentSubActive } from './obunaHolati';


/**
 * Javob solishtirish serverdagi bilan bitta: brauzer va server bir xil
 * qoidada baholaydi (aralash kasr, `0,5` = `1/2`, `x = 3` = `3`).
 */
import { normalizeMathText, isAnswerAccepted } from "../../api/_lib/grade";
import { bahoDarajasi } from './bahoDarajasi';
export { normalizeMathText, isAnswerAccepted };

/**
 * Testni to'liq baholash
 */
export const evaluateQuiz = (
  quiz: Quiz,
  userAnswers: Record<string, UserAnswer>,
  studentName: string,
  timeSpentSeconds: number,
  studentGroup?: string,
  studentUsername?: string,
): QuizResult => {
  let totalEarnedPoints = 0;
  let maxPoints = 0;
  let mcTotal = 0;
  let mcCorrect = 0;
  let openTotal = 0;
  let openCorrect = 0;

  const evaluations: QuestionEvaluation[] = quiz.questions.map((q) => {
    const condPointsSum = q.conditions?.reduce((sum, c) => sum + (Number(c.points) || 0), 0) ?? 0;
    const qEffectivePoints = (q.type === 'open_ended' && q.conditions && q.conditions.length > 0)
      ? condPointsSum
      : (q.points || 0);
    maxPoints += qEffectivePoints;
    const answer = userAnswers[q.id];

    // 1. YOPIQ TEST (A, B, C, D)
    if (q.type === 'multiple_choice') {
      mcTotal++;
      const isSelected = answer?.selectedOption !== undefined;
      const isCorrect = isSelected && answer.selectedOption === q.correctOptionIndex;
      const earned = isCorrect ? q.points : 0;
      if (isCorrect) mcCorrect++;
      totalEarnedPoints += earned;

      const userChoiceText = isSelected && q.options 
        ? `${String.fromCharCode(65 + (answer.selectedOption || 0))}) ${q.options[answer.selectedOption || 0]}` 
        : 'Javob berilmagan';

      const correctChoiceText = q.options && q.correctOptionIndex !== undefined
        ? `${String.fromCharCode(65 + q.correctOptionIndex)}) ${q.options[q.correctOptionIndex]}`
        : '';

      return {
        questionId: q.id,
        questionText: q.text,
        type: q.type,
        category: q.category,
        points: q.points,
        earnedPoints: earned,
        isCorrect,
        userAnswerText: userChoiceText,
        correctAnswerText: correctChoiceText,
        explanation: q.explanation,
        options: q.options,
        optionImages: q.optionImages,
        selectedOption: answer?.selectedOption,
        correctOptionIndex: q.correctOptionIndex,
        imageUrl: q.imageUrl,
        tableHtml: q.tableHtml,
        content: q.content,
        optionContents: q.optionContents,
        explanationContent: q.explanationContent,
      };
    }

    // 2. OCHIQ TEST (SHARTLI A, B, C... YOKI ODDIY OCHIQ)
    openTotal++;
    
    // Agar ko'p shartli ochiq test bo'lsa (A sharti, B sharti...)
    if (q.conditions && q.conditions.length > 0) {
      let condEarnedSum = 0;
      let allCondsCorrect = true;
      const conditionEvaluations: ConditionEvaluation[] = [];

      q.conditions.forEach((cond: SubCondition) => {
        const userCondAns = answer?.conditionAnswers?.[cond.id] || '';
        const isCondCorrect = isAnswerAccepted(userCondAns, cond.acceptedAnswers);
        const condEarned = isCondCorrect ? cond.points : 0;
        condEarnedSum += condEarned;
        if (!isCondCorrect) {
          allCondsCorrect = false;
        }

        conditionEvaluations.push({
          conditionId: cond.id,
          label: cond.label,
          title: cond.title,
          userAnswer: userCondAns || 'Javob kiritilmagan',
          correctAnswers: cond.acceptedAnswers || [],
          isCorrect: isCondCorrect,
          earnedPoints: condEarned,
          maxPoints: cond.points
        });
      });

      totalEarnedPoints += condEarnedSum;
      if (allCondsCorrect) openCorrect++;

      const userSummary = conditionEvaluations
        .map(c => `${c.label.toLowerCase()}) "${c.userAnswer}" (${c.isCorrect ? 'Toʻgʻri' : 'Notoʻgʻri'})`)
        .join(' | ');

      const correctSummary = conditionEvaluations
        .map(c => `${c.label.toLowerCase()}): [${(c.correctAnswers || []).join(' yoki ')}]`)
        .join(' | ');

      return {
        questionId: q.id,
        questionText: q.text,
        type: q.type,
        category: q.category,
        points: qEffectivePoints,
        earnedPoints: condEarnedSum,
        isCorrect: allCondsCorrect,
        userAnswerText: userSummary,
        correctAnswerText: correctSummary,
        explanation: q.explanation,
        conditionEvaluations,
        imageUrl: q.imageUrl,
        tableHtml: q.tableHtml,
        content: q.content,
        explanationContent: q.explanationContent,
      };
    }

    // Yagona ochiq savol
    const userText = answer?.textAnswer?.trim() || '';
    const accepted = q.acceptedAnswers || [];
    const isCorrect = isAnswerAccepted(userText, accepted);
    const earned = isCorrect ? q.points : 0;
    if (isCorrect) openCorrect++;
    totalEarnedPoints += earned;

    return {
      questionId: q.id,
      questionText: q.text,
      type: q.type,
      category: q.category,
      points: q.points,
      earnedPoints: earned,
      isCorrect,
      userAnswerText: userText || 'Javob yozilmagan',
      correctAnswerText: accepted.join(' yoki '),
      explanation: q.explanation,
      imageUrl: q.imageUrl,
      tableHtml: q.tableHtml,
      content: q.content,
      explanationContent: q.explanationContent,
    };
  });

  const percentage = maxPoints > 0 ? Math.round((totalEarnedPoints / maxPoints) * 100) : 0;

  return {
    id: 'res_' + Date.now(),
    quizId: quiz.id,
    quizTitle: quiz.title,
    subject: quiz.subject,
    quizGrade: quiz.grade || '9-sinf',
    studentName: studentName || 'Oʻquvchi',
    studentUsername,
    studentGroup: studentGroup || '9-A sinf',
    status: 'completed',
    completedAt: new Date().toISOString(),
    timeSpentSeconds,
    totalQuestions: quiz.questions.length,
    multipleChoiceTotal: mcTotal,
    multipleChoiceCorrect: mcCorrect,
    openEndedTotal: openTotal,
    openEndedCorrect: openCorrect,
    totalEarnedPoints: Math.round(totalEarnedPoints * 100) / 100,
    maxPoints: Math.round(maxPoints * 100) / 100,
    percentage,
    evaluations,
  };
};

export const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins} daq ${secs < 10 ? '0' : ''}${secs} son`;
};

export const formatTimer = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export const formatTime = formatTimer;

export const getPerformanceBadge = (percentage: number) => {
  const daraja = bahoDarajasi(percentage);
  if (daraja === 'alo') {
    return {
      label: 'Aʼlo daraja (Muvaffaqiyatli)',
      colorClass: 'text-emerald-700 border-emerald-200',
      bgClass: 'bg-emerald-50'
    };
  }
  if (daraja === 'yaxshi') {
    return {
      label: 'Yaxshi natija',
      colorClass: 'text-blue-700 border-blue-200',
      bgClass: 'bg-blue-50'
    };
  }
  if (daraja === 'qoniqarli') {
    return {
      label: 'Qoniqarli',
      colorClass: 'text-amber-700 border-amber-200',
      bgClass: 'bg-amber-50'
    };
  }
  return {
    label: 'Qoniqarsiz (Yana takrorlang)',
    colorClass: 'text-rose-700 border-rose-200',
    bgClass: 'bg-rose-50'
  };
};



const STUDENT_NAME_KEY = 'ziyo_student_name';
const CUSTOM_QUIZZES_KEY = 'ziyo_custom_quizzes';
export const QUIZ_RESULTS_KEY = 'ziyo_quiz_results';
const DATA_VERSION_KEY = 'xmath_data_version';
/** Baza tozalanganda oshiriladi — eski localStorage bir marta o‘chadi. */
const DATA_VERSION = '3-empty';

const APP_STORAGE_KEYS = [
  DATA_VERSION_KEY,
  'xmath_auth_user',
  'xmath_sidebar_open',
  STUDENT_NAME_KEY,
  CUSTOM_QUIZZES_KEY,
  QUIZ_RESULTS_KEY,
  'ziyo_subjects',
  'ziyo_students_accounts',
  'ziyo_active_student_session',
] as const;

/** Barcha lokal ma’lumotlarni tozalaydi. Admin login/parol faqat .env da qoladi. */
export const wipeLocalAppData = (): void => {
  try {
    for (const key of APP_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
    localStorage.setItem(DATA_VERSION_KEY, DATA_VERSION);
    localStorage.setItem('ziyo_subjects', JSON.stringify(ASOSIY_FANLAR));
    localStorage.setItem(CUSTOM_QUIZZES_KEY, JSON.stringify([]));
    localStorage.setItem(QUIZ_RESULTS_KEY, JSON.stringify([]));
    localStorage.setItem('ziyo_students_accounts', JSON.stringify([]));
  } catch (err) {
    console.error('Failed to wipe local app data', err);
  }
};

/** Yangi bo‘sh baza versiyasiga o‘tkazadi (bir marta). */
export const ensureCleanLocalDatabase = (): void => {
  try {
    if (localStorage.getItem(DATA_VERSION_KEY) === DATA_VERSION) return;
    wipeLocalAppData();
  } catch {
    wipeLocalAppData();
  }
};

export const getSavedStudentName = (): string => {
  try {
    return localStorage.getItem(STUDENT_NAME_KEY) || '';
  } catch {
    return '';
  }
};

export const setSavedStudentName = (name: string): void => {
  try {
    localStorage.setItem(STUDENT_NAME_KEY, name);
  } catch (err) {
    console.error('Failed to save student name to localStorage', err);
  }
};

export const loadSavedQuizzes = (): Quiz[] => {
  try {
    const raw = localStorage.getItem(CUSTOM_QUIZZES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

/** Lokal teacher nusxasidan studentga faqat xavfsiz quiz maydonlarini beradi. */
export const toPublicQuiz = (quiz: Quiz): Quiz => ({
  ...quiz,
  sourceDocx: undefined,
  questions: (quiz.questions || []).map((question) => {
    const {
      correctOptionIndex: _correctOptionIndex,
      acceptedAnswers: _acceptedAnswers,
      explanation: _explanation,
      explanationContent: _explanationContent,
      conditions,
      ...safeQuestion
    } = question;
    return {
      ...safeQuestion,
      explanation: '',
      conditions: conditions?.map(({ acceptedAnswers: _answers, ...safeCondition }) => ({
        ...safeCondition,
        acceptedAnswers: [],
      })),
    };
  }),
});

export const loadPublicSavedQuizzes = (): Quiz[] => loadSavedQuizzes().map(toPublicQuiz);

/** Student/public rejimiga o'tishda teacherning maxfiy lokal nusxalarini olib tashlaydi. */
export const clearSensitiveTeacherStorage = (): void => {
  try {
    localStorage.removeItem(CUSTOM_QUIZZES_KEY);
    localStorage.removeItem('ziyo_students_accounts');
    localStorage.removeItem('ziyo_active_student_session');
    // Natijalar ham: admin keshida barcha o'quvchilarniki turadi, chiqqandan keyin
    // shu kompyuterdagi mehmonga "Natija va tahlil" bo'lib ochilib qolardi.
    localStorage.removeItem(QUIZ_RESULTS_KEY);
    localStorage.removeItem(STUDENT_NAME_KEY);
    // Javoblar serverda qoladi; umumiy kompyuter diskida hisob izi qolmasin.
    Object.keys(localStorage)
      .filter((key) => key.startsWith('ziyo_quiz_progress_'))
      .forEach((key) => localStorage.removeItem(key));
    if (typeof sessionStorage !== 'undefined') {
      Object.keys(sessionStorage)
        .filter((key) => key.startsWith('xmath_submit_'))
        .forEach((key) => sessionStorage.removeItem(key));
    }
  } catch {
    // Storage bloklangan bo'lsa serverdagi role tekshiruvi baribir himoya qiladi.
  }
};

export const saveCustomQuiz = (quiz: Quiz): void => {
  try {
    const existing = loadSavedQuizzes();
    const updated = [quiz, ...existing.filter(q => q.id !== quiz.id)];
    localStorage.setItem(CUSTOM_QUIZZES_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to save custom quiz to localStorage', err);
  }
};

export const deleteCustomQuiz = (quizId: string): Quiz[] => {
  try {
    const updated = loadSavedQuizzes().filter((q) => q.id !== quizId);
    localStorage.setItem(CUSTOM_QUIZZES_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error('Failed to delete custom quiz from localStorage', err);
    return loadSavedQuizzes();
  }
};

export const isQuizDraft = (quiz: Quiz): boolean => quiz.status === 'draft';
export const isQuizClosed = (quiz: Quiz): boolean => quiz.status === 'closed';
export const isQuizPublished = (quiz: Quiz): boolean =>
  quiz.status === 'published' || (!quiz.status && (quiz as any).status !== 'draft' && (quiz as any).status !== 'closed');
export const isQuizAvailableToStudents = (quiz: Quiz): boolean => quiz.status !== 'draft';

export const correctAnswersCount = (result: QuizResult): number =>
  (result.multipleChoiceCorrect || 0) + (result.openEndedCorrect || 0);

export const loadResultsHistory = (): QuizResult[] => {
  try {
    const raw = localStorage.getItem(QUIZ_RESULTS_KEY);
    if (!raw) return [];
    const parsed: QuizResult[] = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((r) => ({
      ...r,
      status: 'completed',
      studentGroup: r.studentGroup || "",
      quizGrade: r.quizGrade || "",
    }));
  } catch {
    return [];
  }
};

export const saveResult = (result: QuizResult): void => {
  try {
    const existing = loadResultsHistory();
    const filtered = existing.filter((r) => r.id !== result.id);
    const updated = [result, ...filtered];
    localStorage.setItem(QUIZ_RESULTS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to save quiz result to localStorage', err);
  }
};

export const MAX_FREE_ATTEMPTS = 2;

/** Bir test — urinishlar soni: shu o‘quvchi ushbu testni necha marta yechganini hisoblaydi. */
export const getQuizAttemptCount = (quizId: string, username?: string): number => {
  const results = loadResultsHistory();
  const filtered = results.filter(
    (r) =>
      r.quizId === quizId &&
      (!username || (r.studentUsername || '').toLowerCase() === username.toLowerCase())
  );
  return filtered.length;
};

/** Urinishlar tugagan (kamida 2 marta yechilgan) testlar id si. */
export const getAttemptedQuizIds = (username?: string): string[] => {
  const results = loadResultsHistory();
  const mine = username
    ? results.filter(
        (r) => (r.studentUsername || '').toLowerCase() === username.toLowerCase(),
      )
    : results;

  // Har bir quiz bo'yicha hisoblaymiz
  const countMap: Record<string, number> = {};
  for (const r of mine) {
    countMap[r.quizId] = (countMap[r.quizId] || 0) + 1;
  }
  return Object.keys(countMap).filter((qid) => countMap[qid] >= MAX_FREE_ATTEMPTS);
};

export const deleteResultById = (id: string): QuizResult[] => {
  try {
    const existing = loadResultsHistory();
    const updated = existing.filter((r) => r.id !== id);
    localStorage.setItem(QUIZ_RESULTS_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error('Failed to delete quiz result from localStorage', err);
    return [];
  }
};

export const deleteResultsForQuiz = (quizId: string): QuizResult[] => {
  try {
    const existing = loadResultsHistory();
    const updated = existing.filter((r) => r.quizId !== quizId);
    localStorage.setItem(QUIZ_RESULTS_KEY, JSON.stringify(updated));
    return updated;
  } catch (err) {
    console.error('Failed to delete quiz results from localStorage', err);
    return loadResultsHistory();
  }
};

/* =========================================================
   FANLAR (SUBJECTS) BOSHQARUVI
   Asosiy fanlar hamma brauzerda mavjud. Admin qo'shgan fanlar saqlanadi.
   ========================================================= */
const SUBJECTS_KEY = 'ziyo_subjects';

export const loadSavedSubjects = (): string[] => {
  try {
    const raw = localStorage.getItem(SUBJECTS_KEY);
    const fanlar = fanlarniBirlashtir(raw ? JSON.parse(raw) : []);
    localStorage.setItem(SUBJECTS_KEY, JSON.stringify(fanlar));
    return fanlar;
  } catch {
    return fanlarniBirlashtir();
  }
};

export const saveSubjects = (subjects: string[]): void => {
  try {
    localStorage.setItem(SUBJECTS_KEY, JSON.stringify(subjects));
  } catch (err) {
    console.error('Failed to save subjects', err);
  }
};

export const addSubject = (newSubjectName: string): string[] => {
  const current = loadSavedSubjects();
  const trimmed = newSubjectName.trim();
  if (!trimmed || current.includes(trimmed)) return current;
  const updated = [...current, trimmed];
  saveSubjects(updated);
  return updated;
};

export const deleteSubject = (subjectToDelete: string): string[] => {
  const current = loadSavedSubjects();
  // Matematika default fan bo'lgani uchun uni o'chirishni cheklash yoki kamida bitta fan qolishi lozim
  const updated = current.filter(s => s !== subjectToDelete);
  const finalSubjects = updated.length > 0 ? updated : ['Matematika'];
  saveSubjects(finalSubjects);
  return finalSubjects;
};

/* =========================================================
   O'QUVCHILAR (LOGIN / PAROL / EXCEL IMPORT) BOSHQARUVI
   Foydalanuvchi talabi: Admin Excel orqali 10 lab, 100 lab o'quvchilarni
   yuklaydi va platforma avtomatik ro'yxatdan o'tkazadi.
   ========================================================= */
const STUDENTS_KEY = 'ziyo_students_accounts';
const CURRENT_STUDENT_SESSION_KEY = 'ziyo_active_student_session';

export const loadSavedStudents = (): StudentAccount[] => {
  try {
    const raw = localStorage.getItem(STUDENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveStudents = (students: StudentAccount[]): void => {
  try {
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(students));
  } catch (err) {
    console.error('Failed to save students to localStorage', err);
  }
};

/** Saqlashdan oldingi sof tayyorlash: server tasdig‘isiz kesh o‘zgarmaydi. */
export const prepareStudentsBulk = (current: StudentAccount[], newStudents: Omit<StudentAccount, 'id' | 'createdAt' | 'status'>[]) => {
  let added = 0;
  let updated = 0;
  const studentMap = new Map<string, StudentAccount>();

  // Avvalgi o'quvchilarni xaritalash
  current.forEach(s => studentMap.set(s.username.toLowerCase(), s));

  newStudents.forEach(item => {
    const usernameKey = item.username.trim().toLowerCase();
    if (!usernameKey) return;

    if (studentMap.has(usernameKey)) {
      // Mavjud bo'lsa yangilash
      const existing = studentMap.get(usernameKey)!;
      studentMap.set(usernameKey, {
        ...existing,
        fullName: item.fullName.trim() || existing.fullName,
        password: item.password.trim() || existing.password,
        group: item.group?.trim() || existing.group
      });
      updated++;
    } else {
      // Yangi qo'shish
      const newAcc: StudentAccount = {
        id: `std_${randomId()}`,
        fullName: item.fullName.trim(),
        username: item.username.trim(),
        password: item.password.trim(),
        group: item.group?.trim() || 'Guruh belgilanmagan',
        createdAt: new Date().toISOString(),
        status: 'active'
      };
      studentMap.set(usernameKey, newAcc);
      added++;
    }
  });

  const nishonlar = new Set(newStudents.map(s => s.username.trim().toLowerCase()));
  return { added, updated, students: Array.from(studentMap.values()), changed: Array.from(studentMap.entries()).filter(([k]) => nishonlar.has(k)).map(([, s]) => s) };
};

export const addStudentsBulk = (newStudents: Omit<StudentAccount, 'id' | 'createdAt' | 'status'>[]): { added: number; updated: number } => {
  const res = prepareStudentsBulk(loadSavedStudents(), newStudents);
  saveStudents(res.students);
  return { added: res.added, updated: res.updated };
};

export const deleteStudent = (id: string): StudentAccount[] => {
  const current = loadSavedStudents();
  const filtered = current.filter(s => s.id !== id);
  saveStudents(filtered);
  return filtered;
};

export const deleteStudentsBulk = (ids: string[]): StudentAccount[] => {
  const current = loadSavedStudents();
  const idSet = new Set(ids);
  const filtered = current.filter(s => !idSet.has(s.id));
  saveStudents(filtered);
  return filtered;
};

export const deleteAllStudents = (): StudentAccount[] => {
  saveStudents([]);
  return [];
};

export const getActiveStudentSession = (): StudentAccount | null => {
  try {
    const raw = localStorage.getItem(CURRENT_STUDENT_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const setActiveStudentSession = (student: StudentAccount | null): void => {
  try {
    if (student) {
      localStorage.setItem(CURRENT_STUDENT_SESSION_KEY, JSON.stringify(student));
      setSavedStudentName(student.fullName);
    } else {
      localStorage.removeItem(CURRENT_STUDENT_SESSION_KEY);
    }
  } catch (err) {
    console.error('Failed to set active student session', err);
  }
};

/* =========================================================
   TEST DAVOM ETTIRISH (IN-PROGRESS QUIZ SESSION RESUME)
   Chiqib ketgan taqdirda qayta kirganda shu joyidan davom etish
   ========================================================= */
const IN_PROGRESS_KEY_PREFIX = 'ziyo_quiz_progress_';

export interface InProgressQuizState {
  quizId: string;
  username: string;
  currentIndex: number;
  answers: Record<string, UserAnswer>;
  remainingSeconds: number;
  secondsElapsed: number;
  updatedAt: number;
}

export const saveInProgressSession = (
  quizId: string,
  username: string,
  state: {
    currentIndex: number;
    answers: Record<string, UserAnswer>;
    remainingSeconds: number;
    secondsElapsed: number;
  }
): void => {
  try {
    const key = `${IN_PROGRESS_KEY_PREFIX}${quizId}_${(username || 'guest').toLowerCase()}`;
    const payload: InProgressQuizState = {
      quizId,
      username: (username || 'guest').toLowerCase(),
      currentIndex: state.currentIndex,
      answers: state.answers,
      remainingSeconds: state.remainingSeconds,
      secondsElapsed: state.secondsElapsed,
      updatedAt: Date.now(),
    };
    localStorage.setItem(key, JSON.stringify(payload));
  } catch (err) {
    console.error('Failed to save in-progress quiz session', err);
  }
};

export const loadInProgressSession = (
  quizId: string,
  username: string
): InProgressQuizState | null => {
  try {
    const key = `${IN_PROGRESS_KEY_PREFIX}${quizId}_${(username || 'guest').toLowerCase()}`;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const data: InProgressQuizState = JSON.parse(raw);
    // 24 soatdan eski sessiyani hisobga olmaymiz
    if (Date.now() - data.updatedAt > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(key);
      return null;
    }
    return data;
  } catch {
    return null;
  }
};

export const clearInProgressSession = (quizId: string, username: string): void => {
  try {
    const key = `${IN_PROGRESS_KEY_PREFIX}${quizId}_${(username || 'guest').toLowerCase()}`;
    localStorage.removeItem(key);
  } catch (err) {
    console.error('Failed to clear in-progress quiz session', err);
  }
};

/**
 * Baholash faqat serverda bajariladi.
 *
 * Sabab: to‘g‘ri javoblar hech qachon o‘quvchining brauzeriga yuborilmaydi,
 * va natija (ball) client’dan qabul qilinmaydi — server o‘zi hisoblaydi.
 */

import { yozmaSavollar } from './yozmaMezon.ts';
import {raschNatijaniTekshir, raschYakuniymi, type RaschNatija} from './rasch.ts';
import {yozmaJavobniOl} from './yozmaJavob.ts';
import {yozmaAvtomatikBahola} from './yozmaAvto.ts';
import { javoblarniTozala } from './javoblar.ts';
import { urinishSiyosati } from './attempts.ts';
import { ochiqTarkib } from './ochiqTarkib.ts';

export type ServerQuestion = {
  id: string;
  yozmaRaqam?: number;
  yozmaBaholash?: 'javob'|'ustoz';
  type: "multiple_choice" | "open_ended";
  text?: string;
  category?: string;
  points?: number;
  options?: string[];
  optionContents?: unknown[];
  optionImages?: (string | undefined)[];
  correctOptionIndex?: number;
  acceptedAnswers?: string[];
  conditions?: {
    id: string;
    label: string;
    title: string;
    titleContent?: unknown;
    acceptedAnswers?: string[];
    points?: number;
    hint?: string;
  }[];
  explanation?: string;
  /** AI tayyorlagan yechim — test yakunlangach o'quvchiga ochiladi. */
  aiExplanation?: string;
  /** `model: "qo‘lda"` — yechimni ustoz o'zi yozgan (AI emas). */
  aiMeta?: { model?: string };
  explanationContent?: unknown;
  content?: unknown;
  imageUrl?: string;
  images?: string[];
  tableHtml?: string;
  dataAsset?: unknown;
  needsReview?: boolean;
  hint?: string;
  matchingGroupId?: string;
  matchingGroupInstruction?: unknown;
  matchingGroupStem?: unknown;
  matchingGroupOptions?: unknown;
  matchingSubNumber?: number;
  matchingSubStem?: unknown;
  subject?: string;
  blockSubjectId?: string;
};

export type ServerQuiz = {
  id: string;
  title?: string;
  subject?: string;
  grade?: string;
  durationMinutes?: number;
  questions?: ServerQuestion[];
  status?: string;
  sourceDocx?: unknown;
  quizType?: string;
  /** Boshlanish vaqti (ISO) — shungacha savollar berilmaydi. */
  startsAt?: string | null;
  /** Milliy sertifikat: "imtihon" — natija e'longacha yashirin; yo'q yoki "mashq" — darhol. */
  milliyRejim?: string;
  oddiyRejim?: string;
  isFree?: boolean;
  blockSubjects?: {
    id: string;
    name: string;
    isCompulsory: boolean;
    questionCount: number;
    pointsPerQuestion: number;
    startQuestionNumber?: number;
    endQuestionNumber?: number;
  }[];
};

export type SubmittedAnswer = {
  questionId?: string;
  type?: string;
  selectedOption?: number;
  textAnswer?: string;
  conditionAnswers?: Record<string, string>;
  conditionSolutions?: Record<string, string>;
  solutionText?: string;
  isFlagged?: boolean;
};

/** Yechim ustoz qo'lida yozilganmi — o'quvchida "AI xato qilishi mumkin" chiqmaydi. */
export const QOLDA_MODEL = "qo‘lda";
const yechimQoldami = (q: { aiMeta?: { model?: string } }) => (q.aiMeta?.model === QOLDA_MODEL ? true : undefined);

/** Savolning to‘g‘ri javobini o‘chirib, o‘quvchiga yuboriladigan nusxani qaytaradi. */
export function stripAnswers(question: ServerQuestion): ServerQuestion {
  const safe: ServerQuestion = {
    id: question.id,
    yozmaRaqam: question.yozmaRaqam,
    yozmaBaholash: question.yozmaBaholash,
    type: question.type,
    text: question.text,
    category: question.category,
    points: question.points,
    options: question.options,
    optionContents: question.optionContents,
    optionImages: question.optionImages,
    content: question.content,
    imageUrl: question.imageUrl,
    images: question.images,
    tableHtml: question.tableHtml,
    dataAsset: question.dataAsset,
    needsReview: question.needsReview,
    matchingGroupId: question.matchingGroupId,
    matchingGroupInstruction: question.matchingGroupInstruction,
    matchingGroupStem: question.matchingGroupStem,
    matchingGroupOptions: question.matchingGroupOptions,
    matchingSubNumber: question.matchingSubNumber,
    matchingSubStem: question.matchingSubStem,
    subject: question.subject,
    blockSubjectId: question.blockSubjectId,
  };

  if (question.conditions?.length) {
    // Shartlar ko‘rinadi (A, B, C…), lekin javoblari emas.
    return {
      ...safe,
      conditions: question.conditions.map((c) => ({
        id: c.id,
        label: c.label,
        title: c.title,
        titleContent: ochiqTarkib(c.titleContent),
        points: c.points,
      })),
    };
  }
  return safe;
}

/** Butun testni o‘quvchiga xavfsiz ko‘rinishga keltiradi. */
export function stripQuizAnswers(quiz: Record<string, unknown>): Record<string, unknown> {
  const questions = Array.isArray(quiz.questions) ? (quiz.questions as ServerQuestion[]) : [];
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    subject: quiz.subject,
    grade: quiz.grade,
    difficulty: quiz.difficulty,
    durationMinutes: quiz.durationMinutes,
    format: quiz.format,
    author: quiz.author,
    publishedBy: quiz.publishedBy,
    isCustom: quiz.isCustom,
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
    publishedAt: quiz.publishedAt,
    closedAt: quiz.closedAt,
    resultsAnnounced: quiz.resultsAnnounced,
    status: quiz.status,
    quizType: quiz.quizType,
    milliyRejim: quiz.milliyRejim,
    oddiyRejim: quiz.oddiyRejim,
    isFree: quiz.isFree === true,
    startsAt: quiz.startsAt ?? null,
    endsAt: quiz.endsAt ?? null,
    blockSubjects: quiz.blockSubjects,
    defaultPoints: quiz.defaultPoints,
    // Faqat son — yechimning o'zi emas (kartochkadagi "AI" belgisi uchun).
    aiCount: quiz.aiCount,
    // Havolani oshkor qilmasdan kartada video mavjudligini bildirish.
    hasVideoSolution: typeof quiz.videoSolutionUrl === 'string' && quiz.videoSolutionUrl.trim().length > 0,
    questions: questions.map(stripAnswers),
  };
}

/**
 * Tizimga kirmagan mehmon uchun test tavsifi — savol matnisiz.
 *
 * Katalog kartochkasi faqat savollar sonini va turini ko'rsatadi, shuning
 * uchun mehmonga savol matni, variantlar va rasmlar umuman yuborilmaydi:
 * aks holda imtihon banki ochiq internetdan yuklab olinardi.
 */
export function quizOutline(quiz: Record<string, unknown>): Record<string, unknown> {
  const questions = Array.isArray(quiz.questions) ? (quiz.questions as ServerQuestion[]) : [];
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description,
    subject: quiz.subject,
    grade: quiz.grade,
    difficulty: quiz.difficulty,
    durationMinutes: quiz.durationMinutes,
    format: quiz.format,
    author: quiz.author,
    publishedBy: quiz.publishedBy,
    isCustom: quiz.isCustom,
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
    publishedAt: quiz.publishedAt,
    closedAt: quiz.closedAt,
    resultsAnnounced: quiz.resultsAnnounced,
    status: quiz.status,
    /* Katalogdagi "Milliy sertifikat" belgisi va natijadagi daraja uchun. */
    quizType: quiz.quizType,
    /* Kartadagi "boshlanadi" sanog'i, muddat va "Imtihon"/"Mashq" belgisi uchun. */
    milliyRejim: quiz.milliyRejim,
    oddiyRejim: quiz.oddiyRejim,
    isFree: quiz.isFree === true,
    startsAt: quiz.startsAt ?? null,
    endsAt: quiz.endsAt ?? null,
    // Katalogdagi fan filtri uchun faqat blok metama’lumoti; savol va javoblar kirmaydi.
    blockSubjects: Array.isArray(quiz.blockSubjects) ? quiz.blockSubjects
      .filter(b => b && typeof b === 'object' && typeof b.name === 'string')
      .map((b: Record<string, unknown>) => ({
        id: typeof b.id === 'string' ? b.id : '', name: b.name,
        isCompulsory: b.isCompulsory === true,
        questionCount: typeof b.questionCount === 'number' ? b.questionCount : 0,
        pointsPerQuestion: typeof b.pointsPerQuestion === 'number' ? b.pointsPerQuestion : 0,
        startQuestionNumber: typeof b.startQuestionNumber === 'number' ? b.startQuestionNumber : undefined,
        endQuestionNumber: typeof b.endQuestionNumber === 'number' ? b.endQuestionNumber : undefined,
      })) : undefined,
    aiCount: quiz.aiCount,
    hasVideoSolution: typeof quiz.videoSolutionUrl === 'string' && quiz.videoSolutionUrl.trim().length > 0,
    questions: questions.map((q) => ({
      id: q.id,
      type: q.type,
      points: q.points,
    })),
  };
}

/**
 * Butun ifodani o‘rab turgan ortiqcha qavslarni olib tashlaydi.
 *
 * MathLive `\left(...
ight)` qo‘shib qo‘yadi, admin esa odatda qavssiz
 * yozadi. Faqat butun ifodani o‘rab turgan qavs olinadi: `(a)+(b)` va
 * `(a+b)*c` daxlsiz qoladi, chunki u yerda qavs ma’noga ta’sir qiladi.
 */
function stripOuterParens(value: string): string {
  let result = value;

  while (result.length > 2 && result.startsWith("(") && result.endsWith(")")) {
    let depth = 0;
    let wrapsWhole = true;

    for (let i = 0; i < result.length; i++) {
      if (result[i] === "(") depth++;
      else if (result[i] === ")") {
        depth--;
        if (depth === 0 && i < result.length - 1) {
          wrapsWhole = false;
          break;
        }
      }
    }

    if (!wrapsWhole || depth !== 0) break;
    result = result.slice(1, -1);
  }

  return result;
}

export function normalizeMathText(input: string): string {
  if (!input) return "";
  const normalized = input
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[​-‍﻿]/g, "")
    // Admin formulasi `$...$`, o'quvchi MathLive javobi esa delimitersiz keladi.
    .replace(/\$/g, "")
    .replace(/\\[()[\]]/g, "")
    // MathLive bir belgili argumentni qavssiz yozadi: `\frac78` = `\frac{7}{8}`, `\sqrt7` = `\sqrt{7}` (LaTeX qoidasi).
    .replace(/\\(d?frac|tfrac)\s*(\{[^{}]*\}|[0-9a-z])\s*(\{[^{}]*\}|[0-9a-z])/g,
      (_, cmd: string, a: string, b: string) => `\\${cmd}${a[0] === "{" ? a : `{${a}}`}${b[0] === "{" ? b : `{${b}}`}`)
    .replace(/\\sqrt\s*(\[[^\]]*\])?\s*([0-9a-z])/g, "\\sqrt$1{$2}")
    // Oddiy kasr `\frac{a}{b}` bo'linish sifatida o'qiladi: MathLive javobida
    // kasr ko'rinishi tabiiy, admin esa `a/b` yoki tayyor sonni yozadi.
    .replace(/\\(?:d?frac|tfrac)\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\(?:left|right)(?![a-z])/g, "")
    // Diqqat: bu yerda `\b` ishlatib bo'lmaydi. MathLive `\times2` ko'rinishida,
    // bo'shliqsiz yozadi — `times` bilan `2` orasida word boundary yo'q, ya'ni
    // `\b` qo'yilsa almashtirish ishlamaydi va to'g'ri javob xato deb baholanadi.
    .replace(/\\(?:times|cdot)(?![a-z])/g, "*")
    .replace(/\\div(?![a-z])/g, "/")
    .replace(/\\(?:quad|qquad)(?![a-z])/g, "")
    .replace(/\\[,;:!]/g, "")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/(\d)\s*,\s*(\d)/g, "$1.$2")
    // Aralash kasr `12 153/5000`: bo'shliq olib tashlansa `12153/5000` bo'lib
    // qiymat buzilardi, shuning uchun `\frac` bilan bir xil ko'rinishga keltiriladi.
    .replace(/(\d)\s+(\d+)\s*\/\s*(\d+)(?![\d.])/g, "$1($2)/($3)")
    // Formulada bo'shliq qiymatni o'zgartirmaydi: `x + 7` va `x+7` teng.
    .replace(/\s+/g, "")
    .trim();

  return stripOuterParens(normalized);
}

const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function strictNumber(input: string): number | null {
  const normalized = input.replace(/^[a-z]\s*=\s*/i, "").trim();

  // Aralash kasr: `12\frac{153}{5000}` → `12(153)/(5000)` = 12 + 153/5000.
  const mixed = normalized.match(/^([+-]?)(\d+)\((\d+)\)\/\((\d+)\)$/);
  if (mixed) {
    const divisor = Number(mixed[4]);
    if (divisor === 0) return null;
    const value = Number(mixed[2]) + Number(mixed[3]) / divisor;
    return mixed[1] === "-" ? -value : value;
  }

  // Oddiy kasr: `3/4` va `0.75` bir xil qiymat deb qaraladi.
  const fraction = normalized.match(/^\(?([^()/]+)\)?\/\(?([^()/]+)\)?$/);
  if (fraction) {
    const top = fraction[1].trim();
    const bottom = fraction[2].trim();
    if (PLAIN_NUMBER.test(top) && PLAIN_NUMBER.test(bottom)) {
      const divisor = Number(bottom);
      if (divisor !== 0) {
        const value = Number(top) / divisor;
        return Number.isFinite(value) ? value : null;
      }
    }
    return null;
  }

  if (!PLAIN_NUMBER.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function safePoints(value: unknown): number {
  const points = Number(value);
  return Number.isFinite(points) && points > 0 ? points : 0;
}

/** |x| ≥ 0.1 da 0.001 farq qabul (3 xonagacha yaxlitlash); kichikroq sonlarda 1% nisbiy — aks holda 1.6e-19 va 0 teng chiqardi. */
function sonlarTeng(a: number, b: number): boolean {
  const farq = Math.abs(a - b);
  return farq === 0 || farq < 0.001 * Math.min(1, 10 * Math.max(Math.abs(a), Math.abs(b)));
}

export function isAnswerAccepted(userAns: string, acceptedList: string[]): boolean {
  const normUser = normalizeMathText(userAns);
  if (!normUser) return false;

  for (const accepted of acceptedList) {
    const normAcc = normalizeMathText(accepted);
    if (normUser === normAcc) return true;

    const userWithoutVar = normUser.replace(/^[a-z]\s*=\s*/i, "").trim();
    const accWithoutVar = normAcc.replace(/^[a-z]\s*=\s*/i, "").trim();
    if (userWithoutVar === accWithoutVar) return true;

    const numUser = strictNumber(userWithoutVar);
    const numAcc = strictNumber(accWithoutVar);
    if (numUser !== null && numAcc !== null && sonlarTeng(numUser, numAcc)) return true;
  }
  return false;
}

export type GradeInput = {
  quiz: ServerQuiz;
  answers: Record<string, SubmittedAnswer>;
  studentName: string;
  studentUsername?: string;
  studentGroup?: string;
  timeSpentSeconds: number;
  resultId: string;
};

/** Testni baholaydi va to‘liq natijani qaytaradi (javoblar bilan — test tugagach ko‘rsatish uchun). */
export function gradeQuiz(input: GradeInput) {
  const { quiz, studentName, studentUsername, studentGroup, timeSpentSeconds, resultId } =
    input;
  const answers = javoblarniTozala(input.answers);
  const questions = quiz.questions || [];

  let totalEarnedPoints = 0;
  let maxPoints = 0;
  let mcTotal = 0;
  let mcCorrect = 0;
  let openTotal = 0;
  let openCorrect = 0;

  const yozma = new Set(yozmaSavollar(quiz).map(q => q.questionId));
  const evaluations = questions.map((q) => {
    if (yozma.has(q.id)) {
      const payload=yozmaJavobniOl(answers[q.id]);
      const qoida=yozmaSavollar(quiz).find(t=>t.questionId===q.id)!;
      const avto=yozmaAvtomatikBahola(q,payload.yozmaJavoblar,qoida.ball,isAnswerAccepted);
      return {
      ...payload,...(avto?{yozmaAvto:avto}:{}),
      questionId: q.id, questionText: q.text || '', type: q.type, category: q.category,
      points: 0, earnedPoints: 0, isCorrect: false, userAnswerText: 'Yozma ish alohida baholanadi',
      correctAnswerText: '', explanation: q.explanation || '', content: q.content,
      yozmaRaqam: yozmaSavollar(quiz).find(t => t.questionId === q.id)?.raqam,
    };}
    const conditionPoints = q.conditions?.reduce((sum, condition) => sum + safePoints(condition.points), 0) ?? 0;
    const points = conditionPoints > 0 ? conditionPoints : safePoints(q.points);
    maxPoints += points;
    const answer = answers[q.id];

    if (q.type === "multiple_choice") {
      mcTotal++;
      const isSelected = typeof answer?.selectedOption === "number";
      const isCorrect = isSelected && answer.selectedOption === q.correctOptionIndex;
      const earned = isCorrect ? points : 0;
      if (isCorrect) mcCorrect++;
      totalEarnedPoints += earned;

      const userChoiceText =
        isSelected && q.options
          ? `${String.fromCharCode(65 + (answer.selectedOption || 0))}) ${
              q.options[answer.selectedOption || 0] ?? ""
            }`
          : "Javob berilmagan";

      const correctChoiceText =
        q.options && q.correctOptionIndex !== undefined
          ? `${String.fromCharCode(65 + q.correctOptionIndex)}) ${
              q.options[q.correctOptionIndex] ?? ""
            }`
          : "";

      return {
        questionId: q.id,
        questionText: q.text || "",
        type: q.type,
        category: q.category,
        points,
        earnedPoints: earned,
        isCorrect,
        userAnswerText: userChoiceText,
        correctAnswerText: correctChoiceText,
        explanation: q.explanation || "",
        aiExplanation: q.aiExplanation || "",
        yechimQolda: yechimQoldami(q),
        options: q.options,
        optionImages: q.optionImages,
        selectedOption: answer?.selectedOption,
        correctOptionIndex: q.correctOptionIndex,
        imageUrl: q.imageUrl,
        tableHtml: q.tableHtml,
        content: q.content,
        optionContents: q.optionContents,
        explanationContent: q.explanationContent,
        matchingGroupId: q.matchingGroupId,
        matchingGroupInstruction: q.matchingGroupInstruction,
        matchingGroupStem: q.matchingGroupStem,
        matchingGroupOptions: q.matchingGroupOptions,
        matchingSubNumber: q.matchingSubNumber,
        matchingSubStem: q.matchingSubStem,
        subject: q.subject,
        blockSubjectId: q.blockSubjectId,
      };
    }

    openTotal++;

    if (q.conditions && q.conditions.length > 0) {
      let condEarnedSum = 0;
      let allCondsCorrect = true;
      const conditionEvaluations = q.conditions.map((cond) => {
        const userCondAns = answer?.conditionAnswers?.[cond.id] || "";
        const accepted = (cond.acceptedAnswers || []).filter((a) => typeof a === "string" && a.trim());
        const isCondCorrect = isAnswerAccepted(userCondAns, accepted);
        const condPoints = safePoints(cond.points);
        const condEarned = isCondCorrect ? condPoints : 0;
        condEarnedSum += condEarned;
        if (!isCondCorrect) allCondsCorrect = false;

        return {
          conditionId: cond.id,
          label: cond.label,
          title: cond.title,
          titleContent: ochiqTarkib(cond.titleContent),
          userAnswer: userCondAns || "Javob kiritilmagan",
          correctAnswers: accepted,
          isCorrect: isCondCorrect,
          earnedPoints: condEarned,
          maxPoints: condPoints,
          hint: cond.hint,
        };
      });

      totalEarnedPoints += condEarnedSum;
      if (allCondsCorrect) openCorrect++;

      return {
        questionId: q.id,
        questionText: q.text || "",
        type: q.type,
        category: q.category,
        points,
        earnedPoints: condEarnedSum,
        isCorrect: allCondsCorrect,
        userAnswerText: conditionEvaluations
          .map(
            (c) =>
              `${c.label.toLowerCase()}) "${c.userAnswer}" (${c.isCorrect ? "Toʻgʻri" : "Notoʻgʻri"})`,
          )
          .join(" | "),
        correctAnswerText: conditionEvaluations
          .map((c) => `${c.label.toLowerCase()}): [${c.correctAnswers.join(" yoki ")}]`)
          .join(" | "),
        explanation: q.explanation || "",
        aiExplanation: q.aiExplanation || "",
        yechimQolda: yechimQoldami(q),
        conditionEvaluations,
        imageUrl: q.imageUrl,
        tableHtml: q.tableHtml,
        content: q.content,
        explanationContent: q.explanationContent,
        subject: q.subject,
        blockSubjectId: q.blockSubjectId,
      };
    }

    const userText = (answer?.textAnswer || "").trim();
    const accepted = (q.acceptedAnswers || []).filter((a) => typeof a === "string" && a.trim());
    const isCorrect = isAnswerAccepted(userText, accepted);
    const earned = isCorrect ? points : 0;
    if (isCorrect) openCorrect++;
    totalEarnedPoints += earned;

    return {
      questionId: q.id,
      questionText: q.text || "",
      type: q.type,
      category: q.category,
      points,
      earnedPoints: earned,
      isCorrect,
      userAnswerText: userText || "Javob yozilmagan",
      correctAnswerText: accepted.join(" yoki "),
      explanation: q.explanation || "",
        aiExplanation: q.aiExplanation || "",
        yechimQolda: yechimQoldami(q),
      imageUrl: q.imageUrl,
      tableHtml: q.tableHtml,
      content: q.content,
      explanationContent: q.explanationContent,
      subject: q.subject,
      blockSubjectId: q.blockSubjectId,
    };
  });

  const percentage = maxPoints > 0 ? Math.round((totalEarnedPoints / maxPoints) * 100) : 0;

  const blockResults = quiz.blockSubjects && quiz.blockSubjects.length > 0
    ? quiz.blockSubjects.map((bs) => {
        const subjectEvals = evaluations.filter((ev, qIdx) => {
          if (ev.blockSubjectId) return ev.blockSubjectId === bs.id;
          if (ev.subject && ev.subject === bs.name) return true;
          const qNum = qIdx + 1;
          if (bs.startQuestionNumber && bs.endQuestionNumber) {
            return qNum >= bs.startQuestionNumber && qNum <= bs.endQuestionNumber;
          }
          return false;
        });

        const totalQuestions = subjectEvals.length || bs.questionCount;
        const correctAnswers = subjectEvals.filter((ev) => ev.isCorrect).length;
        const earnedPoints = Math.round(subjectEvals.reduce((sum, ev) => sum + ev.earnedPoints, 0) * 10) / 10;
        const maxPts = Math.round(
          (subjectEvals.length > 0
            ? subjectEvals.reduce((sum, ev) => sum + ev.points, 0)
            : bs.questionCount * bs.pointsPerQuestion) * 10
        ) / 10;
        const pct = maxPts > 0 ? Math.round((earnedPoints / maxPts) * 100) : 0;

        return {
          subjectId: bs.id,
          subjectName: bs.name,
          isCompulsory: bs.isCompulsory,
          totalQuestions,
          correctAnswers,
          earnedPoints,
          maxPoints: maxPts,
          percentage: pct,
        };
      })
    : undefined;

  return {
    id: resultId,
    quizId: quiz.id,
    quizTitle: quiz.title || "",
    quizType: quiz.quizType,
    oddiyRejim: quiz.oddiyRejim,
    milliyRejim: quiz.milliyRejim,
    subject: quiz.subject || "",
    quizGrade: quiz.grade || "",
    studentName: studentName || "Oʻquvchi",
    studentUsername,
    studentGroup: studentGroup || "",
    status: "completed" as const,
    completedAt: new Date().toISOString(),
    timeSpentSeconds,
    totalQuestions: questions.length,
    multipleChoiceTotal: mcTotal,
    multipleChoiceCorrect: mcCorrect,
    openEndedTotal: openTotal,
    openEndedCorrect: openCorrect,
    totalEarnedPoints: Math.round(totalEarnedPoints * 100) / 100,
    maxPoints: Math.round(maxPoints * 100) / 100,
    percentage,
    evaluations,
    blockResults,
  };
}

/**
 * Oddiy mashqda matritsa ochiq, savol va yechim test yopilgach ochiladi.
 * Milliy mashqda faqat yakuniy Rasch jamlamasi, kalitlar doim yopiq.
 * Imtihonda test yopilishi va yakuniy baholash/e’lon tugashi shart.
 */
export function resultForStudent(
  result: Record<string, unknown>,
  quizStatus?: string,
  /** Milliy sertifikat natijasi hali e'lon qilinmagan (`milliy_kutilmoqda`). */
  milliyKutilmoqda = false,
  _mashqRuxsat = true,
  tartib?: { bepul: boolean; urinishlar: number; imtihon: boolean; milliy?: boolean; quizType?: string; oddiyRejim?: string; milliyRejim?: string },
): Record<string, unknown> {
  if (tartib) result = { ...result, quizType: tartib.quizType || result.quizType, oddiyRejim: tartib.oddiyRejim || result.oddiyRejim, milliyRejim: tartib.milliyRejim || result.milliyRejim };
  if(result.rasch&&typeof result.rasch==='object')result={...result,rasch:raschNatijaniTekshir(result.rasch as RaschNatija)};
  const normalizedQuizStatus = quizStatus || ((result.quizStatus as string) || "published");
  const siyosat = urinishSiyosati(result);
  const imtihon = tartib?.imtihon ?? siyosat.birMartalik;
  const milliy = tartib?.milliy ?? (siyosat.milliy || !!result.rasch);
  const yozmaKutilmoqda = Number((result.yozma as { baholanmagan?: number } | undefined)?.baholanmagan ?? 0) > 0;
  const flags = { mashqTahliliYopiq: !imtihon && (milliy || normalizedQuizStatus !== 'closed'), natijaFaqatRasch: milliy, ikkinchiUrinishKerak: false, mashqObunaKerak: false };
  if (yozmaKutilmoqda || milliyKutilmoqda ||
    ((imtihon || milliy) && normalizedQuizStatus !== 'closed') || (milliy && !result.rasch)) {
    return { ...kutilayotganNatija(result, normalizedQuizStatus), ...flags };
  }
  const rasch = result.rasch as RaschNatija | undefined;
  const yakuniyRasch = raschYakuniymi(rasch);
  // Obuna kirishni boshqaradi. Topshirilgan haqiqiy imtihonning e’lon qilingan
  // tahlili obuna muddati tugagani uchun qayta berkitilmaydi.
  if (!yozmaKutilmoqda && (!milliy || imtihon) && normalizedQuizStatus === 'closed' && (!milliy || yakuniyRasch)) {
    return { ...result, ...flags, status: 'completed', quizStatus: normalizedQuizStatus, answersReleased: true, natijaKutilmoqda: false };
  }
  // Mashqda kalit, video, AI izohi, yozma bandlar va savol kesimidagi belgilar
  // biror urinishda ham berilmaydi. Yangi maydonlar ham oq ro‘yxatsiz chiqmaydi.
  const summary = { ...kutilayotganNatija(result, normalizedQuizStatus), ...flags, natijaKutilmoqda: false };
  if (milliy) {
    return { ...summary, rasch: rasch && { ball: rasch.ball, daraja: rasch.daraja, taxminiy: rasch.taxminiy, sabab: rasch.sabab, shkala: rasch.shkala,
      ...(rasch.shkala === 't-fan-v3' ? { otm1: rasch.otm1 ?? null, otm2: rasch.otm2 ?? null } : {}),
      // Mashqda savol kesimi yopiq: faqat o'rin. Profil ham berilmaydi — bitta savolli bo'lim/daraja (masalan, fizika 32)
      // "0/1" yoki "1/1" bilan o'sha savol natijasini ochib qo'yardi.
      ...(rasch.diagnostika ? { diagnostika: { orin: rasch.diagnostika.orin, jami: rasch.diagnostika.jami, pastda: rasch.diagnostika.pastda,
        fan: rasch.diagnostika.fan, profil: null, qiyinlik: {}, tavsiya: [], tavsiyaBall: null } } : {}) },
      yozma: result.yozma && { ball: yozmaKutilmoqda ? null : (result.yozma as { ball?: unknown }).ball, maksimal: (result.yozma as { maksimal?: unknown }).maksimal,
        baholanmagan: (result.yozma as { baholanmagan?: number }).baholanmagan ?? 0, topshiriqlar: [],
        yakuniyBall:(result.yozma as import('./yozmaMezon').YozmaNatija).yakuniyBall??null,
        yakuniyDaraja:(result.yozma as import('./yozmaMezon').YozmaNatija).yakuniyDaraja??null,
        yakuniyUsul:(result.yozma as import('./yozmaMezon').YozmaNatija).yakuniyUsul } };
  }
  // Oddiy mashq: matritsa uchun faqat holat. Savol matni, foydalanuvchi
  // javobi, variantlar, to'g'ri kalit, rasm, video va yechim oq ro'yxatda yo'q.
  const javobBor = (value: unknown) => typeof value === 'string' && !!value.trim() && !/^Javob (?:yozilmagan|kiritilmagan|berilmagan)$/i.test(value.trim());
  const evaluations = (Array.isArray(result.evaluations) ? result.evaluations : []).map((e: Record<string, unknown>) => {
    const conditions = Array.isArray(e.conditionEvaluations) ? e.conditionEvaluations.map((c: Record<string, unknown>) => ({
      conditionId: c.conditionId, label: c.label, isCorrect: c.isCorrect === true,
      answered: typeof c.answered === 'boolean' ? c.answered : javobBor(c.userAnswer),
      earnedPoints: c.earnedPoints, maxPoints: c.maxPoints,
    })) : undefined;
    return { questionId: e.questionId, type: e.type, isCorrect: e.isCorrect === true,
      answered: typeof e.answered === 'boolean' ? e.answered : conditions ? conditions.some(c => c.answered) :
        e.type === 'multiple_choice' ? typeof e.selectedOption === 'number' && e.selectedOption >= 0 : javobBor(e.userAnswerText),
      points: e.points, earnedPoints: e.earnedPoints, conditionEvaluations: conditions,
    };
  });
  return { ...summary, percentage: result.percentage, totalEarnedPoints: result.totalEarnedPoints, maxPoints: result.maxPoints,
    multipleChoiceTotal: result.multipleChoiceTotal, multipleChoiceCorrect: result.multipleChoiceCorrect,
    openEndedTotal: result.openEndedTotal, openEndedCorrect: result.openEndedCorrect, evaluations };
}

/**
 * E'lon qilinmagan milliy sertifikat natijasi — oq ro'yxat: faqat urinish
 * bo'lgani. Ball, foiz, matritsa va javoblar yo'q (Rasch bali qatnashchilarga
 * nisbatan, hamma yechib bo'lgach admin e'lon qiladi).
 */
function kutilayotganNatija(result: Record<string, unknown>, quizStatus: string): Record<string, unknown> {
  return {
    id: result.id,
    quizId: result.quizId,
    quizTitle: result.quizTitle,
    quizType: result.quizType,
    milliyRejim: result.milliyRejim,
    oddiyRejim: result.oddiyRejim,
    subject: result.subject,
    quizGrade: result.quizGrade,
    studentName: result.studentName,
    studentUsername: result.studentUsername,
    studentGroup: result.studentGroup,
    completedAt: result.completedAt,
    timeSpentSeconds: result.timeSpentSeconds,
    totalQuestions: result.totalQuestions,
    attemptNumber: result.attemptNumber,
    status: "completed",
    quizStatus,
    answersReleased: false,
    natijaKutilmoqda: true,
    multipleChoiceTotal: 0,
    multipleChoiceCorrect: 0,
    openEndedTotal: 0,
    openEndedCorrect: 0,
    totalEarnedPoints: 0,
    maxPoints: 0,
    percentage: 0,
    evaluations: [],
  };
}

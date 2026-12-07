import type { Question, QuestionEvaluation, Segment } from '../types';

/*
 * ⚠️ Bu fayl yon menyuda (asosiy bo'lak) ham ishlatiladi. `questionContent`
 * ni import qilmang: u Word parserini (JSZip bilan) tortib keladi va saytning
 * birinchi yuklanishini ~100 KB og'irlashtiradi.
 *
 * Moslashtirish bloki FAQAT `matchingGroupId` bilan belgilanadi. Variantlar
 * soniga qarab "taxmin qilish" yo'q: 5–6 variantli oddiy savollar ketma-ket
 * kelsa ham ular oddiy savol bo'lib qoladi.
 */

export interface MatchingOption {
  letter: string;
  content?: Segment[];
  text: string;
}

export interface MatchingSubQuestion {
  question: Question;
  originalIndex: number;
  subNumber: number;
  /** Savolning o'z matni. Yo'q bo'lsa ko'rsatuvchi `stemOf(question)` ni ishlatadi. */
  subStem?: Segment[];
  correctOptionIndex?: number;
}

export type QuestionBlock =
  | {
      type: 'single';
      question: Question;
      originalIndex: number;
      originalIndices: number[];
      displayNumber: number;
    }
  | {
      type: 'matching';
      groupId: string;
      numbers: number[]; // Masalan [33, 34, 35]
      originalIndices: number[]; // Masalan [32, 33, 34]
      subQuestions: MatchingSubQuestion[];
      commonInstruction?: Segment[];
      commonStem?: Segment[];
      options: MatchingOption[];
      displayLabel: string; // "33–35"
    };

export interface MatchingEvaluationItem {
  evaluation: QuestionEvaluation;
  originalIndex: number;
  subNumber: number;
  subStem?: Segment[];
}

export type EvaluationBlock =
  | {
      type: 'single';
      evaluation: QuestionEvaluation;
      originalIndex: number;
      originalIndices: number[];
      displayIndex: number;
      status: 'correct' | 'wrong' | 'unanswered';
    }
  | {
      type: 'matching';
      groupId: string;
      numbers: number[];
      originalIndices: number[];
      items: MatchingEvaluationItem[];
      commonInstruction?: Segment[];
      commonStem?: Segment[];
      options: MatchingOption[];
      displayLabel: string;
      earnedPoints: number;
      maxPoints: number;
      allCorrect: boolean;
      allWrong: boolean;
      status: 'correct' | 'wrong' | 'partial' | 'unanswered';
    };

/**
 * Savol moslashtirish (33–35) guruhiga tegishli ekanini aniqlaydi.
 */
export function isQuestionMatching(q: Question): boolean {
  return !!q.matchingGroupId;
}

/**
 * Savollar massivini bloklarga (yakka savollar va 33–35 moslashtirish bloklariga) ajratadi.
 */
export function groupQuestionsIntoBlocks(questions: Question[]): QuestionBlock[] {
  if (!questions || questions.length === 0) return [];

  const blocks: QuestionBlock[] = [];
  let i = 0;

  while (i < questions.length) {
    const q = questions[i];

    if (q.matchingGroupId) {
      // Barcha bir xil matchingGroupId ga ega savollarni bitta blokga yig'amiz
      const currentGroupId = q.matchingGroupId;
      const groupQuestions: { q: Question; idx: number }[] = [];

      while (i < questions.length && questions[i].matchingGroupId === currentGroupId) {
        groupQuestions.push({ q: questions[i], idx: i });
        i++;
      }

      const originalIndices = groupQuestions.map((g) => g.idx);
      const numbers = groupQuestions.map((g) => g.idx + 1);
      const first = groupQuestions[0].q;

      const subQuestions: MatchingSubQuestion[] = groupQuestions.map((g) => ({
        question: g.q,
        originalIndex: g.idx,
        subNumber: g.idx + 1,
        subStem: g.q.matchingSubStem,
        correctOptionIndex: g.q.correctOptionIndex,
      }));

      const options: MatchingOption[] = (first.matchingGroupOptions || []).length > 0
        ? first.matchingGroupOptions!
        : (first.options || []).map((opt, optIdx) => ({
            letter: String.fromCharCode(65 + optIdx),
            text: opt,
            content: first.optionContents?.[optIdx],
          }));

      const displayLabel = numbers.length > 1
        ? `${numbers[0]}–${numbers[numbers.length - 1]}`
        : `${numbers[0]}`;

      blocks.push({
        type: 'matching',
        groupId: currentGroupId,
        numbers,
        originalIndices,
        subQuestions,
        commonInstruction: first.matchingGroupInstruction,
        commonStem: first.matchingGroupStem,
        options,
        displayLabel,
      });
      continue;
    }

    // Oddiy yakka savol
    blocks.push({
      type: 'single',
      question: q,
      originalIndex: i,
      originalIndices: [i],
      displayNumber: i + 1,
    });
    i++;
  }

  return blocks;
}

/**
 * Natijalar / tahlil oynasi uchun QuestionEvaluation larni bloklarga ajratadi.
 */
export function groupEvaluationsIntoBlocks(
  evaluations: QuestionEvaluation[],
  getQuestionStatus: (ev: QuestionEvaluation) => 'correct' | 'wrong' | 'unanswered',
): EvaluationBlock[] {
  if (!evaluations || evaluations.length === 0) return [];

  const blocks: EvaluationBlock[] = [];
  let i = 0;

  while (i < evaluations.length) {
    const ev = evaluations[i];

    if (ev.matchingGroupId) {
      const currentGroupId = ev.matchingGroupId;
      const group: { ev: QuestionEvaluation; idx: number }[] = [];

      while (i < evaluations.length && evaluations[i].matchingGroupId === currentGroupId) {
        group.push({ ev: evaluations[i], idx: i });
        i++;
      }

      const originalIndices = group.map((g) => g.idx);
      const numbers = group.map((g) => g.idx + 1);
      const first = group[0].ev;

      const items: MatchingEvaluationItem[] = group.map((g) => ({
        evaluation: g.ev,
        originalIndex: g.idx,
        subNumber: g.idx + 1,
        subStem: (g.ev.matchingSubStem as Segment[] | undefined) ?? g.ev.content,
      }));

      const earnedPoints = Math.round(group.reduce((sum, g) => sum + (g.ev.earnedPoints || 0), 0) * 100) / 100;
      const maxPoints = Math.round(group.reduce((sum, g) => sum + (g.ev.points || 0), 0) * 100) / 100;
      const allCorrect = group.every((g) => g.ev.isCorrect);
      const allWrong = group.every((g) => !g.ev.isCorrect && getQuestionStatus(g.ev) === 'wrong');
      const allUnanswered = group.every((g) => getQuestionStatus(g.ev) === 'unanswered');

      const status: 'correct' | 'wrong' | 'partial' | 'unanswered' = allCorrect
        ? 'correct'
        : allUnanswered
        ? 'unanswered'
        : allWrong
        ? 'wrong'
        : 'partial';

      const options: MatchingOption[] = (first.matchingGroupOptions || []).length > 0
        ? (first.matchingGroupOptions as MatchingOption[])
        : (first.options || []).map((opt, optIdx) => ({
            letter: String.fromCharCode(65 + optIdx),
            text: opt,
            content: first.optionContents?.[optIdx],
          }));

      const displayLabel = numbers.length > 1
        ? `${numbers[0]}–${numbers[numbers.length - 1]}`
        : `${numbers[0]}`;

      blocks.push({
        type: 'matching',
        groupId: currentGroupId,
        numbers,
        originalIndices,
        items,
        commonInstruction: first.matchingGroupInstruction as Segment[] | undefined,
        commonStem: first.matchingGroupStem as Segment[] | undefined,
        options,
        displayLabel,
        earnedPoints,
        maxPoints,
        allCorrect,
        allWrong,
        status,
      });
      continue;
    }

    // Oddiy savol
    blocks.push({
      type: 'single',
      evaluation: ev,
      originalIndex: i,
      originalIndices: [i],
      displayIndex: i + 1,
      status: getQuestionStatus(ev),
    });
    i++;
  }

  return blocks;
}

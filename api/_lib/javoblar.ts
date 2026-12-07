import { isPlainObject } from './http.ts';
import type { SubmittedAnswer } from './grade.ts';

/** Heartbeat va topshirishda bir xil javob shartnomasi. */
export function javobXatosi(raw: unknown): string | null {
  if (!isPlainObject(raw)) return 'Javoblar obyekt bo‘lishi kerak.';
  if (Object.keys(raw).length > 500) return 'Javoblar soni juda katta.';
  for (const [id, v] of Object.entries(raw)) {
    if (!id || id.length > 120 || ['__proto__', 'prototype', 'constructor'].includes(id) || !isPlainObject(v)) return 'Javob shakli noto‘g‘ri.';
    if (v.questionId !== undefined && v.questionId !== id) return 'Savol identifikatori mos emas.';
    if (v.selectedOption !== undefined && (!Number.isInteger(v.selectedOption) || Number(v.selectedOption) < 0 || Number(v.selectedOption) > 25)) return 'Javob varianti noto‘g‘ri.';
    if (v.textAnswer !== undefined && (typeof v.textAnswer !== 'string' || v.textAnswer.length > 2000)) return 'Matnli javob noto‘g‘ri.';
    if (v.isFlagged !== undefined && typeof v.isFlagged !== 'boolean') return 'Savol belgisi noto‘g‘ri.';
    if (v.conditionAnswers !== undefined && (!isPlainObject(v.conditionAnswers) || Object.keys(v.conditionAnswers).length > 50 || Object.entries(v.conditionAnswers).some(([k, a]) => !k || k.length > 120 || typeof a !== 'string' || a.length > 2000))) return 'Shart javoblari noto‘g‘ri.';
    if (v.solutionText !== undefined && (typeof v.solutionText !== 'string' || v.solutionText.length > 8000)) return 'Yechim matni 8000 belgigacha bo‘lsin.';
    if (v.conditionSolutions !== undefined && (!isPlainObject(v.conditionSolutions) || Object.keys(v.conditionSolutions).length > 50 || Object.entries(v.conditionSolutions).some(([k, s]) => !k || k.length > 120 || ['__proto__','prototype','constructor'].includes(k) || typeof s !== 'string' || s.length > 8000))) return 'Band yechimlari noto‘g‘ri.';
  }
  return null;
}

/** Eski buzuq yozuv ham baholashni yiqitmaydi; bazadagi asl nusxaga tegilmaydi. */
export function javoblarniTozala(raw: unknown): Record<string, SubmittedAnswer> {
  const out: Record<string, SubmittedAnswer> = Object.create(null);
  if (!isPlainObject(raw)) return out;
  for (const [id, v] of Object.entries(raw).slice(0, 500)) {
    if (['__proto__', 'prototype', 'constructor'].includes(id) || !isPlainObject(v)) continue;
    const a: SubmittedAnswer = { questionId: id };
    if (Number.isInteger(v.selectedOption) && Number(v.selectedOption) >= 0 && Number(v.selectedOption) <= 25) a.selectedOption = Number(v.selectedOption);
    if (typeof v.textAnswer === 'string') a.textAnswer = v.textAnswer.slice(0, 2000);
    if (typeof v.isFlagged === 'boolean') a.isFlagged = v.isFlagged;
    if (typeof v.solutionText === 'string') a.solutionText = v.solutionText.slice(0, 8000);
    if (isPlainObject(v.conditionSolutions)) a.conditionSolutions = Object.fromEntries(Object.entries(v.conditionSolutions).filter(([k, x]) => k && k.length <= 120 && !['__proto__','prototype','constructor'].includes(k) && typeof x === 'string').slice(0, 50).map(([k, x]) => [k, String(x).slice(0, 8000)]));
    if (typeof v.type === 'string') a.type = v.type;
    if (isPlainObject(v.conditionAnswers)) a.conditionAnswers = Object.fromEntries(Object.entries(v.conditionAnswers).filter(([, x]) => typeof x === 'string').slice(0, 50).map(([k, x]) => [k, String(x).slice(0, 2000)]));
    out[id] = a;
  }
  return out;
}

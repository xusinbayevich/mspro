import type { Question, SubCondition } from "../types";
import type { Segment } from "../lib/docx/parseTestDocx";
import { segmentsToPlain, textToSegments } from "../lib/docx/parseTestDocx";

export const CONDITION_LETTERS = Array.from({length:26},(_,i)=>String.fromCharCode(97+i));

export function parseAcceptedRaw(raw: string): string[] {
  return raw
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Saqlashdan oldin javoblar ro'yxatini tozalaydi: bo'sh maydonlar va
 * takrorlar olib tashlanadi, tartib (birinchisi — asosiy) saqlanadi.
 */
export function tozaJavoblar(javoblar: string[] | undefined): string[] {
  const natija: string[] = [];
  for (const j of javoblar || []) {
    const t = j.trim();
    if (t && !natija.includes(t)) natija.push(t);
  }
  return natija;
}

export function formatAcceptedRaw(list: string[] | undefined): string {
  return (list || []).join("\n");
}

export function emptyCondition(label: string, accepted: string[] = [], points = 2): SubCondition {
  const normLabel = label.toLowerCase();
  return {
    id: `cond_${normLabel}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label: normLabel,
    title: `${normLabel})`,
    acceptedAnswers: accepted,
    points,
  };
}

export function defaultOpenConditions(defaultPoints = 2): SubCondition[] {
  return [emptyCondition("a", [], defaultPoints), emptyCondition("b", [], defaultPoints)];
}

export function conditionPointsSum(conditions: SubCondition[]): number {
  return Math.round(conditions.reduce((sum, c) => sum + (Number(c.points) || 0), 0) * 100) / 100;
}

export function relabelConditions(conditions: SubCondition[]): SubCondition[] {
  const raqamli = conditions.length > 0 && conditions.every(c=>/^\d+$/.test(c.label));
  return conditions.map((c, i) => {
    const label = raqamli ? String(i+1) : (CONDITION_LETTERS[i] || String.fromCharCode(97 + i)).toLowerCase();
    const genericTitle =
      /^(?:[A-Za-z]|\d{1,2})\s*sharti$/i.test(c.title.trim()) ||
      /^(?:[A-Za-z]|\d{1,2})\)$/i.test(c.title.trim()) ||
      !c.title.trim();
    return {
      ...c,
      label,
      title: genericTitle ? `${label})` : c.title,
    };
  });
}

export function addCondition(conditions: SubCondition[], defaultPoints = 2): SubCondition[] {
  if (conditions.length >= CONDITION_LETTERS.length && !conditions.every(c=>/^\d+$/.test(c.label))) return conditions;
  const next = conditions.length > 0 && conditions.every(c=>/^\d+$/.test(c.label)) ? String(conditions.length+1) : CONDITION_LETTERS[conditions.length];
  const inheritPoints = conditions.length > 0 ? (Number(conditions[conditions.length - 1].points) || defaultPoints) : defaultPoints;
  return relabelConditions([...conditions, emptyCondition(next, [], inheritPoints)]);
}

export function removeCondition(conditions: SubCondition[], index: number): SubCondition[] {
  if (index < 0 || index >= conditions.length || conditions.length <= 1) return conditions;
  return relabelConditions(conditions.filter((_, i) => i !== index));
}

export function ensureOpenConditions(question: Question): Question {
  if (question.type !== "open_ended") return question;
  if (question.conditions && question.conditions.length > 0) {
    const conditions = relabelConditions(question.conditions);
    return {
      ...question,
      conditions,
      acceptedAnswers: conditions[0]?.acceptedAnswers || [],
      points: conditionPointsSum(conditions) || question.points,
    };
  }
  // Yakka javobga avtomatik a) bandi qo‘shilmaydi. Band faqat faylda
  // mavjud bo‘lsa yoki ustoz shartli formatni o‘zi tanlasa yaratiladi.
  const accepted = tozaJavoblar(question.acceptedAnswers);
  return {
    ...question,
    conditions: undefined,
    acceptedAnswers: accepted,
  };
}

export function openAnswersSummary(question: Question): string {
  if (question.conditions && question.conditions.length > 0) {
    return question.conditions
      .map((c) => `${c.label.toLowerCase()}) ${(c.acceptedAnswers || []).join(" / ") || "—"}`)
      .join(" · ");
  }
  return (question.acceptedAnswers || []).join(" / ");
}

/**
 * Shartning o'z sarlavhasi — "a)" kabi avtomatik yorliq bo'lsa bo'sh qaytaradi.
 *
 * Harf yonma-yon alohida chiziladi, shuning uchun "a)" ni ikkinchi marta
 * ko'rsatish shart emas.
 */
export function conditionTitleSegments(cond: SubCondition): Segment[] {
  const umumiy = (matn: string | undefined): boolean => {
    const t = (matn || "").trim();
    if (!t) return true;
    if (/^[A-Ha-h]\s*sharti$/i.test(t)) return true;
    if (/^[a-h]\)$/i.test(t)) return true;
    return t.toLowerCase() === `${cond.label.toLowerCase()} sharti`;
  };

  if (cond.titleContent?.length) {
    const plain = segmentsToPlain(cond.titleContent).trim();
    return !plain || umumiy(plain) ? [] : cond.titleContent;
  }
  return umumiy(cond.title) ? [] : textToSegments(cond.title);
}

/** Ko‘rish/chop uchun javob qatorlari. Yakka javobda band harfi bo‘lmaydi. */
export function questionConditions(question: Question): SubCondition[] {
  if (question.conditions?.length) return question.conditions;
  const accepted = (question.acceptedAnswers || []).filter(Boolean);
  if (!accepted.length) return [];
  return [
    {
      id: `${question.id}_a`,
      label: "",
      title: "",
      acceptedAnswers: accepted,
      points: question.points || 0,
    },
  ];
}

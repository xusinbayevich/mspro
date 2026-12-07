/** Matnli AI yo‘liga rasmni tashlab yuborib, taxminiy yechim yozdirishdan saqlaydi. */
function tarkibdaRasmBor(value: unknown, depth = 0): boolean {
  if (depth > 32) return true;
  if (typeof value === 'string') return /<img\b|data:image\/|!\[[^\]]*\]\(/i.test(value);
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(v => tarkibdaRasmBor(v, depth + 1));
  const row = value as Record<string, unknown>;
  return row.kind === 'image' || Object.values(row).some(v => tarkibdaRasmBor(v, depth + 1));
}

export const AI_RASM_XABARI = 'Bu savolda rasm bor. Hozirgi AI tahlili rasmni o‘qimaydi. Ustozning tayyor yechimidan foydalaning.';

export function aiSavoldaRasmBor(value: unknown, questions: unknown[] = []): boolean {
  if (!value || typeof value !== 'object') return false;
  const q = value as Record<string, unknown>;
  if (typeof q.imageUrl === 'string' && q.imageUrl.trim()) return true;
  if ([q.images, q.optionImages].some(v => Array.isArray(v) && v.some(s => typeof s === 'string' && s.trim()))) return true;
  const fields = ['text', 'questionText', 'content', 'options', 'optionContents', 'tableHtml', 'conditions', 'conditionEvaluations', 'matchingGroupInstruction', 'matchingGroupStem', 'matchingGroupOptions', 'matchingSubStem', 'dataAsset'];
  if (fields.some(key => tarkibdaRasmBor(q[key]))) return true;
  // Umumiy chizma ko‘pincha guruhning faqat birinchi savolida saqlanadi.
  return typeof q.matchingGroupId === 'string' && questions.some(other => {
    if (!other || typeof other !== 'object' || other === value) return false;
    const row = other as Record<string, unknown>;
    return row.matchingGroupId === q.matchingGroupId && ['matchingGroupInstruction', 'matchingGroupStem', 'matchingGroupOptions'].some(key => tarkibdaRasmBor(row[key]));
  });
}

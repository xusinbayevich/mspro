type UrinishBelgisi = { id: string; attemptNumber?: number | null; completedAt: string };

/** Urinish raqami asosiy; eski yozuvlarda sana va ID barqaror zaxira bo‘ladi. */
export function yangiUrinishmi(yangi: UrinishBelgisi, oldingi: UrinishBelgisi): boolean {
  const a = Number(yangi.attemptNumber) || 0;
  const b = Number(oldingi.attemptNumber) || 0;
  if (a !== b) return a > b;
  const av = Date.parse(yangi.completedAt) || 0;
  const bv = Date.parse(oldingi.completedAt) || 0;
  if (av !== bv) return av > bv;
  return yangi.id > oldingi.id;
}

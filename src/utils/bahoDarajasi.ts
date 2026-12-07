/** Platformadagi baho nomi va ranglari uchun yagona foiz chegaralari. */
export const BAHO_CHEGARALARI = { alo: 86, yaxshi: 71, qoniqarli: 56 } as const;

export function bahoDarajasi(foiz: number): 'alo' | 'yaxshi' | 'qoniqarli' | 'qoniqarsiz' {
  if (foiz >= BAHO_CHEGARALARI.alo) return 'alo';
  if (foiz >= BAHO_CHEGARALARI.yaxshi) return 'yaxshi';
  if (foiz >= BAHO_CHEGARALARI.qoniqarli) return 'qoniqarli';
  return 'qoniqarsiz';
}

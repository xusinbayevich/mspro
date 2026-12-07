import type { Quiz } from '../types';

/** Test turi — "Testlar" va admin ro'yxatidagi tur filtri uchun. */
export type TestTuri = 'standart' | 'milliy' | 'blok';
export type TurFiltri = 'hammasi' | TestTuri;
/** Milliy sertifikat ichida: mashq (mock) yoki haqiqiy imtihon — faqat admin filtri. */
export type MsRejimFiltri = 'hammasi' | 'mashq' | 'imtihon';

export const TUR_NOMLARI: Record<TestTuri, string> = {
  standart: 'Oddiy test',
  milliy: 'Milliy sertifikat',
  blok: 'Blok test (DTM)',
};

/** Blok test eski yozuvlarda faqat `blockSubjects` bilan belgilangan — katalog belgisi bilan bir xil qoida. */
export function testTuri(q: Pick<Quiz, 'quizType' | 'blockSubjects'>): TestTuri {
  if (q.quizType === 'milliy_sertifikat') return 'milliy';
  if (q.quizType === 'block_test' || (q.blockSubjects?.length ?? 0) > 0) return 'blok';
  return 'standart';
}

/** Rejimi yozilmagan eski milliy test — mashq. */
export const msRejimi = (q: Pick<Quiz, 'milliyRejim'>): 'mashq' | 'imtihon' =>
  q.milliyRejim === 'imtihon' ? 'imtihon' : 'mashq';

export function turgaMos(
  q: Pick<Quiz, 'quizType' | 'blockSubjects' | 'milliyRejim'>,
  tur: TurFiltri,
  rejim: MsRejimFiltri = 'hammasi',
): boolean {
  if (tur === 'hammasi') return true;
  if (testTuri(q) !== tur) return false;
  return tur !== 'milliy' || rejim === 'hammasi' || msRejimi(q) === rejim;
}

export const MAX_FREE_ATTEMPTS = 2;

export type TestSiyosati = { quizType?: string; milliyRejim?: string; oddiyRejim?: string };
/** Obuna va bepul belgisidan mustaqil topshirish siyosati. */
export function urinishSiyosati(test: TestSiyosati) {
  const milliy = test.quizType === 'milliy_sertifikat';
  const birMartalik = milliy
    ? test.milliyRejim === 'imtihon'
    : test.quizType !== 'block_test' && test.oddiyRejim === 'imtihon';
  return { milliy, birMartalik, limit: birMartalik ? 1 : MAX_FREE_ATTEMPTS, qaytaSorov: !birMartalik };
}
export const BIR_URINISH_XABARI = 'Bu test faqat bir marta topshiriladi. Avvalgi natijangizni ko‘ring.';

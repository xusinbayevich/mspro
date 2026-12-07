import { urinishSiyosati } from '../../api/_lib/attempts.ts';
export type BepulTestTavsifi = { isFree?: boolean; quizType?: string; milliyRejim?: string; oddiyRejim?: string };
export function bepulMashq(test: BepulTestTavsifi): boolean {
  return test.isFree === true && !urinishSiyosati(test).birMartalik;
}
export function testYechishMumkin(test: BepulTestTavsifi, _urinishlar: number, obuna: boolean): boolean {
  // Urinish cheklovi sessiya/topshirishda alohida tekshiriladi. Bepul testdagi
  // tasdiqlangan uchinchi urinish obuna to‘sig‘iga tushmasligi kerak.
  return obuna || test.isFree === true;
}
export function bepulNatijaTartibi(test: BepulTestTavsifi, urinishlar: number) {
  const siyosat = urinishSiyosati(test);
  return { bepul: test.isFree === true, imtihon: siyosat.birMartalik, milliy: siyosat.milliy, urinishlar };
}

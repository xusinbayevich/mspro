import type { Quiz } from '../types';

export type TestSaralash = 'yangi' | 'eski' | 'nom';
type FiltrlanadiganTest = Pick<Quiz, 'id' | 'title' | 'subject' | 'blockSubjects' | 'createdAt' | 'updatedAt'>;
export type TolovFiltri = 'barchasi' | 'bepul' | 'obunali';
export type AuditoriyaFiltri = 'barchasi' | 'public' | 'selected';
export type UstozFiltri = 'barchasi' | 'biriktirilgan' | 'biriktirilmagan';
export type QoshimchaTestFiltri = { tolov?: TolovFiltri; auditoriya?: AuditoriyaFiltri; ustoz?: UstozFiltri };

export function qoshimchaTestgaMos(
  test: Pick<Quiz, 'isFree' | 'audience'>, filtr: QoshimchaTestFiltri, ustozlarSoni: number,
): boolean {
  if (filtr.tolov === 'bepul' && test.isFree !== true) return false;
  if (filtr.tolov === 'obunali' && test.isFree === true) return false;
  if (filtr.auditoriya && filtr.auditoriya !== 'barchasi' && (test.audience || 'public') !== filtr.auditoriya) return false;
  if (filtr.ustoz === 'biriktirilgan' && ustozlarSoni === 0) return false;
  if (filtr.ustoz === 'biriktirilmagan' && ustozlarSoni > 0) return false;
  return true;
}

/** O'zbekcha apostrofning turli yozilishi qidiruvga ta'sir qilmaydi. */
export const qidiruvMatni = (matn: string): string =>
  matn.trim().toLocaleLowerCase('uz').replace(/['‘’ʻʼ`]/g, "'").replace(/\s+/g, ' ');

export const testFanlari = (test: Pick<Quiz, 'subject' | 'blockSubjects'>): string[] =>
  [test.subject, ...(test.blockSubjects?.map(f => f.name) ?? [])].filter(f => f?.trim());

export function yaratilganTestlarniFiltrla<T extends FiltrlanadiganTest>(
  testlar: T[], qidiruv: string, fan: string, saralash: TestSaralash,
  sanaOl: (test: T) => string | undefined = (test) => test.updatedAt || test.createdAt,
): T[] {
  const sorov = qidiruvMatni(qidiruv);
  const sana = (test: T) => {
    const qiymat = Date.parse(sanaOl(test) || '');
    return Number.isFinite(qiymat) ? qiymat : null;
  };
  return testlar.filter(test => {
    const fanlar = testFanlari(test);
    return (!fan || fanlar.some(f => qidiruvMatni(f) === qidiruvMatni(fan))) &&
      (!sorov || qidiruvMatni([test.title, ...fanlar].join(' ')).includes(sorov));
  }).sort((a, b) => {
    const nom = a.title.localeCompare(b.title, 'uz') || a.id.localeCompare(b.id);
    if (saralash === 'nom') return nom;
    const avval = sana(a), keyin = sana(b);
    // Sanasiz eski yozuvlar ikkala tartibda ham ro'yxat oxirida qoladi.
    if (avval === null || keyin === null) return avval === keyin ? nom : avval === null ? 1 : -1;
    return (saralash === 'eski' ? avval - keyin : keyin - avval) || nom;
  });
}

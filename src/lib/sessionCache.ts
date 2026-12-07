/**
 * Sessiya davomidagi qisqa muddatli kesh.
 *
 * Nima uchun `localStorage` emas: bu yerga o'quvchilar natijalari tushadi.
 * Ular tez eskiradi va diskda qolishi kerak emas — sahifa yopilganda
 * yo'qolgani to'g'ri. Shuning uchun oddiy `Map`, xotirada.
 *
 * Ishlash tartibi — "darhol ko'rsat, fonda yangila":
 *   1. Kesh bo'lsa, ekran darhol to'ladi (kutish yo'q);
 *   2. So'rov baribir yuboriladi va javob kelgach ekran yangilanadi.
 *
 * Shu tufayli ustoz testdan ro'yxatga qaytib, o'sha testni yana ochganda
 * bo'sh ekranni kutmaydi, lekin eskirgan raqamni ham ko'rib qolmaydi.
 */

type Yozuv<T> = { qiymat: T; vaqt: number };

const xotira = new Map<string, Yozuv<unknown>>();
let hisobTokeni: string | null = null;

export function keshHisobi(): string | null {
  try { return localStorage.getItem('xmath_session_marker'); } catch { return null; }
}

function hisobniTekshir() {
  const token = keshHisobi();
  if (token !== hisobTokeni) {
    xotira.clear();
    hisobTokeni = token;
  }
  return token;
}

/**
 * Keshdagi qiymat shu muddatdan keyin "eski" hisoblanadi va umuman
 * qaytarilmaydi. Natijalar tez o'zgaradi: bir daqiqadan keyin eski
 * raqamni ko'rsatishdan ko'ra, qisqa kutish afzal.
 */
const MUDDAT_MS = 60_000;

/** Kesh cheksiz o'smasin — ustoz ko'p test ochsa ham. */
const MAX_YOZUV = 40;

export function keshOqi<T>(kalit: string): T | null {
  hisobniTekshir();
  const yozuv = xotira.get(kalit) as Yozuv<T> | undefined;
  if (!yozuv) return null;

  if (Date.now() - yozuv.vaqt > MUDDAT_MS) {
    xotira.delete(kalit);
    return null;
  }
  return yozuv.qiymat;
}

export function keshYoz<T>(kalit: string, qiymat: T, hisob = keshHisobi()): void {
  if (hisobniTekshir() !== hisob) return;
  // Eng eski yozuvdan boshlab tozalanadi (Map kiritish tartibini saqlaydi).
  if (xotira.size >= MAX_YOZUV) {
    const eng_eski = xotira.keys().next().value;
    if (eng_eski !== undefined) xotira.delete(eng_eski);
  }
  xotira.set(kalit, { qiymat, vaqt: Date.now() });
}

/**
 * Keshni tozalash.
 *
 * Prefiks berilsa, faqat o'sha bilan boshlanadigan kalitlar o'chadi —
 * masalan bitta testning tafsilotlari, qolgan testlarga tegmasdan.
 */
export function keshTozala(prefiks?: string): void {
  if (!prefiks) {
    xotira.clear();
    return;
  }
  for (const kalit of [...xotira.keys()]) {
    if (kalit.startsWith(prefiks)) xotira.delete(kalit);
  }
}

/** Kabinet kalitlari bir joyda — imlo xatosi keshni jim buzmasin. */
export const KeshKalit = {
  kabinetRoyxat: (arxiv: boolean) => `kabinet:royxat:${arxiv ? 'arxiv' : 'faol'}`,
  kabinetUmumiy: () => 'kabinet:umumiy',
  kabinetTest: (quizId: string) => `kabinet:test:${quizId}`,
  kabinetSavollar: (quizId: string) => `kabinet:savollar:${quizId}`,
} as const;

/**
 * Milliy sertifikat (MS) — fan bo‘yicha baholash profili.
 *
 * Hozir matematika va fizika (tuzilishi bir xil: 45 savol, 55 band). Boshqa
 * MS fanlari `null` oladi va eski `t-v2` hisobida qoladi; oddiy va DTM testlari
 * bu profilga umuman kirmaydi.
 *
 * OTM bali — UZBMB «tabaqalashtirilgan ball berish tartibi»: mutaxassislik
 * blokidagi 1-fan `Ball × 93 / 65`, 2-fan `Ball × 63 / 65`; A (65) va undan
 * yuqori — to‘liq maksimal; C (46) dan past — sertifikat yo‘q.
 */

export type MilliyFanKodi = 'matematika' | 'fizika';

export type MilliyFanProfili = {
  kod: MilliyFanKodi;
  shkala: 't-fan-v3';
  otm: { birinchi: 93; ikkinchi: 63; chegara: 65 };
  normaMinQatnashchi: 30;
};

// `src/lib/milliySertifikat.ts` dagi `rasmiyFan` bilan bir xil qoida; u rasch.ts ni import qilgani uchun bu yerga ko‘chirilgan.
function fanKodi(subject: unknown): MilliyFanKodi | null {
  const s = typeof subject === 'string' ? subject : '';
  if (/matem/i.test(s)) return 'matematika';
  if (/fizik/i.test(s)) return 'fizika';
  return null;
}

export function milliyFanProfili(quiz: { quizType?: unknown; subject?: unknown }): MilliyFanProfili | null {
  if (quiz.quizType !== 'milliy_sertifikat') return null;
  const kod = fanKodi(quiz.subject);
  return kod ? { kod, shkala: 't-fan-v3', otm: { birinchi: 93, ikkinchi: 63, chegara: 65 }, normaMinQatnashchi: 30 } : null;
}

const SERTIFIKAT_MIN = 46;
const round2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100;

/** OTMga kirishda beriladigan ball: 1-fan (maks. 93) yoki 2-fan (maks. 63). */
export function otmBali(ball: number | null, qaysi: 1 | 2): number | null {
  if (typeof ball !== 'number' || !Number.isFinite(ball) || ball < SERTIFIKAT_MIN) return null;
  const maksimal = qaysi === 1 ? 93 : 63;
  return ball >= 65 ? maksimal : round2((ball * maksimal) / 65);
}

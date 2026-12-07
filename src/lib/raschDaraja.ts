/**
 * Rasch modeli (1PL) — Milliy sertifikat ballini TAXMINIY hisoblash.
 *
 * PhyWebApp (`src/lib/tests/rasch.ts`) dagi model bilan bir xil: o'sha yerda
 * manba (uzbmb.uz, 2024-01-17), shkala tanlovi va sinov jadvali yozilgan.
 *
 *   P(to'g'ri) = 1 / (1 + e^{-(θ - b)})      θ — qobiliyat, b — savol qiyinligi
 *
 * θ xom balldan topiladi: Σ P_i(θ) = r (Newton). Rasch'da xom ball yetarli
 * statistika — bir xil sondagi to'g'ri javob bir xil θ beradi. Kalibrlash
 * ma'lumoti (har savolga necha kishi to'g'ri javob bergani) landingda yo'q,
 * shuning uchun savollar teng qiyinlikda olinadi va natija ochiq "taxminiy"
 * deyiladi. Ball: 47 + 17·θ, 0…100; darajalar — rasmiy chegaralar.
 */

/** Sertifikat darajalari (uzbmb.uz) — pastdan yuqoriga. */
export const DARAJALAR = [
  { kod: 'C', min: 46 },
  { kod: 'C+', min: 50 },
  { kod: 'B', min: 55 },
  { kod: 'B+', min: 60 },
  { kod: 'A', min: 65 },
  { kod: 'A+', min: 70 },
] as const;

export const DARAJA_IZOHI: Record<string, string> = {
  'A+': 'Eng yuqori daraja: kirish imtihonida shu fandan maksimal ball beriladi.',
  A: 'Yuqori daraja: kirish imtihonida shu fandan maksimal ball beriladi.',
  'B+': 'Maksimal ballga nisbatan proporsional ball beriladi.',
  B: 'Maksimal ballga nisbatan proporsional ball beriladi.',
  'C+': 'Maksimal ballga nisbatan proporsional ball beriladi.',
  C: 'Eng past sertifikat darajasi, proporsional ball beriladi.',
};

export const SHKALA_MARKAZ = 47;
export const SHKALA_QADAM = 17;
export const MAX_BALL = 100;

/** Bo'limlar: 1–32 yopiq, 33–35 moslashtirish, 36–45 yozma (a va b — alohida baholanadi). */
export const BOLIMLAR = [
  { id: 'yopiq', nom: 'Yopiq test', oraliq: '1–32', soni: 32 },
  { id: 'moslash', nom: 'Moslashtirish', oraliq: '33–35', soni: 3 },
  { id: 'yozma', nom: 'Yozma bandlar (a, b)', oraliq: '36–45', soni: 20 },
] as const;
export type BolimId = (typeof BOLIMLAR)[number]['id'];
export const JAMI_BAND = BOLIMLAR.reduce((s, b) => s + b.soni, 0);

export function darajaTop(ball: number): string | null {
  for (let i = DARAJALAR.length - 1; i >= 0; i--) if (ball >= DARAJALAR[i].min) return DARAJALAR[i].kod;
  return null;
}

/** Keyingi darajaga yana necha ball kerak; `null` — A+ olingan. */
export function keyingiDaraja(ball: number): { kod: string; kerak: number } | null {
  for (const d of DARAJALAR) if (ball < d.min) return { kod: d.kod, kerak: Math.round((d.min - ball) * 10) / 10 };
  return null;
}

export function logitBall(theta: number): number {
  return Math.round(Math.min(MAX_BALL, Math.max(0, SHKALA_MARKAZ + SHKALA_QADAM * theta)) * 10) / 10;
}

/** Σ P(θ, b_i) = r; chekkada (0 yoki hammasi) Wright tuzatishi ±0.3. */
export function thetaTop(togri: number, qiyinliklar: number[]): number {
  const n = qiyinliklar.length;
  if (n === 0) return 0;
  const r = Math.min(Math.max(0, togri), n);
  const maqsad = r <= 0 ? 0.3 : r >= n ? n - 0.3 : r;
  let theta = Math.log(maqsad / n / (1 - maqsad / n));
  for (let i = 0; i < 60; i++) {
    let kutilgan = 0;
    let hosila = 0;
    for (const b of qiyinliklar) {
      const p = 1 / (1 + Math.exp(-(theta - b)));
      kutilgan += p;
      hosila += p * (1 - p);
    }
    const farq = kutilgan - maqsad;
    if (Math.abs(farq) < 1e-6) break;
    theta = Math.max(-5, Math.min(5, theta - farq / Math.max(hosila, 1e-6)));
  }
  return theta;
}

export type RaschNatija = {
  togri: number;
  jami: number;
  ball: number;
  daraja: string | null;
  keyingi: { kod: string; kerak: number } | null;
  foiz: number;
};

/** Teng qiyinlikdagi `jami` ta banddan `togri` tasi to'g'ri bo'lsa. */
export function raschBall(togri: number, jami = JAMI_BAND): RaschNatija {
  const t = Math.min(Math.max(0, Math.trunc(togri)), jami);
  const ball = logitBall(thetaTop(t, Array.from({ length: jami }, () => 0)));
  return { togri: t, jami, ball, daraja: darajaTop(ball), keyingi: keyingiDaraja(ball), foiz: Math.round((t / jami) * 100) };
}

/** Grafik uchun: har xom ballga mos ball (0…jami). */
export const raschEgriChiziq = (jami = JAMI_BAND) => Array.from({ length: jami + 1 }, (_, r) => raschBall(r, jami).ball);

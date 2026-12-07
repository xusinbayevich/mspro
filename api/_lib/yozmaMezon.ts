/** UZBMB MS2025: fanlarga tegishli yozma ish mezonlari (2026-10-15 da tekshirildi). */
export type YozmaMezon = {
  fan: string;
  manba: string;
  topshiriqlar: { raqam: number; ball: number; bandlar: string; usul: string; arifmetika: boolean }[];
};

export const YOZMA_MEZONLAR: YozmaMezon[] = [
  {
    fan: 'Biologiya',
    manba: 'https://www.uzbmb.uz/upload/file/pdf/mtt/spetsifikatsiya/Biologiya-MS2025.pdf',
    topshiriqlar: [
      { raqam: 41, ball: 30, bandlar: '4–6 band', usul: 'Umumbiologik qonuniyatlar', arifmetika: true },
      { raqam: 42, ball: 35, bandlar: '5–7 band', usul: 'Umumbiologik qonuniyatlar', arifmetika: true },
      { raqam: 43, ball: 10, bandlar: '3–5 band', usul: 'Umumbiologik qonuniyatlar', arifmetika: true },
    ],
  },
  {
    fan: 'Kimyo',
    manba: 'https://www.uzbmb.uz/upload/file/pdf/mtt/spetsifikatsiya/Kimyo-MS2025.pdf',
    topshiriqlar: [
      { raqam: 41, ball: 25, bandlar: '3–5 band', usul: 'Umumiy va anorganik kimyo', arifmetika: true },
      { raqam: 42, ball: 25, bandlar: '3–4 yoki 7 band', usul: 'Organik kimyo', arifmetika: false },
      { raqam: 43, ball: 25, bandlar: '3–5 band', usul: 'Kimyoviy tahlil', arifmetika: true },
    ],
  },
];

export type YozmaTest = {
  quizType?: unknown; subject?: unknown;
  questions?: { id: string; yozmaRaqam?: number; yozmaBaholash?: 'javob' | 'ustoz' }[];
};

export function yozmaMezon(quiz: YozmaTest): YozmaMezon | null {
  if (quiz.quizType !== 'milliy_sertifikat' || typeof quiz.subject !== 'string') return null;
  const fan = quiz.subject.toLocaleLowerCase();
  return YOZMA_MEZONLAR.find(m => fan.includes(m.fan.toLocaleLowerCase())) ?? null;
}

/** Eski testda asl tartibdan, yangi testda barqaror belgidan; baholar tartibidan olinmaydi. */
export function yozmaSavollar(quiz: YozmaTest) {
  const mezon = yozmaMezon(quiz);
  if (!mezon) return [];
  const belgilangan = (quiz.questions ?? []).some(q => q.yozmaRaqam !== undefined);
  return (quiz.questions ?? []).flatMap((q, i) => {
    const raqam = belgilangan ? q.yozmaRaqam : i + 1;
    const qoida = mezon.topshiriqlar.find(t => t.raqam === raqam);
    return qoida ? [{ ...qoida, questionId: q.id }] : [];
  });
}

/** Saqlashda belgi savol id si bilan birga qoladi — qayta tartiblashda ham yo'qolmaydi. */
export function yozmaBelgila<T extends YozmaTest>(quiz: T,faqatUstoz=false): T {
  const xarita = new Map(yozmaSavollar(quiz).map(q => [q.questionId, q.raqam]));
  return { ...quiz, questions: quiz.questions?.map(q => xarita.has(q.id) ? { ...q, yozmaRaqam: xarita.get(q.id),...(faqatUstoz?{yozmaBaholash:'ustoz' as const}:{}) } : q) };
}

export function raschBaholariniAjrat(evaluations: unknown, quiz: YozmaTest): unknown {
  if (!Array.isArray(evaluations) || !yozmaMezon(quiz)) return evaluations;
  const yozma = new Set(yozmaSavollar(quiz).map(q => q.questionId));
  const savollar = new Set((quiz.questions ?? []).map(q => q.id));
  return evaluations.filter(e => e && typeof e === 'object' && savollar.has(e.questionId) && !yozma.has(e.questionId));
}

export type YozmaBaho = {
  questionId: string; raqam: number; maksimal: number; ball: number | null; rasmlarSoni: number;
  javobBor?:boolean;
  avtomatik?:import('./yozmaAvto').YozmaAvtoBaho;
  bandBaholari?:import('./yozmaBandBaho').YozmaBandBahosi;
};
export type YozmaNatija = {
  fan: string; topshiriqlar: YozmaBaho[]; ball: number | null; maksimal: number;
  baholanmagan: number; yakuniyBall: number|null; yakuniyDaraja: string|null;
  yakuniyUsul?:'test-yozma-50-50-v1';
};

/** Yozma qism yig'indisi. Yakuniy 50/50 hisob faqat umumiy e'londa qo'shiladi. */
export function yozmaNatija(fan: string, topshiriqlar: YozmaBaho[]): YozmaNatija {
  const topshirilgan=(t:YozmaBaho)=>t.rasmlarSoni>0||t.javobBor===true;
  const baholanmagan = topshiriqlar.filter(t => topshirilgan(t) && t.ball === null).length;
  return {
    fan, topshiriqlar, baholanmagan,
    ball: baholanmagan ? null : Math.round(topshiriqlar.reduce((s, t) => s + (topshirilgan(t) ? t.ball ?? 0 : 0), 0)*1e6)/1e6,
    maksimal: topshiriqlar.reduce((s, t) => s + t.maksimal, 0),
    yakuniyBall: null, yakuniyDaraja: null,
  };
}

export const yozmaBallTogrimi = (ball: unknown, maksimal: number): ball is number =>
  typeof ball === 'number' && Number.isFinite(ball) && ball >= 0 && ball <= maksimal;

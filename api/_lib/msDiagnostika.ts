/**
 * Milliy sertifikat shaxsiy diagnostikasi (Sertifikat Pro / matematikapro.uz diagnostika hisoboti andozasida):
 * guruhdagi o'rin, mavzular (matematika — 55 mavzu, har mavzudan bitta band), savol qiyinligi
 * (Rasch, o'rtacha qatnashchiga nisbatan; ±0,5 logit — oson/o'rta/og'ir), algebra/geometriya va
 * qiyinlik bo'yicha profil, ustuvor 3 mavzu va ular yechilsa olinadigan ball.
 * Hisob e'londa muzlatiladi (`rasch.diagnostika`).
 */
import type { MilliyFanKodi } from './milliyFan.ts';
import { bandlar, raschBaholash, type RaschKirish, type RaschNatija, type RaschParametrlar } from './rasch.ts';

/** Rasmiy MS matematika spetsifikatsiyasi mavzulari, band o'rni bo'yicha: 1–35, keyin 36a, 36b, …, 45a, 45b. */
export const MATEMATIKA_MAVZULARI: readonly string[] = [
  'Natural sonlar, EKUK, EKUB, qoldiqli bo‘lish, oxirgi raqam',
  'Hisoblash: oddiy va o‘nli kasr, butun-kasr qism',
  'Matnli masala: oddiy va yo‘lga oid',
  'Matnli masala: foiz, aralashma, ishga oid',
  'Darajaga oid hisoblash yoki soddalashtirish',
  'Kvadrat ildizga oid hisoblash',
  'Irratsionallikdan qutqarish, n-darajali ildiz',
  'Arifmetik progressiya',
  'Geometrik progressiya',
  'Algebraik ifoda va algebraik kasr',
  'Algebraik ifodani qiymat berilganda soddalashtirish, modulli ifoda',
  'Logarifmik hisoblash, trigonometrik soddalashtirish',
  'Trigonometrik tenglama',
  'Ko‘rsatkichli tenglama yoki tengsizlik',
  'Ratsional darajali tenglama, tengsizlik',
  'Irratsional tenglama, tengsizlik',
  'Logarifmik tenglama, tengsizlik',
  'Modulli tenglama, tengsizlik',
  'Aralash tenglama, tengsizlik (ba’zan parametrli)',
  'Funksiya: toq va juftlik',
  'Funksiya aniqlanish sohasi, parabola grafigi',
  'Hosila: nuqtadagi qiymati',
  'Aniq integral',
  'Aylana va uning xossalari',
  'Uchburchak va aylana, uchburchak yuzi',
  'Kvadrat, to‘g‘ri to‘rtburchak',
  'Trapetsiya, parallelogramm',
  'Ko‘pburchak',
  'Vektor va koordinatalar sistemasi',
  'Tekislik va piramida',
  'To‘plam',
  'Kombinatorika yoki ehtimollik',
  'Stereometriya: moslashtirish (33)',
  'Stereometriya: moslashtirish (34)',
  'Jismlar kombinatsiyasi',
  'Tenglama: parametrli, grafik bilan (a)',
  'Tenglama: parametrli, grafik bilan (b)',
  'Trigonometrik tenglama (a)',
  'Trigonometrik tenglama (b)',
  'Funksiyani topib qiymatini hisoblash (a)',
  'Funksiyani topib qiymatini hisoblash (b)',
  'Funksiya, hosila, grafik: eng katta yuza (a)',
  'Funksiya, hosila, grafik: eng katta yuza (b)',
  'Aniq integral, soha yuzi, aylantirish (a)',
  'Aniq integral, soha yuzi, aylantirish (b)',
  'Uchburchak va aylana (a)',
  'Uchburchak va aylana (b)',
  'To‘rtburchak va aylana (a)',
  'To‘rtburchak va aylana (b)',
  'Ko‘pburchak va aylana (a)',
  'Ko‘pburchak va aylana (b)',
  'Stereometriya (a)',
  'Stereometriya (b)',
  'Hayotiy masala, matematik modellashtirish (a)',
  'Hayotiy masala, matematik modellashtirish (b)',
];
const GEOMETRIYA = new Set([24, 25, 26, 27, 28, 29, 30, 33, 34, 35, 46, 47, 48, 49, 50, 51, 52, 53]);
const oraliq = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
/** Rasmiy fizika test varianti tafsiloti (UzBMB, mtt/spetsifikatsiya/Fizika_2024.pdf): savol raqami → bo'lim. */
const FIZIKA_BOLIMLARI: readonly [string, number[]][] = [
  ['Mexanika', [...oraliq(1, 10), 36, 37, 38]],
  ['Molekulyar fizika va termodinamika', [...oraliq(11, 15), 39, 40]],
  ['Elektr va magnitizm', [...oraliq(16, 25), 41, 42]],
  ['Optika. Nisbiylik nazariyasi', [26, 27, 28, 43, 44]],
  ['Kvant fizikasi. Atom va yadro fizikasi', [29, 30, 31, 45]],
  ['Mantiqiy va hayotiy topshiriqlar', [32]],
  ['Moslashtirish', [33, 34, 35]],
];
/** Profil bo'limlari tartibi. */
export const bolimlarTartibi = (fan: MilliyFanKodi): string[] => (fan === 'matematika' ? ['Algebra', 'Geometriya'] : FIZIKA_BOLIMLARI.map(([nom]) => nom));
/** Mavzu raqami (1–55) → mavzu nomi va bo'limi. Fizikada mavzu — spetsifikatsiyadagi bo'lim. */
export function bandMavzusi(fan: MilliyFanKodi, raqam: number): { mavzu: string; bolim: string } {
  if (fan === 'matematika') return { mavzu: MATEMATIKA_MAVZULARI[raqam - 1] ?? '—', bolim: GEOMETRIYA.has(raqam) ? 'Geometriya' : 'Algebra' };
  const savol = raqam <= 35 ? raqam : 36 + Math.floor((raqam - 36) / 2);
  const bolim = FIZIKA_BOLIMLARI.find(([, s]) => s.includes(savol))?.[0] ?? '—';
  return { mavzu: bolim, bolim };
}

export type BandOrni = { raqam: number; yorliq: string };
type ShablonSavol = { id: string; conditions?: { id?: string; label?: string }[] };
/**
 * Band kaliti (`bandlar()` dagidek) → mavzu raqami (1–55) va yorliq ("7", "36a").
 * Faqat rasmiy 45 savollik shablon (35 bitta + 10 ta ikki qismli); boshqasida bo'sh xarita.
 */
export function bandXaritasi(questions: ShablonSavol[] | undefined): Map<string, BandOrni> {
  const m = new Map<string, BandOrni>();
  if (!questions || questions.length !== 45) return m;
  for (const [i, q] of questions.entries()) {
    const qismlar = q.conditions ?? [];
    if (i < 35) {
      if (qismlar.length > 1) return new Map();
      m.set(q.id, { raqam: i + 1, yorliq: String(i + 1) });
    } else {
      if (qismlar.length !== 2) return new Map();
      qismlar.forEach((c, j) => m.set(`${q.id}:${String(c?.id ?? c?.label ?? j)}`, { raqam: 36 + 2 * (i - 35) + j, yorliq: `${i + 1}${j ? 'b' : 'a'}` }));
    }
  }
  return m;
}

export type QiyinlikDarajasi = 'oson' | 'orta' | 'ogir';
/** b — o'rtacha qatnashchiga nisbatan logit: −0,5 dan past oson, +0,5 dan yuqori og'ir. */
export const qiyinlikDarajasi = (b: number): QiyinlikDarajasi => (b < -0.5 ? 'oson' : b > 0.5 ? 'ogir' : 'orta');

type Juft = [togri: number, jami: number];
export type MsDiagnostika = {
  /** Guruhdagi o'rin (teng ballda bir xil), jami qatnashchi, sizdan past ball olganlar. */
  orin: number; jami: number; pastda: number;
  fan: MilliyFanKodi;
  /** Band kaliti → qiyinlik (o'rtacha qatnashchiga nisbatan logit, 2 xona). */
  qiyinlik: Record<string, number>;
  /** Qiyinlik darajalari va bo'limlar (matematika — algebra/geometriya, fizika — spetsifikatsiya bo'limlari): [nom, to'g'ri, jami]. Mashqda o'quvchiga null. */
  profil: { oson: Juft; orta: Juft; ogir: Juft; bolimlar?: [nom: string, togri: number, jami: number][] } | null;
  /** Eng oson 3 ta xato band va ular to'g'ri bo'lganda olinadigan ball. */
  tavsiya: string[]; tavsiyaBall: number | null;
};

const yaxlit = (x: number) => Math.round(x * 100) / 100;

/** Har natijaga diagnostika (o'rin — har o'quvchining oxirgi urinishlari orasida). */
export function diagnostikaQosh(
  natija: { parametrlar: RaschParametrlar; baholar: Record<string, RaschNatija> },
  kirish: RaschKirish[], fan: MilliyFanKodi, questions: ShablonSavol[] | undefined,
): void {
  const { parametrlar: p, baholar } = natija;
  const nisbiy = Object.fromEntries(Object.entries(p.qiyinliklar).map(([k, b]) => [k, yaxlit(b - p.ortacha)]));
  const xarita = bandXaritasi(questions);
  const oxirgi = new Map<string, RaschKirish>();
  for (const n of kirish) { const bor = oxirgi.get(n.oquvchi); if (!bor || n.vaqt > bor.vaqt) oxirgi.set(n.oquvchi, n); }
  const guruh = [...oxirgi.values()].map((n) => ({ oquvchi: n.oquvchi, ball: baholar[n.id]?.ball })).filter((x): x is { oquvchi: string; ball: number } => typeof x.ball === 'number');
  for (const n of kirish) {
    const baho = baholar[n.id];
    if (!baho || typeof baho.ball !== 'number') continue;
    const ball = baho.ball;
    const boshqalar = guruh.filter((g) => g.oquvchi !== n.oquvchi);
    const band = bandlar(n.evaluations).filter((b) => Object.hasOwn(nisbiy, b.kalit));
    const profil: MsDiagnostika['profil'] = { oson: [0, 0], orta: [0, 0], ogir: [0, 0] };
    const bolim = new Map(bolimlarTartibi(fan).map((nom) => [nom, [0, 0] as Juft]));
    for (const b of band) {
      const d = profil[qiyinlikDarajasi(nisbiy[b.kalit])];
      d[1]++; if (b.togri) d[0]++;
      const orni = xarita.get(b.kalit);
      const s = orni && bolim.get(bandMavzusi(fan, orni.raqam).bolim);
      if (s) { s[1]++; if (b.togri) s[0]++; }
    }
    if (xarita.size) profil.bolimlar = [...bolim].filter(([, [, j]]) => j > 0).map(([nom, [t, j]]) => [nom, t, j]);
    const tavsiya = band.filter((b) => !b.togri).sort((a, c) => nisbiy[a.kalit] - nisbiy[c.kalit]).slice(0, 3).map((b) => b.kalit);
    const yangi = new Set(tavsiya);
    const tavsiyaBall = tavsiya.length
      ? raschBaholash(band.map((b) => ({ questionId: b.kalit, isCorrect: b.togri || yangi.has(b.kalit) })), p).ball
      : null;
    baho.diagnostika = {
      orin: 1 + boshqalar.filter((g) => g.ball > ball).length, jami: boshqalar.length + 1,
      pastda: boshqalar.filter((g) => g.ball < ball).length, fan,
      qiyinlik: Object.fromEntries(band.map((b) => [b.kalit, nisbiy[b.kalit]])), profil, tavsiya, tavsiyaBall,
    };
  }
}

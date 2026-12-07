/**
 * Platformadagi milliy sertifikat sinovi uchun lokal Rasch (1PL) hisobi.
 * Rasmiy imtihonning tayanch kalibrlashi bu hisobga kiritilmagan.
 *
 * Manba: `Baholash_mezoni.pdf` va fanlar spetsifikatsiyalari (matematika,
 * fizika, tarix 2024; geografiya 2025), 2026-10-15 da o'qilgan:
 *
 *   1. Har bandning to'g'ri/xato javobidan Rasch (1PL) bilan qobiliyat θ.
 *   2. Z = (θ − o'rtacha θ) / standart tafovut — shu testni yechganlar bo'yicha.
 *   3. T = 50 + 10·Z; yangi hisoblarda yuqori chegara yo'q.
 *      Eski e'lonlar o'zining 75 ballik shkalasida qoladi.
 *   4. Daraja: A+ 70, A 65, B+ 60, B 55, C+ 50, C 46; pastida sertifikat yo'q.
 *
 * Ball qatnashchilarga nisbatan hisoblanadi — shu sabab natija hamma
 * yechib bo'lgach, admin e'lon qilganda chiqadi. E'londa savollar
 * qiyinligi va o'rtacha/tafovut qotiriladi: kech yechganlar shular bilan
 * baholanadi, e'lon qilingan baholar o'zgarmaydi.
 *
 * Band: oddiy savol (yopiq, moslashtirishning har bir savoli) — bitta band;
 * qismli yozma savolning har qismi (36a, 36b) — alohida band. Rasmiy
 * 45 savollik shablonda 32 + 3 + 20 = 55 band.
 */

import { otmBali, type MilliyFanKodi } from './milliyFan.ts';

export const RASCH_ESKI_MAX_BALL = 75;
/** `t-fan-v3` — fan profili bor MS test (matematika, fizika): fan normasi, har doim daraja, OTM bali. */
export type RaschShkala = 't-75-v1' | 't-v2' | 't-fan-v3';
export function raschYuqoriChegarasi(r?: { shkala?: RaschShkala } | null): number | null {
  return r?.shkala === 't-v2' || r?.shkala === 't-fan-v3' ? null : RASCH_ESKI_MAX_BALL;
}
/** Shkala versiyasi barcha sahifa va botlarda bir xil ko'rsatiladi. */
export function raschBallMatni(r?: { ball?: number | null; shkala?: RaschShkala } | null): string {
  const ball = typeof r?.ball === 'number' && Number.isFinite(r.ball) ? r.ball : '—';
  const maksimal = raschYuqoriChegarasi(r);
  return `${ball}${maksimal === null ? '' : ` / ${maksimal}`}`;
}
export const RASCH_MARKAZ = 50;
export const RASCH_QADAM = 10;
/** Platforma mezoni: bundan kam qatnashchida natija taxminiy, yakuniy darajasiz. */
export const RASCH_MIN_QATNASHCHI = 20;
/** Rasmiy shablondagi savollar soni (ogohlantirish uchun). */
export const RASMIY_SAVOLLAR = 45;

/** Sertifikat darajalari — pastdan yuqoriga (landingdagi `rasch.ts` bilan bir xil). */
export const RASCH_DARAJALARI = [
  { kod: "C", min: 46 },
  { kod: "C+", min: 50 },
  { kod: "B", min: 55 },
  { kod: "B+", min: 60 },
  { kod: "A", min: 65 },
  { kod: "A+", min: 70 },
] as const;

export function raschDaraja(ball: number): string | null {
  for (let i = RASCH_DARAJALARI.length - 1; i >= 0; i--) {
    if (ball >= RASCH_DARAJALARI[i].min) return RASCH_DARAJALARI[i].kod;
  }
  return null;
}

/** E'londa qotiriladigan o'lchov. */
export type RaschParametrlar = {
  /** Belgisiz e'lon — eski 75 ballik hisob. Yangi e'lon — t-v2. */
  shkala?: RaschShkala;
  /** Band kaliti → qiyinlik (logit). Hamma to'g'ri/xato yechgan bandlar kirmaydi. */
  qiyinliklar: Record<string, number>;
  ortacha: number;
  tafovut: number;
  /** Kalibrlashda qatnashgan o'quvchilar (har biridan oxirgi urinish). */
  qatnashchilar: number;
  /** Testdagi jami bandlar soni. */
  bandlar: number;
  taxminiy: boolean;
  /** `t-fan-v3`: qaysi fan normasi va normadagi o‘quvchilar soni. */
  fan?: MilliyFanKodi;
  normaQatnashchi?: number;
  /** Savol qiyinligi tashqi kalibrlashdan olingan bo'lsa — manbasi. */
  tayanch?: { manba: string; qatnashchilar?: number | null };
};

/** Tashqi kalibrlash: band kaliti → qiyinlik (logit, istalgan markaz). */
export type RaschTayanch = { manba: string; qatnashchilar?: number | null; qiyinliklar: Record<string, number> };

/** Bitta natijaning Rasch bahosi — `results.data.rasch` ga yoziladi. */
export type RaschNatija = {
  shkala?: RaschShkala;
  ball: number | null;
  daraja: string | null;
  theta: number | null;
  togriBand: number;
  jamiBand: number;
  taxminiy: boolean;
  sabab?: string;
  /** `t-fan-v3`: OTMga beriladigan ball (1-fan maks. 93, 2-fan maks. 63); 46 dan past — null. */
  otm1?: number | null;
  otm2?: number | null;
  /** `t-fan-v3`: shaxsiy diagnostika (o'rin, qiyinlik, profil, tavsiya) — e'londa muzlatiladi. */
  diagnostika?: import('./msDiagnostika.ts').MsDiagnostika;
};

/**
 * Natija o‘quvchiga yakuniy ball sifatida ko‘rsatiladimi (reyting, tahlil, xabar, ulashish).
 * `t-fan-v3` da «taxminiy» faqat belgi; eski shkalalarda taxminiy yoki sababli natija yakuniy emas.
 */
export function raschYakuniymi(r?: { ball?: number | null; taxminiy?: boolean; sabab?: string; shkala?: string } | null): boolean {
  if (!r || typeof r.ball !== 'number' || !Number.isFinite(r.ball)) return false;
  return r.shkala === 't-fan-v3' || (!r.taxminiy && !r.sabab);
}

/** Eski saqlangan taxminiy natijalar ham yakuniy daraja sifatida tarqatilmaydi. `t-fan-v3` da daraja har doim beriladi. */
export function raschNatijaniTekshir<T extends {ball:number|null;daraja:string|null;taxminiy?:boolean;sabab?:string;shkala?:string}>(r:T):T {
  const ball=typeof r.ball==='number'&&Number.isFinite(r.ball)?r.ball:null;
  if(r.shkala==='t-fan-v3')return {...r,ball,daraja:ball!==null?raschDaraja(ball):null};
  return {...r,ball,daraja:ball!==null&&!r.taxminiy&&!r.sabab?raschDaraja(ball):null};
}

type ShartBahosi = { conditionId?: unknown; label?: unknown; isCorrect?: unknown };
type SavolBahosi = { questionId?: unknown; isCorrect?: unknown; conditionEvaluations?: unknown };

export type Band = { kalit: string; togri: boolean };

/** Natijadagi baholardan Rasch bandlari. Kalit test ichida barqaror: savol id + qism id. */
export function bandlar(evaluations: unknown): Band[] {
  if (!Array.isArray(evaluations)) return [];
  const out: Band[] = [];
  (evaluations as SavolBahosi[]).forEach((ev, i) => {
    if (!ev || typeof ev !== "object") return;
    const savol = String(ev.questionId ?? `q${i + 1}`);
    const qismlar = Array.isArray(ev.conditionEvaluations) ? (ev.conditionEvaluations as ShartBahosi[]) : [];
    if (qismlar.length > 1) {
      qismlar.forEach((c, j) => {
        out.push({ kalit: `${savol}:${String(c?.conditionId ?? c?.label ?? j)}`, togri: c?.isCorrect === true });
      });
      return;
    }
    out.push({ kalit: savol, togri: ev.isCorrect === true });
  });
  return out;
}

const ehtimol = (theta: number, b: number) => 1 / (1 + Math.exp(-(theta - b)));
const chegara = (x: number, m = 6) => Math.max(-m, Math.min(m, x));

/**
 * Xom balldan θ: Σ P(θ, bᵢ) = r (Newton). 0 yoki hammasi to'g'ri bo'lsa —
 * Wright tuzatishi ±0,3 (aks holda θ cheksizga ketadi).
 */
export function thetaHisobla(togri: number, qiyinliklar: number[]): number {
  const n = qiyinliklar.length;
  if (n === 0) return 0;
  const r = Math.min(Math.max(0, togri), n);
  const maqsad = r <= 0 ? 0.3 : r >= n ? n - 0.3 : r;
  const ortB = qiyinliklar.reduce((s, b) => s + b, 0) / n;
  let theta = ortB + Math.log(maqsad / (n - maqsad));
  for (let i = 0; i < 100; i++) {
    let kutilgan = 0;
    let hosila = 0;
    for (const b of qiyinliklar) {
      const p = ehtimol(theta, b);
      kutilgan += p;
      hosila += p * (1 - p);
    }
    const farq = kutilgan - maqsad;
    if (Math.abs(farq) < 1e-9) break;
    theta = chegara(theta - farq / Math.max(hosila, 1e-9), 10);
  }
  return theta;
}

/**
 * Bandlar qiyinligini kalibrlash — JMLE (Joint Maximum Likelihood).
 *
 * Hamma to'g'ri yoki hamma xato yechgan band, shuningdek 0 yoki hamma
 * bandni to'g'ri yechgan o'quvchi kalibrlashga kirmaydi (ularda ma'lumot
 * yo'q, baho cheksizga ketadi). Qiyinliklar o'rtachasi 0 ga markazlanadi
 * va JMLE siljishi (L−1)/L bilan tuzatiladi.
 */
export function qiyinliklarniTop(javoblar: Map<string, boolean>[], kalitlar: string[]): Record<string, number> {
  const N = javoblar.length;
  const yechganlar = kalitlar.map((k) => javoblar.reduce((s, j) => s + (j.get(k) ? 1 : 0), 0));
  let ichki = kalitlar.map((k, i) => ({ k, s: yechganlar[i] })).filter((x) => x.s > 0 && x.s < N);
  if (ichki.length < 2) return Object.fromEntries(ichki.map((x) => [x.k, 0]));

  // O'quvchi va band chekkalari bir-biriga bog'liq: barqaror bo'lguncha qayta tozalanadi.
  let odamlar = javoblar;
  for (let takror = 0; takror < 10; takror++) {
    const L = ichki.length;
    const yangiOdamlar = javoblar.filter((j) => {
      const r = ichki.reduce((s, x) => s + (j.get(x.k) ? 1 : 0), 0);
      return r > 0 && r < L;
    });
    const yangiIchki = ichki
      .map((x) => ({ k: x.k, s: yangiOdamlar.reduce((s, j) => s + (j.get(x.k) ? 1 : 0), 0) }))
      .filter((x) => x.s > 0 && x.s < yangiOdamlar.length);
    const barqaror = yangiOdamlar.length === odamlar.length && yangiIchki.length === ichki.length;
    odamlar = yangiOdamlar;
    ichki = yangiIchki;
    if (barqaror) break;
  }
  if (ichki.length < 2 || odamlar.length < 2) return Object.fromEntries(ichki.map((x) => [x.k, 0]));

  const L = ichki.length;
  const P = odamlar.length;
  const r = odamlar.map((j) => ichki.reduce((s, x) => s + (j.get(x.k) ? 1 : 0), 0));
  const s = ichki.map((x) => x.s);
  let b = s.map((si) => Math.log((P - si) / si));
  const markaz = () => {
    const o = b.reduce((a, x) => a + x, 0) / L;
    b = b.map((x) => x - o);
  };
  markaz();
  let theta = r.map((rp) => Math.log(rp / (L - rp)));

  for (let iter = 0; iter < 500; iter++) {
    let enKatta = 0;
    theta = theta.map((t, p) => {
      let kutilgan = 0;
      let hosila = 0;
      for (const bi of b) {
        const pr = ehtimol(t, bi);
        kutilgan += pr;
        hosila += pr * (1 - pr);
      }
      const yangi = chegara(t + (r[p] - kutilgan) / Math.max(hosila, 1e-9));
      enKatta = Math.max(enKatta, Math.abs(yangi - t));
      return yangi;
    });
    b = b.map((bi, i) => {
      let kutilgan = 0;
      let hosila = 0;
      for (const t of theta) {
        const pr = ehtimol(t, bi);
        kutilgan += pr;
        hosila += pr * (1 - pr);
      }
      const yangi = chegara(bi + (kutilgan - s[i]) / Math.max(hosila, 1e-9));
      enKatta = Math.max(enKatta, Math.abs(yangi - bi));
      return yangi;
    });
    markaz();
    if (enKatta < 1e-6) break;
  }

  const tuzatish = (L - 1) / L;
  return Object.fromEntries(ichki.map((x, i) => [x.k, b[i] * tuzatish]));
}

type VaznliSavol = { id: string; points?: number; conditions?: { id?: string; label?: string; points?: number }[] };

/** Band kaliti → vazni (ball). Kalitlar `bandlar()` bilan bir xil: >1 shartli savolda `savol:shart`. */
export function bandVaznlari(quiz: { questions?: VaznliSavol[] }): Record<string, number> {
  const out: Record<string, number> = {};
  for (const q of quiz.questions ?? []) {
    const qismlar = q.conditions ?? [];
    if (qismlar.length > 1) qismlar.forEach((c, j) => { out[`${q.id}:${String(c?.id ?? c?.label ?? j)}`] = Number(c?.points) || 0; });
    else out[q.id] = Number(q.points) || 0;
  }
  return out;
}

/** Spetsifikatsiya vaznidan boshlang‘ich qiyinlik: b0 = 2·(w − w̄), keyin o‘rtacha 0. Vazn yo‘q/0 → w̄. */
export function boshlangichQiyinliklar(vaznlar: Record<string, number>, kalitlar: string[]): Record<string, number> {
  const bor = kalitlar.map((k) => vaznlar[k]).filter((w) => Number.isFinite(w) && w > 0);
  const ort = bor.length ? bor.reduce((s, w) => s + w, 0) / bor.length : 0;
  const b = kalitlar.map((k) => { const w = vaznlar[k]; return 2 * ((Number.isFinite(w) && w > 0 ? w : ort) - ort); });
  const o = b.length ? b.reduce((s, x) => s + x, 0) / b.length : 0;
  return Object.fromEntries(kalitlar.map((k, i) => [k, b[i] - o]));
}

/**
 * Kichik guruhga chidamli kalibrlash: JMLE + har bandga N(b0, 1) prior (MAP).
 * Kam qatnashchida qiyinlik b0 ga yaqin qoladi; hamma to‘g‘ri/xato band ham chekli.
 */
export function qiyinliklarniTopMAP(javoblar: Map<string, boolean>[], kalitlar: string[], b0: Record<string, number>): Record<string, number> {
  const L = kalitlar.length;
  if (L === 0) return {};
  const oldin = kalitlar.map((k) => b0[k] ?? 0);
  if (javoblar.length === 0) return Object.fromEntries(kalitlar.map((k, i) => [k, oldin[i]]));
  const s = kalitlar.map((k) => javoblar.reduce((n, j) => n + (j.get(k) ? 1 : 0), 0));
  const r = javoblar.map((j) => kalitlar.reduce((n, k) => n + (j.get(k) ? 1 : 0), 0));
  let b = [...oldin];
  let theta = r.map((rp) => Math.log((rp + 0.5) / (L - rp + 0.5)));
  for (let iter = 0; iter < 500; iter++) {
    let enKatta = 0;
    theta = theta.map((t, p) => {
      let kutilgan = 0, hosila = 0;
      for (const bi of b) { const pr = ehtimol(t, bi); kutilgan += pr; hosila += pr * (1 - pr); }
      const yangi = chegara(t + (r[p] - kutilgan) / Math.max(hosila, 1e-9));
      enKatta = Math.max(enKatta, Math.abs(yangi - t));
      return yangi;
    });
    b = b.map((bi, i) => {
      let kutilgan = 0, hosila = 0;
      for (const t of theta) { const pr = ehtimol(t, bi); kutilgan += pr; hosila += pr * (1 - pr); }
      const yangi = chegara(bi + ((kutilgan - s[i]) - (bi - oldin[i])) / (hosila + 1));
      enKatta = Math.max(enKatta, Math.abs(yangi - bi));
      return yangi;
    });
    const o = b.reduce((a, x) => a + x, 0) / L;
    b = b.map((x) => x - o);
    if (enKatta < 1e-6) break;
  }
  const tuzatish = L > 1 ? (L - 1) / L : 1;
  return Object.fromEntries(kalitlar.map((k, i) => [k, b[i] * tuzatish]));
}

const yaxlit = (x: number, k = 10) => Math.round(x * k) / k;

/** Bitta natijani qotirilgan o'lchov bilan baholaydi (e'londa ham, kech yechganda ham). */
export function raschBaholash(evaluations: unknown, p: RaschParametrlar): RaschNatija {
  const band = bandlar(evaluations);
  const xarita = new Map(band.map((x) => [x.kalit, x.togri]));
  const kalitlar = Object.keys(p.qiyinliklar);
  const togriBand=band.filter(x=>x.togri).length;
  if (p.shkala === 't-fan-v3') return fanBahosi(band, xarita, p);
  if(kalitlar.length<2||!Number.isFinite(p.tafovut)||p.tafovut<=1e-9||!Number.isFinite(p.ortacha)) {
    return {...(p.shkala==='t-v2'?{shkala:p.shkala}:{}),ball:null,daraja:null,theta:null,togriBand,jamiBand:band.length,taxminiy:true,
      sabab:'Natijalar orasida Rasch hisoblash uchun yetarli farq yoki kalibrlanadigan band yo‘q. Xom ball saqlangan, daraja berilmadi.'};
  }
  const togriKalibr = kalitlar.reduce((s, k) => s + (xarita.get(k) ? 1 : 0), 0);
  const theta = thetaHisobla(togriKalibr, kalitlar.map((k) => p.qiyinliklar[k]));
  const z = p.tafovut > 1e-9 ? (theta - p.ortacha) / p.tafovut : 0;
  const t = Math.max(0, RASCH_MARKAZ + RASCH_QADAM * z);
  const yangi = p.shkala === 't-v2';
  const ball = yaxlit(yangi ? t : Math.min(RASCH_ESKI_MAX_BALL, t), yangi ? 100 : 10);
  return {
    ...(yangi ? { shkala: p.shkala } : {}),
    ball,
    daraja: !p.taxminiy&&p.qatnashchilar>=RASCH_MIN_QATNASHCHI?raschDaraja(ball):null,
    theta: yaxlit(theta, 10000),
    togriBand: band.filter((x) => x.togri).length,
    jamiBand: band.length,
    taxminiy: p.taxminiy||p.qatnashchilar<RASCH_MIN_QATNASHCHI,
  };
}

/** `t-fan-v3` baho: faqat o‘quvchida ham, o‘lchovda ham bor bandlar; e’londan keyin yo‘qolgan band xato sanalmaydi. */
function fanBahosi(band: Band[], xarita: Map<string, boolean>, p: RaschParametrlar): RaschNatija {
  const barcha = Object.keys(p.qiyinliklar);
  const kalitlar = barcha.filter((k) => xarita.has(k));
  const asos = { shkala: 't-fan-v3' as const, togriBand: band.filter((x) => x.togri).length, jamiBand: band.length };
  if (!kalitlar.length || !Number.isFinite(p.ortacha) || !(p.tafovut > 1e-9)) {
    return { ...asos, ball: null, daraja: null, theta: null, otm1: null, otm2: null, taxminiy: true,
      sabab: 'Natijada o‘lchovdagi bandlar topilmadi. Xom ball saqlangan, daraja berilmadi.' };
  }
  const togri = kalitlar.reduce((s, k) => s + (xarita.get(k) ? 1 : 0), 0);
  const theta = thetaHisobla(togri, kalitlar.map((k) => p.qiyinliklar[k]));
  const ball = yaxlit(Math.max(0, RASCH_MARKAZ + RASCH_QADAM * ((theta - p.ortacha) / p.tafovut)), 100);
  const ozgargan = kalitlar.length < barcha.length;
  return {
    ...asos, ball, daraja: raschDaraja(ball), theta: yaxlit(theta, 10000),
    otm1: otmBali(ball, 1), otm2: otmBali(ball, 2),
    taxminiy: p.taxminiy || ozgargan,
    ...(ozgargan ? { sabab: 'Test e’londan keyin o‘zgargan: ball mavjud bandlar bo‘yicha hisoblandi.' } : {}),
  };
}

export type RaschKirish = { id: string; oquvchi: string; vaqt: string; evaluations: unknown };

/** Har o‘quvchining oxirgi urinishi. */
function oxirgiUrinishlar(natijalar: RaschKirish[]): RaschKirish[] {
  const oxirgi = new Map<string, RaschKirish>();
  for (const n of natijalar) {
    const bor = oxirgi.get(n.oquvchi);
    if (!bor || n.vaqt > bor.vaqt) oxirgi.set(n.oquvchi, n);
  }
  return [...oxirgi.values()];
}

/** Shuncha qatnashchigacha norma rasmiy taqsimotga tortiladi va natija «taxminiy». */
export const NORMA_TAYANCH = 30;
const RASMIY_BANDLAR = 55;

/**
 * Rasmiy tavsif statistikasi (UzBMB, uzbmb.uz/page/tahlil) — 55 bandda to'g'ri javoblar soni,
 * variantlar qatnashchi soni bilan jamlangan:
 *   matematika — 2026-yil 28-fevral, 1-, 2-, 7-mart, 8 variant, 119 397 qatnashchi;
 *   fizika — 2026-yil 6-aprel, 2 variant, 20 284 qatnashchi.
 */
export const MILLIY_STATISTIKA: Record<MilliyFanKodi, { ortacha: number; dispersiya: number; moda: number }> = {
  matematika: { ortacha: 14.807, dispersiya: 41.7, moda: 11.63 },
  fizika: { ortacha: 14.868, dispersiya: 64.4, moda: 11 },
};

/**
 * Mamlakat normasi shu test bandlarida: rasmiy to'g'ri javoblar taqsimoti (siljigan gamma —
 * o'rtacha, dispersiya, moda bo'yicha; o'ngga qiyshiq, histogrammalardagidek) har bir xom ball θ siga
 * o'tkazilib, θ ning o'rtachasi va standart tafovuti olinadi.
 */
export function milliyNorma(fan: MilliyFanKodi, qb: number[]): { ortacha: number; tafovut: number } {
  const L = qb.length;
  if (L < 2) return { ortacha: 0, tafovut: 1 };
  const k = L / RASMIY_BANDLAR, s = MILLIY_STATISTIKA[fan];
  const m = s.ortacha * k, v = s.dispersiya * k * k;
  const masshtab = Math.max(m - s.moda * k, 1e-3), shakl = Math.max(v / masshtab ** 2, 1.01), siljish = m - shakl * masshtab;
  const logVazn = Array.from({ length: L + 1 }, (_, r) => r > siljish ? (shakl - 1) * Math.log(r - siljish) - (r - siljish) / masshtab : -Infinity);
  const eng = Math.max(...logVazn);
  const vazn = logVazn.map((x) => Math.exp(x - eng)), jami = vazn.reduce((a, x) => a + x, 0);
  const theta = vazn.map((_, r) => thetaHisobla(r, qb));
  const ortacha = theta.reduce((a, t, r) => a + vazn[r] * t, 0) / jami;
  const tafovut = Math.sqrt(theta.reduce((a, t, r) => a + vazn[r] * (t - ortacha) ** 2, 0) / jami);
  return { ortacha, tafovut: tafovut > 1e-9 ? tafovut : 1 };
}

/**
 * Norma (Z uchun μ, σ) — rasmiy usulda shu testni yechganlarning θ lari. Qatnashchi kam bo'lsa
 * mamlakat normasiga NORMA_TAYANCH ta qatnashchi vazni bilan tortiladi; ko'paygan sari ta'siri yo'qoladi.
 */
export function fanNormasi(thetalar: number[], milliy: { ortacha: number; tafovut: number } = { ortacha: 0, tafovut: 1 }):
  { ortacha: number; tafovut: number; normaQatnashchi: number; taxminiy: boolean } {
  const t = thetalar.filter(Number.isFinite);
  const N = t.length, K = NORMA_TAYANCH;
  const ort = N ? t.reduce((a, x) => a + x, 0) / N : 0;
  const dis = N ? t.reduce((a, x) => a + (x - ort) ** 2, 0) / N : 0;
  const ortacha = (N * ort + K * milliy.ortacha) / (N + K);
  const umumiy = (N * (dis + (ort - ortacha) ** 2) + K * (milliy.tafovut ** 2 + (milliy.ortacha - ortacha) ** 2)) / (N + K);
  return { ortacha, tafovut: Math.sqrt(umumiy) || 1, normaQatnashchi: N, taxminiy: N < K };
}

/**
 * Fan profili bor MS test (`t-fan-v3`): qiyinlik MAP bilan (vazn prior), norma — shu testning
 * oxirgi urinishlari (kam bo'lsa rasmiy mamlakat taqsimoti bilan to'ldiriladi).
 */
export function raschHisoblaFan(
  natijalar: RaschKirish[], fan: MilliyFanKodi, vaznlar: Record<string, number>, tayanch?: RaschTayanch | null,
): { parametrlar: RaschParametrlar; baholar: Record<string, RaschNatija> } {
  const guruh = oxirgiUrinishlar(natijalar);
  const bandRoyxati = guruh.map((n) => bandlar(n.evaluations));
  const kalitlar = [...new Set(bandRoyxati.flat().map((x) => x.kalit))];
  const javoblar = bandRoyxati.map((b) => new Map(b.map((x) => [x.kalit, x.togri])));
  // Tashqi kalibrlash hamma bandni qamrasa — qiyinlik undan (o'rtachasi 0 ga markazlanadi), aks holda platforma guruhidan (MAP).
  const tq = tayanch?.qiyinliklar;
  const tayanchli = !!tq && kalitlar.length > 1 && kalitlar.every((k) => Object.hasOwn(tq, k) && Number.isFinite(tq[k]));
  const tOrtacha = tayanchli ? kalitlar.reduce((s, k) => s + tq![k], 0) / kalitlar.length : 0;
  const qiyinliklar = tayanchli
    ? Object.fromEntries(kalitlar.map((k) => [k, tq![k] - tOrtacha]))
    : qiyinliklarniTopMAP(javoblar, kalitlar, boshlangichQiyinliklar(vaznlar, kalitlar));
  const qb = kalitlar.map((k) => qiyinliklar[k]);
  const thetalar = javoblar.map((j) => thetaHisobla(kalitlar.reduce((s, k) => s + (j.get(k) ? 1 : 0), 0), qb));
  const { ortacha, tafovut, normaQatnashchi, taxminiy } = fanNormasi(thetalar, milliyNorma(fan, qb));
  const parametrlar: RaschParametrlar = {
    shkala: 't-fan-v3', fan, qiyinliklar, ortacha, tafovut, normaQatnashchi,
    qatnashchilar: guruh.length, bandlar: kalitlar.length, taxminiy,
    ...(tayanchli ? { tayanch: { manba: tayanch!.manba, qatnashchilar: tayanch!.qatnashchilar ?? null } } : {}),
  };
  const baholar: Record<string, RaschNatija> = {};
  for (const n of natijalar) baholar[n.id] = raschBaholash(n.evaluations, parametrlar);
  return { parametrlar, baholar };
}

/**
 * Test bo'yicha to'liq hisob: kalibrlash har o'quvchining OXIRGI urinishida,
 * baho esa barcha urinishlarga (oldingilari ham bir xil o'lchovda).
 */
export function raschHisobla(natijalar: RaschKirish[], shkala: RaschShkala = 't-v2'): {
  parametrlar: RaschParametrlar;
  baholar: Record<string, RaschNatija>;
} {
  const guruh = oxirgiUrinishlar(natijalar);
  const bandRoyxati = guruh.map((n) => bandlar(n.evaluations));
  const kalitlar = [...new Set(bandRoyxati.flat().map((x) => x.kalit))];
  const javoblar = bandRoyxati.map((b) => new Map(b.map((x) => [x.kalit, x.togri])));
  const qiyinliklar = qiyinliklarniTop(javoblar, kalitlar);

  const qKalitlar = Object.keys(qiyinliklar);
  const qb = qKalitlar.map((k) => qiyinliklar[k]);
  const thetalar = javoblar.map((j) => thetaHisobla(qKalitlar.reduce((s, k) => s + (j.get(k) ? 1 : 0), 0), qb));
  const ortacha = thetalar.length ? thetalar.reduce((a, t) => a + t, 0) / thetalar.length : 0;
  const tafovut = thetalar.length
    ? Math.sqrt(thetalar.reduce((a, t) => a + (t - ortacha) ** 2, 0) / thetalar.length)
    : 0;

  const parametrlar: RaschParametrlar = {
    shkala,
    qiyinliklar,
    ortacha,
    tafovut,
    qatnashchilar: guruh.length,
    bandlar: kalitlar.length,
    taxminiy: guruh.length < RASCH_MIN_QATNASHCHI || qKalitlar.length<2 || tafovut<=1e-9,
  };
  const baholar: Record<string, RaschNatija> = {};
  for (const n of natijalar) baholar[n.id] = raschBaholash(n.evaluations, parametrlar);
  return { parametrlar, baholar };
}

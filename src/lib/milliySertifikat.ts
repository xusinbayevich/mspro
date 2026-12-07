import type { Question } from '../types';
import { darajaTop, keyingiDaraja } from './raschDaraja.ts';
import {raschNatijaniTekshir} from '../../api/_lib/rasch.ts';

/**
 * Milliy sertifikat (matematika, fizika) — rasmiy ballar taqsimoti.
 *
 * Manba: uzbmb.uz namunaviy testlari — matematika (spetsifikatsiya jadvali
 * bilan, 2026-10-13) va fizika (`milliytest/Fizika_uz.pdf`, 2026-10-15).
 * Ikkalasida tuzilish bir xil, jami aniq 100 ball:
 *
 *   1–32   yopiq (Y-1)        10 tasi 1,3 ball, 22 tasi 2,2 ball  → 61,4
 *   33–35  moslashtirish (Y-2) 3 × 2,2                           →  6,6
 *   36–45  yozma (O)           a) 1,5 + b) 1,7 = 3,2 × 10          → 32,0
 *
 * Fanlarning farqi — qaysi savollar 1,3 ballik (osonroq). Boshqa fanlarning
 * ballar jadvali berilmagan — taxmin qilib qo'yilmaydi.
 */

export type RasmiyFan = 'matematika' | 'fizika';

/** 1–32 orasidagi 1,3 ballik (osonroq) savollar raqami — fan bo'yicha. */
export const ENGIL_SAVOLLAR: Record<RasmiyFan, readonly number[]> = {
  matematika: [1, 5, 6, 10, 12, 16, 18, 20, 24, 25],
  fizika: [1, 2, 3, 11, 12, 16, 17, 18, 26, 29],
};
export const YOPIQ_ENGIL = 1.3;
export const YOPIQ_QIYIN = 2.2;
export const YOZMA_A = 1.5;
export const YOZMA_B = 1.7;
export const MILLIY_SAVOLLAR = 45;

/** Fan nomidan rasmiy jadvali bor fan; yo'q bo'lsa null. */
export function rasmiyFan(subject?: string): RasmiyFan | null {
  if (/matem/i.test(subject || '')) return 'matematika';
  if (/fizik/i.test(subject || '')) return 'fizika';
  return null;
}

/** Rasmiy jadval qo'llanadigan test: Milliy sertifikat + matematika yoki fizika. */
export function rasmiyBallliMi(quiz: { quizType?: string; subject?: string }): boolean {
  return quiz.quizType === 'milliy_sertifikat' && rasmiyFan(quiz.subject) !== null;
}

/** N-savolning (1…45) rasmiy bali; 36–45 uchun a+b yig'indisi. Oraliqdan tashqarida — null. */
export function rasmiyBall(raqam: number, fan: RasmiyFan = 'matematika'): number | null {
  if (raqam >= 1 && raqam <= 32) return ENGIL_SAVOLLAR[fan].includes(raqam) ? YOPIQ_ENGIL : YOPIQ_QIYIN;
  if (raqam >= 33 && raqam <= 35) return YOPIQ_QIYIN;
  if (raqam >= 36 && raqam <= MILLIY_SAVOLLAR) return yaxlit(YOZMA_A + YOZMA_B);
  return null;
}

const yaxlit = (x: number) => Math.round(x * 100) / 100;

/**
 * Savollarga rasmiy ballarni qo'yadi — tartib raqami bo'yicha (massivdagi
 * o'rni + 1). Yozma savolning birinchi sharti (a) 1,5, ikkinchisi (b) 1,7.
 * 45 dan keyingi savollar o'zgarmaydi.
 */
export function rasmiyBallarniQoy(savollar: Question[], fan: RasmiyFan = 'matematika'): Question[] {
  return savollar.map((q, i) => rasmiySavolBalliniQoy(q, q.manbaRaqami??i+1, fan));
}

/** A/B band vazni muharrirda ham, importda ham bir xil. */
export function rasmiyShartBalli(label: string, index: number): number | null {
  const harf=(label??'').trim().toLowerCase().replace(/[).]$/, '')||String.fromCharCode(97+index);
  return harf==='a'?YOZMA_A:harf==='b'?YOZMA_B:null;
}

/** Importda massiv indeksi emas, Worddagi asl raqam qo'llanadi. */
export function rasmiySavolBalliniQoy(q: Question, raqam: number, fan: RasmiyFan): Question {
    const ball = rasmiyBall(raqam, fan);
    if (ball === null) return q;
    if (raqam >= 36 && q.conditions && q.conditions.length > 0) {
      const conditions = q.conditions.map((c, j) => ({...c,points:rasmiyShartBalli(c.label,j)??c.points}));
      return { ...q, conditions, points: yaxlit(conditions.reduce((s, c) => s + (Number(c.points) || 0), 0)) };
    }
    return { ...q, points: ball };
}

/** Rasmiy jadvaldan farq qiladigan savollar soni (ogohlantirish uchun). */
export function rasmiydanFarqi(savollar: Question[], fan: RasmiyFan = 'matematika'): number {
  const togri = rasmiyBallarniQoy(savollar, fan);
  return savollar.filter((q, i) => {
    if (q.points !== togri[i].points) return true;
    return (q.conditions || []).some((c, j) => c.points !== togri[i].conditions?.[j]?.points);
  }).length;
}

/**
 * Natija → 100 ballik shkala va sertifikat darajasi.
 *
 * Bu XOM ball: har savolning rasmiy vazni bilan yig'indi. Haqiqiy sertifikat
 * Rasch modeli bilan hisoblanadi (savol qiyinligi qatnashchilarga qarab), shu
 * sabab natijada "taxminiy" deyiladi.
 */
export function milliyDaraja(toplangan: number, jami: number) {
  const ball = jami > 0 ? Math.round((toplangan / jami) * 1000) / 10 : 0;
  return { ball, daraja: darajaTop(ball), keyingi: keyingiDaraja(ball) };
}

/** E'lon qilingan Rasch bali — natija sahifasidagi ko'rinish. */
export function raschKorinishi(rasch: { ball: number|null; daraja: string | null; taxminiy?:boolean; sabab?:string; shkala?:string; otm1?:number|null; otm2?:number|null }) {
  const r=raschNatijaniTekshir(rasch);
  // t-fan-v3: «taxminiy» faqat belgi — daraja, keyingi bosqich va OTM bali baribir ko‘rsatiladi.
  const fan=r.shkala==='t-fan-v3';
  return {ball:r.ball,daraja:r.daraja,taxminiy:!!r.taxminiy,otm1:fan?r.otm1??null:null,otm2:fan?r.otm2??null:null,
    keyingi:r.ball!==null&&(fan||(!r.taxminiy&&!r.sabab))?keyingiDaraja(r.ball):null};
}

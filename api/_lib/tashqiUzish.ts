import type { SqlClient } from './pgSql.js';

export type UlanishProvayderi = 'google' | 'telegram';
export const ADMIN_TASHQI_XATOSI = 'Administrator hisobi tashqi akkaunt orqali ulanmaydi va kirmaydi. Login va parol bilan kiring.';

/** Tashqi akkaunt orqali kirish yoki ulash faqat admin (teacher) bo‘lmagan rollar uchun. */
export const tashqiRuxsatEtilgan = (rol: string) => rol !== 'teacher';

type ProfilMalumoti = { username?: string; personalPassword?: boolean; parolBelgilangan?: boolean };
/**
 * Tashqi orqali yaratilgan profilga tasodifiy, hech kimga ma'lum bo‘lmagan parol beriladi.
 * Egasi o‘zi tiklagan (personalPassword) yoki admin belgilagan (parolBelgilangan) parol amalda ishlaydi;
 * bunday belgisiz tashqi profil (a_/u_ login yoki ro‘yxat jadvalidagi o‘quvchi) parolsiz hisoblanadi.
 */
export function parolBormi(data: ProfilMalumoti | undefined, royxatdaTashqi: boolean) {
  if (!data) return false;
  if (data.personalPassword === true || data.parolBelgilangan === true) return true;
  if (/^[au]_[0-9a-f]{32}$/i.test(data.username || '')) return false;
  return !royxatdaTashqi;
}

/** Uzilgandan keyin hech qanday kirish usuli qolmasa true. `google`/`telegram` — hozirgi ulanishlar. */
export function oxirgiKirishUsuli(h: { parolBor: boolean; google: boolean; telegram: boolean }, uziladigan: UlanishProvayderi) {
  const qoladi = h.parolBor || (uziladigan === 'google' ? h.telegram : h.google);
  return !qoladi;
}

/**
 * Parol o‘zgargach eski sessiyada ulangan akkauntlar bilan kirish yo‘li yopiladi. Chaqiruvchi tranzaksiyasida.
 * `botHam` — admin parolni qo‘yganda bot ulanishi ham (u ham kirish yo‘li). O‘zi Telegram orqali
 * tiklaganda bot qoladi: kod aynan shu botga borgan, u tiklash va bildirishnoma kanali.
 */
export async function tashqiUlanishlarniOchir(tx: SqlClient, rol: string, profilId: string, botHam = true) {
  await tx`DELETE FROM tashqi_akkauntlar WHERE hisob_id IN (SELECT hisob_id FROM kirish_profillari WHERE rol = ${rol} AND profil_id = ${profilId})`;
  if (botHam) await tx`DELETE FROM telegram_bot_ulanishlari WHERE hisob_id IN (SELECT hisob_id FROM kirish_profillari WHERE rol = ${rol} AND profil_id = ${profilId})`;
}

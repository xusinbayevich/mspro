import { randomBytes, randomUUID } from 'node:crypto';
import { getSql, ensureSchema } from './db.js';
import { hashPassword, isAdminUsername, issueStudentToken, issueInstructorToken, type Role } from './auth.js';
import { subscriptionFor, getMaintenance, allowedDuringMaintenance } from './settings.js';
import type { SqlClient } from './pgSql.js';
import { tashqiLoginNomzodi } from './tashqiLogin.js';
import { loginlarniQulfla, loginBoshliginiTekshir } from './loginYagonaligi.js';
import { ADMIN_TASHQI_XATOSI } from './tashqiUzish.js';

export type ProfilKaliti = { role: Role; sid?: string; u: string };
export const profilId = (user: ProfilKaliti) => user.role === 'teacher' ? user.u.toLowerCase() : user.sid || '';

/** Eski profil saqlanadi: faqat tashqi akkauntlar uchun umumiy hisob yaratiladi. */
export async function hisobniOl(user: ProfilKaliti, sql = getSql()): Promise<string> {
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`hisob:${user.role}:${profilId(user)}`}))`;
  const rows = await sql`SELECT hisob_id FROM kirish_profillari WHERE rol = ${user.role} AND profil_id = ${profilId(user)}`;
  if (rows[0]) return String(rows[0].hisob_id);
  const id = randomUUID();
  await sql`INSERT INTO kirish_hisoblari (id) VALUES (${id})`;
  await sql`INSERT INTO kirish_profillari (hisob_id, rol, profil_id, username) VALUES (${id}, ${user.role}, ${profilId(user)}, ${user.u})`;
  return id;
}

export async function hisobHolati(user: ProfilKaliti) {
  await ensureSchema(); const sql = getSql();
  const profil = (await sql`SELECT hisob_id FROM kirish_profillari WHERE rol = ${user.role} AND profil_id = ${profilId(user)}`)[0];
  const ulangan = profil ? await sql`SELECT provayder, ism FROM tashqi_akkauntlar WHERE hisob_id = ${profil.hisob_id}` : [];
  const bot = profil ? (await sql`SELECT 1 FROM telegram_bot_ulanishlari WHERE hisob_id = ${profil.hisob_id}`)[0] : null;
  // Shaxsiy kontakt orqali bog'langan Telegram ham shu hisobning tasdiqlangan tashqi akkaunti.
  // OAuth sub taxmin qilinmaydi; keyingi OAuth kirishi tekshirilgan Telegram ID orqali hisobni topadi.
  if (bot && !ulangan.some(r=>r.provayder==='telegram')) ulangan.push({provayder:'telegram',ism:'Telegram'});
  const rollar = profil ? await faolProfillarniOl(String(profil.hisob_id), sql) : [{ rol: user.role }];
  const ariza = profil ? (await sql`SELECT holat, data FROM ustoz_arizalari WHERE hisob_id = ${profil.hisob_id}`)[0] : null;
  const royxat = user.role === 'student' ? (await sql`SELECT data, completed_at FROM royxat_profillari WHERE student_id = ${user.sid || ''}`)[0] : null;
  return {
    royxatKerak: !!royxat && !royxat.completed_at,
    ...(royxat && !royxat.completed_at ? { royxatMalumoti: royxat.data } : {}),
    ulanganAkkauntlar: ulangan.map(r => ({ provayder: r.provayder, ism: r.ism })),
    // Admin tashqi akkaunt ulay olmaydi — unga majburiy ulash qo‘yilsa, kirishning yo‘li qolmaydi.
    akkauntUlashKerak: process.env.EXTERNAL_LINK_REQUIRED === 'true' && user.role !== 'teacher' && ulangan.length === 0,
    mavjudRollar: rollar.map(r => r.rol),
    ustozArizasi: ariza ? { holat: ariza.holat, ...(ariza.data as Record<string, unknown>) } : null,
  };
}

type ProfilData = { id: string; username: string; fullName?: string; group?: string; subject?: string; password: string; status?: string; authVersion?: string };
/** Tashqi kirish to‘xtatilgan yoki ilgari o‘chirilgan rolni tanlamasin. */
export async function faolProfillarniOl(hisobId: string, sql = getSql()) {
  const rows = await sql`SELECT p.rol, p.profil_id, p.username FROM kirish_profillari p
    WHERE p.hisob_id = ${hisobId} AND (
      p.rol = 'teacher'
      OR (p.rol = 'student' AND EXISTS (SELECT 1 FROM students s WHERE s.id = p.profil_id AND COALESCE(s.data->>'status', 'active') <> 'inactive' AND COALESCE(s.data->>'username', '') <> ''))
      OR (p.rol = 'instructor' AND EXISTS (SELECT 1 FROM instructors i WHERE i.id = p.profil_id AND COALESCE(i.data->>'status', 'active') <> 'inactive' AND COALESCE(i.data->>'username', '') <> ''))
    ) ORDER BY CASE p.rol WHEN 'teacher' THEN 0 WHEN 'instructor' THEN 1 ELSE 2 END, p.profil_id`;
  return (rows as { rol: Role; profil_id: string; username: string }[])
    .filter(p => p.rol !== 'teacher' || isAdminUsername(p.username));
}

const profilYopiq = () => Object.assign(new Error('Hisob faol emas. Administratorga murojaat qiling.'), { code: 'PROFILE_UNAVAILABLE' });
export async function profildanKirish(profil: { rol: Role; profil_id: string; username: string }) {
  const sql = getSql();
  if (profil.rol === 'teacher') {
    // Admin tokeni hech qachon tashqi akkaunt/profil almashtirish orqali berilmaydi.
    throw Object.assign(new Error(ADMIN_TASHQI_XATOSI), { code: 'ADMIN_TASHQI' });
  }
  const rows = profil.rol === 'student'
    ? await sql`SELECT data FROM students WHERE id = ${profil.profil_id}`
    : await sql`SELECT data FROM instructors WHERE id = ${profil.profil_id}`;
  const data = rows[0]?.data as ProfilData;
  if (!data?.username || data.status === 'inactive') throw profilYopiq();
  const rejim = await getMaintenance();
  if (rejim.enabled && !allowedDuringMaintenance(profil.rol, data.username)) throw Object.assign(new Error(rejim.message), { code: 'PROFILE_MAINTENANCE' });
  const token = profil.rol === 'instructor' ? issueInstructorToken(data) : issueStudentToken(data);
  const subscription = (await subscriptionFor(data.username, profil.rol)).subscription ?? undefined;
  return { token, user: { id: data.id, username: data.username, fullName: data.fullName || data.username, role: profil.rol, group: data.group, subject: data.subject, subscription } };
}

/** Chaqiruvchi tranzaksiyasi ichida tasdiqlangan ism uchun eski tarixsiz login tanlanadi. */
export async function tasdiqlanganLoginniOl(sql: SqlClient, fullName: string) {
  const base=tashqiLoginNomzodi(fullName);
  // Bir xil FIO bilan parallel ro'yxatdan o'tishlar raqamni ketma-ket oladi.
  await sql`SELECT pg_advisory_xact_lock(hashtext(${`account-login-base:${base}`}))`;
  const occupied=new Set((await sql`
    SELECT username FROM (
      SELECT lower(data->>'username') AS username FROM students
      UNION SELECT lower(data->>'username') FROM instructors
      UNION SELECT lower(username) FROM retired_student_logins
      UNION SELECT lower(username) FROM kirish_profillari
      UNION SELECT lower(student_username) FROM results
      UNION SELECT lower(data->>'studentUsername') FROM results
      UNION SELECT lower(student_username) FROM quiz_sessions
      UNION SELECT lower(student_username) FROM test_retake_requests
      UNION SELECT lower(student_username) FROM yozma_ishlar
      UNION SELECT lower(student_username) FROM student_recommendations
    ) old_logins WHERE username LIKE ${base+'%'}
  `).map(r=>String(r.username)));
  for (let tartib = 1; tartib <= 100_000; tartib++) {
    const username = tashqiLoginNomzodi(fullName,tartib);
    if(occupied.has(username))continue;
    if (isAdminUsername(username)) continue;
    // Admin shu orada login yaratishi/tahrirlashi mumkin: aniq login ham qulflanadi.
    await loginlarniQulfla(sql, [username]);
    const band = await sql`
      SELECT 1 FROM students WHERE lower(data->>'username') = ${username}
      UNION ALL SELECT 1 FROM instructors WHERE lower(data->>'username') = ${username}
      UNION ALL SELECT 1 FROM retired_student_logins WHERE lower(username) = ${username}
      UNION ALL SELECT 1 FROM kirish_profillari WHERE lower(username) = ${username}
      UNION ALL SELECT 1 FROM results WHERE lower(student_username) = ${username} OR lower(data->>'studentUsername') = ${username}
      UNION ALL SELECT 1 FROM quiz_sessions WHERE lower(student_username) = ${username}
      UNION ALL SELECT 1 FROM test_retake_requests WHERE lower(student_username) = ${username}
      UNION ALL SELECT 1 FROM yozma_ishlar WHERE lower(student_username) = ${username}
      UNION ALL SELECT 1 FROM student_recommendations WHERE lower(student_username) = ${username}
      LIMIT 1`;
    if (band.length) continue;
    return username;
  }
  throw new Error('Yangi hisob uchun noyob login yaratilmadi. Qayta urinib ko‘ring.');
}

/** Tashqi ism hali tasdiqlanmagan: kabinetga ruxsatsiz vaqtinchalik profil ochiladi. */
export async function oquvchiProfiliniYarat(sql: SqlClient, hisobId: string, ism: string) {
  const id = `st_${randomUUID().replaceAll('-', '')}`;
  const data = { id, username: `a_${randomBytes(16).toString('hex')}`, fullName: ism, group: 'Guruhsiz', status: 'active', password: hashPassword(randomBytes(48).toString('base64url')), authVersion: randomUUID(), createdAt: new Date().toISOString() };
  await loginlarniQulfla(sql, [data.username]);
  await loginBoshliginiTekshir(sql, 'student', id, data.username);
  await sql`INSERT INTO students(id, data, subscription_expires_at) VALUES (${id}, ${data}, NULL)`;
  await sql`INSERT INTO kirish_profillari(hisob_id, rol, profil_id, username) VALUES (${hisobId}, 'student', ${id}, ${data.username})`;
  await sql`INSERT INTO royxat_profillari(student_id, data) VALUES (${id}, ${{ tashqiIsm: ism }})`;
  return data;
}

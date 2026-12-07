import { isAdminUsername } from './auth.js';
import type { SqlClient } from './pgSql.js';
/** Ikki jadval orasida ham parallel yaratish/tahrirlash bitta loginni egallamasin. */
export async function loginlarniQulfla(sql: SqlClient, logins: string[]) {
  for (const login of [...new Set(logins.map(u => u.toLowerCase()))].sort())
    await sql`SELECT pg_advisory_xact_lock(hashtext(${`account-login:${login}`}))`;
}
export async function loginBoshliginiTekshir(sql: SqlClient, kind: 'student' | 'instructor', id: string, username: string) {
  const login = username.toLowerCase();
  const band = isAdminUsername(login) || (await sql`SELECT 1 FROM students WHERE lower(data->>'username')=${login} AND (${kind !== 'student'} OR id<>${id})
    UNION ALL SELECT 1 FROM instructors WHERE lower(data->>'username')=${login} AND (${kind !== 'instructor'} OR id<>${id}) LIMIT 1`).length > 0;
  if (band) throw Object.assign(new Error('Bu login boshqa hisobda band.'), { code: '23505' });
}

// Kirish sessiyasi bazada saqlanadi: chiqish barcha server nusxalarida kuchga kiradi.
import { createHash } from 'node:crypto';
import type { VercelRequest, VercelResponse } from './vercel.js';
import { ensureSchema, getSql } from './db.js';

export const SESSIYA_COOKIE = 'xmath_session';
export const ADMIN_COOKIE = 'xmath_admin_return';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
export function cookieQiymati(req: VercelRequest, nom = SESSIYA_COOKIE): string {
  const raw = req.headers.cookie;
  return (Array.isArray(raw) ? raw[0] : raw || '').split(';').map(s => s.trim()).find(s => s.startsWith(nom + '='))?.slice(nom.length + 1) || '';
}
export function brauzerSoRovi(req: VercelRequest): boolean {
  return req.headers['x-xmath-client'] === 'web';
}
/** Maxsus sarlavha oddiy begona sayt formasi orqali yuborilmaydi; Origin ham tekshiriladi. */
export function manbaRuxsatli(req: VercelRequest): boolean {
  const origin = req.headers.origin;
  if (origin) {
    try {
      if (typeof origin !== 'string' || new URL(origin).host !== req.headers.host) return false;
    } catch { return false; }
  }
  if (req.headers['sec-fetch-site'] === 'cross-site') return false;
  return true;
}
export function cookieAmaliRuxsatli(req: VercelRequest): boolean {
  return ['GET', 'HEAD', 'OPTIONS'].includes(req.method || 'GET') || (brauzerSoRovi(req) && manbaRuxsatli(req));
}
export function sessiyaCookie(req: VercelRequest, token: string, nom = SESSIYA_COOKIE): string {
  const secure = process.env.SESSION_COOKIE_SECURE === 'false' ? false :
    process.env.SESSION_COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https';
  return `${nom}=${token}; Path=/api; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}${token ? '' : '; Max-Age=0'}`;
}
export function cookieYoz(res: VercelResponse, cookies: string[]) { res.setHeader('Set-Cookie', cookies); }
export async function sessiyaYarat(token: string, payload: {exp: number}) {
  await ensureSchema(); const sql = getSql();
  await sql`DELETE FROM auth_sessions WHERE expires_at < NOW()`;
  await sql`INSERT INTO auth_sessions (token_hash, expires_at) VALUES (${hash(token)}, ${new Date(payload.exp).toISOString()})`;
}
export async function sessiyaFaol(token: string, rol: string): Promise<boolean> {
  await ensureSchema(); const sql = getSql();
  const idle = rol === 'teacher' ? 30 * 60 : 12 * 60 * 60;
  const rows = await sql`UPDATE auth_sessions SET last_seen = NOW()
    WHERE token_hash = ${hash(token)} AND expires_at > NOW()
      AND last_seen > NOW() - (${idle} * INTERVAL '1 second') RETURNING token_hash`;
  return rows.length > 0;
}
export async function sessiyaniBekorQil(token: string) {
  if (!token) return; await ensureSchema(); const sql = getSql();
  await sql`DELETE FROM auth_sessions WHERE token_hash = ${hash(token)}`;
}

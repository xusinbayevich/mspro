import type { VercelRequest, VercelResponse } from '../_lib/vercel.js';
import { requireAnyRole } from '../_lib/auth.js';
import { getSql, instructorAccountActive, studentAccountActive } from '../_lib/db.js';
import { subscriptionFor, type SubscriptionPayload } from '../_lib/settings.js';
import { json, methodNotAllowed, serverError } from '../_lib/http.js';
import { hisobHolati } from '../_lib/hisobUlash.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  const user = (await requireAnyRole(req));
  if (!user) return json(res, 401, { error: 'Sessiya tugagan.' });

  /*
   * Obuna tokenda emas, bazada turadi: admin muddatni uzaytirgach o'quvchi
   * qayta kirmasdan ham yangi sanani ko'radi. Shu sababli sahifa har
   * yangilanganda u shu yerda qaytadan o'qiladi.
   */
  let subscription: SubscriptionPayload | null = null;
  let profil: { fullName?: string; group?: string; subject?: string } = {};

  if (user.role === 'student' || user.role === 'instructor') {
    const kind = user.role === 'instructor' ? 'instructor' : 'student';
    try {
      const active =
        kind === 'instructor'
          ? await instructorAccountActive(user.u, user)
          : await studentAccountActive(user.u, user);
      if (!active) {
        return json(res, 401, { error: 'Hisobingiz faol emas. Administratorga murojaat qiling.' });
      }
      subscription = (await subscriptionFor(user.u, kind)).subscription;
      const sql = getSql();
      const rows = kind === 'student'
        ? await sql`SELECT data FROM students WHERE id = ${user.sid || ''}`
        : await sql`SELECT data FROM instructors WHERE id = ${user.sid || ''}`;
      profil = (rows[0]?.data || {}) as typeof profil;
    } catch (err) {
      return serverError(res, err, 'auth/session');
    }
  }

  return json(res, 200, {
    user: {
      id: user.sid || (user.role === 'teacher' ? 'teacher-admin' : user.u),
      username: user.u,
      fullName: profil.fullName || user.name || (user.role === 'teacher' ? 'Administrator' : user.u),
      role: user.role,
      group: profil.group,
      subject: profil.subject,
      subscription: subscription ?? undefined,
      ...await hisobHolati(user),
    },
  });
}

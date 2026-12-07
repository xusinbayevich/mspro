import type { VercelRequest, VercelResponse } from '../_lib/vercel.js';
import { requireAnyRole, soRovTokeni } from '../_lib/auth.js';
import { ADMIN_COOKIE, cookieQiymati, cookieAmaliRuxsatli, cookieYoz, sessiyaCookie, sessiyaniBekorQil } from '../_lib/kirishSessiyasi.js';
import { json, methodNotAllowed, serverError } from '../_lib/http.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  if (!req.headers.authorization && !cookieAmaliRuxsatli(req)) return json(res, 403, {error: 'So‘rov manbasiga ruxsat yo‘q.'});
  try {
    await requireAnyRole(req);
    await Promise.all([sessiyaniBekorQil(soRovTokeni(req)), sessiyaniBekorQil(cookieQiymati(req, ADMIN_COOKIE))]);
    cookieYoz(res, [sessiyaCookie(req, ''), sessiyaCookie(req, '', ADMIN_COOKIE)]);
    return json(res, 200, {ok: true});
  } catch (err) { return serverError(res, err, 'auth/logout'); }
}

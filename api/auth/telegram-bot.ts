import { randomBytes } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '../_lib/vercel.js';
import { requireAnyRole } from '../_lib/auth.js';
import { ensureSchema, getSql, consumeRateLimit } from '../_lib/db.js';
import { hisobniOl } from '../_lib/hisobUlash.js';
import { botProfillari } from '../_lib/telegramKontent.js';
import { botIz, telegramBotNomi } from '../_lib/telegramBot.js';
import { json, methodNotAllowed, serverError, tooManyRequests } from '../_lib/http.js';
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!['GET','POST'].includes(req.method || '')) return methodNotAllowed(res,['GET','POST']);
  try {
    const user=await requireAnyRole(req); if (!user) return json(res,401,{error:'Avval tizimga kiring.'});
    await ensureSchema(); const sql=getSql(), hisobId=await sql.begin(tx=>hisobniOl(user,tx));
    if (!(await botProfillari(hisobId,sql)).length) return json(res,403,{error:'Avval ro‘yxatdan o‘tishni yakunlang.'});
    const row=(await sql`SELECT bildirishnomalar FROM telegram_bot_ulanishlari WHERE hisob_id=${hisobId}`)[0];
    if (req.method==='GET') return json(res,200,{ulangan:!!row,bildirishnomalar:row?.bildirishnomalar===true});
    const limit=await consumeRateLimit(`bot-ulash:${hisobId}`,12,3600,true,false);
    if (!limit.allowed) return tooManyRequests(res,limit.retryAfterSeconds,'Birozdan so‘ng qayta urinib ko‘ring.');
    const nom=await telegramBotNomi();
    if (row) return json(res,200,{manzil:`https://t.me/${nom}`});
    const kalit='bot_'+randomBytes(32).toString('base64url');
    await sql.begin(async tx=>{
      await tx`SELECT id FROM kirish_hisoblari WHERE id=${hisobId} FOR UPDATE`;
      await tx`DELETE FROM telegram_ulash_sorovlari WHERE hisob_id=${hisobId} OR expires_at<NOW()`;
      await tx`INSERT INTO telegram_ulash_sorovlari(id,hisob_id) VALUES (${botIz(kalit)},${hisobId})`;
    });
    return json(res,200,{manzil:`https://t.me/${nom}?start=${kalit}`});
  } catch(e) { return serverError(res,e,'auth/telegram-bot'); }
}

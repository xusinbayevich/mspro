import { createHash, timingSafeEqual } from 'node:crypto';
import { getSql, ensureSchema } from './db.js';
import { telefonniTozala } from '../../shared/royxat.js';
import { botMenyu, saytTugmasi } from './telegramMatn.js';
import { botMenyuJavobi, botProfillari, type BotKontent } from './telegramKontent.js';
import { botRetakeQarori } from './telegramRetake.js';
import { bridgeHeaders, bridgeOrigin } from '../../shared/telegramBridge.mjs';
import { botObunaHolati } from './telegramObuna.js';
import { getMaintenance } from './settings.js';

export const botIz = (s: string) => createHash('sha256').update(s).digest('hex');
export const botToken = () => process.env.TELEGRAM_BOT_TOKEN || process.env.BOT_TOKEN || '';
export const botSozlangan = () => !!(process.env.TELEGRAM_BOT_URL && process.env.TELEGRAM_BRIDGE_SECRET || botToken());
const botAloqaXatosi = (message: string, extra: {telegramCode?:number;retryAfter?:number} = {}) =>
  Object.assign(Error(message), { code: 'TELEGRAM_UNAVAILABLE', ...extra });
export function webhookSiriMos(kelgan: unknown): boolean {
  const sir = process.env.TELEGRAM_WEBHOOK_SECRET || '';
  return typeof kelgan === 'string' && sir.length >= 32 && Buffer.byteLength(kelgan) === Buffer.byteLength(sir) && timingSafeEqual(Buffer.from(kelgan), Buffer.from(sir));
}
export async function telegramApi(amal: string, tana: Record<string, unknown> = {}) {
  if (process.env.TELEGRAM_BOT_URL) {
    const body = JSON.stringify({ method: amal, body: tana });
    try {
      const r = await fetch(bridgeOrigin(process.env.TELEGRAM_BOT_URL) + '/telegram', { method: 'POST', headers: bridgeHeaders(process.env.TELEGRAM_BRIDGE_SECRET, '/telegram', body), body, signal: AbortSignal.timeout(15000), redirect:'error' });
      const d = await r.json() as { ok?: boolean; result?: unknown; telegramCode?: number; retryAfter?: number };
      if (!r.ok || !d.ok) throw Object.assign(Error('Bot ko‘prigi so‘rovi bajarilmadi.'), { telegramCode: d.telegramCode, retryAfter: d.retryAfter });
      return d.result;
    } catch (e) { const x=e as {telegramCode?:number;retryAfter?:number};throw botAloqaXatosi('XMLoginBot bilan aloqa bajarilmadi.', {telegramCode:x.telegramCode,retryAfter:x.retryAfter}); }
  }
  if (!botToken()) throw botAloqaXatosi('Telegram bot hali sozlanmagan.');
  // Token qatnashgan URL yoki tashqi javob tanasi xato/logga chiqarilmaydi.
  try {
    const r = await fetch(`https://api.telegram.org/bot${botToken()}/${amal}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tana), signal: AbortSignal.timeout(12000) });
    const data = await r.json() as { ok?: boolean; result?: unknown; error_code?: number; parameters?: { retry_after?: number } };
    if (!r.ok || !data.ok) throw Object.assign(Error('Telegram so‘rovi bajarilmadi.'), { telegramCode: data.error_code || r.status, retryAfter: Math.min(3600, Number(data.parameters?.retry_after) || 0) });
    return data.result;
  } catch (e) { const x=e as { telegramCode?: number; retryAfter?: number }; throw botAloqaXatosi('Telegram bot javob bermadi. Birozdan keyin takrorlang.', { telegramCode: x.telegramCode, retryAfter: x.retryAfter }); }
}
let botNomi = '', nomMuddati = 0;
export async function telegramBotNomi(): Promise<string> {
  if (botNomi && Date.now() < nomMuddati) return botNomi;
  const me = await telegramApi('getMe') as { username?: string };
  if (!me.username || !/^[a-zA-Z0-9_]{5,32}$/.test(me.username)) throw botAloqaXatosi('Telegram bot sozlamasi noto‘g‘ri.');
  botNomi = me.username; nomMuddati = Date.now() + 3600000; return botNomi;
}
export async function botMenyusiniSozla() {
  await telegramApi('setMyCommands', { commands: [
    {command:'start',description:'Botni qayta boshlash'}, {command:'help',description:'Bildirishnomalar haqida'},
  ] });
  await telegramApi('setMyDescription',{description:'School XMath yordamchisi 🎓 Platformadagi hisobingizni bog‘lang. O‘quvchi va ustoz uchun tegishli natija, e’lon va so‘rov xabarlarini oling.'});
  await telegramApi('setMyShortDescription',{short_description:'🎓 School XMath · Testlar, natijalar va yangiliklar'});
}
type BotXabar = { from?: { id?: number }; chat?: { id?: number; type?: string }; text?: string; contact?: { phone_number?: string; user_id?: number } };
type BotJavob = { chat_id: number; text: string; parse_mode?: 'HTML'; reply_markup?: unknown };
type TelefonSorov = { id: string; hisob_id: string; student_id: string; telefon: string; telegram_id?: string; chat_id?: string };

async function botCallback(updateId:number,c:{id?:string;data?:string;from?:{id?:number};message?:BotXabar & {message_id?:number}}) {
  const kim=c.from?.id, chat=c.message?.chat?.id;
  if(!Number.isSafeInteger(kim)||!kim||kim!==chat||c.message?.chat?.type!=='private'||typeof c.id!=='string'||c.id.length>200)return;
  await ensureSchema();const sql=getSql();
  const javob=await sql.begin(async tx=>{
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`bot-update:${updateId}`}))`;
    const old=(await tx`SELECT javob,yuborildi FROM telegram_bot_yangilanishlari WHERE id=${updateId}`)[0];
    if(old)return old.yuborildi?null:old.javob as BotJavob;
    const b=(await tx`SELECT hisob_id FROM telegram_bot_ulanishlari WHERE telegram_id=${String(kim)} AND chat_id=${String(chat)}`)[0];
    const token=c.data?.match(/^rt:([a-zA-Z0-9_-]{32})$/)?.[1];
    let k:BotKontent|null=await botObunaHolati(kim!,tx);
    if(!k&&c.data==='obuna:tekshir') {
      const pending=(await tx`SELECT 1 FROM telegram_ulash_sorovlari WHERE telegram_id=${String(kim)} AND expires_at>NOW() AND used_at IS NULL UNION ALL SELECT 1 FROM telegram_telefon_sorovlari WHERE telegram_id=${String(kim)} AND expires_at>NOW() AND used_at IS NULL LIMIT 1`).length;
      k=pending?{text:'✅ Obuna tasdiqlandi. Endi o‘z telefon kontaktingizni yuboring.',reply_markup:{keyboard:[[{text:'Telefon raqamimni ulashish',request_contact:true}]],resize_keyboard:true,one_time_keyboard:true}}:b?await botMenyuJavobi('/start',String(b.hisob_id),tx):{text:'✅ Obuna tasdiqlandi. Platformadagi Profil → Telegram tugmasi orqali hisobingizni bog‘lang.',reply_markup:saytTugmasi()};
    }
    if(!k)k=b&&token?await botRetakeQarori(token,String(b.hisob_id),await botProfillari(String(b.hisob_id),tx),tx):{text:'Avval platformaga kiring va Profil → Telegram orqali hisobingizni bog‘lang.',reply_markup:saytTugmasi()};
    const reply={chat_id:chat!,...k};
    await tx`INSERT INTO telegram_bot_yangilanishlari(id,javob) VALUES(${updateId},${reply})`;
    return reply;
  });
  // Telegram spinnerini tugatish xatosi saqlangan qarorni bekor qilmaydi.
  try {await telegramApi('answerCallbackQuery',{callback_query_id:c.id,text:'So‘rov tekshirildi.'});} catch { /* Eskirgan callback ham xavfsiz. */ }
  if(javob) {
    await telegramApi('sendMessage',javob);
    await sql`UPDATE telegram_bot_yangilanishlari SET yuborildi=TRUE WHERE id=${updateId}`;
  }
}

/** Faqat Telegram'dan tekshirilgan webhook yoki getUpdates natijasi bu yerga uzatiladi. */
export async function botYangilanishiniOl(raw: unknown): Promise<void> {
  if (!raw || typeof raw !== 'object') return;
  const b = raw as { update_id?: number; message?: BotXabar; callback_query?: {id?:string;data?:string;from?:{id?:number};message?:BotXabar & {message_id?:number}} };
  if (!Number.isSafeInteger(b.update_id) || Number(b.update_id) < 0) return;
  if(b.callback_query) { await botCallback(b.update_id!,b.callback_query); return; }
  const m = b.message, kim = m?.from?.id, chat = m?.chat?.id;
  if (!m || !Number.isSafeInteger(kim) || !kim || !Number.isSafeInteger(chat) || chat !== kim || m.chat?.type !== 'private') return;
  await ensureSchema(); const sql = getSql();
  const javob = await sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`bot-update:${b.update_id}`}))`;
    const eski = (await tx`SELECT javob, yuborildi FROM telegram_bot_yangilanishlari WHERE id = ${b.update_id}`)[0];
    if (eski) return eski.yuborildi ? null : eski.javob as BotJavob | null;
    let r: BotJavob | null = null;
    const ayt = (text: string, reply_markup?: unknown) => ({ chat_id: chat!, text, ...(reply_markup ? { reply_markup } : {}) });
    const bog = m.text?.match(/^\/start(?:@[a-zA-Z0-9_]+)? (bot_[a-zA-Z0-9_-]{43})$/);
    const start = m.text?.match(/^\/start(?:@[a-zA-Z0-9_]+)? (tel_[a-zA-Z0-9_-]{43})$/);
    const erkin=['/stop','🔕 Xabarlarni o‘chirish','/help','/bildirishnomalar','🏠 Platforma','ℹ️ Xabarlar haqida','🔔 Bildirishnomalar haqida','🔔 Bildirishnomalar','❓ Yordam'].includes(m.text||'');
    // Rekonstruksiyada ro'yxatdan o'tish (tel_) va hisob ulash (bot_, kontakt) to'xtatiladi; ulanganlar menyusi va xabarlar ishlayveradi.
    const rejim = bog || start || m.contact ? await getMaintenance() : null;
    const obuna=rejim?.enabled||bog||start||erkin?null:await botObunaHolati(kim!,tx);
    if (rejim?.enabled) r=ayt('🛠 Platformada texnik ishlar olib borilmoqda. Ro‘yxatdan o‘tish va hisobni ulash vaqtincha to‘xtatilgan — keyinroq qayta urinib ko‘ring.');
    else if(obuna)r={chat_id:chat!,...obuna};
    else if (bog) {
      const s = (await tx`SELECT * FROM telegram_ulash_sorovlari WHERE id=${botIz(bog[1])} AND expires_at>NOW() AND used_at IS NULL FOR UPDATE`)[0];
      const band = s ? await tx`SELECT 1 FROM telegram_bot_ulanishlari WHERE (telegram_id=${String(kim)} AND hisob_id<>${s.hisob_id}) OR (hisob_id=${s.hisob_id} AND telegram_id<>${String(kim)})
        UNION ALL SELECT 1 FROM tashqi_akkauntlar WHERE provayder='telegram' AND ((telegram_id=${String(kim)} AND hisob_id<>${s.hisob_id}) OR (hisob_id=${s.hisob_id} AND telegram_id IS NOT NULL AND telegram_id<>${String(kim)})) LIMIT 1` : [];
      if (!s || band.length || s.telegram_id && s.telegram_id !== String(kim) || !(await botProfillari(String(s.hisob_id), tx)).length) r=ayt('Havola tugagan yoki hisobga mos emas. Profilingizdan yangi ulash havolasini oling.');
      else { await tx`UPDATE telegram_ulash_sorovlari SET telegram_id=${String(kim)} WHERE id=${s.id}`; const ob=await botObunaHolati(kim!,tx,String(s.hisob_id)); r=ob?{chat_id:chat!,...ob}:ayt('📱 Hisobingizni ulash uchun o‘z telefon kontaktingizni pastdagi tugma bilan yuboring.', { keyboard: [[{ text: 'Telefon raqamimni ulashish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true }); }
    } else if (start) {
      const s = (await tx`SELECT * FROM telegram_telefon_sorovlari WHERE id = ${botIz(start[1])} AND expires_at > NOW() AND used_at IS NULL FOR UPDATE`)[0] as TelefonSorov | undefined;
      const band = s ? (await tx`SELECT 1 FROM telegram_bot_ulanishlari WHERE telegram_id = ${String(kim)} AND hisob_id <> ${s.hisob_id}
        UNION ALL SELECT 1 FROM tashqi_akkauntlar WHERE provayder = 'telegram' AND telegram_id = ${String(kim)} AND hisob_id <> ${s.hisob_id} LIMIT 1`) : [];
      const ulanish = s ? (await tx`SELECT telegram_id FROM tashqi_akkauntlar WHERE hisob_id = ${s.hisob_id} AND provayder = 'telegram' AND telegram_id IS NOT NULL`)[0] : null;
      if (!s || band.length || ulanish && ulanish.telegram_id !== String(kim) || s.telegram_id && s.telegram_id !== String(kim)) r = ayt('Bu havola tugagan yoki hisobga mos emas. Platformadan yangi tasdiqlash havolasini oling.');
      else {
        await tx`UPDATE telegram_telefon_sorovlari SET telegram_id = ${String(kim)}, chat_id = ${String(chat)} WHERE id = ${s.id}`;
        const ob=await botObunaHolati(kim!,tx,String(s.hisob_id));
        r = ob?{chat_id:chat!,...ob}:ayt('Telefon raqamingizni tekshirish uchun pastdagi tugmani bosing. Faqat o‘zingizning Telegram raqamingiz qabul qilinadi.', { keyboard: [[{ text: 'Telefon raqamimni ulashish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true });
      }
    } else if (m.contact) {
      const telefon = typeof m.contact.phone_number === 'string' ? telefonniTozala(m.contact.phone_number) : null;
      const s = (await tx`SELECT * FROM telegram_telefon_sorovlari WHERE telegram_id = ${String(kim)} AND chat_id = ${String(chat)} AND expires_at > NOW() AND used_at IS NULL ORDER BY expires_at DESC LIMIT 1 FOR UPDATE`)[0] as TelefonSorov | undefined;
      const ulash = !s ? (await tx`SELECT * FROM telegram_ulash_sorovlari WHERE telegram_id=${String(kim)} AND expires_at>NOW() AND used_at IS NULL ORDER BY expires_at DESC LIMIT 1 FOR UPDATE`)[0] : null;
      if (m.contact.user_id !== kim || !telefon) r = ayt('Faqat «Telefon raqamimni ulashish» tugmasi orqali o‘z raqamingizni yuboring.');
      else if (ulash) {
        await tx`SELECT pg_advisory_xact_lock(hashtext(${`bot-user:${kim}`}))`;
        const band = await tx`SELECT 1 FROM telegram_bot_ulanishlari WHERE (telegram_id=${String(kim)} AND hisob_id<>${ulash.hisob_id}) OR (hisob_id=${ulash.hisob_id} AND telegram_id<>${String(kim)})
          UNION ALL SELECT 1 FROM tashqi_akkauntlar WHERE provayder='telegram' AND ((telegram_id=${String(kim)} AND hisob_id<>${ulash.hisob_id}) OR (hisob_id=${ulash.hisob_id} AND telegram_id IS NOT NULL AND telegram_id<>${String(kim)})) LIMIT 1`;
        if (band.length || !(await botProfillari(String(ulash.hisob_id), tx)).length) r=ayt('Hisobga ulab bo‘lmadi. Hisoblar birlashtirilmadi.');
        else { await tx`INSERT INTO telegram_bot_ulanishlari(hisob_id,telegram_id,chat_id,telefon) VALUES (${ulash.hisob_id},${String(kim)},${String(chat)},${telefon}) ON CONFLICT(hisob_id) DO UPDATE SET telefon=EXCLUDED.telefon,telefon_tasdiqlandi_at=NOW()`;
          await tx`UPDATE telegram_ulash_sorovlari SET used_at=NOW() WHERE id=${ulash.id}`;
          const ustoz=(await botProfillari(String(ulash.hisob_id),tx)).some(p=>p.rol!=='student');
          r=ayt(`✅ Hisobingiz bog‘landi, telefoningiz tasdiqlandi.\n\n🔔 Yangi xabarlarni olish uchun «${ustoz?'Bildirishnomalar haqida':'Xabarlar haqida'}» bo‘limida yoqing.`, botMenyu(ustoz)); }
      }
      else if (!s || s.telefon !== telefon) r = ayt('Bu raqam platformada kiritilgan raqamga mos emas yoki havola muddati tugagan. Platformaga qaytib ma’lumotni tekshiring.');
      else {
        await tx`SELECT pg_advisory_xact_lock(hashtext(${`bot-user:${kim}`}))`;
        const band = await tx`SELECT 1 FROM telegram_bot_ulanishlari WHERE (telegram_id = ${String(kim)} AND hisob_id <> ${s.hisob_id}) OR (hisob_id = ${s.hisob_id} AND telegram_id <> ${String(kim)})
          UNION ALL SELECT 1 FROM tashqi_akkauntlar WHERE provayder = 'telegram' AND ((telegram_id = ${String(kim)} AND hisob_id <> ${s.hisob_id}) OR (hisob_id = ${s.hisob_id} AND telegram_id IS NOT NULL AND telegram_id <> ${String(kim)})) LIMIT 1`;
        if (band.length) r = ayt('Bu Telegram boshqa hisobga ulangan. Hisoblar birlashtirilmadi.');
        else {
          await tx`INSERT INTO telegram_bot_ulanishlari(hisob_id, telegram_id, chat_id, telefon) VALUES (${s.hisob_id}, ${String(kim)}, ${String(chat)}, ${telefon}) ON CONFLICT(hisob_id) DO UPDATE SET telefon = EXCLUDED.telefon, telefon_tasdiqlandi_at = NOW()`;
          await tx`UPDATE telegram_telefon_sorovlari SET used_at = NOW() WHERE id = ${s.id}`;
          r = ayt('✅ Telefoningiz tasdiqlandi. Platformaga qaytib «Ro‘yxatdan o‘tishni yakunlash» tugmasini bosing.', botMenyu());
        }
      }
    } else if (m.text === '/stop' || m.text === '🔕 Xabarlarni o‘chirish') {
      await tx`UPDATE telegram_bot_ulanishlari SET bildirishnomalar = FALSE WHERE telegram_id = ${String(kim)}`;
      const boglangan=(await tx`SELECT hisob_id FROM telegram_bot_ulanishlari WHERE telegram_id=${String(kim)}`)[0];
      r = ayt('🔕 Bildirishnomalar o‘chirildi. Telefon tasdiqlangan holda qoladi.', botMenyu(boglangan ? (await botProfillari(String(boglangan.hisob_id),tx)).some(p=>p.rol!=='student') : false));
    } else {
      const hisob = (await tx`SELECT hisob_id FROM telegram_bot_ulanishlari WHERE telegram_id=${String(kim)} AND chat_id=${String(chat)}`)[0];
      if (m.text === '/telefon' || m.text === '📱 Telefonni tasdiqlash') r=ayt('📱 Yangi hisob uchun ro‘yxatdan o‘tish formasidagi «Telegramda tasdiqlash»ni bosing. Mavjud hisob uchun Profil → Telegram tugmasidan foydalaning. O‘z kontaktingizni maxsus tugma orqali ulashing; raqamni qo‘lda yozish egalikni tasdiqlamaydi.', saytTugmasi());
      else if (m.text === '🏠 Platforma') r=ayt('🎓 School XMath platformasi', saytTugmasi());
      else if (hisob) { const j=await botMenyuJavobi(m.text || '',String(hisob.hisob_id),tx); const staff=(await botProfillari(String(hisob.hisob_id),tx)).some(p=>p.rol!=='student'); r={ chat_id:chat!, ...j, reply_markup:j.reply_markup || botMenyu(staff) }; }
      else r=ayt('🎓 School XMath botiga xush kelibsiz!\n\nNatijalar va xabarlarni olish uchun platformaga kiring, Profil → Telegram tugmasi orqali hisobingizni bog‘lang. Yangi hisob ochayotgan bo‘lsangiz, ro‘yxatdan o‘tish formasidan telefonni tasdiqlang.', saytTugmasi());
    }
    await tx`INSERT INTO telegram_bot_yangilanishlari(id, javob) VALUES (${b.update_id}, ${r})`;
    return r;
  });
  if (javob) {
    await telegramApi('sendMessage', javob);
    await sql`UPDATE telegram_bot_yangilanishlari SET yuborildi = TRUE WHERE id = ${b.update_id}`;
  }
}

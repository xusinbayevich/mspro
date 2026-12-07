import {getSql} from './db.js';
import type {SqlClient} from './pgSql.js';
import {telegramApi} from './telegramBot.js';
import {botProfillari} from './telegramKontent.js';
import {kanalAzosimi,type BotKanal} from '../../shared/telegramObuna.js';

export async function botObunaHolati(kim:number,sql:SqlClient=getSql(),hisobId?:string) {
  const [bog]=hisobId?[]:await sql`SELECT hisob_id FROM telegram_bot_ulanishlari WHERE telegram_id=${String(kim)}`;
  const [pending]=!hisobId&&!bog?await sql`SELECT hisob_id FROM (SELECT hisob_id,expires_at FROM telegram_ulash_sorovlari WHERE telegram_id=${String(kim)} AND expires_at>NOW() AND used_at IS NULL UNION ALL SELECT hisob_id,expires_at FROM telegram_telefon_sorovlari WHERE telegram_id=${String(kim)} AND expires_at>NOW() AND used_at IS NULL) s ORDER BY expires_at DESC LIMIT 1`:[];
  const id=hisobId||String(bog?.hisob_id||pending?.hisob_id||'');
  // Administrator kanal sozlamasini tuzatish imkoniyatini yo'qotmaydi.
  if(id&&(await botProfillari(id,sql)).some(p=>p.rol==='teacher'))return null;
  const kanallar=await sql`SELECT id,nom,chat_id AS "chatId",url FROM telegram_majburiy_kanallar ORDER BY created_at,id` as BotKanal[];
  if(!kanallar.length)return null;
  const holatlar=await Promise.all(kanallar.map(async k=>{
    try{return {k,azo:kanalAzosimi(await telegramApi('getChatMember',{chat_id:k.chatId,user_id:kim})),xato:false};}
    catch{return {k,azo:false,xato:true};}
  }));
  const yetishmagan=holatlar.filter(h=>!h.azo);
  if(!yetishmagan.length)return null;
  return {text:yetishmagan.some(h=>h.xato)?'⚠️ Kanal obunasini hozir tekshirib bo‘lmadi. Birozdan keyin «Obunani tekshirish»ni bosing. Muammo davom etsa administratorga murojaat qiling.':'📢 Davom etish uchun quyidagi kanallarga obuna bo‘ling, so‘ng «Obunani tekshirish»ni bosing.',reply_markup:{inline_keyboard:[...yetishmagan.map(h=>[{text:'📢 '+h.k.nom,url:h.k.url}]),[{text:'✅ Obunani tekshirish',callback_data:'obuna:tekshir'}]]}};
}

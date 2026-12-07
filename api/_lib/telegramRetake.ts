import { createHash, randomBytes } from 'node:crypto';
import { html, saytTugmasi, botSana } from './telegramMatn.js';
import type { BotKontent, BotProfil } from './telegramKontent.js';
import type { SqlClient } from './pgSql.js';
import { retakeQarori, retakeRuxsati, type RetakeActor } from './retakeReview.js';
import { urinishSiyosati, type TestSiyosati } from './attempts.js';

const iz=(s:string)=>createHash('sha256').update(s).digest('hex');
const actor=(p:BotProfil):RetakeActor=>({role:p.rol as RetakeActor['role'],sid:p.profil_id,u:p.username});
export async function botRetakeKartasi(id: string, hisobId: string, profillar: BotProfil[], sql: SqlClient): Promise<BotKontent|null> {
  let ruxsat = false;
  // Bitta Telegram hisobida bir nechta platforma profili bo'lishi mumkin.
  // Birinchi ustozga tegishli bo'lmasa ham keyingi ustoz/admin tekshiriladi.
  for (const profil of profillar.filter(p => p.rol !== 'student')) {
    if (await retakeRuxsati(id, actor(profil), sql)) { ruxsat = true; break; }
  }
  if (!ruxsat) return null;
  const r=(await sql`SELECT r.*, COALESCE(r.requested_attempt,(SELECT GREATEST(COUNT(*),COALESCE(MAX(attempt_number),0))+1 FROM results WHERE quiz_id=r.quiz_id AND lower(student_username)=lower(r.student_username))) AS urinish
    FROM test_retake_requests r WHERE r.id=${id} AND r.status='pending'`)[0];
  if (!r) return null;
  const [q]=await sql`SELECT data FROM quizzes WHERE id=${r.quiz_id}`;
  if (!q || !urinishSiyosati(q.data as TestSiyosati).qaytaSorov) return null;
  const tugmalar=[];
  for (const amal of ['approved','rejected']) {
    const token=randomBytes(24).toString('base64url');
    await sql`INSERT INTO telegram_retake_tugmalari(id,hisob_id,request_id,amal) VALUES(${iz(token)},${hisobId},${id},${amal})`;
    tugmalar.push({text:amal==='approved'?'✅ Ruxsat berish':'❌ Rad etish',callback_data:`rt:${token}`});
  }
  return {text:`📨 <b>Qayta topshirish so‘rovi</b>\n\n👤 ${html(r.student_name,100)}${r.student_group?` · ${html(r.student_group,60)}`:''}\n📝 ${html(r.quiz_title,200)}\n🔄 <b>${Number(r.urinish)||3}-urinish uchun</b>${r.note?`\nIzoh: ${html(r.note,500)}`:''}`,parse_mode:'HTML',reply_markup:{inline_keyboard:[tugmalar]}};
}
export async function botRetakeQarori(token:string, hisobId:string, profillar:BotProfil[], sql:SqlClient):Promise<BotKontent> {
  const x=(await sql`SELECT request_id,amal FROM telegram_retake_tugmalari WHERE id=${iz(token)} AND hisob_id=${hisobId} AND expires_at>NOW()`)[0];
  const denied={text:'Bu tugma sizga tegishli emas, muddati tugagan yoki ustoz huquqi o‘zgargan.',reply_markup:saytTugmasi()};
  if (!x) return denied;
  for(const p of profillar.filter(p=>p.rol!=='student')) {
    const j=await retakeQarori(String(x.request_id),x.amal as 'approved'|'rejected',actor(p),sql,{pendingOnly:true});
    if(j.code===403) continue;
    return {text:j.code===200 ? (x.amal==='approved'?'✅ Qayta topshirishga ruxsat berildi.':'❌ Qayta topshirish so‘rovi rad etildi.') : j.error!,reply_markup:saytTugmasi('📨 So‘rovlarni platformada ko‘rish')};
  }
  return denied;
}
export async function botRetakeJavobi(id:string, holat:unknown, profillar:BotProfil[], sql:SqlClient):Promise<BotKontent|null> {
  const r=(await sql`SELECT * FROM test_retake_requests WHERE id=${id} AND status=${holat}`)[0];
  if(!r)return null;
  let staff=false;
  for(const p of profillar.filter(p=>p.rol!=='student'))if(await retakeRuxsati(id,actor(p),sql)){staff=true;break;}
  if(!staff&&!profillar.some(p=>p.rol==='student'&&p.username.toLowerCase()===String(r.student_username).toLowerCase()))return null;
  const [q]=await sql`SELECT data FROM quizzes WHERE id=${r.quiz_id}`;
  if(!q||!urinishSiyosati(q.data as TestSiyosati).qaytaSorov)return null;
  return {text:`${holat==='approved'?'✅ Qayta topshirishga ruxsat berildi':'❌ Qayta topshirish so‘rovi rad etildi'}\n\n📝 <b>${html(r.quiz_title,200)}</b>${staff?`\n👤 ${html(r.student_name,100)}\nQaror: ${html(r.reviewed_by || 'Administrator / ustoz',120)}\n📅 ${botSana(r.reviewed_at)}`:''}${r.requested_attempt?`\n🔄 ${Number(r.requested_attempt)}-urinish uchun`:''}\n\nBatafsil holatni platformada ko‘ring.`,parse_mode:'HTML',reply_markup:saytTugmasi('📨 Arizani platformada ko‘rish',{quizId:String(r.quiz_id),arizalar:true})};
}

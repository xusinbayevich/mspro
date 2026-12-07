import { getSql } from './db.js';
import { testgaKirishBormi } from './access.js';
import { resultForStudent } from './grade.js';
import {raschNatijalarniTekshir} from './raschNatijalar.js';
import {raschBallMatni, raschYakuniymi, type RaschShkala} from './rasch.ts';
import { natijaTartibiniOl } from './bepulTartib.js';
import { subscriptionFor } from './settings.js';
import { isAdminUsername } from './auth.js';
import { html, natijaMatni, saytTugmasi, botSana, botVaqt, botMenyu } from './telegramMatn.js';
import { urinishSiyosati } from './attempts.js';
import {sertifikatYakuniniOl} from './sertifikatYakun.ts';

import { botRetakeKartasi } from './telegramRetake.js';
import {botXabarRejimi} from './telegramTanlov.js';

export type BotProfil = { rol: 'student' | 'instructor' | 'teacher'; profil_id: string; username: string };
export type BotKontent = { text: string; parse_mode?: 'HTML'; reply_markup?: unknown };
/** Ochiq katalog ustozning boshqa test natijalarini ko'rish huquqini bermaydi. */
export async function botUstozTestRuxsati(id: string, profil: BotProfil, sql = getSql()): Promise<boolean> {
  if (profil.rol === 'teacher') return isAdminUsername(profil.username);
  if (profil.rol !== 'instructor') return false;
  const rows = await sql`SELECT 1 FROM quiz_instructors WHERE quiz_id=${id} AND instructor_id=${profil.profil_id} LIMIT 1`;
  return rows.length > 0 && await testgaKirishBormi(id, { role: profil.rol, sid: profil.profil_id }, sql);
}
export async function botProfillari(hisobId: string, sql = getSql()): Promise<BotProfil[]> {
  const rows = await sql`SELECT p.rol, p.profil_id, p.username FROM kirish_profillari p
    LEFT JOIN students s ON p.rol = 'student' AND s.id = p.profil_id
    LEFT JOIN instructors i ON p.rol = 'instructor' AND i.id = p.profil_id
    WHERE p.hisob_id = ${hisobId} AND (
      p.rol = 'teacher' OR p.rol = 'student' AND s.id IS NOT NULL AND COALESCE(s.data->>'status','') <> 'inactive'
        AND NOT EXISTS(SELECT 1 FROM royxat_profillari r WHERE r.student_id = s.id AND r.completed_at IS NULL)
      OR p.rol = 'instructor' AND i.id IS NOT NULL AND COALESCE(i.data->>'status','') <> 'inactive')`;
  const tartib = { teacher: 0, instructor: 1, student: 2 };
  return (rows as BotProfil[]).filter(p => p.rol !== 'teacher' || isAdminUsername(p.username))
    .sort((a,b) => tartib[a.rol]-tartib[b.rol] || a.profil_id.localeCompare(b.profil_id));
}
export async function botNatijasi(id: string, profil: BotProfil, sql = getSql()): Promise<BotKontent | null> {
  if (profil.rol !== 'student') return null;
  const r = (await sql`SELECT r.data, r.quiz_id, r.attempt_number, q.status, milliy_kutilmoqda(r.quiz_id) AS kut
    FROM results r JOIN quizzes q ON q.id = r.quiz_id
    WHERE r.id = ${id} AND lower(r.student_username) = lower(${profil.username})
      AND NOT EXISTS(SELECT 1 FROM results n WHERE n.quiz_id = r.quiz_id AND lower(n.student_username) = lower(r.student_username)
        AND (COALESCE(n.attempt_number,0), n.created_at, n.id) > (COALESCE(r.attempt_number,0), r.created_at, r.id))`)[0];
  if (!r) return null;
  const [tuzatilgan]=await raschNatijalarniTekshir(sql,[{ ...(r.data as Record<string,unknown>), quizId: r.quiz_id, attemptNumber: r.attempt_number }]);
  const safe = resultForStudent(tuzatilgan, String(r.status), r.kut === true,
    (await subscriptionFor(profil.username, 'student', sql)).active, await natijaTartibiniOl(String(r.quiz_id), profil.username, sql));
  return { text: natijaMatni(safe), parse_mode: 'HTML', reply_markup: saytTugmasi('📊 Natijani platformada ko‘rish', { quizId: String(r.quiz_id), resultId: id }) };
}
export async function botUstozNatijasi(id:string, profil:BotProfil, sql=getSql()):Promise<BotKontent|null> {
  if(profil.rol==='student')return null;
  const row=(await sql`SELECT r.student_username,r.quiz_id,r.data,r.created_at,s.id,s.data->>'fullName' AS ism,s.data->>'group' AS guruh,q.data AS quiz FROM results r
    JOIN students s ON lower(s.data->>'username')=lower(r.student_username)
    JOIN quizzes q ON q.id=r.quiz_id
    WHERE r.id=${id} AND COALESCE(s.data->>'status','')<>'inactive'
      AND (${profil.rol==='teacher'} OR EXISTS(SELECT 1 FROM quiz_instructors qi WHERE qi.quiz_id=r.quiz_id AND qi.instructor_id=${profil.profil_id})
        AND ustoz_oquvchisimi(${profil.profil_id},s.id))`)[0];
  if(!row)return null;
  // O'quvchiga e'lon qilinmagan milliy/yozma ball xabar orqali ham oshkor etilmaydi.
  const n=await botNatijasi(id,{rol:'student',profil_id:String(row.id),username:String(row.student_username)},sql);
  const d=row.data as Record<string,unknown>, q=row.quiz as Record<string,unknown>;
  const nom=q.quizType==='milliy_sertifikat'?'Milliy sertifikat':q.quizType==='block_test'?'Blok test':'Oddiy test';
  const rejim=urinishSiyosati(q).birMartalik?'Imtihon':'Mashq';
  const yozma=Number((d.yozma as {baholanmagan?:number}|undefined)?.baholanmagan)>0?'\n🕓 Yozma ish tekshirilmoqda':'';
  return n ? {...n,text:`👤 <b>${html(row.ism,100)}</b> test topshirdi.\n🏫 Sinf: ${html(row.guruh || 'Belgilanmagan',80)}\n📚 ${html(q.subject,100)} · ${nom} · ${rejim}\n\n${n.text}${yozma}\n\n⏱ Vaqt: ${botVaqt(d.timeSpentSeconds)}\n📅 Topshirildi: ${botSana(d.completedAt || row.created_at)}`,reply_markup:saytTugmasi('📋 Natijani platformada ko‘rish',{quizId:String(row.quiz_id),resultId:id})} : null;
}
export async function botTestHisoboti(id: string, profil: BotProfil, sql = getSql()): Promise<string | null> {
  if (!await botUstozTestRuxsati(id, profil, sql)) return null;
  const q = (await sql`SELECT data,status,milliy_kutilmoqda(id) AS kut FROM quizzes WHERE id = ${id}`)[0];
  if (!q) return null;
  const rows = await sql`SELECT s.data->>'fullName' AS ism, r.id IS NOT NULL AS yechgan, r.data, r.attempt_number, milliy_kutilmoqda(${id}) AS kut
    FROM students s LEFT JOIN LATERAL (SELECT id, data, attempt_number FROM results WHERE quiz_id=${id} AND lower(student_username)=lower(s.data->>'username') ORDER BY attempt_number DESC, created_at DESC, id DESC LIMIT 1) r ON TRUE
    WHERE COALESCE(s.data->>'status','') <> 'inactive'
      AND oquvchi_testni_koradimi(${id}, s.id)
      AND (${profil.rol === 'teacher'} OR ustoz_oquvchisimi(${profil.profil_id}, s.id)) ORDER BY s.data->>'fullName'`;
  const bor = rows.filter(r => r.yechgan), yoq = rows.filter(r => !r.yechgan);
  const quiz=q.data as Record<string,unknown>, siyosat=urinishSiyosati(quiz);
  const tuzatilgan=await raschNatijalarniTekshir(sql,bor.map(r=>({...r.data as Record<string,unknown>,quizId:id})));
  const xavfsiz = new Map(bor.map((r,i)=>[r,resultForStudent(tuzatilgan[i],String(q.status),q.kut===true,true,
    {bepul:quiz.isFree===true,urinishlar:0,imtihon:siyosat.birMartalik,milliy:siyosat.milliy,quizType:String(quiz.quizType||'standard'),oddiyRejim:String(quiz.oddiyRejim||'mashq'),milliyRejim:String(quiz.milliyRejim||'mashq')})]));
  const milliyBall=(d:Record<string,unknown>)=>{
    const r=d.rasch as {ball?:number;taxminiy?:boolean;sabab?:string;shkala?:string}|undefined;
    const y=d.yozma as import('./sertifikatYakun').YozmaYakunAsos|undefined;
    if(y?.yakuniyUsul){const yakun=sertifikatYakuniniOl({rasch:r,yozma:y});return yakun&&!yakun.taxminiy?yakun.ball:null;}
    return raschYakuniymi(r)?r!.ball!:null;
  };
  const tayyor=bor.filter(r=>{const d=xavfsiz.get(r)!;return !d.natijaKutilmoqda&&(!siyosat.milliy||milliyBall(d)!==null);});
  const nomlar = (r: typeof rows) => r.slice(0, 15).map(x => {
    const data=xavfsiz.get(x), rasch=data?.rasch as {ball?:number;daraja?:string;taxminiy?:boolean;shkala?:RaschShkala}|undefined;
    const yakun=sertifikatYakuniniOl({rasch,yozma:data?.yozma as import('./sertifikatYakun').YozmaYakunAsos|undefined});
    const baho=!tayyor.includes(x)?'natija kutilmoqda':siyosat.milliy?yakun?`${yakun.ball} · ${html(yakun.daraja||'Darajasiz',12)} (umumiy)`:`${raschBallMatni(rasch)}${rasch?.daraja?' · '+html(rasch.daraja,12):''} (Rasch)`:`${Number(data?.percentage)||0}%`;
    const ball=x.yechgan ? ` — ${Number(x.attempt_number)||1}-urinish · ${baho}`:'';
    return `• ${html(x.ism || 'O‘quvchi', 50)}${ball}`;
  }).join('\n') + (r.length > 15 ? '\n… To‘liq ro‘yxat platformada.' : '');
  const avg=tayyor.length ? tayyor.reduce((sum,r)=>{const d=xavfsiz.get(r)!;return sum+Number(siyosat.milliy?milliyBall(d):d.percentage);},0)/tayyor.length : null;
  const umumiy=siyosat.milliy&&tayyor.some(r=>(xavfsiz.get(r)!.yozma as {yakuniyUsul?:string}|undefined)?.yakuniyUsul);
  const holat=bor.length===0?'Hali topshiruvchilar yo‘q':bor.length===tayyor.length?'Natijalar tayyor':'Baholash davom etmoqda';
  return `📋 <b>${html(quiz.title,200)}</b>\n📌 ${holat}\n✅ Topshirgan: <b>${bor.length}</b>\n${nomlar(bor)}\n\n⏳ Topshirmagan: <b>${yoq.length}</b>\n${nomlar(yoq)}\n\n🕓 Bahosi kutilmoqda: <b>${bor.length-tayyor.length}</b>${avg===null?'':`\n📊 O‘rtacha: <b>${Math.round(avg*100)/100}${siyosat.milliy?umumiy?' (umumiy ball)':' (Rasch)':'%'}</b> · ${tayyor.length} tayyor natija`}`;
}
export async function botMenyuJavobi(matn: string, hisobId: string, sql = getSql()): Promise<BotKontent> {
  const profillar = await botProfillari(hisobId, sql);
  if (!profillar.length) return { text: 'Avval platformada hisobingizni va ro‘yxatdan o‘tishni yakunlang.', reply_markup: saytTugmasi() };
  const student = profillar.find(p => p.rol === 'student'), staff = profillar.find(p => p.rol !== 'student'), admin=profillar.some(p=>p.rol==='teacher');
  if(matn==='/broadcast'||matn==='📣 Xabar va kanallar')return admin?{text:'📣 Ommaviy xabar va majburiy obuna kanallari\n\nPlatformada matn, auditoriya va oluvchilar sonini ko‘rib, yuborishni tasdiqlang.',reply_markup:saytTugmasi('📣 Boshqaruvni ochish',{telegram:true})}:{text:'Bu bo‘lim faqat platforma administratori uchun.',reply_markup:saytTugmasi()};
  if (matn === '/natija' || matn === '📊 So‘nggi natijam') {
    const r = student ? (await sql`SELECT id FROM results WHERE lower(student_username) = lower(${student.username}) ORDER BY created_at DESC, id DESC LIMIT 1`)[0] : null;
    return r && student ? (await botNatijasi(String(r.id), student, sql)) || { text: 'Natija yangilanmoqda. Birozdan keyin tekshiring.' } : { text: 'Hozircha topshirilgan test natijasi yo‘q.', reply_markup: saytTugmasi() };
  }
  if (matn === '/hisobot' || matn === '📋 Ustoz hisoboti') {
    if (!staff) return { text: 'Bu bo‘lim ustoz va administrator uchun. Shaxsiy natijangizni «So‘nggi natijam»dan ko‘ring.' };
    return { text: 'O‘quvchilar hisoboti va batafsil natijalarni platformada ko‘ring.', reply_markup: saytTugmasi() };
  }
  if (matn === '/testlar' || matn === '📝 Testlar') return {text:'Testlarni platformada tanlab, o‘sha yerda yeching.',reply_markup:saytTugmasi()};
  if (['/sorovlar','📨 Qayta topshirish so‘rovlari','📨 Qayta topshirish arizalari'].includes(matn)) {
    if (!staff) return {text:'Bu bo‘lim faqat platformadagi ustoz hisobi uchun.',reply_markup:saytTugmasi()};
    const adminProfil = profillar.some(p => p.rol === 'teacher');
    const ustozIdlar = profillar.filter(p => p.rol === 'instructor').map(p => p.profil_id);
    const rows=await sql`SELECT r.id FROM test_retake_requests r WHERE r.status='pending'
      AND (${adminProfil} OR EXISTS(SELECT 1 FROM quiz_instructors qi
        JOIN students s ON lower(s.data->>'username')=lower(r.student_username)
        WHERE qi.quiz_id=r.quiz_id AND qi.instructor_id=ANY(${ustozIdlar}::text[])
          AND ustoz_oquvchisimi(qi.instructor_id,s.id)))
      ORDER BY r.requested_at,r.id LIMIT 1`;
    return rows[0] ? await botRetakeKartasi(String(rows[0].id),hisobId,profillar,sql) || {text:'So‘rovga ruxsat o‘zgargan.'} : {text:'Sizga tegishli kutilayotgan so‘rov yo‘q.',reply_markup:saytTugmasi()};
  }
  if(['📊 Natijalar: darhol','📋 Natijalar: jamlama'].includes(matn)) {
    if(!staff)return {text:'Jamlama sozlamasi ustoz va administrator uchun.',reply_markup:saytTugmasi()};
    const rejim=matn==='📊 Natijalar: darhol'?'darhol':'jamlama';
    await sql`INSERT INTO telegram_xabar_tanlovlari(hisob_id,quiz_id,turi,rejim) VALUES(${hisobId},'','natija',${rejim}) ON CONFLICT(hisob_id,quiz_id,turi) DO UPDATE SET rejim=EXCLUDED.rejim,updated_at=NOW()`;
    matn='/help';
  }
  if (matn === '/on' || matn === '🔔 Xabarlarni yoqish') {
    await sql`UPDATE telegram_bot_ulanishlari SET bildirishnomalar = TRUE, yoqildi_at = CASE WHEN bildirishnomalar THEN yoqildi_at ELSE NOW() END WHERE hisob_id = ${hisobId}`;
    return { text: '🔔 Bildirishnomalar yoqildi. Sizning platformadagi rolingizga tegishli xabarlar keladi. Istalgan payt /stop bilan o‘chirishingiz mumkin.' };
  }
  if (['/bildirishnomalar','🔔 Bildirishnomalar','🔔 Bildirishnomalar haqida','/help','ℹ️ Xabarlar haqida','❓ Yordam'].includes(matn)) {
    const r = (await sql`SELECT bildirishnomalar FROM telegram_bot_ulanishlari WHERE hisob_id=${hisobId}`)[0];
    const natijaRejimi=staff?await botXabarRejimi(hisobId,'natija','',sql):null;
    const izoh=admin ? 'Administrator hisobi: bildirishnomalar haqida\n\n• Barcha testlar bo‘yicha o‘quvchi, sinf, urinish va natija holati.\n• Ustozga test biriktirilishi yoki bekor qilinishi.\n• Qayta topshirish arizalari va qarorlari.\n• Test yakuni va tayyor natijalar jamlamasi.\n• MS hisoblash holati va yetkazish xatolari.\n\nYetkazish holati va xabar tanlovlari platformaning «Telegram xabarlari» bo‘limida.' : staff ? 'Ustoz hisobi: bildirishnomalar haqida\n\n• O‘z o‘quvchingiz test topshirgani va uning natijasi.\n• Qayta topshirish arizasi — ruxsat berish yoki rad etish tugmalari bilan. Qaror o‘quvchiga ham yetkaziladi.\n• Sizga tegishli e’lonlar, yangi chop etilgan va yakunlangan testlar.\n\nBatafsil hisobot platformada.' : 'O‘quvchi hisobi: so‘nggi natijangiz, yangi e’lonlar, sizga ochiq test chop etilishi, qatnashgan testingiz yakunlanishi va qayta topshirish so‘rovingizga javob. Test yechish va batafsil tahlil platformada. Obuna holati va 3/1 kunlik eslatmalarni ham boshqarishingiz mumkin.';
    return { text: `${izoh}\n\n🔔 Bildirishnomalar: ${r?.bildirishnomalar ? 'yoqilgan ✅' : 'o‘chirilgan 🔕'}${staff?'\n📊 O‘quvchi natijalari: '+(natijaRejimi==='jamlama'?'faqat yakuniy jamlama':natijaRejimi==='ochirilgan'?'o‘chirilgan':'darhol'):''}\nPastdagi tugma bilan o‘zgartiring.`, reply_markup: { keyboard: [[{ text: '🔔 Xabarlarni yoqish' }, { text: '🔕 Xabarlarni o‘chirish' }], ...(staff?[[{text:natijaRejimi==='jamlama'?'📊 Natijalar: darhol':'📋 Natijalar: jamlama'}]]:[]), [{ text: '🏠 Bosh menyu' }]], resize_keyboard: true } };
  }
  return {text: admin ? '🎓 School XMath · Administrator menyusi\n\nBarcha testlarning natijalari va yetkazish nazorati platformada. Qayta topshirish arizalarini shu botda ko‘rib chiqishingiz mumkin.' : staff ? '🎓 School XMath · Ustoz menyusi\n\nPlatformani oching yoki qayta topshirish arizalarini ko‘ring. Bot yuboradigan xabarlar va ularni yoqish/o‘chirish «Bildirishnomalar haqida» bo‘limida.' : '🎓 School XMath · O‘quvchi menyusi\n\nTestlarni platformada yeching. So‘nggi natijangiz va bot xabarlari haqidagi ma’lumot pastdagi tugmalarda.',...(admin?{reply_markup:{...botMenyu(true),keyboard:[...botMenyu(true).keyboard,[{text:'📣 Xabar va kanallar'}]]}}:{})};
}

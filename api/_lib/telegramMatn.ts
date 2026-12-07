import {urinishSiyosati,type TestSiyosati} from './attempts.ts';
import { raschBallMatni, raschYakuniymi, type RaschShkala } from './rasch.ts';
import {sertifikatYakuniniOl,type YozmaYakunAsos} from './sertifikatYakun.ts';
/** Telegram chegarasiga sig'dirishda HTML entity yoki emoji o'rtasidan kesilmaydi. */
export function html(v: unknown, max = 3000) {
  let s='';
  for (const c of String(v ?? '')) {
    const b=c==='&'?'&amp;':c==='<'?'&lt;':c==='>'?'&gt;':c;
    if (s.length+b.length>max-1) return s+'…';
    s+=b;
  }
  return s;
}
export function saytManzili() {
  const u = new URL(process.env.TELEGRAM_SITE_URL || 'https://school.ziyoline.uz');
  if (u.protocol !== 'https:' || u.username || u.password) throw Error('Bot sayt manzili HTTPS bo‘lishi kerak.');
  return u.origin;
}
export const botMenyu = (ustoz = false) => ({ keyboard: ustoz ? [
  [{ text: '🏠 Platforma' }],
  [{ text: '📨 Qayta topshirish arizalari' }],
  [{ text: '🔔 Bildirishnomalar haqida' }],
] : [
  [{ text: '🔄 Start' }, { text: '🏠 Platforma' }],
  [{ text: '📊 So‘nggi natijam' }],
  [{ text: 'ℹ️ Xabarlar haqida' }],
], resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Kerakli bo‘limni tanlang' });
export const saytTugmasi = (text = '🏠 Platformani ochish', nishon?: { quizId?: string; resultId?: string; arizalar?: boolean; telegram?:boolean }) => {
  const u = new URL(saytManzili());
  if (nishon?.quizId) u.searchParams.set('botQuiz', nishon.quizId);
  if (nishon?.resultId) u.searchParams.set('botResult', nishon.resultId);
  if (nishon?.arizalar) u.searchParams.set('botSection', 'retake');
  if (nishon?.telegram) u.searchParams.set('botSection', 'telegram');
  return { inline_keyboard: [[{ text, url: nishon ? u.href : saytManzili() }]] };
};

export function botSana(v: unknown): string {
  const d = new Date(String(v ?? ''));
  return Number.isFinite(d.getTime()) ? new Intl.DateTimeFormat('uz-UZ', {
    timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(d) : '—';
}

export function botVaqt(v: unknown): string {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return '—';
  return `${Math.floor(n / 60)} daqiqa ${Math.floor(n % 60)} soniya`;
}
export function natijaMatni(r: Record<string, unknown>) {
  const bosh = `📊 <b>${html(r.quizTitle || 'Test natijasi')}</b>\n🔄 ${Number(r.attemptNumber) || 1}-urinish`;
  if (r.natijaKutilmoqda) return `${bosh}\n⏳ Ishingiz qabul qilindi. Natija tekshirilib, e’lon qilingach xabar beramiz.`;
  const son = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? String(Math.round(v * 100) / 100) : '—';
  const raw = r.rasch as { ball?: number|null; daraja?: string | null; taxminiy?: boolean; shkala?:RaschShkala } | undefined;
  const rasch=raw?{...raw,daraja:raschYakuniymi(raw)?raw.daraja:null}:undefined;
  const yozma=r.yozma as YozmaYakunAsos|undefined;
  const yakun=sertifikatYakuniniOl({rasch,yozma});
  if(yakun)return `${bosh}\n🎓 Umumiy natija: <b>${yakun.ball} ball${yakun.daraja?` · ${html(yakun.daraja)} daraja`:yakun.taxminiy?' · taxminiy':''}</b>\n📘 Test qismi (1–40), Rasch: <b>${yakun.testBall}</b>\n✍️ Yozma ish (41–43): <b>${yakun.yozmaBall} / 75</b>\n(${yakun.testBall} + ${yakun.yozmaBall}) ÷ 2 = ${yakun.ball}\n\nBatafsil natija platformada.`;
  if(r.natijaFaqatRasch&&yozma)return `${bosh}\n🎓 Test qismi (1–40), Rasch: <b>${raschBallMatni(rasch)}</b>\nTest qismi darajasi: <b>${html(rasch?.daraja||'Aniqlanmagan')}</b>\n✍️ Yozma ish (41–43): <b>${yozma.baholanmagan?'Baholash kutilmoqda':`${son(yozma.ball)} / ${son(yozma.maksimal)}`}</b>\n\nTest va yozma ish alohida baholanadi. Batafsil natija platformada.`;
  if (r.natijaFaqatRasch) return `${bosh}\n🎓 Rasch balli: <b>${raschBallMatni(rasch)}</b>${rasch?.taxminiy ? ' (taxminiy)' : ''}\nDaraja: <b>${html(rasch?.daraja || 'Aniqlanmagan')}</b>${botOtmMatni(r)}${r.mashqTahliliYopiq ? '\n\nMashq testida yechim va to‘liq tahlil ochilmaydi.' : '\n\nYakuniy natijani platformada ko‘ring.'}`;
  return `${bosh}\n🎯 Ball: <b>${son(r.totalEarnedPoints)} / ${son(r.maxPoints)}</b>\n📈 Natija: <b>${son(r.percentage)}%</b>${rasch ? `\n🎓 Milliy sertifikat: <b>${son(rasch.ball)} · ${html(rasch.daraja || 'Darajasiz')}</b>${rasch.taxminiy ? ' (taxminiy)' : ''}` : ''}\n\n${r.mashqTahliliYopiq ? 'Mashq testida yechim va to‘liq tahlil ochilmaydi.' : 'Batafsil tahlil platformada.'}`;
}


/** Faqat e’lon qilingan t-fan-v3 natijasining sayt bilan bir xil OTM ekvivalenti. */
export function botOtmMatni(r:Record<string,unknown>):string {
  const a=r.rasch as {shkala?:string;ball?:number;taxminiy?:boolean;otm1?:number|null;otm2?:number|null}|undefined;
  if(!a||a.shkala!=='t-fan-v3'||r.natijaKutilmoqda||!Number.isFinite(a.ball))return '';
  if(a.otm1==null||a.otm2==null)return '\n📚 OTM: sertifikat bali qo‘shilmaydi.';
  if(!Number.isFinite(a.otm1)||!Number.isFinite(a.otm2))return '';
  const majburiy=/matematik/i.test(String(r.subject||''))?11:0;
  const n=(v:number)=>Math.round(v*100)/100;
  return '\n📚 OTM ekvivalenti:\n1-fan: <b>'+n(a.otm1+majburiy)+' / '+(93+majburiy)+'</b>\n2-fan: <b>'+n(a.otm2+majburiy)+' / '+(63+majburiy)+'</b>'+(majburiy?'\nMajburiy matematika 11 ball qo‘shilgan.':'')+(a.taxminiy?'\nKalibrlash bo‘yicha taxminiy; tafsilot platformada.':'');
}

export function botYangiTestMatni(q:Record<string,unknown>):string {
  const siyosat=urinishSiyosati(q as TestSiyosati);
  const tur=q.quizType==='milliy_sertifikat'?'Milliy sertifikat':q.quizType==='block_test'?'Blok test':'Oddiy test';
  const daqiqa=Number(q.durationMinutes),davom=Number.isFinite(daqiqa)&&daqiqa>=0?(daqiqa===0?'Cheklanmagan':daqiqa+' daqiqa'):'Platformada ko‘ring';
  const satrlar=['📝 <b>Yangi test chop etildi</b>','', '<b>'+html(q.title||'Test',200)+'</b>',
    '📚 '+html(q.subject||'Fan',100)+' · '+tur,
    '🧭 '+(siyosat.birMartalik?'Imtihon':'Mashq')+' · '+(q.isFree===true?'Bepul':'Obuna talab qilinadi'),
    '⏱ '+davom];
  if(q.startsAt)satrlar.push('▶️ Boshlanish: '+botSana(q.startsAt));
  if(q.endsAt)satrlar.push('🏁 Tugash: '+botSana(q.endsAt));
  satrlar.push('','Vaqtlar Toshkent vaqti bilan. Testni platformada oching.');
  return satrlar.join('\n');
}

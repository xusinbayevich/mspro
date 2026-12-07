export const BOT_TURLAR = ['barchasi','natija','test','elon','retake','biriktirish','ommaviy','obuna','hisob','yetkazish'] as const;
export const BOT_REJIMLAR = ['darhol','jamlama','ochirilgan'] as const;
export type BotXabarTuri = typeof BOT_TURLAR[number];
export type BotXabarRejimi = typeof BOT_REJIMLAR[number];
export type BotRol = 'teacher' | 'instructor' | 'student';
export const BOT_TUR_NOMLARI: Record<BotXabarTuri,string> = {
  barchasi:'Barcha xabarlar', natija:'O‘quvchi natijalari', test:'Testlar va jamlamalar', elon:'E’lonlar',
  retake:'Qayta topshirish', biriktirish:'Ustozga biriktirish', ommaviy:'Muhim umumiy xabarlar',
  obuna:'Obuna holati va eslatmalari', hisob:'Natijalarni hisoblash', yetkazish:'Yetkazishdagi xatolar',
};
export const BOT_TUR_IZOHLARI: Record<Exclude<BotXabarTuri,'barchasi'>,string> = {
  natija:'Topshirilgan ish va e’lon qilingan natija. Yopiq ball yuborilmaydi.',
  test:'Yangi test, uning vaqtlari va yakuniy jamlama.',
  elon:'Sizga tegishli administrator e’lonlari.',
  retake:'Arizalar va aniq urinish uchun berilgan qaror.',
  biriktirish:'Test ustozga berilgani yoki biriktirish bekor qilingani.',
  ommaviy:'Administrator tasdiqlagan, auditoriyangizga mos xabarlar.',
  obuna:'Faollashish, uzaytirish va tugashiga 3/1 kun qolgan eslatma.',
  hisob:'MS hisobi tayyorligi yoki hisoblashdagi xato. O‘quvchiga yuborilmaydi.',
  yetkazish:'Xato bilan tugagan xabarlar jamlamasi; batafsil sabab nazorat oynasida.',
};
export function botShaxsiyTurlar(rol:BotRol): Exclude<BotXabarTuri,'barchasi'>[] {
  return rol==='teacher' ? ['natija','test','elon','retake','biriktirish','hisob','yetkazish','ommaviy']
    : rol==='instructor' ? ['natija','test','elon','retake','biriktirish','obuna','ommaviy']
    : ['natija','test','elon','retake','obuna','ommaviy'];
}
export function botXabarGuruhi(turi:string):BotXabarTuri {
  return turi==='ommaviy'?'ommaviy':turi==='natija'?'natija':turi.startsWith('retake_')?'retake'
    :turi==='test_biriktirish'?'biriktirish':turi==='elon'?'elon'
    :turi.startsWith('obuna_')?'obuna':turi.startsWith('hisob_')?'hisob':turi==='yetkazish_xato'?'yetkazish':'test';
}
export const BOT_HOLATLAR = ['kutmoqda','yuborildi','otkazildi','xato'] as const;
export type BotXabarTanlovi = {quizId:string;turi:BotXabarTuri;rejim:BotXabarRejimi};
export type BotShaxsiySozlama = {boglangan:boolean;yoqilgan:boolean;workerYoqilgan:boolean;rol:BotRol;turlar:Exclude<BotXabarTuri,'barchasi'>[];tanlovlar:BotXabarTanlovi[];standart:Partial<Record<BotXabarTuri,BotXabarRejimi>>};
export type BotNazoratQatori = {id:string;turi:string;holat:typeof BOT_HOLATLAR[number];test:string;quizId:string|null;oluvchi:string;rollar:string[];sana:string;yangilandi:string;sabab:string|null;urinish:number};

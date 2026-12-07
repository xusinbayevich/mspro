/** Ustoz tanlagan M/A maksimumlari va qo‘ygan bahosining o‘zgarmas nusxasi. */
export type YozmaBandKiritish = { bandId: string; mMaks: number; aMaks: number; m: number; a: number; izoh?:string; dalil?:'yechim'|'faqat_javob'|'bosh' };
export type YozmaBandBalli = YozmaBandKiritish & { label: string; title: string; ball: number; maksimal: number };
export type YozmaBandBahosi = { version: 1; maksimal: number; ball: number; m: number; a: number; bandlar: YozmaBandBalli[]; mezon?:import('./yozmaRubrika').YozmaRubrika };
export type YozmaBaholashAsosi = {
  maksimal: number; arifmetika: boolean; namuna: boolean;
  bandlar: { id: string; label: string; title: string; mMaks: number | null; aMaks: number | null; mIzoh?:string; aIzoh?:string }[];
};
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const round = (v: number) => Math.round(v * 1e6) / 1e6;
const son = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max && round(v) === v;

export function yozmaBaholashAsosi(q: unknown, maksimal: number, arifmetika: boolean): YozmaBaholashAsosi {
  const savol = object(q) ? q : {};
  const conditions = Array.isArray(savol.conditions) && savol.conditions.length ? savol.conditions.filter(object) :
    [{ id: savol.id, label: '1', title: 'Yechimni to‘liq baholash' }];
  const namuna = Array.isArray(savol.yozmaMashqMezoni) ? savol.yozmaMashqMezoni.filter(object) : [];
  const bandlar = conditions.map(c => {
    const sample = namuna.find(b => b.bandId === c.id);
    const qismlar = Array.isArray(sample?.qismlar) ? sample.qismlar.filter(object) : [];
    const mQism=qismlar.find(c=>c.turi==='M'),aQism=qismlar.find(c=>c.turi==='A');
    const m = mQism?.maksimal, a = aQism?.maksimal ?? 0;
    return { id: String(c.id ?? ''), label: String(c.label ?? ''), title: String(c.title ?? ''),
      mMaks: son(m, maksimal) ? m : null, aMaks: arifmetika && son(a, maksimal) ? a : 0,
      ...(typeof mQism?.izoh==='string'?{mIzoh:mQism.izoh.slice(0,1500)}:{}),...(typeof aQism?.izoh==='string'?{aIzoh:aQism.izoh.slice(0,1500)}:{}) };
  });
  // Namuna rasmiy kalit emas. Noto‘liq taqsimotdan baho yoki maksimum o‘ylab topilmaydi.
  const namunaBor = bandlar.length > 0 && bandlar.every(b => b.mMaks !== null && b.aMaks !== null && b.mMaks + b.aMaks > 0) &&
    round(bandlar.reduce((s, b) => s + (b.mMaks ?? 0) + (b.aMaks ?? 0), 0)) === maksimal;
  return { maksimal, arifmetika, namuna: namunaBor,
    bandlar: namunaBor ? bandlar : bandlar.map(b => ({ ...b, mMaks: null, aMaks: arifmetika ? null : 0 })) };
}

/** Jami mijozdan olinmaydi. Har bir band va barcha limitlar serverda qayta hisoblanadi. */
export function yozmaBandBahola(raw: unknown, asos: YozmaBaholashAsosi): { xato: string; baho?: never } | { xato: null; baho: YozmaBandBahosi } {
  if (!Array.isArray(raw) || !asos.bandlar.length || asos.bandlar.length > 50 || raw.length !== asos.bandlar.length) {
    return { xato: 'Har bir yozma bandning M/A bahosini kiriting.' };
  }
  const ids = new Set<string>();
  const bandlar: YozmaBandBalli[] = [];
  for (const b of raw) {
    if (!object(b) || typeof b.bandId !== 'string' || ids.has(b.bandId)) return { xato: 'Bandlar takrorlangan yoki noto‘g‘ri.' };
    ids.add(b.bandId);
    const c = asos.bandlar.find(c => c.id === b.bandId);
    if (!c) return { xato: 'Baholanayotgan band bu topshiriqqa tegishli emas.' };
    if (![b.mMaks, b.aMaks, b.m, b.a].every(v => son(v, asos.maksimal))) return { xato: `${c.label}) M/A uchun 0 dan boshlanuvchi, ko‘pi bilan 6 kasr xonali son kiriting.` };
    const { mMaks, aMaks, m, a } = b as YozmaBandKiritish;
    if(b.izoh!==undefined&&(typeof b.izoh!=='string'||b.izoh.length>2000))return {xato:'Baholash izohi 2000 belgigacha bo‘lsin.'};
    if(b.dalil!==undefined&&!['yechim','faqat_javob','bosh'].includes(String(b.dalil)))return {xato:'Yechim holati noto‘g‘ri.'};
    if((b.dalil==='faqat_javob'||b.dalil==='bosh')&&(m!==0||a!==0))return {xato:'Yechimsiz faqat javob yoki bo‘sh band uchun 0 ball qo‘yiladi.'};
    if (!asos.arifmetika && (aMaks !== 0 || a !== 0)) return { xato: 'Bu topshiriq faqat M bo‘yicha baholanadi; A bali 0 bo‘lishi kerak.' };
    const maksimal = round(mMaks + aMaks);
    if (maksimal <= 0 || m > mMaks || a > aMaks) return { xato: `${c.label}) Band maksimumi musbat bo‘lsin; M va A o‘z maksimumidan oshmasin.` };
    bandlar.push({ bandId: c.id, label: c.label, title: c.title, mMaks, aMaks, m, a, maksimal, ball: round(m + a),
      ...(typeof b.izoh==='string'?{izoh:b.izoh.trim()}:{}),...(b.dalil?{dalil:b.dalil as YozmaBandKiritish['dalil']}:{}) });
  }
  if (round(bandlar.reduce((s, b) => s + b.maksimal, 0)) !== asos.maksimal) return { xato: `Bandlar maksimumlari yig‘indisi ${asos.maksimal} ball bo‘lishi kerak.` };
  bandlar.sort((a, b) => asos.bandlar.findIndex(c => c.id === a.bandId) - asos.bandlar.findIndex(c => c.id === b.bandId));
  const m = round(bandlar.reduce((s, b) => s + b.m, 0)), a = round(bandlar.reduce((s, b) => s + b.a, 0));
  return { xato: null, baho: { version: 1, maksimal: asos.maksimal, ball: round(m + a), m, a, bandlar } };
}

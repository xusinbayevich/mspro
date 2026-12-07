import type { DocxInput, ParsedQuestion, ParsedTest, ParseIssue } from '../docxAsos.ts';

export type MilliyParserOpts = { toliqVariant?: boolean };
export type MilliyDocxParser = (input: DocxInput, opts?: MilliyParserOpts) => Promise<ParsedTest>;
export const oraliq = (boshi: number, oxiri: number) => Array.from({length: oxiri - boshi + 1}, (_, i) => boshi + i);
export const xato = (issues: ParseIssue[], where: string, message: string) => issues.push({level: 'error', where, message});

export function fanNatijasi(raw: ParsedTest, fan: string, jami: number | null, opts: MilliyParserOpts,
  tekshir: (savollar: ParsedQuestion[], issues: ParseIssue[]) => void): ParsedTest {
  if (raw.legacyDoc || !raw.questions.length) return {...raw, milliyParser: fan.toLocaleLowerCase('uz')};
  // Imtihon Word fayli sarlavhasiz ham keladi; import oynasi fayl nomini oladi.
  const issues: ParseIssue[] = raw.issues.map(i => i.where === 'Sarlavha' && i.message.startsWith('Test nomi topilmadi')
    ? {...i, level:'warning', message:'Test nomi yozilmagan. Importda fayl nomi olinadi yoki nomni qo‘lda kiriting.'} : i);
  const sarlavhaFani = Object.entries(raw.meta).find(([key]) => /^(fan|subject)$/i.test(key))?.[1];
  if (sarlavhaFani && sarlavhaFani.trim().toLocaleLowerCase('uz') !== fan.toLocaleLowerCase('uz')) {
    xato(issues, 'Fan', `Faylda «${sarlavhaFani}» yozilgan, tanlangan fan esa ${fan}. Mos fan bilan qayta tahlil qiling.`);
  }
  // Moslashtirish umumiy sharti alohida savol emas; a/b bandlar ham qayta sanalmaydi.
  const raqamli = raw.questions.filter(q => q.kind === 'guruh'
    ? !raw.questions.some(c => c.parentNumber === q.number && c.kind === 'variant')
    : !(q.kind === 'yozma' && q.parentNumber !== undefined));
  const seen = new Set<number>();
  let oldingi = 0;
  for (const q of raqamli) {
    if (seen.has(q.number)) xato(issues, `${q.number}-savol`, `${fan}: savol raqami takrorlangan.`);
    seen.add(q.number);
    if (q.number < oldingi) xato(issues, `${q.number}-savol`, `${fan}: savollar raqam bo‘yicha ketma-ket joylashishi kerak.`);
    oldingi = q.number;
    if (q.number < 1 || (jami !== null && q.number > jami)) xato(issues, `${q.number}-savol`, `${fan}: ruxsat etilmagan savol raqami${jami ? ` (1–${jami})` : ''}.`);
  }
  for(const ota of raw.questions.filter(q=>q.kind==='guruh')){
    const labels=new Set<string>();
    for(const part of raw.questions.filter(q=>q.parentNumber===ota.number&&q.kind==='yozma')){
      const label=part.partLabel?.toLowerCase()??'';
      if(labels.has(label))xato(issues,`${ota.number}-savol`,`${label.toUpperCase()} bandi takrorlangan. Har bir bandning belgisi alohida bo‘lsin.`);
      labels.add(label);
    }
  }
  if (jami !== null && opts.toliqVariant !== false) {
    const yoq = oraliq(1, jami).filter(n => !seen.has(n));
    if (yoq.length) xato(issues, 'Test tuzilishi', `${fan}: to‘liq variantda ${jami} ta topshiriq bo‘lishi kerak. Yetishmayotgani: ${yoq.join(', ')}.`);
  }
  tekshir(raw.questions, issues);
  const keys = new Set<string>();
  const toza = issues.filter(i => {const key = `${i.level}|${i.where}|${i.message}`; if (keys.has(key)) return false; keys.add(key); return true;});
  return {...raw, milliyParser: fan.toLocaleLowerCase('uz'), issues: toza, ok: !toza.some(i => i.level === 'error')};
}

export function yopiqSavollar(qs: ParsedQuestion[], issues: ParseIssue[], raqamlar: readonly number[]) {
  for (const n of raqamlar) {
    const q = qs.find(q => q.number === n && q.parentNumber === undefined);
    if (!q) continue;
    const harflar = q.options.map(o => o.letter).sort().join('');
    if ((q.kind ?? 'variant') !== 'variant' || harflar !== 'ABCD') {
      xato(issues, `${n}-savol`, 'Bu yopiq topshiriqda aynan A, B, C, D variantlari kerak.');
    }
  }
}

export function moslashtirish(qs: ParsedQuestion[], issues: ParseIssue[], raqamlar: readonly number[]) {
  const tekshirildi = new Set<ParsedQuestion>();
  for (const n of raqamlar) {
    const q = qs.find(q => q.number === n && q.kind !== 'guruh');
    if (!q) continue;
    const ota = qs.find(p => p.number === q.parentNumber && p.kind === 'guruh');
    if (q.kind !== 'variant' || !ota) {
      xato(issues, `${n}-savol`, 'Moslashtirish topshirig‘i umumiy shart va A–F variantlariga bog‘lanishi kerak.');
      continue;
    }
    if (!tekshirildi.has(ota)) {
      tekshirildi.add(ota);
      if (ota.options.map(o => o.letter).sort().join('') !== 'ABCDEF') xato(issues, `${n}-savol`, 'Moslashtirish guruhida aynan A–F variantlari kerak.');
    }
  }
}

export function qisqaJavoblar(qs: ParsedQuestion[], issues: ParseIssue[], raqamlar: readonly number[], ab: boolean, yakka = false) {
  for (const n of raqamlar) {
    const q = qs.find(q => q.number === n && q.parentNumber === undefined);
    if (!q) continue;
    if (q.kind !== 'guruh' || q.options.length) {xato(issues, `${n}-savol`, 'Bu qisqa javobli ochiq topshiriq; yopiq variant yozilmaydi.'); continue;}
    const parts = qs.filter(p => p.parentNumber === n && p.kind === 'yozma');
    if (yakka && parts.length) xato(issues, `${n}-savol`, '36–40-savollar shartsiz: bitta javob va uning muqobillarini * qatorlarda yozing. Bandli yozma ishlar 41–43-savollarda bo‘ladi.');
    if (ab && (parts.length !== 2 || parts.map(p => p.partLabel).sort().join('') !== 'ab')) {
      xato(issues, `${n}-savol`, 'Aynan a) va b) qismlari hamda har birining * javobi kerak.');
    }
    if (!ab && !parts.length && !q.acceptedAnswers?.length) xato(issues, `${n}-savol`, 'Qisqa javob topilmadi — * belgisi bilan javobni yozing.');
  }
}

export function ekspertIshlari(qs: ParsedQuestion[], issues: ParseIssue[], raqamlar: readonly number[]) {
  for (const n of raqamlar) {
    const q = qs.find(q => q.number === n && q.parentNumber === undefined);
    if (q && (q.yozmaRaqam !== n || q.options.length)) xato(issues, `${n}-savol`, 'Bu ekspert baholaydigan yozma ish; shart va bandlar yoziladi, yopiq variantlar kerak emas.');
  }
}

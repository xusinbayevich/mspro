import {parseDocxAsos, type DocxInput} from '../docxAsos.ts';
import {fanNatijasi, moslashtirish, oraliq, qisqaJavoblar, yopiqSavollar, type MilliyParserOpts} from './umumiy.ts';

export const MATEMATIKA_TUZILISHI = {fan: 'Matematika', jami: 45, yopiq: oraliq(1,32), mos: oraliq(33,35), ochiq: oraliq(36,45)};
export async function parseMatematikaDocx(input: DocxInput, opts: MilliyParserOpts = {}) {
  const t = MATEMATIKA_TUZILISHI;
  // 04.12.2022 MS MATH: bitta paragrafdagi Shift+Enter A–D ni ham ajratadi.
  const raw = await parseDocxAsos(input, {format: 'aralash', ochiqRaqamlar: t.ochiq, wordSatrlariniAjrat: true});
  return fanNatijasi(raw, t.fan, t.jami, opts, (qs, issues) => {
    yopiqSavollar(qs, issues, t.yopiq);
    moslashtirish(qs, issues, t.mos);
    qisqaJavoblar(qs, issues, t.ochiq, true);
  });
}

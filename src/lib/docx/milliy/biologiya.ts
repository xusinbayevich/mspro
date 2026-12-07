import {parseDocxAsos, type DocxInput} from '../docxAsos.ts';
import {ekspertIshlari, fanNatijasi, moslashtirish, oraliq, qisqaJavoblar, yopiqSavollar, type MilliyParserOpts} from './umumiy.ts';

export const BIOLOGIYA_TUZILISHI = {fan: 'Biologiya', jami: 43, yopiq: oraliq(1,32), mos: oraliq(33,35), ochiq: oraliq(36,40), yozma: [41,42,43] as const};
export async function parseBiologiyaDocx(input: DocxInput, opts: MilliyParserOpts = {}) {
  const t = BIOLOGIYA_TUZILISHI;
  const raw = await parseDocxAsos(input, {format: 'aralash', ochiqRaqamlar: t.ochiq, yozmaRaqamlar: t.yozma, wordSatrlariniAjrat: true});
  return fanNatijasi(raw, t.fan, t.jami, opts, (qs, issues) => {
    yopiqSavollar(qs, issues, t.yopiq);
    moslashtirish(qs, issues, t.mos);
    qisqaJavoblar(qs, issues, t.ochiq, false, true);
    ekspertIshlari(qs, issues, t.yozma);
  });
}

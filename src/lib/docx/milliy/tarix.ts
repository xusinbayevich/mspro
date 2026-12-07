import {parseDocxAsos, type DocxInput} from '../docxAsos.ts';
import {fanNatijasi, moslashtirish, oraliq, qisqaJavoblar, yopiqSavollar, type MilliyParserOpts} from './umumiy.ts';

export const TARIX_TUZILISHI = {fan:'Tarix', jami:45, yopiq:oraliq(1,32), mos:oraliq(33,35), ochiq:oraliq(36,45)};
/** Tarixning ochiq bandlari fayldan olinadi; matematikaning a/b cheklovi qo'yilmaydi. */
export async function parseTarixDocx(input: DocxInput, opts: MilliyParserOpts = {}) {
  const t=TARIX_TUZILISHI;
  const raw = await parseDocxAsos(input, {format:'aralash', ochiqRaqamlar:t.ochiq, wordSatrlariniAjrat:true});
  return fanNatijasi(raw,t.fan,t.jami,opts,(qs,issues)=>{
    yopiqSavollar(qs,issues,t.yopiq);moslashtirish(qs,issues,t.mos);qisqaJavoblar(qs,issues,t.ochiq,false);
  });
}

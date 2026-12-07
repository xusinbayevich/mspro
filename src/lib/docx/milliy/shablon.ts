import {matndanDocx} from '../buildTemplateDocx.ts';
import {milliyParserFani} from './index.ts';
import {fanNamunasiniOl, mosQatorlari, ochiqQatorlari, yopiqQatorlari} from '../shablonSavollari.ts';

/** To'liq, tahrirlashga mo'ljallangan namuna; haqiqiy imtihon varianti emas. */
export function milliyShablonMatni(fan: string): string {
  const nom = milliyParserFani(fan);
  if (!nom) throw new Error('Bu fan uchun Word shabloni hali qo‘shilmagan.');
  const namuna = fanNamunasiniOl(nom);
  if (!namuna) throw new Error('Bu fan uchun namunaviy savollar topilmadi.');
  const rows = [`Test nomi: ${nom} milliy sertifikat namunasi`, `Fan: ${nom}`, 'Test turi: Milliy sertifikat',
    'Namuna: mualliflik o‘quv savollari. Rasmiy imtihon varianti emas.',
    ...(nom==='Matematika'?[
      'Tuzilish: 1–32 yopiq A–D, 33–35 moslashtirish A–F, 36–45 ochiq a) va b). Jami 45 savol.',
      'Baholash tizim tomonidan qo‘yiladi: yopiq 61,4; moslashtirish 6,6; ochiq 32,0. Jami 100 xom ball.',
      'Ochiq savolning a) bandi 1,5 ball, b) bandi 1,7 ball. Muqobil javoblar shu banddan keyin yoziladi.',
    ]:[]),
    'To‘g‘ri variant va har bir muqobil ochiq javob yangi qatorda * belgisi bilan yoziladi.',
    ...(namuna.yozma ? ['Yozma ishdagi [ball=...] band vaznlari shu namunaviy masalalar uchun berilgan; boshqa masalada mezonga moslang.'] : []), ''];
  namuna.yopiq.forEach((savol, i) => rows.push(...yopiqQatorlari(savol, i + 1), ''));
  rows.push(...mosQatorlari(namuna.mos), '');
  namuna.ochiq.forEach((savol, i) => {
    const qatorlar = nom === 'Biologiya' || nom === 'Kimyo'
      ? [`${i+36}. ${savol.matn} ${savol.bandlar[0].matn}`, ...savol.bandlar[0].javoblar.map(j=>`* ${j}`)]
      : ochiqQatorlari(savol, i + 36, nom === 'Matematika' || nom === 'Fizika');
    rows.push(...qatorlar, '');
  });
  namuna.yozma?.forEach((savol, i) => rows.push(...ochiqQatorlari(savol, i + 41), ''));
  return rows.join('\n');
}
export const milliyShablonDocx = (fan: string) => matndanDocx(milliyShablonMatni(fan));

export async function milliyShablonniYukla(fan: string) {
  const bytes = await milliyShablonDocx(fan);
  const blob = new Blob([new Uint8Array(bytes)], {type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = `milliy-${fan.toLocaleLowerCase('uz')}-shablon.docx`; a.click();
  URL.revokeObjectURL(url);
}

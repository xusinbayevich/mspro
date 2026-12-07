import type { QuizType } from '../../types';
import { fanNomi } from '../../data/fanlar.ts';
import {milliyChopXatosi} from '../../data/milliyFanlar.ts';

export type ImportSozlamasi = { fan: string; testTuri: QuizType; nom?: string };

/** Fayl sarlavhasidagi o‘chirilgan fan matematika nomi bilan yashirin import qilinmasin. */
export const importRuxsatXatosi = (sozlama: ImportSozlamasi) =>
  milliyChopXatosi({quizType:sozlama.testTuri,subject:sozlama.fan},'published');

/** Faqat savollardan oldingi aniq sarlavhalar olinadi; savol sonidan tur taxmin qilinmaydi. */
export function importSozlamasiniOl(matn: string, joriy: ImportSozlamasi): ImportSozlamasi {
  const boshi = matn.split(/^\s*\d{1,3}\s*[.)]\s+/m)[0];
  const maydon = (nom: string) => new RegExp(`^[\\t ]*(?:${nom})[\\t ]*:[\\t ]*(.+)$`, 'im').exec(boshi)?.[1].trim();
  const nom = maydon('Test nomi|Nomi|Test name');
  const fan = maydon('Fan|Subject');
  const turi = maydon('Test turi|Turi|Tur|Format') ?? nom ?? '';
  const testTuri: QuizType = /milliy\s+(?:sertifikat|test\s+tizimi)/i.test(turi) ? 'milliy_sertifikat'
    : /blok\s+test/i.test(turi) ? 'block_test'
    : /^(?:oddiy|standart|standard)(?:\s+test)?$/i.test(turi) ? 'standard' : joriy.testTuri;
  return { fan: fan ? fanNomi(fan) : joriy.fan, testTuri, ...(nom ? { nom } : {}) };
}

/** AI javobidagi to'ldirilmagan joy belgisi haqiqiy variant yoki shart emas. */
export function importJoyBelgisi(matn: string): boolean {
  return /\[[^\]\n]*(?:manbada\s+(?:ko.rinmagan|yo.q)|ko.rinmagan|o.qilmagan|aniqlanmagan|rasm\s+shu\s+yerda|rasm\s+joyi|savol\s+matni)[^\]\n]*\]/iu.test(matn);
}

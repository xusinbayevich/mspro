import { raschBallMatni, raschYakuniymi, type RaschShkala } from '../../api/_lib/rasch.ts';
import {sertifikatYakuniniOl,type YozmaYakunAsos} from '../../api/_lib/sertifikatYakun.ts';

/**
 * "Natijamni ulashish": daraja/ball, test nomi va platforma havolasi.
 * O'quvchining ismi yozilmaydi. Telefonda tizimning "Ulashish" oynasi,
 * kompyuterda Telegram orqali ulashish ochiladi.
 */
export function ulashishMatni(p: {
  testNomi: string;
  toplangan: number;
  jami: number;
  foiz: number;
  sertifikat?: { daraja: string | null; ball: number } | null;
  /** E'lon qilingan rasmiy Rasch bali — bo'lsa, xom ball o'rniga shu yoziladi. */
  rasch?: { daraja: string | null; ball: number|null; taxminiy?:boolean; shkala?:RaschShkala } | null;
  yozma?:YozmaYakunAsos|null;
}): string {
  if(p.yozma?.baholanmagan)return `«${p.testNomi}» natijasining yakuniy baholanishi kutilmoqda.`;
  const yakun=sertifikatYakuniniOl(p);
  if(yakun)return `«${p.testNomi}» sinovida umumiy natijam: ${yakun.ball} ball${yakun.daraja?` — ${yakun.daraja} daraja`:yakun.taxminiy?' (taxminiy)':''}. Test (Rasch): ${yakun.testBall}; yozma ish: ${yakun.yozmaBall}/75. (${yakun.testBall} + ${yakun.yozmaBall}) ÷ 2. MS Pro platformasi:`;
  if(p.yozma&&p.rasch?.ball!=null)return `«${p.testNomi}» sinovida test qismi: ${raschBallMatni(p.rasch)} (Rasch); yozma ish: ${p.yozma.ball??'—'} / ${p.yozma.maksimal} ball. Test va yozma ish alohida baholangan. MS Pro platformasi:`;
  if (p.rasch?.ball != null) {
    const daraja = p.rasch.daraja&&raschYakuniymi(p.rasch) ? ` — ${p.rasch.daraja} daraja` : '';
    return `«${p.testNomi}» milliy sertifikat sinovida ${raschBallMatni(p.rasch)} ball${daraja}. MS Pro platformasida tayyorlanyapman:`;
  }
  const ball = `${p.toplangan} / ${p.jami} ball (${p.foiz}%)`;
  const daraja = p.sertifikat?.daraja ? ` — taxminiy ${p.sertifikat.daraja} daraja (${p.sertifikat.ball}/100)` : '';
  return `«${p.testNomi}» testida ${ball}${daraja}. MS Pro platformasida tayyorlanyapman:`;
}

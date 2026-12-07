import { urinishSiyosati, type TestSiyosati } from './attempts.ts';
import { raschNatijaniTekshir, raschYakuniymi } from './rasch.ts';
import {sertifikatYakuniniOl,type YozmaYakunAsos} from './sertifikatYakun.ts';

/** Faqat server ko‘rsatishga ruxsat bergan, yakuniy shaxsiy natija. */
export function tabrikMezoni(result: Record<string, unknown>, quiz: TestSiyosati): { daraja?: string; foiz?: number } | null {
  if (result.natijaKutilmoqda || result.status !== 'completed') return null;
  const yozma = result.yozma as { baholanmagan?: number; yakuniyDaraja?: string | null } | undefined;
  if (yozma?.baholanmagan) return null;
  if (urinishSiyosati(quiz).milliy) {
    if (result.quizStatus !== 'closed') return null;
    const r = result.rasch as { ball: number|null; daraja: string|null; taxminiy?: boolean; sabab?: string; shkala?: string } | undefined;
    if (!r || !raschYakuniymi(r)) return null;
    const daraja = yozma ? sertifikatYakuniniOl({rasch:r,yozma:result.yozma as YozmaYakunAsos})?.daraja : raschNatijaniTekshir(r).daraja;
    return daraja === 'A' || daraja === 'A+' ? { daraja } : null;
  }
  const ball = Number(result.totalEarnedPoints), max = Number(result.maxPoints);
  if (!Number.isFinite(ball) || !Number.isFinite(max) || max <= 0 || ball < 0 || ball > max) return null;
  const foiz = ball / max * 100;
  return foiz > 86 ? { foiz } : null;
}

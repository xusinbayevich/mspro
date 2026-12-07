import {raschBallMatni, raschYakuniymi, type RaschNatija} from '../../api/_lib/rasch.ts';
import {sertifikatYakuniniOl,type YozmaYakunAsos} from '../../api/_lib/sertifikatYakun.ts';

type BallAsosi = {
  quizType?: string; natijaFaqatRasch?: boolean; natijaKutilmoqda?: boolean;
  rasch?: Pick<RaschNatija,'ball'|'daraja'|'shkala'|'taxminiy'|'sabab'> | null;
  yozma?:YozmaYakunAsos|null;
  percentage: number; totalEarnedPoints: number; timeSpentSeconds: number;
};
export const milliyNatijami = (r: Pick<BallAsosi,'quizType'|'natijaFaqatRasch'|'rasch'>) =>
  r.quizType === 'milliy_sertifikat' || r.natijaFaqatRasch === true || !!r.rasch;

/** Reytingda xom foiz va Rasch bir o'lchov sifatida solishtirilmaydi. */
export function natijaQiymati(r: BallAsosi): number | null {
  if (r.natijaKutilmoqda) return null;
  if(r.yozma?.yakuniyUsul){const y=sertifikatYakuniniOl(r);return y&&!y.taxminiy?y.ball:null;}
  const ball = milliyNatijami(r) ? raschYakuniymi(r.rasch) ? r.rasch?.ball : null : r.percentage;
  return typeof ball === 'number' && Number.isFinite(ball) ? ball : null;
}
export function natijaBallQiyosi(a: BallAsosi, b: BallAsosi, osuvchi = false): number {
  if (milliyNatijami(a) !== milliyNatijami(b)) return Number(milliyNatijami(a)) - Number(milliyNatijami(b));
  const x=natijaQiymati(a),y=natijaQiymati(b);
  if(x===null || y===null) return Number(x===null)-Number(y===null);
  if(x!==y) return osuvchi ? x-y : y-x;
  if(!milliyNatijami(a) && a.totalEarnedPoints!==b.totalEarnedPoints)
    return osuvchi ? a.totalEarnedPoints-b.totalEarnedPoints : b.totalEarnedPoints-a.totalEarnedPoints;
  return a.timeSpentSeconds-b.timeSpentSeconds;
}
export function natijaBallYorligi(r: BallAsosi): string {
  if(!milliyNatijami(r)) return `${r.percentage}%`;
  if(r.natijaKutilmoqda || r.rasch?.ball == null) return 'Natija kutilmoqda';
  const y=sertifikatYakuniniOl(r);
  if(y)return `${y.ball} · ${y.daraja??(y.taxminiy?'taxminiy':'Darajasiz')} (yakuniy)`;
  return `${raschBallMatni(r.rasch)} (Rasch)${r.rasch.taxminiy?' · taxminiy':''}`;
}

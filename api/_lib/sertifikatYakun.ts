import {raschDaraja} from './rasch.ts';
import type {YozmaNatija} from './yozmaMezon.ts';

export const YOZMA_YAKUN_USULI='test-yozma-50-50-v1' as const;
type RaschAsos={ball?:number|null;taxminiy?:boolean;sabab?:string};
export type YozmaYakunAsos={ball?:number|null;maksimal?:number;baholanmagan?:number;yakuniyBall?:number|null;yakuniyDaraja?:string|null;yakuniyUsul?:string};
const round=(v:number)=>Math.round((v+Number.EPSILON)*100)/100;
/** Platforma egasi tanlagan teng ulushli hisob. Xom test foizi ishlatilmaydi. */
export function yozmaYakuniniHisobla(yozma:YozmaNatija,rasch:RaschAsos):YozmaNatija {
 const tayyor=!yozma.baholanmagan&&yozma.maksimal===75&&typeof yozma.ball==='number'&&Number.isFinite(yozma.ball)&&yozma.ball>=0&&yozma.ball<=75&&typeof rasch.ball==='number'&&Number.isFinite(rasch.ball)&&rasch.ball>=0&&!rasch.sabab;
 const ball=tayyor?round((rasch.ball!+yozma.ball!)/2):null;
 return {...yozma,yakuniyUsul:YOZMA_YAKUN_USULI,yakuniyBall:ball,yakuniyDaraja:ball!==null&&!rasch.taxminiy?raschDaraja(ball):null};
}
/** Faqat versiya bilan saqlangan e'lon o'qiladi. Eski natija yashirincha ko'chirilmaydi. */
export function sertifikatYakuniniOl(result:{natijaKutilmoqda?:boolean;rasch?:RaschAsos|null;yozma?:YozmaYakunAsos|null}) {
 const {yozma:y,rasch:r}=result;
 if(result.natijaKutilmoqda||!y||y.yakuniyUsul!==YOZMA_YAKUN_USULI||y.baholanmagan||y.maksimal!==75||typeof y.ball!=='number'||!Number.isFinite(y.ball)||y.ball<0||y.ball>75||typeof r?.ball!=='number'||!Number.isFinite(r.ball)||r.ball<0||r.sabab)return null;
 const ball=round((r.ball+y.ball)/2);
 if(typeof y.yakuniyBall!=='number'||!Number.isFinite(y.yakuniyBall)||Math.abs(y.yakuniyBall-ball)>1e-8)return null;
 return {ball,daraja:r.taxminiy?null:raschDaraja(ball),taxminiy:!!r.taxminiy,testBall:r.ball,yozmaBall:y.ball};
}

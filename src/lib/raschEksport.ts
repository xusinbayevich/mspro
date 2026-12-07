import type { RaschHisobot } from './apiClient';
import { raschNatijaniTekshir } from '../../api/_lib/rasch.ts';
import {sertifikatYakuniniOl} from '../../api/_lib/sertifikatYakun.ts';

/** PROMOCK-22 jadvalidagi konvertatsiya. Bu xom to'g'ri javob foizi emas. */
export function sertifikatUlushi(ball: number | null, tayyor: boolean): number | null {
  if (!tayyor || ball === null || !Number.isFinite(ball) || ball < 0) return null;
  if (ball < 46) return 0;
  return Math.round(Math.min(100, ball / 65 * 100) * 100) / 100;
}

export type RaschEksportQatori = {
  resultId: string;
  orin: number;
  ism: string;
  guruh: string;
  urinish: number;
  togri: number | null;
  bandlar: number | null;
  ball: number | null;
  daraja: string;
  sertifikatFoizi: number | null;
  dtm1: number | null;
  dtm2: number | null;
  xomBall: number;
  maxBall: number;
  yozmaBall?:number;
  yakuniyBall?:number;
  yakuniyDaraja?:string;
};

/** Natija matematikaga tegishli bo'lsa: 1-fan 93, 2-fan 63 va majburiy 11. */
export function raschEksportQatorlari(rows: RaschHisobot['qatorlar'], subject?: string, testQismi = false): RaschEksportQatori[] {
  return [...rows].sort((a, b) => (sertifikatYakuniniOl(b)?.ball??b.rasch?.ball ?? -1) - (sertifikatYakuniniOl(a)?.ball??a.rasch?.ball ?? -1)).map((r, i) => {
    const rasch = r.rasch ? raschNatijaniTekshir(r.rasch) : null;
    const yakun=sertifikatYakuniniOl(r);
    // t-fan-v3 (matematika, fizika): fan normasi bilan daraja har doim beriladi, «taxminiy» hisobni to‘xtatmaydi.
    const fanShkala = rasch?.shkala === 't-fan-v3';
    const tayyor = !!rasch && rasch.ball !== null && Number.isFinite(rasch.ball) && (fanShkala || (!rasch.taxminiy && !rasch.sabab)) && !testQismi;
    const ulush = sertifikatUlushi(rasch?.ball ?? null, tayyor);
    const matematika = /matem/i.test(subject || '') || (fanShkala && /fizik/i.test(subject || ''));
    const qabul = (maksimal: number) => matematika && ulush !== null && !!rasch?.daraja
      ? Math.round((maksimal * ulush / 100 + 11) * 100) / 100 : null;
    return { resultId: r.resultId, orin: i + 1, ism: r.ism, guruh: r.guruh, urinish: r.urinish,
      togri: rasch?.togriBand ?? null, bandlar: rasch?.jamiBand ?? null,
      ball: rasch?.ball ?? null, daraja: rasch?.daraja || (tayyor ? 'NC' : 'Kutilmoqda'),
      sertifikatFoizi: ulush, dtm1: qabul(93), dtm2: qabul(63), xomBall: r.xomBall, maxBall: r.maxBall,
      ...(yakun?{yozmaBall:yakun.yozmaBall,yakuniyBall:yakun.ball,yakuniyDaraja:yakun.daraja??(yakun.taxminiy?'Taxminiy':'NC')}:{}) };
  });
}

export function raschExcelQatorlari(rows: RaschEksportQatori[]) {
  return rows.map(r => ({
    '№': r.orin, 'F.I.SH': r.ism, 'Sinf / guruh': r.guruh, 'Urinish': r.urinish,
    'Rasch balli': r.ball, 'Daraja': r.daraja, 'Sertifikat ulushi (%)': r.sertifikatFoizi,
    ...(r.yakuniyBall!==undefined?{'Yozma ish (75)':r.yozmaBall,'Umumiy ball (50/50)':r.yakuniyBall,'Umumiy daraja':r.yakuniyDaraja}:{}),
    'DTM 1-fan + majburiy (hisobiy)': r.dtm1, 'DTM 2-fan + majburiy (hisobiy)': r.dtm2,
    'To‘g‘ri bandlar': r.togri, 'Jami bandlar': r.bandlar, 'Xom ball': r.xomBall, 'Xom maksimal ball': r.maxBall,
  }));
}

export async function raschExcelYukla(rows: RaschEksportQatori[], title: string, izoh: string) {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.json_to_sheet(raschExcelQatorlari(rows));
  sheet['!cols'] = [6, 32, 18, 10, 14, 14, 22, 30, 30, 18, 16, 14, 22].map(wch => ({ wch }));
  XLSX.utils.book_append_sheet(book, sheet, 'Rasch natijalari');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([
    ['Test', title], ['Holat', izoh], ['Foiz', 'Xom natija foizi emas: 65+ => 100; 46–65 => ball/65×100; 46 dan past => 0.'],
    ['DTM', 'Matematika uchun hisobiy taqqoslash: 1-fan 93 yoki 2-fan 63, majburiy 11.'],
    ['Algebra / geometriya', 'Savollar bo‘limlarga ajratilmagan bo‘lsa, bo‘lim ballari taxmin qilinmaydi.'],
  ]), 'Izoh');
  XLSX.writeFile(book, `${title.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 80) || 'Test'}_Rasch.xlsx`);
}

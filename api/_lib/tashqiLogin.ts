const KIRILL: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};

/** Ko'rinadigan ism saqlanadi; login uchun lotin/kirill harflari bir xil shaklga keltiriladi. */
export function tashqiLoginAsosi(ism: string): string {
  return [...ism.toLowerCase()].map(h => KIRILL[h] ?? h).join('')
    .normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/['’‘ʻʼ`ʹʽ]/g, '').replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '').slice(0, 40).replace(/\.+$/g, '') || 'foydalanuvchi';
}

/** Noyoblikni chaqiruvchi bazadan tekshiradi: avval ism.familiya, band bo'lsa 2, 3... */
export function tashqiLoginNomzodi(ism: string, tartib = 1): string {
  if (!Number.isSafeInteger(tartib) || tartib < 1) throw new RangeError('Login tartibi musbat butun son bo‘lsin.');
  return tashqiLoginAsosi(ism) + (tartib === 1 ? '' : String(tartib));
}

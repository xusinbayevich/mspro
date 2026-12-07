export const VILOYATLAR = ['Qoraqalpog‘iston Respublikasi', 'Andijon', 'Buxoro', 'Jizzax', 'Qashqadaryo', 'Navoiy', 'Namangan', 'Samarqand', 'Surxondaryo', 'Sirdaryo', 'Toshkent viloyati', 'Farg‘ona', 'Xorazm', 'Toshkent shahri'] as const;
export type RoyxatMalumoti = { ism: string; familiya: string; tugilganYil: number; jins: 'erkak' | 'ayol'; telefon: string; viloyat: string; bildirishnomalar: boolean };
export function tashqiIsmQismlari(matn: string) {
  const [ism = '', ...qolgan] = matn.trim().split(/\s+/);
  const familiya = qolgan.join(' ');
  const yaroqli = (s: string) => s.length >= 2 && s.length <= 60 && /^[\p{L}\p{M}][\p{L}\p{M} '’‘ʻʼ-]*$/u.test(s);
  return { ism: yaroqli(ism) ? ism : '', familiya: yaroqli(familiya) ? familiya : '' };
}
export function telefonniTozala(qiymat: string): string | null {
  const t = qiymat.replace(/[\s()+-]/g, '');
  return /^998[0-9]{9}$/.test(t) ? '+' + t : /^[0-9]{9}$/.test(t) ? '+998' + t : null;
}
export function royxatniTekshir(raw: unknown, yil = new Date().getUTCFullYear()): RoyxatMalumoti {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Ma’lumotlarni kiriting.');
  const b = raw as Record<string, unknown>;
  const ism = typeof b.ism === 'string' ? b.ism.trim().replace(/\s+/g, ' ') : '';
  const familiya = typeof b.familiya === 'string' ? b.familiya.trim().replace(/\s+/g, ' ') : '';
  if (![ism, familiya].every(s => s.length >= 2 && s.length <= 60 && /^[\p{L}\p{M}][\p{L}\p{M} '’‘ʻʼ-]*$/u.test(s))) throw Error('Ism va familiyani belgilar yoki raqamlarsiz, to‘liq kiriting.');
  const tugilganYil = typeof b.tugilganYil === 'number' ? b.tugilganYil : typeof b.tugilganYil === 'string' && /^\d{4}$/.test(b.tugilganYil) ? Number(b.tugilganYil) : NaN;
  if (!Number.isInteger(tugilganYil) || tugilganYil < 1900 || tugilganYil > yil) throw Error('Tug‘ilgan yilni to‘g‘ri kiriting.');
  if (b.jins !== 'erkak' && b.jins !== 'ayol') throw Error('Jinsni tanlang.');
  const telefon = typeof b.telefon === 'string' ? telefonniTozala(b.telefon) : null;
  if (!telefon) throw Error('Telefonni +998 va 9 ta raqam bilan kiriting.');
  if (typeof b.viloyat !== 'string' || !(VILOYATLAR as readonly string[]).includes(b.viloyat)) throw Error('Viloyatni tanlang.');
  if (typeof b.bildirishnomalar !== 'boolean') throw Error('Bildirishnoma tanlovini belgilang.');
  return { ism, familiya, tugilganYil, jins: b.jins, telefon, viloyat: b.viloyat, bildirishnomalar: b.bildirishnomalar };
}

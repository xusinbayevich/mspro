/** Asosiy fanlar har bir brauzerda bor; qo'shimcha fanlar mavjud testlardan ham olinadi. */
export const ASOSIY_FANLAR = [
  'Matematika', 'Fizika', 'Kimyo', 'Biologiya', 'Tarix', 'Geografiya',
];

const ESKI_TIL_FANLARI = new Set(['ona tili va adabiyot', 'rus tili va adabiyot', 'qoraqalpoq tili va adabiyot']);

export function fanNomi(qiymat: string): string {
  const nom = qiymat.trim();
  return ASOSIY_FANLAR.find(f => f.toLocaleLowerCase() === nom.toLocaleLowerCase()) ?? nom;
}

export function fanlarniBirlashtir(...royxatlar: unknown[]): string[] {
  const natija = new Map<string, string>();
  for (const royxat of [ASOSIY_FANLAR, ...royxatlar]) {
    if (!Array.isArray(royxat)) continue;
    for (const qiymat of royxat) {
      if (typeof qiymat !== 'string' || !qiymat.trim()) continue;
      const nom = fanNomi(qiymat);
      if (ESKI_TIL_FANLARI.has(nom.toLocaleLowerCase())) continue;
      if (!natija.has(nom.toLocaleLowerCase())) natija.set(nom.toLocaleLowerCase(), nom);
    }
  }
  return [...natija.values()];
}

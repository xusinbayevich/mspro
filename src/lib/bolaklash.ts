/**
 * Obuna so'rovini bo'laklab yuboradi.
 *
 * Server bitta so'rovda cheklangan sondagi hisobni o'zgartiradi (o'quvchi
 * uchun 200, o'qituvchi uchun 100). Ortiqcha hisobli so'rov serverda
 * rad etiladi. Ro'yxat shu yerda bo'linadi va natijalar birlashtiriladi.
 *
 * Bo'laklar KETMA-KET yuboriladi: birortasi yiqilsa, xato chaqiruvchiga
 * qaytariladi; keyingi bo'laklar yuborilmaydi.
 */
export async function obunaBolaklab<T extends { updated: unknown[]; notFound?: string[] }>(
  usernames: string[],
  bolak: number,
  yubor: (qism: string[]) => Promise<T>,
): Promise<T> {
  if (usernames.length <= bolak) return yubor(usernames);

  let birlashgan: T | null = null;
  for (let i = 0; i < usernames.length; i += bolak) {
    const javob = await yubor(usernames.slice(i, i + bolak));
    if (!birlashgan) {
      birlashgan = { ...javob, updated: [...javob.updated], notFound: [...(javob.notFound ?? [])] };
    } else {
      birlashgan.updated.push(...javob.updated);
      birlashgan.notFound?.push(...(javob.notFound ?? []));
    }
  }
  return birlashgan!;
}

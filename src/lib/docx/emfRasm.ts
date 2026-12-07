/**
 * EMF ichiga o'ralgan oddiy rasmni ajratib oladi.
 *
 * Word boshqa dasturdan nusxalangan rasmni ko'pincha EMF ko'rinishida
 * saqlaydi. Brauzer EMF'ni ocholmaydi — rasm saytda ko'rinmay qolardi.
 * Lekin bunday EMF'ning ichida chizma yo'q: bitta tayyor rasm
 * (`EMR_STRETCHDIBITS` yozuvi) bor, xolos. Namuna fayllardagi 39 ta EMF'ning
 * hammasi shunday edi.
 *
 * O'sha rasm BMP faylga aylantiriladi — uni brauzer ochadi, import esa
 * keyin boshqa rasmlar kabi WebP/JPEG'ga siqadi.
 *
 * ⚠️ EMF'da rasmdan boshqa chizma ham bo'lsa (chiziq, matn, shakl) — `null`:
 * faqat rasmni olib, qolganini tashlab yuborish chizmani buzardi. Bunday
 * fayl avvalgidek "rasm ko'rinmaydi" ogohlantirishini oladi.
 */

const EMR_HEADER = 1;
const EMR_EOF = 14;
const EMR_STRETCHDIBITS = 81;

/*
 * Rasmga ta'sir qilmaydigan holat yozuvlari: koordinatalar, rejimlar,
 * izohlar. Ular bo'lsa ham EMF "bitta rasm" hisoblanadi.
 */
const ZARARSIZ = new Set([
  9, 10, 11, 12, // SETWINDOWEXTEX, SETWINDOWORGEX, SETVIEWPORTEXTEX, SETVIEWPORTORGEX
  17, 18, 19, 20, 21, // SETMAPMODE, SETBKMODE, SETPOLYFILLMODE, SETROP2, SETSTRETCHBLTMODE
  33, 34, 35, 36, // SAVEDC, RESTOREDC, SETWORLDTRANSFORM, MODIFYWORLDTRANSFORM
  70, // GDICOMMENT
]);

const BI_RGB = 0;
const BI_BITFIELDS = 3;
const BI_JPEG = 4;
const BI_PNG = 5;

export type EmfdanRasm = { bytes: Uint8Array; contentType: "image/bmp" | "image/jpeg" | "image/png" };

export function emfdanRasm(emf: Uint8Array): EmfdanRasm | null {
  if (emf.length < 88) return null;
  const dv = new DataView(emf.buffer, emf.byteOffset, emf.byteLength);
  // Sarlavha: turi 1, 40-baytda " EMF" imzosi.
  if (dv.getUint32(0, true) !== EMR_HEADER || dv.getUint32(40, true) !== 0x464d4520) return null;

  let rasmYozuvi = -1;
  for (let o = 0; o + 8 <= emf.length; ) {
    const tur = dv.getUint32(o, true);
    const hajm = dv.getUint32(o + 4, true);
    if (hajm < 8 || o + hajm > emf.length) return null;
    if (tur === EMR_STRETCHDIBITS) {
      if (rasmYozuvi >= 0) return null; // ikkita rasm — bu kollaj, bittaga aylantirib bo'lmaydi
      rasmYozuvi = o;
    } else if (tur === EMR_EOF) {
      break;
    } else if (tur !== EMR_HEADER && !ZARARSIZ.has(tur)) {
      return null;
    }
    o += hajm;
  }
  if (rasmYozuvi < 0) return null;

  const o = rasmYozuvi;
  const offBmi = dv.getUint32(o + 48, true);
  const cbBmi = dv.getUint32(o + 52, true);
  const offBits = dv.getUint32(o + 56, true);
  const cbBits = dv.getUint32(o + 60, true);
  const yozuvHajmi = dv.getUint32(o + 4, true);
  if (cbBmi < 40 || !cbBits || offBmi + cbBmi > yozuvHajmi || offBits + cbBits > yozuvHajmi) return null;

  const bmi = emf.subarray(o + offBmi, o + offBmi + cbBmi);
  const bits = emf.subarray(o + offBits, o + offBits + cbBits);
  const siqish = dv.getUint32(o + offBmi + 16, true);

  if (siqish === BI_JPEG) return { bytes: bits.slice(), contentType: "image/jpeg" };
  if (siqish === BI_PNG) return { bytes: bits.slice(), contentType: "image/png" };
  if (siqish !== BI_RGB && siqish !== BI_BITFIELDS) return null;

  // BMP fayl = 14 baytlik sarlavha + EMF ichidagi BITMAPINFO + piksellar.
  const bmp = new Uint8Array(14 + cbBmi + cbBits);
  const b = new DataView(bmp.buffer);
  bmp[0] = 0x42; // 'B'
  bmp[1] = 0x4d; // 'M'
  b.setUint32(2, bmp.length, true);
  b.setUint32(10, 14 + cbBmi, true);
  bmp.set(bmi, 14);
  bmp.set(bits, 14 + cbBmi);
  return { bytes: bmp, contentType: "image/bmp" };
}

/**
 * Word'dan olingan rasmlarni brauzerda siqadi.
 *
 * Word ichidagi rasmlar ko'pincha skanerlangan yoki ekran suratidan olingan
 * bo'ladi: bittasi 1–3 MB, o'lchami esa 3000px dan oshadi. Ular base64
 * ko'rinishida savollarga joylanadi va test yozuvini shishirib yuboradi —
 * natijada chop etish "hajm juda katta" bilan rad etiladi.
 *
 * Ekranda savol rasmi baribir 800px atrofida ko'rsatiladi, shuning uchun
 * import paytida kichraytirish sifatga sezilarli ta'sir qilmaydi.
 */

/** Rasmning uzun tomoni shu qiymatdan oshmaydi (ekranda 800px ko'rsatiladi). */
const MAX_DIMENSION = 1200;
/** 25 KB dan katta barcha rasmlar ixcham WebP/JPEG formatga siqiladi. */
const SKIP_BELOW_BYTES = 25 * 1024;
/** WebP sifati: matematik grafik va geometrik chiziqlar uchun optimal. */
const QUALITY = 0.85;

function bytesToDataUrl(bytes: Uint8Array, contentType: string): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${contentType};base64,${btoa(binary)}`;
}

async function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(blob);
  }

  // Eski brauzerlar uchun zaxira yo'l.
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Rasmni o'qib bo'lmadi"));
    };
    img.src = url;
  });
}

/**
 * Bitta rasmni siqadi. Siqib bo'lmasa yoki natija kattaroq chiqsa, asl
 * ma'lumot qaytariladi — rasm hech qachon yo'qolmaydi.
 */
export async function compressImageBytes(
  bytes: Uint8Array,
  contentType: string,
): Promise<string> {
  const original = () => bytesToDataUrl(bytes, contentType);

  // SVG vektor: rasterlansa sifati yo'qoladi va odatda kichik bo'ladi.
  if (contentType.includes("svg")) return original();
  if (bytes.length < SKIP_BELOW_BYTES) return original();
  if (typeof document === "undefined") return original();

  try {
    const source = await loadBitmap(new Blob([bytes as BlobPart], { type: contentType }));
    const width = "width" in source ? source.width : 0;
    const height = "height" in source ? source.height : 0;
    if (!width || !height) return original();

    const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));

    const context = canvas.getContext("2d");
    if (!context) return original();
    // Shaffof PNG'lar qora fonda qolmasin.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source as CanvasImageSource, 0, 0, canvas.width, canvas.height);
    if ("close" in source) source.close();

    let compressed = canvas.toDataURL("image/webp", QUALITY);
    // WebP qo'llab-quvvatlanmasa brauzer PNG qaytaradi — unda JPEG'ga o'tamiz.
    if (!compressed.startsWith("data:image/webp")) {
      compressed = canvas.toDataURL("image/jpeg", QUALITY);
    }

    const originalUrl = original();
    return compressed.length < originalUrl.length ? compressed : originalUrl;
  } catch {
    return original();
  }
}

/** Import qilingan rasmlar to'plamini siqadi. */
export async function compressImagesToUrlMap(
  images: { name: string; bytes: Uint8Array; contentType: string }[],
): Promise<Record<string, string>> {
  const map: Record<string, string> = {};
  for (const image of images) {
    map[image.name] = await compressImageBytes(image.bytes, image.contentType);
  }
  return map;
}

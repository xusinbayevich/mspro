/**
 * Tasodifiy identifikator.
 *
 * `crypto.randomUUID()` faqat xavfsiz kontekstda (HTTPS yoki `localhost`)
 * mavjud. Platforma maktab tarmog'i ichida IP manzil orqali ham ochiladi
 * (masalan `http://192.168.1.105:3000`) — u yerda funksiya yo'q va chaqiruv
 * `TypeError` bilan tugaydi. Ilgari shu sabab test topshirish butunlay
 * ishlamay qolardi: xato idempotency kaliti yaratilishida ko'tarilardi.
 */
export function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    // Quyidagi zaxira yo'ldan foydalanamiz.
  }

  // Oxirgi chora: vaqt va Math.random birikmasi. Kriptografik emas, lekin
  // idempotency kaliti va lokal id uchun yetarli.
  return (
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 12) +
    Math.random().toString(36).slice(2, 12)
  );
}

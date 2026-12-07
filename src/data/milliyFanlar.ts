/** MS Pro faqat kimyo va biologiya milliy sertifikat mocklari uchun. */
export const MILLIY_SERTIFIKAT_FANLARI = ['Kimyo', 'Biologiya'] as const;
export const MILLIY_PAUSADAGI_FANLAR = [] as const;

export const MILLIY_FAN_XABARI = 'MS Pro faqat kimyo va biologiya milliy sertifikat mocklarini qabul qiladi.';

export function milliyFanTayyor(fan: unknown): boolean {
  return typeof fan === 'string' && MILLIY_SERTIFIKAT_FANLARI.some(nom => nom.toLocaleLowerCase('uz') === fan.trim().toLocaleLowerCase('uz'));
}

export function milliyTestTayyor(test: { quizType?: unknown; subject?: unknown }): boolean {
  return test.quizType !== 'milliy_sertifikat' || milliyFanTayyor(test.subject);
}

export function milliyChopXatosi(test: { quizType?: unknown; subject?: unknown }, holat: string): string | null {
  return holat === 'published' && !milliyTestTayyor(test) ? MILLIY_FAN_XABARI : null;
}

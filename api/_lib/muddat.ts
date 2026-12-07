/** Tarmoq kechikishi: muddatdan keyin shuncha soniya ichida kelgan javoblar hali qabul qilinadi. */
export const MUDDAT_GRACE_SECONDS = 20;

/** Davomiylik yoki `ends_at` bo'yicha muddat grace bilan o'tganmi (submit, heartbeat va avto-yopish uchun bir xil). */
export function muddatOtganmi(elapsedSeconds: number, durationMinutes: number, endsAt: string | Date | null | undefined, now = Date.now()): boolean {
  return (durationMinutes > 0 && elapsedSeconds >= durationMinutes * 60 + MUDDAT_GRACE_SECONDS)
    || (!!endsAt && new Date(endsAt).getTime() + MUDDAT_GRACE_SECONDS * 1000 <= now);
}

import type { StudentSubscription } from '../types';

/** O‘quvchi obunasining joriy holati — interfeys va testlar uchun yagona manba. */
export function isStudentSubActive(user: { role?: string; subscription?: StudentSubscription | null } | null | undefined): boolean {
  if (!user || user.role !== 'student') return true;
  const sub = user.subscription;
  return !!sub?.expiresAt && sub.status !== 'expired' && new Date(sub.expiresAt).getTime() > Date.now();
}

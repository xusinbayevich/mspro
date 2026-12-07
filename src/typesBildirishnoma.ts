export interface Bildirishnoma {
  id: string;
  turi: 'elon'|'test_yangi'|'test_yakun'|'natija_tayyor'|'retake_qaror'|'retake_yangi';
  sarlavha: string;
  matn: string;
  sana: string;
  oqilgan: boolean;
  quizId?: string;
  resultId?: string;
  announcementId?: string;
  startsAt?: string;
}
export type TabrikJavobi = { korsat: boolean; sarlavha?: string; daraja?: string; foiz?: number };

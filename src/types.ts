import type { Segment } from "./lib/docx/parseTestDocx";
import type { RaschNatija } from "../api/_lib/rasch";

export type { Segment };

export type QuestionType = 'multiple_choice' | 'open_ended';

export type QuestionCategory = 'standard' | 'data_based' | 'computational';

export type DifficultyLevel = 'Oson' | 'Oʼrta' | 'Qiyin';

export type QuizStatus = 'draft' | 'published' | 'closed';

export interface SubCondition {
  id: string;
  label: string; // Masalan: 'A', 'B', 'C', 'D'
  title: string; // Masalan: "A sharti: Funksiyaning nollarini toping"
  titleContent?: Segment[];
  acceptedAnswers: string[]; // Qabul qilinadigan javoblar yoki formula ifodalari
  points: number;
  hint?: string;
}

/** `aiMeta.model` shu bo'lsa — yechimni ustoz qo'lda yozgan (AI emas). */
export const QOLDA_MODEL = 'qo‘lda';

/** AI tahlil qachon va qaysi model bilan yaratilgani. */
export interface AiExplanationMeta {
  model: string;
  generatedAt: string;
  /** O'qituvchi matnni qo'lda tahrirlagan bo'lsa. */
  edited?: boolean;
}

export interface QuestionDataAsset {
  type: 'table' | 'chart' | 'context_text';
  title?: string;
  tableData?: {
    headers: string[];
    rows: string[][];
  };
  chartData?: {
    label: string;
    value: number;
    color?: string;
  }[];
  contextText?: string;
}

export interface Question {
  id: string;
  /** Worddagi asl savol raqami — qisman import mezonini aniqlash uchun. */
  manbaRaqami?: number;
  /** Milliy biologiya/kimyo yozma ishining asl raqami; tartib o'zgarsa ham saqlanadi. */
  yozmaRaqam?: number;
  /** Javob kaliti va band vaznlari bo‘yicha yoki ustozning ekspert bahosi. */
  yozmaBaholash?: 'javob' | 'ustoz';
  /** Ustozning lokal sinovi uchun namunaviy M/A taqsimoti; rasmiy ekspert bahosi emas. */
  yozmaMashqMezoni?: { bandId: string; qismlar: { turi: 'M' | 'A'; maksimal: number; izoh: string }[] }[];
  type: QuestionType;
  category?: QuestionCategory;
  text: string;
  /** Word/editor tarkibi — matn, formula, rasm, jadval. Yo‘q bo‘lsa `text` ishlatiladi. */
  content?: Segment[];
  /** Variantlarning boy tarkibi. Yo‘q bo‘lsa `options` ishlatiladi. */
  optionContents?: Segment[][];
  explanationContent?: Segment[];
  dataAsset?: QuestionDataAsset; // Jadval, grafik/diagramma yoki matnli keys
  imageUrl?: string; // Asosiy rasm (geometrik shakl, grafik, chizma yoki formula)
  images?: string[]; // Barcha rasmlar (agar bir nechta bo'lsa)
  tableHtml?: string; // HTML jadval (Worddan o'qilgan jadval)
  // Yopiq test uchun (ABCD):
  options?: string[];
  optionImages?: (string | undefined)[]; // Har bir variant rasmi (agar variantda rasm bo'lsa)
  correctOptionIndex?: number;
  /** Import: to‘g‘ri javob yoki ochiq javob hali belgilanmagan. */
  needsReview?: boolean;
  // Ochiq test uchun shartlar (A sharti, B sharti, C sharti...):
  conditions?: SubCondition[];
  // Eski/yakka tartibdagi ochiq savollar uchun moslik:
  acceptedAnswers?: string[];
  explanation: string;
  /**
   * AI tayyorlagan qadamma-qadam yechim (Markdown + LaTeX).
   *
   * `explanation` dan ALOHIDA saqlanadi: admin qo'lda yozgan izoh
   * o'rnini bosmasligi va ikkalasi yonma-yon yashashi kerak.
   */
  aiExplanation?: string;
  aiMeta?: AiExplanationMeta;
  points: number;
  hint?: string;
  /** Moslashtirish guruhi (33–35) identifikatori */
  matchingGroupId?: string;
  /** Moslashtirish guruhining umumiy ko'rsatmasi */
  matchingGroupInstruction?: Segment[];
  /** Moslashtirish guruhining umumiy sharti / matni / jadvali / rasmi */
  matchingGroupStem?: Segment[];
  /** Moslashtirish guruhining umumiy variantlari (A–F) */
  matchingGroupOptions?: { letter: string; content?: Segment[]; text: string }[];
  /** Moslashtirish kichik savoli raqami (masalan 33, 34, 35) */
  matchingSubNumber?: number;
  /** Moslashtirish kichik savoli sharti */
  matchingSubStem?: Segment[];
  /** Savol tegishli bo'lgan fan nomi (Blok testlar uchun) */
  subject?: string;
  /** Fan identifikatori (masalan: ona_tili, fan_1) */
  blockSubjectId?: string;
}

export interface Quiz {
  /** Server o‘quvchining topshirilgan natijasi mavjudligini belgilaydi. */
  qatnashgan?: boolean;
  id: string;
  /** O'quvchiga: shu testni biriktirgan uning o'z ustozi (server qo'shadi). */
  ustoz?: { ism: string } | null;
  /**
   * O'quvchiga: yopiq test nega ko'rinadi (server qo'shadi). Ochiq testda yo'q.
   * 'guruh' — uning guruhiga berilgan; 'shaxsiy' — faqat unga alohida.
   */
  kirish?: { turi: 'guruh' | 'shaxsiy'; guruhlar: string[] } | null;
  /** Admin katalogida: kimga ochiq ('public' — hammaga, 'selected' — tanlanganlarga). */
  audience?: 'public' | 'selected';
  title: string;
  description: string;
  subject: string;
  grade?: string; // Mo'ljallangan sinf (masalan: "9-sinf", "10-sinf", "Barcha sinflar")
  /** Eski testlar bilan moslik uchun; interfeysda tanlanmaydi. */
  difficulty?: DifficultyLevel;
  durationMinutes: number; // 0 for unlimited
  /**
   * Avtomatik yakunlanish vaqti (ISO).
   *
   * Belgilangan bo'lsa, tizim o'sha paytda testni yopadi va ochiq qolgan
   * urinishlarni belgilangan javoblari bo'yicha baholaydi. `null` — test
   * admin yakunlaguncha ochiq turadi.
   */
  endsAt?: string | null;
  /**
   * Boshlanish vaqti (ISO). Shungacha o'quvchi testni ochmaydi — kartada sanoq
   * turadi. Milliy sertifikat imtihonida boshlanish ham, tugash ham majburiy.
   */
  startsAt?: string | null;
  /**
   * Milliy sertifikat rejimi: "mashq" (mock) — tayyorgarlik uchun, vaqt ixtiyoriy;
   * "imtihon" — haqiqiy sinov, boshlanish va tugash vaqti majburiy.
   * Yozilmagan bo'lsa mashq (eski testlar).
   */
  milliyRejim?: 'mashq' | 'imtihon';
  /** Oddiy test: eski yozuvlar mashq, imtihon esa bir martalik. */
  oddiyRejim?: 'mashq' | 'imtihon';
  isFree?: boolean;
  /** Adminning sun'iy sinovi: sayt xabarlari qoladi, tashqi Telegram yuborilmaydi. */
  isSimulation?: boolean;
  questions: Question[];
  format?: 'multiple_choice' | 'open_ended' | 'mixed';
  author?: string; // Muallif / Tuzuvchi
  publishedBy?: string; // Chop qiluvchi
  isCustom?: boolean;
  createdAt?: string;
  updatedAt?: string;
  publishedAt?: string;
  closedAt?: string;
  /** Yakunlangan testning natijalari e'lon qilingan (milliy kalibrlash ham tayyor). */
  resultsAnnounced?: boolean;
  archivedAt?: string | null;
  /** Yo‘q bo‘lsa chop etilgan deb o‘qiladi (eski testlar). */
  status?: QuizStatus;
  /** O'qituvchi obunasi faol bo'lsa true, muddati o'tgan bo'lsa false */
  hasActiveSubscription?: boolean;
  /**
   * Word manba fayli — faqat adminga ko‘rinadi.
   *
   * Serverda alohida jadvalda saqlanadi va katalog javobida kelmaydi: base64
   * ko‘rinishida o‘nlab megabayt bo‘lishi mumkin. Import paytida shu yerda
   * bo‘ladi, keyin `hasSourceDocx` orqali mavjudligi bilinadi.
   */
  sourceDocx?: {
    fileName: string;
    dataUrl: string;
    uploadedAt: string;
  };
  /** Serverda manba fayl saqlanganmi (yuklab olish tugmasi uchun). */
  hasSourceDocx?: boolean;
  /**
   * Testning umumiy video yechimi (YouTube, Vimeo yoki https video fayl).
   * O'quvchiga test yopilgach, natija sahifasida ko'rsatiladi.
   */
  videoSolutionUrl?: string;
  /** Katalogda havolani ochmasdan video yechim borligini bildiradi. */
  hasVideoSolution?: boolean;
  /**
   * AI yechimi yozilgan savollar soni — katalog javobida serverda sanaladi
   * (savollar mazmuni katalogga kelmaydi). Kartochkadagi "AI" belgisi uchun.
   */
  aiCount?: number;
  /** Test turlari bo'yicha standart ballar sozlamasi */
  defaultPoints?: QuizDefaultPoints;
  /** Test formati/turi (standart, milliy sertifikat, blok test) */
  quizType?: QuizType;
  /** Blok test (DTM / BMBA) fanlari va mezonlari */
  blockSubjects?: BlockSubjectConfig[];
}

export type QuizType = 'standard' | 'milliy_sertifikat' | 'block_test';

export interface BlockSubjectConfig {
  id: string;
  name: string;
  isCompulsory: boolean;
  questionCount: number;
  pointsPerQuestion: number;
  startQuestionNumber?: number;
  endQuestionNumber?: number;
}

export interface QuizDefaultPoints {
  multipleChoice?: number;
  matching?: number;
  openSimple?: number;
  openCondition?: number;
}

export interface UserAnswer {
  questionId: string;
  type: QuestionType;
  selectedOption?: number; // For ABCD (0, 1, 2, 3)
  textAnswer?: string; // Umumiy yoki yakka ochiq javob
  conditionAnswers?: Record<string, string>; // Har bir shart (A, B...) uchun o'quvchi javobi
  conditionSolutions?: Record<string, string>; // Ustoz baholaydigan yozma ish: har bandning yechim bosqichlari
  solutionText?: string; // Bandsiz yozma ishning yechimi
  isFlagged?: boolean;
}

export interface ConditionEvaluation {
  conditionId: string;
  label: string;
  /** Test yakunlanmaganda server sarlavhani yubormaydi. */
  title?: string;
  titleContent?: Segment[];
  /** Javob berilgan-berilmagani (qulflangan natijada `userAnswer` o'rniga). */
  answered?: boolean;
  userAnswer?: string;
  correctAnswers?: string[];
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
  hint?: string;
}

export interface QuestionEvaluation {
  questionId: string;
  yozmaRaqam?: number;
  questionText: string;
  type: QuestionType;
  category?: QuestionCategory;
  points: number;
  earnedPoints: number;
  isCorrect: boolean;
  /**
   * Javob berilgan-berilmagani.
   *
   * Test yakunlanmaganda server savol tafsilotlarini yubormaydi, shuning
   * uchun matritsa "yechilmagan" holatini shu maydondan biladi.
   */
  answered?: boolean;
  userAnswerText: string;
  correctAnswerText: string;
  explanation: string;
  /** AI tahlil — test yakunlangach o'quvchiga ochiladi. */
  aiExplanation?: string;
  /** Yechimni ustoz qo'lda yozgan — "AI xato qilishi mumkin" ko'rsatilmaydi. */
  yechimQolda?: boolean;
  options?: string[];
  optionImages?: (string | undefined)[];
  selectedOption?: number;
  correctOptionIndex?: number;
  conditionEvaluations?: ConditionEvaluation[];
  imageUrl?: string;
  tableHtml?: string;
  content?: Segment[];
  optionContents?: Segment[][];
  explanationContent?: Segment[];
  matchingGroupId?: string;
  matchingGroupInstruction?: Segment[];
  matchingGroupStem?: Segment[];
  matchingGroupOptions?: { letter: string; content?: Segment[]; text: string }[];
  matchingSubNumber?: number;
  matchingSubStem?: Segment[];
  subject?: string;
  blockSubjectId?: string;
}

export interface SubjectResultSummary {
  subjectId: string;
  subjectName: string;
  isCompulsory: boolean;
  totalQuestions: number;
  correctAnswers: number;
  earnedPoints: number;
  maxPoints: number;
  percentage: number;
}

export interface QuizResult {
  quizType?: QuizType;
  milliyRejim?: 'mashq' | 'imtihon';
  oddiyRejim?: 'mashq' | 'imtihon';
  id: string;
  quizId: string;
  status?: 'completed';
  quizTitle: string;
  subject: string;
  quizGrade?: string; // Test mo'ljallangan sinf (masalan: 9-sinf)
  quizStatus?: QuizStatus; // Test holati: draft, published, closed
  answersReleased?: boolean;
  /** Mashqda hech bir urinish javob kaliti yoki savol bo‘yicha tahlilni ochmaydi. */
  mashqTahliliYopiq?: boolean;
  /** Milliy natijaning xom foizi va savol kesimidagi hisoblari ochilmaydi. */
  natijaFaqatRasch?: boolean;
  ikkinchiUrinishKerak?: boolean;
  correctCount?: number;
  wrongCount?: number;
  unansweredCount?: number;
  /** Ball va shaxsiy statistika ochiq, savol/yechim mashqi faol obuna talab qiladi. */
  mashqObunaKerak?: boolean;
  /**
   * Milliy sertifikat: natija hali e'lon qilinmagan (server ball, foiz va
   * javoblarni yubormaydi). Statistikaga kirmaydi.
   */
  natijaKutilmoqda?: boolean;
  /** Milliy sertifikatning rasmiy bali — e'londa admin hisoblaydi (api/_lib/rasch.ts). */
  rasch?: RaschNatija;
  yozma?: import('../api/_lib/yozmaMezon').YozmaNatija;
  /** Test yopilgach (yoki adminga) — testning video yechimi havolasi. */
  videoSolutionUrl?: string;
  studentName: string;
  studentUsername?: string;
  studentGroup?: string; // O'quvchining sinfi / guruhi (masalan: "9-A sinf", "10-B sinf")
  completedAt: string;
  timeSpentSeconds: number;
  /** Server hisobi bo‘yicha test uchun ajratilgan vaqt oshib ketgan. */
  overtime?: boolean;
  /** Brauzer ko‘rsatgan vaqt — server hisobi bilan solishtirish uchun. */
  clientTimeSpentSeconds?: number;
  totalQuestions: number;
  multipleChoiceTotal: number;
  multipleChoiceCorrect: number;
  openEndedTotal: number;
  openEndedCorrect: number;
  totalEarnedPoints: number;
  maxPoints: number;
  percentage: number;
  attemptNumber?: number;
  evaluations: QuestionEvaluation[];
  /** Blok test (DTM / BMBA) fanlar bo'yicha to'liq taqsimlangan natijalar */
  blockResults?: SubjectResultSummary[];
}

/**
 * Obuna tavsifi — serverdan tayyor holda keladi.
 *
 * Maydonlar `students.subscription_expires_at` va `subscription_plan`
 * ustunlaridan quriladi. Mijoz tomonda hisoblanmaydi va taxmin qilinmaydi:
 * o'quvchi paneli bilan admin ro'yxati bir xil sanani ko'rsatishi shart.
 * Obuna umuman berilmagan hisobda bu ob'ekt bo'lmaydi (`undefined`).
 */
export interface StudentSubscription {
  /** Oxirgi berilgan paket; eski yozuvlarda saqlanmagan bo'lishi mumkin. */
  plan: '1m' | '3m' | '6m' | '1y' | null;
  planName: string;
  status: 'active' | 'expiring' | 'expired';
  expiresAt: string; // ISO sana
  daysLeft: number;
}

export interface StudentAccount {
  id: string;
  lastLoginAt?: string | null;
  fullName: string;
  username: string; // Login
  password: string; // Parol
  group?: string; // Sinf yoki Guruh (masalan: 9-A)
  createdAt: string;
  status: 'active' | 'inactive';
  subscription?: StudentSubscription;
}

/**
 * Uch rol: `teacher` — platforma administratori (tarixiy nom),
 * `instructor` — fan o'qituvchisi, `student` — o'quvchi.
 */
export type UserRole = 'student' | 'teacher' | 'instructor';

/**
 * Fan o'qituvchisi hisobi — admin panelidagi ro'yxat uchun.
 *
 * O'quvchilardan farqli o'laroq guruhi yo'q: u o'ziga biriktirilgan
 * testlar orqali bog'lanadi, sinf orqali emas.
 */
export interface InstructorAccount {
  id: string;
  lastLoginAt?: string | null;
  fullName: string;
  username: string; // Login
  password: string; // Parol — adminga ochiq ko'rinadi
  subject?: string; // Fan (yorliq; huquq bermaydi)
  status: 'active' | 'inactive';
  createdAt: string;
  subscription?: StudentSubscription;
  /** Unga biriktirilgan testlar soni. */
  quizCount: number;
  /** Unga biriktirilgan o'quvchilar soni. */
  studentCount: number;
}

export interface AuthUser {
  id: string;
  fullName: string;
  username: string;
  role: UserRole;
  group?: string;
  /** O'qituvchining fani — faqat ko'rsatish uchun, huquq bermaydi. */
  subject?: string;
  avatarUrl?: string;
  subscription?: StudentSubscription;
  akkauntUlashKerak?: boolean;
  royxatKerak?: boolean;
  royxatMalumoti?: Partial<import('../shared/royxat').RoyxatMalumoti> & { tashqiIsm?: string };
  ulanganAkkauntlar?: { provayder: 'google' | 'telegram'; ism: string }[];
  mavjudRollar?: UserRole[];
  ustozArizasi?: { holat: 'pending' | 'approved' | 'rejected' | 'cancelled'; sabab?: string } | null;
}

export type RetakeRequestStatus = 'pending' | 'approved' | 'rejected' | 'used';

export interface RetakeRequest {
  id: string;
  quiz_id: string;
  quiz_title?: string;
  student_username: string;
  student_name: string;
  student_group?: string;
  status: RetakeRequestStatus;
  requested_at: string;
  requested_attempt?: number | null;
  reviewed_at?: string;
  reviewed_by?: string;
  note?: string;
}

export interface QuizAttemptStatus {
  quizId: string;
  attemptsCount: number;
  maxFreeAttempts: number;
  canAttempt: boolean;
  requiresRequest: boolean;
  hasPendingRequest: boolean;
  hasApprovedRequest: boolean;
  latestRequest?: RetakeRequest | null;
}

export type ActiveTab = 'dashboard' | 'catalog' | 'active_test' | 'results' | 'create_test' | 'history' | 'students' | 'groups' | 'instructors' | 'instructor_dashboard' | 'maintenance' | 'admin_analytics' | 'retake_requests' | 'test_preview' | 'my_requests' | 'online' | 'updates' | 'statistika' | 'kun_savoli' | 'landings' | 'reklama' | 'telegram_xabarlari';

export type AdminSortOption =
  | 'highest_score' // Umumiy eng yuqori ball bo'yicha (kamayish tartibida)
  | 'lowest_score' // Eng past ball bo'yicha
  | 'grade_asc' // Sinf bo'yicha (9-A, 9-B, 10-A...)
  | 'grade_desc' // Sinf bo'yicha teskari
  | 'time_spent' // Sarflangan vaqt bo'yicha (eng tezkor)
  | 'date_desc' // Eng so'nggi topshirilganlar
  | 'name_asc'; // O'quvchi F.I.SH bo'yicha (A-Z);


/** Testga biriktirilgan o'qituvchi — admin ko'rinishi uchun. */
export interface QuizAssignment {
  instructorId: string;
  fullName: string;
  username: string;
  subject: string | null;
}

/**
 * Guruh (sinf). A'zolari guruhga berilgan testni ko'radi, ustozlari esa shu
 * a'zolarning natijasini. Guruh o'chirilmaydi — arxivlanadi.
 */
export interface Guruh {
  id: string;
  name: string;
  subjectId: string | null;
  archivedAt: string | null;
  createdAt: string;
  studentIds: string[];
  instructorIds: string[];
  /** Nechta test shu guruhga berilgan. */
  quizCount: number;
}

/**
 * Test kimga ko'rinadi: `public` — hammaga; `selected` — faqat tanlangan
 * guruh a'zolari va alohida o'quvchilarga.
 */
export interface TestAuditoriyasi {
  audience: 'public' | 'selected';
  groupIds: string[];
  studentIds: string[];
}

/**
 * O'qituvchi kabinetining bo'limlari.
 *
 * Bitta joyda: ilgari to'rt faylda qo'lda takrorlangan edi va yangi bo'lim
 * qo'shilganda birortasi unutilsa, TypeScript buni ushlamasdi.
 */
export const INSTRUCTOR_SECTIONS = ['bosh_sahifa', 'testlarim', 'oquvchilarim', 'jonli'] as const;
export type InstructorSection = (typeof INSTRUCTOR_SECTIONS)[number];

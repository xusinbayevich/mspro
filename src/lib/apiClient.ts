import type {
  AuthUser,
  Guruh,
  InstructorAccount,
  QuestionCategory,
  TestAuditoriyasi,
  Quiz,
  QuizResult,
  QuizAssignment,
  QuizStatus,
  Segment,
  StudentAccount,
  SubCondition,
  UserAnswer,
} from "../types";
import { randomId } from "./randomId";
import { keshTozala } from "./sessionCache";
import { obunaBolaklab } from "./bolaklash";
import type { Bildirishnoma, TabrikJavobi } from '../typesBildirishnoma';

export const apiBildirishnomalar = () => api<{xabarlar: Bildirishnoma[]; oqilmagan: number}>('/api/notifications');
export const apiXabarOqildi = (ids?: string[]) => api<{ok:boolean}>('/api/notifications',{method:'POST',body:JSON.stringify(ids ? {amal:'oqildi',ids} : {amal:'hammasi'})});
export const apiTabrik = (resultId: string) => api<TabrikJavobi>('/api/notifications',{method:'POST',body:JSON.stringify({amal:'tabrik',resultId})});

// Bu faqat kesh avlodining ochiq belgisi; serverga huquq bermaydi. Sir HttpOnly cookieda.
export const SESSIYA_BELGISI_KALITI = 'xmath_session_marker';
const TOKEN_KEY = SESSIYA_BELGISI_KALITI;
try { localStorage.removeItem('xmath_api_token'); } catch { /* yopiq saqlash rejimi */ }
const API_TIMEOUT_MS = 15_000;
const sessiyaHolatlari = new Map<string, {
  revision: number;
  navbat: Promise<unknown>;
  ziddiyat?: ApiError;
  /** So'rov saqlangan bo'lishi mumkin, ammo tasdiq kelmagan. */
  tasdiqlanmagan?: Record<string, UserAnswer>[];
}>();

/** JSONB kalitlarni qayta tartiblaydi; bu javob o'zgarganini anglatmaydi. */
function tartibliQiymat(qiymat: unknown): unknown {
  if (Array.isArray(qiymat)) return qiymat.map(tartibliQiymat);
  if (qiymat && typeof qiymat === 'object') return Object.fromEntries(
    Object.entries(qiymat).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, tartibliQiymat(v)]),
  );
  return qiymat;
}

function javoblarBirXil(a: unknown, b: unknown): boolean {
  return JSON.stringify(tartibliQiymat(a)) === JSON.stringify(tartibliQiymat(b));
}

export function getApiToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setApiToken(token: string | null) {
  if (getApiToken() !== token) { keshTozala(); sessiyaHolatlari.clear(); }
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Server qaytargan xato — status va javob tanasi bilan.
 *
 * Oddiy `Error` da faqat matn qolar, obuna to'sig'i (402) esa aloqa
 * ma'lumotlarini ham yuboradi: ularni ko'rsatish uchun javob tanasi kerak.
 * `Error` dan meros olingani uchun `err.message` bilan ishlaydigan eski
 * kod o'zgarishsiz qolaveradi.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

async function api<T>(
  path: string,
  options: RequestInit & { auth?: boolean; timeoutMs?: number } = {},
): Promise<T> {
  const requestToken = getApiToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set('X-XMath-Client', 'web');

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), options.timeoutMs ?? API_TIMEOUT_MS);
  const externalSignal = options.signal;
  const abortFromExternalSignal = () => controller.abort();

  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", abortFromExternalSignal, { once: true });
  }

  let res: Response;
  try {
    res = await fetch(path, { ...options, credentials: 'same-origin', headers, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted && !externalSignal?.aborted) {
      throw new Error("Server javob bermadi. Internet aloqasini tekshirib, qayta urinib ko‘ring.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abortFromExternalSignal);
  }
  const data = await res.json().catch(() => ({}));
  if (options.auth !== false && getApiToken() !== requestToken) {
    throw new DOMException('Hisob almashdi; eski so‘rov javobi bekor qilindi.', 'AbortError');
  }
  if (res.status === 401 && requestToken && options.auth !== false && !path.startsWith('/api/auth/')) {
    // Hisob to'xtatilgan yoki parol almashgan bo'lishi mumkin — ilova sessiyani qayta tekshiradi.
    window.dispatchEvent(new Event('xmath:401'));
  }
  if (!res.ok) {
    const payload = data as Record<string, unknown>;
    const message =
      typeof payload.error === "string" && payload.error
        ? payload.error
        : res.status === 413
          ? "Fayl yoki test hajmi server chegarasidan oshdi (413). Rasmlar hajmini tekshiring."
          : `API xato (${res.status})`;
    throw new ApiError(message, res.status, payload);
  }
  return data as T;
}

export async function apiLogin(username: string, password: string, options?: { adminKorigi: true }) {
  const data = await api<{
    token: string | null;
    user: AuthUser;
  }>("/api/auth/login", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ username, password, ...(options?.adminKorigi ? { adminKorigi: true } : {}) }),
  });
  setApiToken(randomId());
  return data;
}

export async function apiValidateSession() {
  return api<{ user: AuthUser }>('/api/auth/session');
}
export type ParolHolati={ready:boolean;manzilRuxsat?:boolean;siteKey:string|null;contact:AdminContact};
export const apiParolHolati=()=>api<ParolHolati>('/api/auth/parol',{auth:false});
export const apiParolKod=(username:string,captchaToken:string)=>api<{requestId:string;message:string;resendAfter:number}>('/api/auth/parol',{method:'POST',auth:false,body:JSON.stringify({amal:'kod',username,captchaToken})});
export const apiParolTekshir=(requestId:string,code:string)=>api<{resetToken:string}>('/api/auth/parol',{method:'POST',auth:false,body:JSON.stringify({amal:'tekshir',requestId,code})});
export const apiParolSaqlash=(requestId:string,resetToken:string,password:string,confirmation:string)=>api<{ok:true;message:string}>('/api/auth/parol',{method:'POST',auth:false,body:JSON.stringify({amal:'saqlash',requestId,resetToken,password,confirmation})});

export const apiKirishProvayderlari = () => api<{ provayderlar: { nom: 'google' | 'telegram'; tayyor: boolean }[] }>('/api/auth/provayderlar', { auth: false });
/** Shaxsiy AI tushuntirish: obunaga sovg'a, natija bo'yicha saqlangan matnlar va bugungi limit. */
export type ShaxsiyHolat = { ochiq: boolean; kunlik: { limit: number; ishlatilgan: number }; tahlillar: Record<string, { matn: string; at: string }> };
export const apiShaxsiyTahlillar = (resultId: string) => api<ShaxsiyHolat>(`/api/ai/shaxsiy?resultId=${encodeURIComponent(resultId)}`);
export const apiShaxsiyAi = (resultId: string, questionId: string) => api<{ matn: string; kesh?: boolean }>('/api/ai/shaxsiy', { method: 'POST', body: JSON.stringify({ resultId, questionId }), timeoutMs: 245000 });
export type UstozArizasi = { id: string; holat: 'pending' | 'approved' | 'rejected' | 'cancelled'; data: { fullName: string; subject: string; contact: string; institution: string; sabab?: string } };
export const apiUstozArizalari = (sahifa = 1) => api<{ arizalar: UstozArizasi[]; sahifa: number; davomiBor: boolean }>(`/api/ustoz-arizalari?holat=pending&sahifa=${sahifa}`);


export const apiUstozArizasiniTekshir = (id: string, holat: 'approved' | 'rejected', sabab: string) => api('/api/ustoz-arizalari', { method: 'PATCH', body: JSON.stringify({ id, holat, sabab }) });




export const apiTashqiKirish = (provayder: 'google' | 'telegram', amal: 'login' | 'link') =>
  api<{ manzil: string }>(`/api/auth/${provayder}/boshlash`, { method: 'POST', auth: false, body: JSON.stringify({ amal }) });
export const apiTashqiUzish = (provayder: 'google' | 'telegram') =>
  api<{ uzildi: true }>('/api/auth/uzish', { method: 'POST', body: JSON.stringify({ provayder }) });
export const apiRoyxatHolati =() => api<{ malumot: Partial<import('../../shared/royxat').RoyxatMalumoti>; telefonTasdiqlandi: boolean }>('/api/auth/royxat');
export const apiBotHolati = () => api<{ulangan:boolean;bildirishnomalar:boolean}>('/api/auth/telegram-bot');
export const apiBotUlash = () => api<{manzil:string}>('/api/auth/telegram-bot',{method:'POST'});
export const apiRoyxatTelefon = (malumot: import('../../shared/royxat').RoyxatMalumoti) => api<{ manzil: string }>('/api/auth/royxat', { method: 'POST', body: JSON.stringify({ amal: 'telefon', malumot }) });
export async function apiRoyxatYakun(malumot: import('../../shared/royxat').RoyxatMalumoti) {
  const d = await api<{ user: AuthUser }>('/api/auth/royxat', { method: 'POST', body: JSON.stringify({ amal: 'yakunlash', malumot }) });
  setApiToken(randomId()); return d.user;
}
export async function apiTashqiKirishniYakunla() {
  const data = await api<{ ulandi?: boolean; user?: AuthUser }>('/api/auth/yakunlash', { method: 'POST', auth: false });
  if (data.user) setApiToken(randomId());
  return data.user || (await apiValidateSession()).user;
}

export async function apiLogout() {
  await api('/api/auth/logout', {method: 'POST'});
  setApiToken(null);
}

export async function apiReturnToAdmin() {
  const data = await api<{user: AuthUser}>('/api/auth/return', {method: 'POST'});
  setApiToken(randomId());
  return data;
}

export type BotNazoratJavobi = { qatorlar:import('../../shared/telegramXabar').BotNazoratQatori[];testlar:{id:string;title:string}[];tanlovlar:import('../../shared/telegramXabar').BotXabarTanlovi[];hisobBor:boolean;workerYoqilgan:boolean;keyingi:string|null };
export const apiBotNazorat = (q: {holat?:string;turi?:string;quizId?:string;cursor?:string}) => api<BotNazoratJavobi>('/api/telegram/nazorat?'+new URLSearchParams(q));
export const apiBotQayta = (id:string) => api('/api/telegram/nazorat',{method:'POST',body:JSON.stringify({amal:'qayta',id})});
export const apiBotTanlov = (quizId:string,turi:string,rejim:string) => api('/api/telegram/nazorat',{method:'PUT',body:JSON.stringify({quizId,turi,rejim})});
export const apiBotKanallar = () => api<{kanallar:import('../../shared/telegramObuna').BotKanal[]}>('/api/telegram/kanallar');
export const apiBotKanalSaqla = (nom:string,chatId:string,url:string) => api('/api/telegram/kanallar',{method:'POST',body:JSON.stringify({nom,chatId,url})});
export const apiBotKanalOchirish = (id:string) => api('/api/telegram/kanallar',{method:'DELETE',body:JSON.stringify({id})});
export const apiBotOmma = () => api<{xabarlar:import('../../shared/telegramBoshqaruv').OmmaXabar[]}>('/api/telegram/ommaviy');
export const apiBotOmmaKorish = (matn:string,auditoriya:string) => api<import('../../shared/telegramBoshqaruv').OmmaKorish>('/api/telegram/ommaviy',{method:'POST',body:JSON.stringify({amal:'korish',matn,auditoriya})});
export const apiBotOmmaAmal = (id:string,amal:'tasdiqlash'|'bekor') => api('/api/telegram/ommaviy',{method:'POST',body:JSON.stringify({amal,id})});

export async function apiFetchQuizzes(opts?: { publishedOnly?: boolean }) {
  const q = opts?.publishedOnly ? "?publishedOnly=1" : "";
  const data = await api<{ quizzes: Quiz[] }>(`/api/quizzes${q}`, {
    auth: true,
  });
  return data.quizzes || [];
}

/*
 * Test o'zgarganda kabinet keshi eskiradi.
 *
 * Tozalash aynan SHU YERDA, apiClient ichida turadi: chaqiruvchi tomonda
 * qilinsa, yangi joy qo'shilganda unutilib, ustoz eskirgan ro'yxatni
 * ko'rib qolardi.
 */
function kabinetKeshiniTozala() {
  keshTozala("kabinet:");
}

export async function apiSaveQuiz(quiz: Quiz) {
  const data = await api<{ quiz: Quiz }>("/api/quizzes", {
    method: "POST",
    body: JSON.stringify(quiz),
  });
  kabinetKeshiniTozala();
  return data.quiz;
}

export async function apiDeleteQuiz(id: string) {
  await api<{ ok: boolean }>(`/api/quizzes/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  kabinetKeshiniTozala();
}

export async function apiUpdateQuizStatus(quizId: string, status: QuizStatus) {
  /*
   * Yopishda server o'sha paytda ochiq turgan urinishlarni ham baholaydi va
   * nechtasi saqlanganini qaytaradi — admin buni ko'rishi kerak.
   */
  const javob = await api<{ quiz: Quiz; gradedSessions?: number }>(
    `/api/quizzes/${encodeURIComponent(quizId)}`,
    { method: "PATCH", body: JSON.stringify({ status }) },
  );
  // Yopilgan test kabinetda boshqacha ko'rinadi — ro'yxat eskirdi.
  kabinetKeshiniTozala();
  return javob;
}

/**
 * Word manba faylini serverdan oladi.
 *
 * Katalog javobida manba kelmaydi (u juda katta), shuning uchun admin
 * "Manba Word" tugmasini bosganda alohida so'rov yuboriladi.
 */
export async function apiFetchQuizSource(quizId: string) {
  const data = await api<{
    sourceDocx: { fileName: string; dataUrl: string; uploadedAt: string };
  }>(`/api/quizzes/${encodeURIComponent(quizId)}/source`);
  return data.sourceDocx;
}

export async function apiFetchResults(quizId?: string, options:{signal?:AbortSignal}={}) {
  const results: QuizResult[] = [];
  let cursor: string | null = null;
  const seen = new Set<string>();
  do {
    const query = new URLSearchParams();
    if (quizId) query.set('quizId', quizId);
    if (cursor) query.set('cursor', cursor);
    const data: { results: QuizResult[]; hasMore?: boolean; nextCursor?: string | null } = await api('/api/results?' + query,{signal:options.signal});
    results.push(...(data.results || []));
    cursor = data.hasMore ? data.nextCursor || null : null;
    if (data.hasMore && (!cursor || seen.has(cursor))) throw new Error('Natijalarning davomini yuklab bo‘lmadi. Qayta urinib ko‘ring.');
    if (cursor) seen.add(cursor);
  } while (cursor);
  return results;
}

/** Milliy sertifikat: Rasch hisobi — test davomida jonli taxminiy, "hisoblash"dan keyin muzlatilgan, e'londan keyin qotirilgan. Faqat admin. */
export type RaschHisobot = {
  holat?:'topshirish'|'yozma'|'tayyor'|'baholash'|'hisoblandi'|'bosh';
  yozmaKutilmoqda?:number;
  /** Ballar jonli (taxminiy) hisoblangan — har yangi natija bilan o'zgaradi. */
  jonli?: boolean;
  quiz: { id: string; title: string | null; status: string; savollar: number; rasmiySavollar: number };
  elon: { at: string; by: string } | null;
  hisob?: { at: string; by: string; eskirgan: boolean } | null;
  olchov: { ortacha: number; tafovut: number; qatnashchilar: number; bandlar: number; taxminiy: boolean; shkala?:import('../../api/_lib/rasch').RaschShkala; tayanch?: { manba: string; qatnashchilar?: number | null } };
  qatorlar: {
    resultId: string;
    ism: string;
    guruh: string;
    urinish: number;
    songgi: boolean;
    vaqt: string;
    foiz: number;
    xomBall: number;
    maxBall: number;
    rasch: NonNullable<QuizResult["rasch"]> | null;
    yozma?: QuizResult['yozma'] | null;
  }[];
};

export function apiFetchRasch(quizId: string) {
  return api<RaschHisobot>(`/api/rasch?quizId=${encodeURIComponent(quizId)}`);
}

/** `hisobla` — aniq natijani hisoblab muzlatadi (o'quvchiga ko'rinmaydi); `elon` — muzlatilgan hisobni e'lon qiladi. */
export function apiElonRasch(quizId: string, amal: 'hisobla' | 'elon' = 'elon') {
  return api<{ ok: boolean; qatnashchilar: number; taxminiy: boolean }>("/api/rasch", {
    method: "POST",
    body: JSON.stringify({ quizId, amal }),
  });
}

export type YozmaIshQatori = {
  id: string; result_id: string; question_id: string; raqam: number; maksimal: number;
  ball: number | null; rasmlar_soni: number; attempt_number: number; ism: string; guruh: string;
  baholagan: string | null; baholangan_at: string | null; qotirilgan: boolean;
  javob_bor?:boolean;
  avtomatik_ball?:number|null;
};
export function apiYozmaIshlar(quizId: string) {
  return api<{ mezon: import('../../api/_lib/yozmaMezon').YozmaMezon; ishlar: YozmaIshQatori[] }>(`/api/yozma-ish?quizId=${encodeURIComponent(quizId)}`);
}
export function apiYozmaRasmlar(ishId: string) {
  return api<{ rasmlar: string[];tekshiruv?:import('../../api/_lib/yozmaJavob').YozmaTekshiruv;
    baholash?:import('../../api/_lib/yozmaBandBaho').YozmaBaholashAsosi;bandBaholari?:import('../../api/_lib/yozmaBandBaho').YozmaBandBahosi|null;
    rubrika?:import('../../api/_lib/yozmaRubrika').RubrikaHolati;topshiriq?:import('../types').Question }>(`/api/yozma-ish?ishId=${encodeURIComponent(ishId)}`);
}
export function apiYozmaQoralama(quizId: string) {
  return api<{ ishlar: { question_id: string; rasmlar: string[] }[] }>(`/api/yozma-ish?quizId=${encodeURIComponent(quizId)}`);
}
export function apiYozmaYukla(quizId: string, questionId: string, rasmlar: string[]) {
  return api<{ ok: boolean }>('/api/yozma-ish', { method: 'PUT', body: JSON.stringify({ quizId, questionId, rasmlar }), timeoutMs: 60000 });
}
export function apiYozmaBahola(ishId: string, baho: number | import('../../api/_lib/yozmaBandBaho').YozmaBandKiritish[],mezonId?:string) {
  return api<{ ok: boolean }>('/api/yozma-ish', { method: 'PATCH', body: JSON.stringify({ ishId,mezonId, ...(Array.isArray(baho)?{bandlar:baho}:{ball:baho}) }) });
}
export function apiYozmaMezonSaqlash(ishId:string,turi:import('../../api/_lib/yozmaRubrika').RubrikaTuri,bandlar:import('../../api/_lib/yozmaRubrika').RubrikaBand[]){
  return api<{ok:boolean;mezon:import('../../api/_lib/yozmaRubrika').YozmaRubrika}>('/api/yozma-ish',{method:'PATCH',body:JSON.stringify({ishId,amal:'mezon',turi,bandlar})});
}

/** O‘quvchi yechib bo‘lgan testlar ro‘yxati va urinishlar soni (o‘z tokeni bilan). */
export async function apiFetchAttemptedQuizIds() {
  const data = await api<{ quizIds: string[]; attemptsMap?: Record<string, number> }>("/api/results?mine=1");
  return data.quizIds || [];
}

/** Admin: har test bo'yicha barcha o'quvchilarning jami urinishlari. */
export async function apiFetchJamiUrinishlar() {
  return (await api<{ attemptsMap: Record<string, number> }>("/api/results?jami=1")).attemptsMap || {};
}

export async function apiFetchMyAttemptsInfo() {
  const data = await api<{ quizIds: string[]; attemptsMap?: Record<string, number> }>("/api/results?mine=1");
  return {
    quizIds: data.quizIds || [],
    attemptsMap: data.attemptsMap || {},
  };
}

/**
 * Test sessiyasini ochadi — boshlanish vaqti serverda qayd qilinadi.
 *
 * Qaytgan `remainingSeconds` brauzerdagi taymer uchun boshlang‘ich qiymat
 * bo‘ladi: sahifa yangilansa ham vaqt serverdagi yozuvdan hisoblanadi.
 */
export type QuizSession = {
  revision: number;
  startedAt: string;
  /** Testning joriy tugash vaqti — faqat saqlash (PATCH) javobida keladi. */
  endsAt?: string | null;
  elapsedSeconds: number;
  remainingSeconds: number;
  durationMinutes: number;
  attemptNumber: number;
  /** O'quvchi to'xtagan savol. */
  currentIndex: number;
  /** Serverda saqlangan javoblar. */
  answers: Record<string, UserAnswer>;
  resumed: boolean;
  /** Vaqt tugagan — darhol topshirish kerak. */
  expired: boolean;
};

export async function apiStartQuizSession(quizId: string) {
  // Chiqishdagi oxirgi saqlash tugamasdan qayta ochish eski versiyani olmasin.
  await sessiyaHolatlari.get(quizId)?.navbat.catch(() => {});
  const session = await api<QuizSession>("/api/sessions", {
    method: "POST",
    body: JSON.stringify({ quizId }),
  });
  sessiyaHolatlari.set(quizId, { revision: session.revision, navbat: Promise.resolve() });
  return session;
}

/** Server holatini qabul qilish yoki foydalanuvchi tanlagan yarashtirishdan oldingi nuqta. */
export function apiResolveSessionConflict(quizId: string, session: QuizSession) {
  sessiyaHolatlari.set(quizId, { revision: session.revision, navbat: Promise.resolve() });
}

/** Topshirilmagan (davom ettirish mumkin bo'lgan) sessiya — katalog uchun. */
export type OpenQuizSession = Omit<QuizSession, "answers" | "resumed"> & {
  quizId: string;
  answeredCount: number;
};

/** O'quvchining ochiq sessiyalari: "Davom ettirish" va avtomatik qaytish uchun. */
export async function apiFetchOpenSessions() {
  const data = await api<{ sessions: OpenQuizSession[] }>("/api/sessions");
  return data.sessions;
}

/**
 * Davom etayotgan sessiyani saqlaydi.
 *
 * Har chaqiruvda sarflangan vaqt serverda o'sadi, javoblar esa yangilanadi.
 * Shu tariqa brauzer yopilib qolsa ham yechilgan ish serverda qoladi va
 * boshqa qurilmadan davom ettirish mumkin bo'ladi.
 */
export async function apiSaveQuizSession(
  quizId: string,
  answers: Record<string, UserAnswer>,
  currentIndex: number,
) {
  const holat = sessiyaHolatlari.get(quizId);
  if (!holat) throw new ApiError('Sessiyani qayta oching.', 428, {});
  const nusxa = JSON.parse(JSON.stringify(answers)) as Record<string, UserAnswer>;
  const sorov = holat.navbat.catch(() => {}).then(async () => {
    if (holat.ziddiyat) throw holat.ziddiyat;
    let qaytaUrinildi = false;
    for (;;) {
      try {
        const session = await api<QuizSession>('/api/sessions', {
          method: 'PATCH', body: JSON.stringify({ quizId, answers: nusxa, currentIndex, revision: holat.revision }),
        });
        holat.revision = session.revision;
        delete holat.tasdiqlanmagan;
        return session;
      } catch (err) {
        if (err instanceof ApiError && err.status === 409 && err.data.sessionConflict) {
          const server = err.data.session as QuizSession | undefined;
          if (server && Number.isSafeInteger(server.revision) && server.answers) {
            if (javoblarBirXil(server.answers, nusxa)) {
              // Tasdiq yo'qolgan bo'lsa ham aynan shu javob allaqachon saqlangan.
              holat.revision = server.revision;
              delete holat.tasdiqlanmagan;
              return server;
            }
            if (!qaytaUrinildi && holat.tasdiqlanmagan?.some(javob => javoblarBirXil(server.answers, javob))) {
              // Faqat o'zimiz yuborgan nusxa tanilsa yangi tanlovni bir marta qayta yuboramiz.
              holat.revision = server.revision;
              delete holat.tasdiqlanmagan;
              qaytaUrinildi = true;
              continue;
            }
          }
          holat.ziddiyat = err;
          window.dispatchEvent(new CustomEvent('xmath:sessiya-ziddiyati', { detail: { quizId, session: err.data.session } }));
        } else if (!(err instanceof ApiError)) {
          holat.tasdiqlanmagan = [...(holat.tasdiqlanmagan || []), nusxa].slice(-5);
        }
        throw err;
      }
    }
  });
  holat.navbat = sorov;
  return sorov;
}

/**
 * Testni topshiradi. Ball serverda hisoblanadi — client faqat javoblarni
 * yuboradi, natijani server qaytaradi.
 */
export async function apiSubmitQuiz(
  quizId: string,
  answers: Record<string, UserAnswer>,
  timeSpentSeconds: number,
) {
  const storageKey = `xmath_submit_${quizId}`;
  let idempotencyKey = "";
  try {
    idempotencyKey = sessionStorage.getItem(storageKey) || randomId();
    sessionStorage.setItem(storageKey, idempotencyKey);
  } catch {
    idempotencyKey = randomId();
  }

  const response = await api<{
    result: QuizResult;
    alreadySubmitted?: boolean;
    attemptNumber?: number;
  }>("/api/results", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ quizId, answers, timeSpentSeconds }),
  });

  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    // sessionStorage mavjud bo'lmasa server-side idempotency baribir ishlaydi.
  }
  return response;
}

export async function apiFetchStudents() {
  const data = await api<{ students: StudentAccount[] }>("/api/students");
  return data.students || [];
}

/**
 * O'quvchilarni saqlaydi.
 *
 * Ilgari o'chirilgan login qayta ishlatilmoqchi bo'lsa server 409 qaytaradi —
 * admin tasdiqlagach `force: true` bilan qayta yuboriladi.
 */
export async function apiSaveStudents(students: StudentAccount[], force = false) {
  const data = await api<{ students: StudentAccount[] }>("/api/students", {
    method: "POST",
    body: JSON.stringify({ students, force }),
  });
  return data.students || [];
}

export async function apiDeleteStudent(id: string) {
  const data = await api<{ students: StudentAccount[] }>(
    `/api/students?id=${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
  return data.students || [];
}

export async function apiDeleteStudentsBulk(ids: string[]) {
  const data = await api<{ students: StudentAccount[] }>("/api/students", {
    method: "DELETE",
    body: JSON.stringify({ ids }),
  });
  return data.students || [];
}

export async function apiDeleteAllStudents() {
  const data = await api<{ students: StudentAccount[] }>("/api/students?all=true", {
    method: "DELETE",
  });
  return data.students || [];
}

/* =========================================================
   QAYTA YECHISH (RETAKE) SO'ROVLARI VA URINISH TIZIMI
   ========================================================= */

export async function apiCheckQuizRetake(quizId: string) {
  return api<{
    quizId: string;
    attemptsCount: number;
    maxFreeAttempts: number;
    canAttempt: boolean;
    requiresRequest: boolean;
    hasPendingRequest: boolean;
    hasApprovedRequest: boolean;
    latestRequest?: import("../types").RetakeRequest | null;
  }>(`/api/retakes?checkQuiz=${encodeURIComponent(quizId)}`);
}

export async function apiFetchRetakeRequests() {
  const data = await api<{ requests: import("../types").RetakeRequest[] }>("/api/retakes");
  return data.requests || [];
}

export async function apiSendRetakeRequest(quizId: string, note?: string) {
  return api<{
    ok?: boolean;
    message: string;
    requestId?: string;
    status?: string;
    canAttemptDirectly?: boolean;
  }>("/api/retakes", {
    method: "POST",
    body: JSON.stringify({ quizId, note }),
  });
}

export async function apiReviewRetakeRequest(
  id: string,
  status: "approved" | "rejected",
  note?: string,
) {
  return api<{ ok: boolean; id: string; status: string }>("/api/retakes", {
    method: "PATCH",
    body: JSON.stringify({ id, status, note }),
  });
}

export async function apiDeleteRetakeRequest(id: string) {
  return api<{ ok: boolean }>(`/api/retakes?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/** Admin bilan bog'lanish yo'llari — to'siq sahifalarida ko'rsatiladi. */
export type AdminContact = {
  phone: string;
  telegram: string;
};

export type MaintenanceInfo = {
  enabled: boolean;
  message: string;
  contact: AdminContact;
  /** Joriy foydalanuvchi rejim davomida ishlay oladimi. */
  allowed: boolean;
  /** Faqat admin javobida keladi. */
  testStudent?: string | null;
};

/**
 * Rekonstruksiya rejimi holati.
 *
 * Sayt ochilganda birinchi so'rovlardan biri shu bo'ladi, shuning uchun u
 * tokensiz ham ishlaydi va xato bo'lsa rejim o'chiq deb hisoblanadi: holatni
 * o'qib bo'lmagani uchun platformani yopib qo'yish nosozlikdan qimmatroq.
 */
export async function apiFetchMaintenance() {
  return api<MaintenanceInfo>("/api/maintenance");
}

export async function apiSetMaintenance(enabled: boolean, message: string) {
  return api<MaintenanceInfo & { since: string | null }>("/api/maintenance", {
    method: "PUT",
    body: JSON.stringify({ enabled, message }),
  });
}

/** Obuna paketi: `1m`, `3m`, `6m`, `1y`. */
export type SubscriptionPlanId = '1m' | '3m' | '6m' | '1y';

/** Server chegaralari — api/students/subscription.ts va api/instructors/subscription.ts. */
const OQUVCHI_OBUNA_BOLAGI = 200;
const USTOZ_OBUNA_BOLAGI = 100;

/**
 * Tanlangan o'quvchilarning obunasini uzaytiradi.
 *
 * Muddati tugamaganlarga kunlar qolgan muddat ustiga qo'shiladi, tugaganlarga
 * esa bugundan boshlab hisoblanadi — hisobni server qiladi.
 */
export async function apiExtendSubscription(
  usernames: string[],
  plan: SubscriptionPlanId,
) {
  return obunaBolaklab(usernames, OQUVCHI_OBUNA_BOLAGI, (qism) =>
    api<{
      ok: boolean;
      updated: { username: string; expiresAt: string | null }[];
      notFound: string[];
    }>("/api/students/subscription", {
      method: "PUT",
      body: JSON.stringify({ usernames: qism, plan }),
    }),
  );
}

/** Obunani aniq sanaga qo'yadi; `null` — obunani olib tashlaydi. */
export async function apiSetSubscriptionDate(usernames: string[], expiresAt: string | null) {
  return obunaBolaklab(usernames, OQUVCHI_OBUNA_BOLAGI, (qism) =>
    api<{ ok: boolean; updated: { username: string; expiresAt: string | null }[] }>(
      "/api/students/subscription",
      { method: "PUT", body: JSON.stringify({ usernames: qism, expiresAt }) },
    ),
  );
}

/** Login va/yoki parolni almashtiradi. Bo'sh maydon o'zgarishsiz qoladi. */
export async function apiUpdateCredentials(
  id: string,
  changes: { username?: string; password?: string; group?: string },
) {
  return api<{
    ok: boolean;
    username: string;
    usernameChanged: boolean;
    passwordChanged: boolean;
    group: string | null;
    groupChanged: boolean;
  }>("/api/students/credentials", {
    method: "PUT",
    body: JSON.stringify({ id, ...changes }),
  });
}

export type AttemptSummary = {
  quizId: string;
  title: string;
  attempts: number;
  lastAttempt: string;
};

/** O'quvchining qaysi testda nechta urinishi borligi. */
export async function apiFetchStudentAttempts(username: string) {
  return api<{ username: string; quizzes: AttemptSummary[]; total: number }>(
    `/api/students/attempts?username=${encodeURIComponent(username)}`,
  );
}

/** Urinishlarni o'chiradi. `quizId` berilmasa — barcha testlar bo'yicha. */
export async function apiResetStudentAttempts(username: string, quizId?: string) {
  return api<{ ok: boolean; deletedAttempts: number }>("/api/students/attempts", {
    method: "DELETE",
    body: JSON.stringify(quizId ? { username, quizId } : { username }),
  });
}

/**
 * Bitta testni savollari bilan to'liq oladi.
 *
 * Katalog so'rovi endi faqat sarlavha va savollar sonini qaytaradi, chunki
 * savollardagi rasmlar bilan birga u 3.7 MB ga yetib, sahifa ochilishini
 * bir necha soniyaga cho'zardi. To'liq test aynan kerak bo'lganda —
 * yechish yoki tahrirlash oldidan — shu yerdan olinadi.
 */
export async function apiFetchQuiz(quizId: string) {
  const data = await api<{ quiz: Quiz }>(`/api/quizzes/${encodeURIComponent(quizId)}`);
  return data.quiz;
}

/* ── O'qituvchilar (admin uchun) ─────────────────────────────────────────── */

/**
 * O'qituvchilar ro'yxati.
 *
 * Parol ochiq keladi — admin uni o'quvchiga aytishi kerak bo'lgani kabi
 * ustozga ham aytadi. Bazada esa u shifrlangan holda yotadi.
 */
export async function apiFetchInstructors() {
  const data = await api<{ instructors: InstructorAccount[] }>("/api/instructors");
  return data.instructors;
}

/** Yangi o'qituvchi qo'shadi yoki mavjudini tahrirlaydi. */
export async function apiSaveInstructor(instructor: {
  id: string;
  fullName: string;
  username: string;
  password?: string;
  subject?: string;
  status?: "active" | "inactive";
}) {
  const data = await api<{ ok: boolean; instructors: InstructorAccount[] }>(
    "/api/instructors",
    { method: "POST", body: JSON.stringify(instructor) },
  );
  return data.instructors;
}

export async function apiDeleteInstructor(id: string) {
  const data = await api<{ ok: boolean; instructors: InstructorAccount[] }>(
    `/api/instructors?id=${encodeURIComponent(id)}`,
    { method: "DELETE" },
  );
  return data.instructors;
}

/** O'qituvchi obunasini paket bo'yicha uzaytiradi. */
export async function apiExtendInstructorSubscription(
  usernames: string[],
  plan: SubscriptionPlanId,
) {
  return obunaBolaklab(usernames, USTOZ_OBUNA_BOLAGI, (qism) =>
    api<{ ok: boolean; updated: { username: string }[]; notFound: string[] }>(
      "/api/instructors/subscription",
      { method: "PUT", body: JSON.stringify({ usernames: qism, plan }) },
    ),
  );
}

/** O'qituvchi obunasini olib tashlaydi (yoki aniq sanaga qo'yadi). */
export async function apiSetInstructorSubscriptionDate(
  usernames: string[],
  expiresAt: string | null,
) {
  return obunaBolaklab(usernames, USTOZ_OBUNA_BOLAGI, (qism) =>
    api<{ ok: boolean; updated: { username: string }[] }>(
      "/api/instructors/subscription",
      { method: "PUT", body: JSON.stringify({ usernames: qism, expiresAt }) },
    ),
  );
}

/* ── Testni o'qituvchiga biriktirish ─────────────────────────────────────── */

/**
 * Barcha biriktirishlar xaritasi: `quizId` → o'qituvchilar.
 *
 * Katalog so'roviga qo'shilmadi — u hajm uchun alohida optimallashtirilgan.
 */
export async function apiFetchAssignments() {
  const data = await api<{ assignments: Record<string, QuizAssignment[]> }>(
    "/api/quizzes/assign",
  );
  return data.assignments;
}

/** Testga biriktirilgan o'qituvchilar ro'yxatini butunlay almashtiradi. */
export async function apiAssignInstructors(quizId: string, instructorIds: string[]) {
  const data = await api<{ ok: boolean; instructors: QuizAssignment[] }>(
    "/api/quizzes/assign",
    { method: "PUT", body: JSON.stringify({ quizId, instructorIds }) },
  );
  // Biriktirish o'zgardi — ustozning testlar ro'yxati ham o'zgaradi.
  kabinetKeshiniTozala();
  return data.instructors;
}

/* ── Guruhlar va testni kimga berish ─────────────────────────────────── */

/** Oldingi ustozlarni saqlab, barchasiga tanlangan ustozlarni qo‘shadi. */
export async function apiAssignInstructorsBulk(quizIds: string[], instructorIds: string[]) {
  const data = await api<{ assignments: Record<string, QuizAssignment[]> }>('/api/quizzes/assign', {
    method: 'PUT', body: JSON.stringify({ quizIds, instructorIds }),
  });
  kabinetKeshiniTozala();
  return data.assignments;
}

/** Auditoriya butun paketda bir tranzaksiya bilan almashtiriladi. */
export async function apiSetQuizAudiences(quizIds: string[], a: TestAuditoriyasi) {
  const data = await api<{ quizIds: string[] } & TestAuditoriyasi>('/api/quizzes/audience', {
    method: 'PUT', body: JSON.stringify({ quizIds, ...a }),
  });
  kabinetKeshiniTozala();
  return Object.fromEntries(data.quizIds.map(id => [id, { audience: data.audience, groupIds: data.groupIds, studentIds: data.studentIds }])) as Record<string, TestAuditoriyasi>;
}

/** Guruhlar ro'yxati (a'zolar va ustozlar id'lari bilan). */
export async function apiFetchGroups(archived = false) {
  const data = await api<{ groups: Guruh[] }>(`/api/groups${archived ? "?archived=1" : ""}`);
  return data.groups;
}

export async function apiCreateGroup(name: string) {
  return api<{ ok: boolean; id: string; name: string }>("/api/groups", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

/**
 * Guruhni yangilash. Berilgan ro'yxat (a'zolar yoki ustozlar) butunlay
 * almashtiriladi, berilmagani tegilmaydi. addStudentIds esa mavjud a’zolarni
 * saqlab, serverda atomar qo‘shadi; replacement maydonlari bilan aralashtirilmaydi.
 */
export async function apiUpdateGroup(o: {
  id: string;
  name?: string;
  studentIds?: string[];
  addStudentIds?: string[];
  instructorIds?: string[];
  archived?: boolean;
}) {
  const data = await api<{ ok: boolean; id: string; studentIds?: string[]; added?: number }>("/api/groups", {
    method: "PATCH",
    body: JSON.stringify(o),
  });
  // Guruh ustozlari o'zgarsa, ustoz kabinetidagi ro'yxat ham o'zgaradi.
  kabinetKeshiniTozala();
  return data;
}

/** Yopiq testlar xaritasi: `quizId` → auditoriya. Ochiq testlar kirmaydi. */
export async function apiFetchAudiences() {
  const data = await api<{ audiences: Record<string, TestAuditoriyasi> }>("/api/quizzes/audience");
  return data.audiences;
}

/** Test kimga ko'rinishini saqlaydi. */
export async function apiSetQuizAudience(quizId: string, a: TestAuditoriyasi) {
  const data = await api<{ ok: boolean } & TestAuditoriyasi>("/api/quizzes/audience", {
    method: "PUT",
    body: JSON.stringify({ quizId, ...a }),
  });
  return { audience: data.audience, groupIds: data.groupIds, studentIds: data.studentIds } as TestAuditoriyasi;
}

/* ── Arxiv ───────────────────────────────────────────────────────────── */

export type ArchivedQuiz = {
  id: string;
  title: string;
  status: QuizStatus;
  archivedAt: string | null;
} & Pick<Quiz, 'subject' | 'quizType' | 'blockSubjects' | 'milliyRejim' | 'createdAt' | 'updatedAt' | 'isFree' | 'audience'>;

/**
 * Testni arxivlash yoki arxivdan qaytarish — faqat admin.
 *
 * Testning `status` i (ochiq / yakunlangan / qoralama) o'zgarmaydi:
 * arxivdan qaytgan test qanday bo'lsa, shundayligicha qaytadi.
 */
export async function apiSetQuizArchived(quizId: string, archived: boolean) {
  const javob = await api<{ quiz: ArchivedQuiz; message: string }>("/api/quizzes/archive", {
    method: "PUT",
    body: JSON.stringify({ quizId, archived }),
  });
  // Test faol ro'yxatdan arxivga (yoki teskarisiga) ko'chdi.
  kabinetKeshiniTozala();
  return javob;
}

/** Arxivdagi testlar ro'yxati (admin). */
export async function apiFetchArchivedQuizzes() {
  const data = await api<{ quizzes: ArchivedQuiz[] }>("/api/quizzes/archive");
  return data.quizzes;
}

/* ── O'quvchini o'qituvchiga biriktirish (admin) ─────────────────────────── */

/**
 * Biriktirilganlar soni — har bir o'qituvchi uchun.
 *
 * Ro'yxat ekrani buni bir marta oladi; har qator uchun alohida so'rov
 * yuborilmaydi.
 */
export async function apiFetchInstructorStudentCounts() {
  const data = await api<{ counts: Record<string, number> }>("/api/instructors/students");
  return data.counts;
}

/** Bitta o'qituvchiga biriktirilgan o'quvchilarning id lari. */
export async function apiFetchInstructorStudents(instructorId: string) {
  const data = await api<{ instructorId: string; studentIds: string[] }>(
    `/api/instructors/students?instructorId=${encodeURIComponent(instructorId)}`,
  );
  return data.studentIds;
}

/**
 * Biriktirilganlar ro'yxatini butunlay almashtiradi.
 *
 * Biriktirish o'quvchining test yechishiga ta'sir qilmaydi — u barcha ochiq
 * testlarni avvalgidek yechaveradi.
 */
export async function apiAssignStudentsToInstructor(
  instructorId: string,
  studentIds: string[],
) {
  const data = await api<{
    ok: boolean;
    instructorId: string;
    studentIds: string[];
    skipped: number;
    counts: Record<string, number>;
  }>("/api/instructors/students", {
    method: "PUT",
    body: JSON.stringify({ instructorId, studentIds }),
  });
  // Ustoz kabinetidagi o'quvchilar ro'yxati o'zgardi.
  kabinetKeshiniTozala();
  return data;
}

/* ── O'qituvchi kabineti ─────────────────────────────────────────────────── */

export type InstructorQuiz = {
  id: string;
  title: string;
  description?: string;
  quizType?: Quiz['quizType'];
  blockSubjects?: Quiz['blockSubjects'];
  milliyRejim?: Quiz['milliyRejim'];
  subject?: string;
  grade?: string;
  status?: QuizStatus;
  endsAt?: string | null;
  /** Arxivlash vaqti; `null` — test faol. */
  archivedAt?: string | null;
  durationMinutes?: number;
  questionCount: number;
  mcCount?: number;
  openCount?: number;
  difficulty?: string;
  solvers: number;
  attempts: number;
  avgPercentage: number | null;
};

export type InstructorResultRow = {
  id: string;
  quizType?: string;
  natijaKutilmoqda?: boolean;
  yozma?:QuizResult['yozma'];
  rasch?: Pick<NonNullable<QuizResult['rasch']>,'ball'|'daraja'|'shkala'|'taxminiy'|'sabab'> | null;
  /** Umumiy ko'rinishda qaysi testniki ekani; bitta test so'ralganda bo'lmaydi. */
  quizId?: string;
  quizTitle?: string;
  /** Umumiy ko'rinishda: o'quvchi paneli kaliti (login hash). */
  studentKey?: string;
  studentName: string;
  studentGroup: string | null;
  completedAt: string;
  timeSpentSeconds: number;
  totalEarnedPoints: number;
  maxPoints: number;
  percentage: number;
  attemptNumber: number;
  autoClosed: boolean;
};

export type QuestionAnalysis = {
  questionId: string;
  questionText: string;
  order: number;
  answered: number;
  correct: number;
  correctPercent: number;
  difficulty?: 'hard' | 'medium' | 'easy';
  topWrongOption: { label: string; text: string; count: number } | null;
  optionsBreakdown?: {
    label: string;
    text: string;
    count: number;
    percent: number;
    isCorrect: boolean;
  }[];
  wrongStudents?: {
    studentName: string;
    studentGroup?: string;
    selectedLabel?: string;
  }[];
  correctStudents?: {
    studentName: string;
    studentGroup?: string;
  }[];
  imageUrl?: string;
};

/** O'qituvchiga biriktirilgan testlar ro'yxati. */
/**
 * Kabinet testlari.
 *
 * `arxiv` — arxivga olingan testlar ro'yxati. Ular asosiy ro'yxatdan
 * chiqib ketadi, lekin natijalari va savollar tahlili saqlanadi.
 */
export async function apiFetchInstructorQuizzes(arxiv = false) {
  const data = await api<{ quizzes: InstructorQuiz[] }>(
    arxiv ? "/api/instructor/quizzes?archived=1" : "/api/instructor/quizzes",
  );
  return data.quizzes;
}

/** Bitta test — savollari bilan (tahlilda savol matni kerak). */
export async function apiFetchInstructorQuiz(quizId: string) {
  const data = await api<{ quiz: Quiz }>(
    `/api/instructor/quizzes?quizId=${encodeURIComponent(quizId)}`,
  );
  return data.quiz;
}

/** Testni shaxsiy arxivga olish yoki arxivdan qaytarish. */
export async function apiToggleInstructorQuizArchive(quizId: string, archived: boolean) {
  return api<{ quizId: string; archived: boolean; message: string }>('/api/instructor/quizzes', {
    method: 'PUT',
    body: JSON.stringify({ quizId, archived }),
  });
}

/** Ustozning barcha biriktirilgan testlari bo'yicha o'quvchilar kesimi. */
export type InstructorStudentRow = {
  studentKey: string;
  studentName: string;
  studentGroup: string | null;
  /** Nechta HAR XIL testni topshirgan. */
  quizCount: number;
  attempts: number;
  avgPercentage: number;
  bestPercentage: number;
  /** Hali bitta ham urinish bo'lmasa `null`. */
  lastActivity: string | null;
  /** Ustozga qo'lda biriktirilgan. */
  assigned?: boolean;
  /** Biriktirilgan, lekin hali hech narsa topshirmagan. */
  pending?: boolean;
};

/** Test bo'yicha natijalar va savollar tahlili. */
/** Ball oralig'i va unga tushgan o'quvchilar soni. */
export type ScoreBand = {
  label: string;
  min: number;
  max: number;
  count: number;
};

/** Sinf kesimi: nechta o'quvchi topshirgan, o'rtacha ball va sifat/o'zlashtirish toifalari. */
export type ClassBreakdown = {
  name: string;
  solvers: number;
  avgPercentage: number;
  highestPercentage?: number;
  lowestPercentage?: number;
  passRate?: number;
  qualityRate?: number;
  categories?: {
    excellent: number;
    good: number;
    satisfactory: number;
    fail: number;
  };
};

/** Testga mo'ljallangan, lekin hali topshirmagan o'quvchi. */
export type PendingStudent = {
  name: string;
  group: string | null;
  sessionStatus?: 'active' | 'stale' | null;
};

export async function apiFetchInstructorResults(quizId: string) {
  return api<{
    quizId: string;
    results: InstructorResultRow[];
    questionAnalysis: QuestionAnalysis[];
    /*
     * Uchala kesim ham har o'quvchining OXIRGI urinishi bo'yicha —
     * jadvaldagi raqamlar bilan bir manbadan.
     */
    distribution: ScoreBand[];
    classes: ClassBreakdown[];
    notSubmitted: PendingStudent[];
    summary: { solvers: number; attempts: number; avgPercentage: number };
  }>(`/api/instructor/results?quizId=${encodeURIComponent(quizId)}`);
}

/**
 * Kabinet bosh sahifasi: barcha biriktirilgan testlar bo'yicha natijalar va
 * o'quvchilar ro'yxati. `quizId` yuborilmaydi.
 */
export async function apiFetchInstructorOverview() {
  return api<{
    quizId: null;
    results: InstructorResultRow[];
    students: InstructorStudentRow[];
    questionAnalysis: QuestionAnalysis[];
    summary: {
      solvers: number;
      attempts: number;
      avgPercentage: number;
      /** Ustozga biriktirilgan o'quvchilar soni (admin ko'rinishida 0). */
      assigned?: number;
      truncated: boolean;
    };
  }>('/api/instructor/results');
}

export type LiveSessionItem = {
  sessionId: string;
  quizId: string;
  quizTitle: string;
  quizSubject: string | null;
  studentKey: string;
  studentName: string;
  studentUsername: string;
  studentGroup: string | null;
  startedAt: string;
  lastHeartbeatAt: string;
  timeSpentSeconds: number;
  durationMinutes: number;
  currentIndex: number;
  questionCount: number;
  answeredCount: number;
  attemptNumber: number;
  isAssigned: boolean;
  secondsSinceHeartbeat: number;
  status: 'active' | 'idle' | 'stale';
};

export type LiveSessionQuestion = {
  index: number;
  id?: string;
  type?: string;
  text: string;
  imageUrl?: string;
  images?: string[];
  content?: unknown[];
  options: string[];
  optionContents?: unknown[][];
  conditions?: SubCondition[];
  correctOptionIndex?: number;
  correctAnswer?: string;
  /** Moslashtirish bloki (33–35): umumiy shart faqat blokning birinchi savolida. */
  matchingGroupId?: string;
  matchingGroupInstruction?: Segment[];
  matchingGroupStem?: Segment[];
};

export type LiveSessionDetail = LiveSessionItem & {
  answers: Record<string, unknown>;
  questions: LiveSessionQuestion[];
};

export type LiveSessionsResponse = {
  sessions: LiveSessionItem[];
  summary: {
    total: number;
    active: number;
    idle: number;
  };
};

export type LiveSessionDetailResponse = {
  session: LiveSessionDetail;
};

export async function apiFetchInstructorLiveSessions(options?: { signal?: AbortSignal; limit?: number }) {
  const query = options?.limit === undefined ? '' : `?limit=${encodeURIComponent(options.limit)}`;
  return api<LiveSessionsResponse>('/api/instructor/live-sessions' + query, {
    signal: options?.signal,
  });
}

export async function apiFetchInstructorLiveSessionDetail(
  sessionId: string,
  options?: { signal?: AbortSignal },
) {
  return api<LiveSessionDetailResponse>(
    `/api/instructor/live-sessions?sessionId=${encodeURIComponent(sessionId)}`,
    { signal: options?.signal },
  );
}

/* ── Bitta o'quvchi bo'yicha chuqur tahlil ───────────────────────────────── */

/** Shartli ochiq savolning bitta sharti (server: `ShartJavobi`). */
export type ShartJavobi = {
  label: string;
  title: string | null;
  userAnswer: string | null;
  correctAnswers: string[];
  isCorrect: boolean;
  earnedPoints: number;
  maxPoints: number;
};

export type QuestionEvaluation = {
  questionIndex: number;
  questionId: string;
  questionText: string;
  imageUrl?: string;
  isCorrect: boolean;
  chosenLabel: string | null;
  chosenText: string | null;
  correctLabel: string | null;
  correctText?: string | null;
  classCorrectPercent?: number;
  /** Variantlar matni. O'quvchining ochiq testida bo'sh keladi. */
  options?: string[];
  selectedOption?: number | null;
  correctOptionIndex?: number | null;
  /** Shartli ochiq savolda — har shart alohida. */
  conditions?: ShartJavobi[];
  /** Savol turi; eski natijalarda bo'lmasligi mumkin. */
  category?: QuestionCategory;
};

/** O'quvchi yechgan bitta test — o'rni va savollari bilan birga. */
export type StudentQuizRow = {
  quizId: string;
  quizTitle: string;
  percentage: number;
  earnedPoints: number;
  maxPoints: number;
  attemptNumber: number;
  /** Shu testni jami necha marta yechgan. */
  attempts: number;
  completedAt: string;
  timeSpentSeconds: number;
  /** Shu testdagi o'rni; natijasi bo'lmasa 0. */
  rank: number;
  totalSolvers: number;
  /** O'z sinfi ichidagi o'rni (natija paytidagi sinf); sinfi yo'q bo'lsa 0. */
  groupRank?: number;
  groupTotal?: number;
  groupName?: string | null;
  autoClosed: boolean;
  questions?: QuestionEvaluation[];
};

/** O'quvchini qiynagan savol — sinf ko'rsatkichi bilan yonma-yon. */
export type StudentHardQuestion = {
  questionId: string;
  /** Savol olingan urinish (eski server javobida bo'lmasligi mumkin). */
  resultId?: string;
  questionText: string;
  imageUrl?: string;
  quizId: string;
  quizTitle: string;
  /** Sinfning shu savoldagi to'g'ri javob foizi. */
  classCorrectPercent: number;
  classAnswered: number;
  chosenLabel: string | null;
  chosenText: string | null;
  correctLabel: string | null;
  correctText?: string | null;
  /** Testdagi tartib raqami (1 dan). */
  questionIndex?: number;
  options?: string[];
  selectedOption?: number | null;
  correctOptionIndex?: number | null;
  conditions?: ShartJavobi[];
};

export type StudentInsight = {
  mashqObunaKerak?: boolean;
  studentKey: string;
  studentName: string;
  studentGroup: string | null;
  summary: {
    quizCount: number;
    attempts: number;
    avgPercentage: number;
    bestPercentage: number;
    worstPercentage: number;
    bestRank: number | null;
    totalTimeSeconds: number;
    lastActivity: string | null;
  };
  quizzes: StudentQuizRow[];
  hardQuestions: StudentHardQuestion[];
};

/**
 * Kabinetdagi o'quvchi paneli.
 *
 * `key` — ro'yxatdagi `studentKey`. Login yuborilmaydi va qaytmaydi.
 * O'qituvchi faqat o'z testlari doirasidagi ma'lumotni oladi.
 */
export async function apiFetchInstructorStudent(key: string) {
  return api<StudentInsight>(
    `/api/instructor/student?key=${encodeURIComponent(key)}`,
  );
}

/**
 * O'quvchining o'z tahlili — shaxsiy kabinet uchun.
 *
 * Kimning ma'lumoti qaytishini token hal qiladi: so'rovda o'quvchi
 * ko'rsatilmaydi. Hisob-kitob ustoz kabinetidagi panel bilan bir xil
 * funksiyadan keladi, shuning uchun o'quvchi ko'rgan o'rin ustoz
 * ko'rgani bilan bir xil bo'ladi.
 */
export async function apiFetchMyPerformance() {
  return api<StudentInsight>("/api/students/performance");
}

/** "Statistikam" davri: oxirgi 7 kun, 30 kun yoki butun vaqt. */
export type StatistikaDavri = 'hafta' | 'oy' | 'hammasi';

/** Sinfdagi o'rin — davrdagi o'rtacha natija bo'yicha; boshqa o'quvchilar haqida faqat son. */
export type SinfdagiOrin = {
  davr: StatistikaDavri;
  guruh: string | null;
  /** Davrda natija bo'lmasa — `null`. */
  orin: number | null;
  jami: number;
  /** Oldingi xuddi shunday davrdagi o'rin ("hammasi"da — `null`). */
  oldingiOrin: number | null;
  /** Sinf reytingi — o'rin bo'yicha; loginlar yo'q, kirgan o'quvchi `men: true`. */
  royxat: SinfReytingQatori[];
};

export type SinfReytingQatori = {
  kalit: string;
  ism: string;
  orin: number;
  testlar: number;
  foiz: number;
  /** O'tgan davrdagi o'rin; `null` — o'tgan davrda natijasi yo'q, yo'q bo'lsa — solishtirilmaydi ("hammasi"). */
  oldingiOrin?: number | null;
  men: boolean;
};

/** O'quvchining sinfdagi o'rni (token bo'yicha). */
export async function apiFetchSinfdagiOrin(davr: StatistikaDavri) {
  return api<SinfdagiOrin>(`/api/students/reyting?davr=${davr}`);
}

/* ── Kun savoli ── */

export type KunBaho = 'togri' | 'qisman' | 'notogri';
/** O'quvchining shu kundagi holati: `ochiq` — javob kutilmoqda, `kutilmoqda` — yuborilgan, natija yopilgach. */
export type KunHolati = KunBaho | 'kutilmoqda' | 'javobsiz' | 'ochiq';

export type KunSavoliOquvchi = {
  id: string;
  sana: string;
  fan: string;
  tarkib: Segment[];
  /** Shartning qisqa matni (yig'iq karta uchun). */
  qisqa: string;
  ball: number;
  qismanBall: number;
  muddatli: boolean;
  yopiq: boolean;
  javoblarSoni: number;
  meniki: {
    id: string;
    javob: string;
    rasmBor: boolean;
    vaqt: string;
    /** Ustoz qo'lda tekshirgan — javobni o'zgartirib bo'lmaydi. */
    tekshirildi?: boolean;
    /** Faqat savol yopilgach keladi. */
    baho?: KunBaho | null;
    avto?: boolean;
    izoh?: string;
  } | null;
  /** Faqat savol yopilgach. */
  yechim: {
    togriJavob: string;
    /** Eski matnli yechim (formula $…$ ichida). */
    yechim: string;
    /** Ustoz yechimi: matn, formula, jadval, rasm. */
    yechimTarkib: Segment[];
    aiYechim: string;
    video: string;
    javoblar: { id: string; ism: string; sinf: string; javob: string; rasmBor: boolean; baho: KunBaho | null; vaqt: string; men: boolean }[];
  } | null;
};

export type KunArxivQatori = { id: string; sana: string; fan: string; qisqa: string; yopiq: boolean; holat: KunHolati };

export type KunSavoliSahifasi = {
  bugun: string;
  /** Bugungi savollar (har fandan bittadan) va hali ochiq turgan oldingilari. */
  joriylar: KunSavoliOquvchi[];
  arxiv: KunArxivQatori[];
  kunlar: { sana: string; fan: string; holat: KunHolati }[];
  reyting: {
    top: { ism: string; sinf: string; ball: number; orin: number; men: boolean }[];
    men: { ism: string; sinf: string; ball: number; orin: number; men: boolean } | null;
    jami: number;
  };
};

export type KunSavoliMaydonlari = {
  fan: string;
  sana: string;
  tarkib: Segment[];
  togriJavob: string;
  aniqlik: number;
  ball: number;
  qismanBall: number;
  avtoBaholash: boolean;
  muddatli: boolean;
  yechim: string;
  /** Ustoz yechimi: matn, formula, jadval, rasm (qog'ozdagi yechim surati). */
  yechimTarkib: Segment[];
  aiYechim: string;
  video: string;
};

export type KunSavoliAdmin = KunSavoliMaydonlari & { id: string; yopiq: boolean; korinadi: boolean };

export type KunJavobAdmin = {
  id: string;
  ism: string;
  sinf: string;
  javob: string;
  rasmBor: boolean;
  baho: KunBaho | null;
  avto: boolean;
  izoh: string;
  vaqt: string;
  /** O'quvchi javobini birinchi yuborganidan keyin o'zgartirgan. */
  ozgartirilgan: boolean;
};

export type KunSavolQatori = {
  id: string;
  sana: string;
  fan: string;
  qisqa: string;
  muddatli: boolean;
  ball: number;
  yopiq: boolean;
  javoblar: number;
  kutilmoqda: number;
};

const KUN = '/api/kun-savoli';

export const apiKunSavoli = () => api<KunSavoliSahifasi>(KUN);
export const apiKunSavoliHolati = () => api<{ kutilmoqda: boolean }>(`${KUN}?holat=1`);
export const apiKunSavoliBittasi = (id: string) => api<{ savol: KunSavoliOquvchi }>(`${KUN}?id=${encodeURIComponent(id)}`);
export const apiKunSavoliRasm = (javobId: string) => api<{ rasm: string }>(`${KUN}?rasm=${encodeURIComponent(javobId)}`);
/** `rasm`: data URL — yangi surat, `null` — olib tashlash, `undefined` — avvalgisi qoladi. */
export const apiKunSavoliJavob = (id: string, javob: string, rasm: string | null | undefined) =>
  api<{ ok: true; savol: KunSavoliOquvchi }>(KUN, {
    method: 'POST',
    timeoutMs: 60_000,
    body: JSON.stringify({ amal: 'javob', id, javob, rasm }),
  });

export const apiKunSavollari = () => api<{ bugun: string; savollar: KunSavolQatori[]; fanlar: string[] }>(`${KUN}?admin=1`);
export const apiKunSavoliAdmin = (id: string) =>
  api<{ savol: KunSavoliAdmin; javoblar: KunJavobAdmin[] }>(`${KUN}?admin=1&id=${encodeURIComponent(id)}`);
export const apiKunSavoliYarat = (m: KunSavoliMaydonlari) =>
  api<{ ok: true; id: string }>(KUN, { method: 'POST', timeoutMs: 60_000, body: JSON.stringify({ amal: 'yarat', ...m }) });
export const apiKunSavoliTahrir = (id: string, m: KunSavoliMaydonlari) =>
  api<{ ok: true }>(KUN, { method: 'PATCH', timeoutMs: 60_000, body: JSON.stringify({ id, ...m }) });
export const apiKunSavoliOchir = (id: string) => api<{ ok: true }>(`${KUN}?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
export const apiKunSavoliBahola = (javobId: string, baho: KunBaho | null, izoh: string) =>
  api<{ ok: true }>(KUN, { method: 'POST', body: JSON.stringify({ amal: 'bahola', javobId, baho, izoh }) });
/** Ommaviy baholash: bir xil javob yozganlarning hammasiga bir baho va izoh. */
export const apiKunSavoliOmmaviyBahola = (javobIds: string[], baho: KunBaho, izoh: string) =>
  api<{ ok: true; soni: number }>(KUN, { method: 'POST', body: JSON.stringify({ amal: 'bahola', javobIds, baho, izoh }) });
export const apiKunSavoliYakunla = (id: string) => api<{ ok: true }>(KUN, { method: 'POST', body: JSON.stringify({ amal: 'yakunla', id }) });
/** Yakunlangan savolni qayta ochadi: yana javob qabul qiladi, admin o'zi yakunlaguncha. */
export const apiKunSavoliQaytaOch = (id: string) => api<{ ok: true }>(KUN, { method: 'POST', body: JSON.stringify({ amal: 'qaytaOch', id }) });
/** Kun savoli qiyinligi: `avto` — Claude Haiku avval baholaydi; oson — Haiku, qiyin — Sonnet yechadi. */
export type KunAiQiyinlik = 'avto' | 'oson' | 'qiyin';
export const apiKunSavoliAi = (fan: string, tarkib: Segment[], togriJavob: string, qiyinlik: KunAiQiyinlik) =>
  api<{ matn: string; model: string; qiyinlik: 'oson' | 'qiyin' }>(KUN, {
    method: 'POST',
    // Baholash + Sonnet yechimi bir necha daqiqagacha cho'zilishi mumkin (nginx 240 s kutadi).
    timeoutMs: 245_000,
    body: JSON.stringify({ amal: 'ai', fan, tarkib, togriJavob, qiyinlik }),
  });

/** AI tahlil natijasi. */
export type AiExplanationResult = {
  questionId: string;
  text: string;
  model: string;
  generatedAt: string;
};

/**
 * Bitta savol uchun AI tahlil yaratadi (faqat admin).
 *
 * Natija saqlanmaydi — uni ko'rib, tahrirlab, testni saqlaganda bazaga
 * tushadi. `instruction` — "bu joyini tuzat" ko'rinishidagi qo'shimcha
 * ko'rsatma, qayta tahlilda ishlatiladi.
 */
export async function apiGenerateAiExplanation(
  quizId: string,
  questionId: string,
  instruction?: string,
  model?: AiModelId,
) {
  return api<AiExplanationResult>('/api/ai/explain', {
    method: 'POST',
    // AI (ayniqsa deepseek-reasoner) 1–2 daqiqa o'ylashi mumkin, server vaqtinchalik
    // xatoda qayta urinadi. Zanjir: server 210 s < nginx /api/ai/ 240 s < brauzer 245 s.
    timeoutMs: 245_000,
    body: JSON.stringify({ quizId, questionId, instruction: instruction || undefined, model }),
  });
}

export type AiModelId = 'haiku' | 'deepseek';
export type AiModelVariant = { id: AiModelId; nom: string; bor: boolean };

/** AI tahlil uchun tanlanadigan modellar; `bor` — serverda kaliti sozlangan. */
export async function apiAiModellari() {
  return api<{ modellar: AiModelVariant[] }>('/api/ai/explain');
}

export type RecommendationItem = {
  id: string;
  studentId?: string | null;
  studentKey: string;
  studentUsername?: string | null;
  studentName: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  quizId?: string | null;
  text: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  readAt?: string | null;
};

export async function apiFetchRecommendations(studentKey?: string) {
  const q = studentKey ? `?studentKey=${encodeURIComponent(studentKey)}` : '';
  return api<{ recommendations: RecommendationItem[] }>(`/api/recommendations${q}`);
}

/** O'quvchi tavsiyani o'qidi ("Tushundim"). */
export async function apiMarkRecommendationRead(id: string) {
  return api<{ ok: boolean; read: boolean }>('/api/recommendations', {
    method: 'PATCH',
    body: JSON.stringify({ id, read: true }),
  });
}

export async function apiSaveRecommendation(payload: {
  studentKey: string;
  studentName: string;
  text: string;
  quizId?: string;
  studentId?: string;
}) {
  return api<{ ok: boolean; recommendation: RecommendationItem }>('/api/recommendations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiMigrateRecommendations(
  migration: Array<{ studentKey: string; studentName?: string; text: string; date?: string }>,
) {
  return api<{ ok: boolean; migratedCount: number }>('/api/recommendations', {
    method: 'POST',
    body: JSON.stringify({ migration }),
  });
}

export async function apiDeleteRecommendation(id: string) {
  return api<{ ok: boolean; deleted: boolean }>(`/api/recommendations?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export type PrintRequestItem = {
  id: string;
  quizId: string;
  quizTitle: string;
  instructorId: string;
  instructorName: string;
  rejim: string;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string | null;
  adminReply?: string | null;
  requestedAt: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
};

export async function apiCheckPrintApproval(quizId: string) {
  return api<{
    isApproved: boolean;
    requests: PrintRequestItem[];
    pendingRequest: PrintRequestItem | null;
  }>(`/api/print-requests?quizId=${encodeURIComponent(quizId)}`);
}

export async function apiSubmitPrintRequest(payload: {
  quizId: string;
  quizTitle: string;
  rejim: string;
  reason?: string;
}) {
  return api<{ ok: boolean; status: string; message: string; id?: string }>('/api/print-requests', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function apiFetchAllPrintRequests(status?: string) {
  const q = status ? `?status=${encodeURIComponent(status)}` : '';
  return api<{ requests: PrintRequestItem[]; pendingCount?: number }>(`/api/print-requests${q}`);
}

export async function apiReviewPrintRequest(payload: {
  id: string;
  status: 'approved' | 'rejected';
  adminReply?: string;
}) {
  return api<{ ok: boolean; id: string; status: string; adminReply?: string }>('/api/print-requests', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}



/* ── E'lonlar ────────────────────────────────────────────────────────────── */

export type ElonAuditoriyasi = 'barchaga' | 'ustozlarga' | 'oquvchilarga';

export type Elon = {
  id: string;
  sarlavha: string;
  matn: string;
  auditoriya: ElonAuditoriyasi;
  qadalgan: boolean;
  sana: string;
  /** Mazmuni keyin o'zgartirilgan bo'lsa — o'sha vaqt. */
  tahrirlangan: string | null;
  /** Faqat admin uchun: nechta odam ko'rgan. */
  korildi?: number;
  /** O'quvchi va ustoz uchun: o'zi ko'rganmi. */
  oqilgan?: boolean;
};

export type ElonMaydonlari = Pick<Elon, 'sarlavha' | 'matn' | 'auditoriya' | 'qadalgan'>;

export async function apiFetchElonlar(oqilmagan = false) {
  return api<{ elonlar: Elon[]; qamrov?: Record<ElonAuditoriyasi, number> }>(`/api/announcements${oqilmagan ? '?oqilmagan=1' : ''}`);
}

/** Menyudagi belgi uchun: o'qilmagan e'lonlar soni. Xato bo'lsa 0 — belgi shunchaki chiqmaydi. */
export async function apiOqilmaganElonlar(): Promise<number> {
  try {
    return (await api<{ oqilmagan: number }>('/api/announcements?faqatSon=1')).oqilmagan;
  } catch {
    return 0;
  }
}

export async function apiElonlarKorildi(ids: string[]) {
  return api<{ ok: boolean }>('/api/announcements', { method: 'POST', body: JSON.stringify({ amal: 'korildi', ids }) });
}

export async function apiYangiElon(m: ElonMaydonlari) {
  return api<{ ok: boolean; id: string }>('/api/announcements', { method: 'POST', body: JSON.stringify(m) });
}

export async function apiElonniOzgartir(id: string, m: Partial<ElonMaydonlari>) {
  return api<{ ok: boolean }>('/api/announcements', { method: 'PATCH', body: JSON.stringify({ id, ...m }) });
}

export async function apiElonniOchir(id: string) {
  return api<{ ok: boolean }>(`/api/announcements?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/* ── Kim onlayn (admin) ──────────────────────────────────────────────────── */

export type OnlaynFoydalanuvchi = {
  role: 'student' | 'instructor' | 'teacher';
  username: string;
  fullName: string | null;
  group: string | null;
  page: string | null;
  quizId: string | null;
  quizTitle: string | null;
  device: 'telefon' | 'planshet' | 'kompyuter' | null;
  lastSeen: string;
  since: string;
};

export type OnlaynHolati = {
  online: OnlaynFoydalanuvchi[];
  /** Bugun (Toshkent vaqti) saytga kirgan foydalanuvchilar soni. */
  bugun: number;
  /** Bugun har soatda faol bo'lgan foydalanuvchilar soni (0–23). */
  soatlik: number[];
  urinishlarSoatlik: number[];
  serverTime: string;
  uzoqKun: number;
  /** O'quvchi logini (kichik harf) → oxirgi kirish. */
  oxirgi: Record<string, { lastSeen: string; device: string | null }>;
  /** 40 kundan beri kirmagan o'quvchilar. */
  uzoq: { id: string; fullName: string; username: string; group: string; oxirgi: string | null }[];
};

/**
 * Sahifa ochiq turganda "men shu yerdaman" belgisi. Javob kutilmaydi va
 * xato yutib yuboriladi: bu faqat kuzatuv, foydalanuvchi ishiga ta'sir qilmasin.
 */
export async function apiPresencePing(body: { page: string; quizId?: string | null; device: string }) {
  try {
    await api<{ ok: boolean }>("/api/presence", { method: "POST", body: JSON.stringify(body) });
  } catch {
    /* kuzatuv — jim */
  }
}

export async function apiFetchPresence(options?: { signal?: AbortSignal }) {
  return api<OnlaynHolati>("/api/presence", { signal: options?.signal });
}

export type BugungiTashrif = { key: string; role: string; username: string; fullName: string; group: string | null; device: string | null; lastSeen: string; lastLogin: string | null; attemptsToday: number };
export type TashrifUrinishi = { id: string; quizId: string; title: string; subject: string | null; completedAt: string; attemptNumber: number; pending: boolean; percentage: number | null; earned: number | null; maximum: number | null; rasch: {ball:number|null;daraja?:string;shkala?:import('../../api/_lib/rasch').RaschShkala}|null; quizType: string | null };
export async function apiBugungiTashriflar({hour,cursor,signal}: {hour?: number | null;cursor?: string;signal?: AbortSignal} = {}) {
  const q = new URLSearchParams({view:'visitors'}); if(hour!==undefined&&hour!==null)q.set('hour',String(hour));if(cursor)q.set('cursor',cursor);
  return api<{visitors:BugungiTashrif[];nextCursor:string|null}>('/api/presence?'+q,{signal});
}
export async function apiTashrifUrinishlari(username: string, {period='today',cursor,signal}: {period?:'today'|'all';cursor?:string;signal?:AbortSignal}={}) {
  const q=new URLSearchParams({view:'attempts',username,period});if(cursor)q.set('cursor',cursor);
  return api<{attempts:TashrifUrinishi[];nextCursor:string|null}>('/api/presence?'+q,{signal});
}

// ── Landing reklamalari va obuna ─────────────────────────────────────────

/** 'qator' — yuqori ingichka qator (rasmsiz), 'katta' — birinchi ekrandan oldin, 'banner' — undan keyin, 'pastki' — yakuniy chaqiruvdan keyin. */
export type ReklamaJoyi = 'qator' | 'katta' | 'banner' | 'pastki';

export type Reklama = {
  id: string;
  joy: ReklamaJoyi;
  sarlavha: string;
  matn: string;
  tugma: string;
  havola: string;
  rasm: string | null;
  rasmMobil: string | null;
  /** Yopilgan qatorni eslab qolish kaliti — reklama tahrirlansa o'zgaradi. */
  versiya: string;
  /** Faqat admin javobida. */
  tartib?: number;
  faol?: boolean;
  boshlanish?: string | null;
  tugash?: string | null;
  korishlar?: number;
  bosishlar?: number;
};

export type ObunaSozlama = { narx: number; havola: string };

/** Saqlash: `rasm` — `undefined` o'zgarmaydi, `null` o'chiriladi, data URL — yangi rasm. */
export type ReklamaMaydonlari = {
  id?: string;
  joy: ReklamaJoyi;
  sarlavha: string;
  matn: string;
  tugma: string;
  havola: string;
  rasm?: string | null;
  rasmMobil?: string | null;
  tartib: number;
  faol: boolean;
  boshlanish: string | null;
  tugash: string | null;
};

export async function apiLandingReklamalari() {
  return api<{ obuna: ObunaSozlama; reklamalar: Reklama[] }>('/api/reklama', { auth: false });
}

/** Ko'rish/bosish hisobi. Xato bo'lsa jim o'tadi — reklama ishlashiga ta'sir qilmaydi. */
export function apiReklamaHodisasi(tur: 'korish' | 'bosish', ids: string[]) {
  if (!ids.length) return;
  void fetch('/api/reklama', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json', 'X-XMath-Client': 'web' },
    body: JSON.stringify({ amal: 'hodisa', tur, ids }),
  }).catch(() => undefined);
}

export async function apiAdminReklamalar() {
  return api<{ obuna: ObunaSozlama; reklamalar: Reklama[] }>('/api/reklama?admin=1');
}

export async function apiReklamaSaqla(m: ReklamaMaydonlari) {
  return api<{ ok: boolean; id: string }>('/api/reklama', { method: 'POST', body: JSON.stringify({ amal: 'saqlash', ...m }), timeoutMs: 60_000 });
}

export async function apiReklamaOchir(id: string) {
  return api<{ ok: boolean }>(`/api/reklama?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function apiObunaSaqla(o: ObunaSozlama) {
  return api<{ obuna: ObunaSozlama }>('/api/reklama', { method: 'POST', body: JSON.stringify({ amal: 'obuna', ...o }) });
}


export async function apiTelegramSozlama() {
  return api<import('../../shared/telegramXabar').BotShaxsiySozlama>('/api/telegram/sozlama');
}
export async function apiTelegramSozla(b: {yoqilgan:boolean}|{turi:import('../../shared/telegramXabar').BotXabarTuri;rejim:import('../../shared/telegramXabar').BotXabarRejimi|'meros'}) {
  return api<{ok:true}>('/api/telegram/sozlama',{method:'PUT',body:JSON.stringify(b)});
}

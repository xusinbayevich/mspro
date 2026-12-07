import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scrypt,
  scryptSync,
  timingSafeEqual,
} from "crypto";
import { isIP } from 'node:net';
import type { VercelRequest } from "./vercel.js";

/**
 * Uch rol.
 *
 * `teacher` — platforma administratori (tarixiy nom; barcha mavjud
 * tekshiruvlar shu qiymatga bog'langani uchun o'zgartirilmaydi).
 * `instructor` — fan o'qituvchisi: faqat o'ziga biriktirilgan testlarning
 * natijalarini ko'radi, tizim sozlamalariga aralashmaydi.
 */
export type Role = "teacher" | "student" | "instructor";

const ROLES: readonly Role[] = ["teacher", "student", "instructor"];

type TokenPayload = {
  jti?: string;
  u: string;
  role: Role;
  exp: number;
  /** O‘quvchi hisobining id si (natijani kimga yozishni server hal qiladi). */
  sid?: string;
  name?: string;
  grp?: string;
  /** O‘qituvchining fani — faqat ekranda ko‘rsatish uchun, huquq bermaydi. */
  subj?: string;
  /** Admin parolining barmoq izi — parol almashsa eski token bekor bo‘ladi. */
  pv?: string;
};

function productionKey(nom: string, value: string): void {
  if ((process.env.VERCEL || process.env.NODE_ENV === 'production') && value.length < 32) {
    throw new Error(`${nom} production muhitida kamida 32 belgili bo‘lishi shart.`);
  }
}

/** Sozlama xatosi foydalanuvchi so‘rovi kelguncha yashirin qolmasin. */
export function assertProductionSecrets(): void {
  for (const nom of ['AUTH_SECRET', 'PASSWORD_ENCRYPTION_KEY']) productionKey(nom, process.env[nom]?.trim() || '');
}

function authSecret(): string {
  const secret = process.env.AUTH_SECRET?.trim() || "";
  productionKey('AUTH_SECRET', secret);
  if (secret) return secret;

  if (process.env.VERCEL || process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET production muhitida majburiy.");
  }

  console.warn("AUTH_SECRET qo‘yilmagan — faqat lokal development secret ishlatilmoqda.");
  return "xmath-dev-secret";
}

function sign(payload: TokenPayload): string {
  payload.jti = randomBytes(24).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", authSecret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

/** Faqat imzo va muddat; API ruxsati uchun requireAnyRole bazadagi sessiyani ham tekshiradi. */
export function imzoniTekshir(token: string): TokenPayload | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expect = createHmac("sha256", authSecret()).update(body).digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expect);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    if (
      !payload?.u ||
      !payload?.exp ||
      !ROLES.includes(payload.role) ||
      Date.now() > payload.exp
    ) return null;
    if (payload.role === "teacher") {
      // Admin paroli o‘zgargan yoki hisob olib tashlangan bo‘lsa, ilgari
      // berilgan token darhol kuchini yo‘qotadi (sessiya muddati kutilmaydi).
      const expected = adminPasswordFingerprint(payload.u);
      if (!expected || payload.pv !== expected) return null;
    }
    return payload;
  } catch {
    return null;
  }
}

/* ── Parol ─────────────────────────────────────────────────────────────── */

const SCRYPT_PREFIX = "scrypt$";
const ENCRYPTED_PREFIX = "enc$v1$";

/** Parolni saqlash uchun hash. Baza o‘g‘irlansa ham parollar ochilmaydi. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${SCRYPT_PREFIX}${salt}$${hash}`;
}

const scryptAsync = (password: string, salt: string): Promise<Buffer> => new Promise((resolve, reject) => {
  scrypt(password, salt, 64, (error, key) => error ? reject(error) : resolve(key));
});

/** HTTP yo'llarida qimmat parol hisobi boshqa foydalanuvchilar so'rovini to'xtatmasin. */
export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${(await scryptAsync(password, salt)).toString('hex')}`;
}

export function isHashed(stored: string): boolean {
  return typeof stored === "string" && stored.startsWith(SCRYPT_PREFIX);
}

export function isEncryptedPassword(stored: string): boolean {
  return typeof stored === "string" && stored.startsWith(ENCRYPTED_PREFIX);
}

let passwordKeyWarned = false;

function passwordKey(): Buffer {
  const explicit = process.env.PASSWORD_ENCRYPTION_KEY?.trim();
  // Productionda token siri parol shifrlash kalitiga yashirin fallback bo‘lmaydi.
  productionKey('PASSWORD_ENCRYPTION_KEY', explicit || '');
  if (!explicit && !passwordKeyWarned) {
    passwordKeyWarned = true;
    // O‘quvchi parollari shu kalit bilan shifrlangan. Kalit `AUTH_SECRET`ga
    // taqalib qolsa, tokenlarni rotatsiya qilish barcha parollarni ochib
    // bo‘lmaydigan holga keltiradi — hech kim tizimga kira olmaydi.
    console.warn(
      "PASSWORD_ENCRYPTION_KEY qo‘yilmagan — AUTH_SECRET ishlatilmoqda. " +
        "AUTH_SECRET almashtirilsa barcha o‘quvchi parollari o‘qilmay qoladi. " +
        "Productionda alohida kalit qo‘ying.",
    );
  }
  const source = explicit || authSecret();
  return createHash("sha256").update(source).digest();
}

/** Admin ko'ra olishi kerak bo'lgan student parolini bazada AES-256-GCM bilan saqlaydi. */
export function encryptPassword(password: string): string {
  if (!password || isEncryptedPassword(password) || isHashed(password)) return password;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", passwordKey(), iv);
  const encrypted = Buffer.concat([cipher.update(password, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString("base64url")}$${tag.toString("base64url")}$${encrypted.toString("base64url")}`;
}

function shifrdagiQiymat(stored: string): string | null {
  if (!isEncryptedPassword(stored)) return stored;
  const parts = stored.split("$");
  if (parts.length !== 5) return null;
  try {
    const iv = Buffer.from(parts[2], "base64url");
    const tag = Buffer.from(parts[3], "base64url");
    const encrypted = Buffer.from(parts[4], "base64url");
    const decipher = createDecipheriv("aes-256-gcm", passwordKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Hash administratorga ochiq parol sifatida berilmaydi. */
export function decryptPassword(stored: string): string | null {
  const value = shifrdagiQiymat(stored);
  return value !== null && !isHashed(value) ? value : null;
}

/** Oldingi xato migratsiyada AES ichiga tushgan scrypt ham haqiqiy login paytida tiklanadi. */
export function parolniYangilashKerak(stored: string): boolean {
  return !isEncryptedPassword(stored) || isHashed(shifrdagiQiymat(stored) || '');
}

/**
 * Parolni tekshiradi. Hash bo‘lsa scrypt bilan, eski (ochiq matnli) yozuvlar
 * uchun doimiy vaqtli solishtirish ishlatiladi.
 */
export function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;
  if (isEncryptedPassword(stored)) {
    const plain = shifrdagiQiymat(stored);
    return plain !== null && (isHashed(plain) ? verifyPassword(password, plain) : constantTimeEquals(password, plain));
  }
  if (isHashed(stored)) {
    const [, salt, hash] = stored.split("$");
    if (!salt || !hash) return false;
    try {
      const candidate = scryptSync(password, salt, 64);
      const expected = Buffer.from(hash, "hex");
      return (
        candidate.length === expected.length && timingSafeEqual(candidate, expected)
      );
    } catch {
      return false;
    }
  }
  return constantTimeEquals(password, stored);
}

/** Hash formatini o'zgartirmasdan scrypt'ni Node ishchi oqimida tekshiradi. */
export async function verifyPasswordAsync(password: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (isEncryptedPassword(stored)) {
    const plain = shifrdagiQiymat(stored);
    return plain !== null && await verifyPasswordAsync(password, plain);
  }
  if (!isHashed(stored)) return constantTimeEquals(password, stored);
  const [, salt, hash] = stored.split('$');
  if (!salt || !hash) return false;
  try {
    const candidate = await scryptAsync(password, salt), expected = Buffer.from(hash, 'hex');
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  } catch { return false; }
}

export function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    // Uzunlik farqi ham vaqt bo‘yicha sizib chiqmasin.
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/* ── Admin ─────────────────────────────────────────────────────────────── */

type AdminAccount = { username: string; password: string };

/**
 * Admin hisoblari faqat serverda tekshiriladi.
 *
 * Faqat server-side `ADMIN_*` o‘zgaruvchilar qabul qilinadi. `VITE_*`
 * prefiksli credential Vite client bundle’iga tushishi mumkinligi sababli
 * ataylab qo‘llab-quvvatlanmaydi.
 */
function adminAccounts(): AdminAccount[] {
  const list: AdminAccount[] = [];
  const u = (process.env.ADMIN_USERNAME || "").trim();
  const p = (process.env.ADMIN_PASSWORD || "").trim();
  if (u && p) list.push({ username: u, password: p });

  const extra = (
    process.env.ADMIN_ACCOUNTS || ""
  ).trim();
  for (const pair of extra.split(",")) {
    const item = pair.trim();
    if (!item) continue;
    const sep = item.indexOf(":");
    if (sep <= 0) continue;
    const username = item.slice(0, sep).trim();
    const password = item.slice(sep + 1).trim();
    if (!username || !password) continue;
    if (list.some((a) => a.username.toLowerCase() === username.toLowerCase())) continue;
    list.push({ username, password });
  }
  // Noto‘g‘ri admin sozlamasi boshqa o‘quvchi va ustozlarning kirishini buzmaydi.
  return list.filter(account => isHashed(account.password) || account.password.length >= 12);
}

export function matchServerAdmin(username: string, password: string): string | null {
  const login = username.trim().toLowerCase();
  if (!login) return null;
  for (const account of adminAccounts()) {
    if (account.username.toLowerCase() !== login) continue;
    if (verifyPassword(password, account.password)) return account.username;
  }
  return null;
}

export async function matchServerAdminAsync(username: string, password: string): Promise<string | null> {
  const login = username.trim().toLowerCase();
  for (const account of adminAccounts()) {
    if (account.username.toLowerCase() === login && await verifyPasswordAsync(password, account.password)) return account.username;
  }
  return null;
}

export function adminConfigured(): boolean {
  return adminAccounts().length > 0;
}

/**
 * Shu login admin hisobiga tegishlimi — parolni tekshirmasdan.
 *
 * Manzil bo‘yicha blok admin uchun qo‘llanmaydi: maktab bitta NAT ortida
 * bo‘lgani uchun o‘quvchilarning unutilgan parollari admin bilan bir
 * manzildan sanaladi va admin o‘z platformasidan chiqib qolishi mumkin edi
 * — aynan blokni ochish kerak bo‘lgan paytda. Admin paroli baribir himoyada:
 * uning logini bo‘yicha blok va IP-chegarali xavfsiz tiklanish ishlaydi.
 */
export function isAdminUsername(username: string): boolean {
  const login = username.trim().toLowerCase();
  if (!login) return false;
  return adminAccounts().some((account) => account.username.toLowerCase() === login);
}

/* ── Tokenlar ──────────────────────────────────────────────────────────── */

const TEACHER_TTL_MS = 1000 * 60 * 60 * 8; // 8 soat; bazada bekor turish chegarasi ham bor.
const STUDENT_TTL_MS = 1000 * 60 * 60 * 12; // 12 soat
/*
 * O‘qituvchi — ikkisining o‘rtasida. O‘quvchining 12 soati umumiy sinf
 * kompyuteri uchun qisqa qilingan; ustoz o‘z kompyuteridan ishlaydi, lekin
 * uning kabinetida o‘quvchilarning shaxsiy natijalari turadi, shuning uchun
 * sessiya uchun umumiy muddat bilan birga bekor turish chegarasi ham tekshiriladi.
 */
const INSTRUCTOR_TTL_MS = 1000 * 60 * 60 * 24; // 24 soat

/**
 * Admin parolidan olingan qisqa barmoq izi. Tokenga yoziladi va har tekshiruvda
 * joriy parol bilan solishtiriladi — bazaga murojaat qilmasdan sessiyani bekor
 * qilish imkonini beradi.
 */
function adminPasswordFingerprint(username: string): string {
  const login = username.trim().toLowerCase();
  const account = adminAccounts().find((a) => a.username.toLowerCase() === login);
  if (!account) return "";
  return createHmac("sha256", authSecret())
    .update(`admin-pv:${login}:${account.password}`)
    .digest("base64url")
    .slice(0, 16);
}

export function issueTeacherToken(username: string): string {
  return sign({
    u: username,
    role: "teacher",
    pv: adminPasswordFingerprint(username),
    exp: Date.now() + TEACHER_TTL_MS,
  });
}

export function accountPasswordFingerprint(id: string, username: string, password: string, version = ""): string {
  return createHmac("sha256", authSecret())
    .update(JSON.stringify([id, username.toLowerCase(), password, version]))
    .digest("base64url");
}

export function issueStudentToken(student: {
  id: string;
  username: string;
  fullName?: string;
  group?: string;
  password?: string;
  authVersion?: string;
}): string {
  return sign({
    u: student.username,
    role: "student",
    sid: student.id,
    name: student.fullName,
    grp: student.group,
    pv: student.password ? accountPasswordFingerprint(student.id, student.username, student.password, student.authVersion) : undefined,
    exp: Date.now() + STUDENT_TTL_MS,
  });
}

export function issueInstructorToken(instructor: {
  id: string;
  username: string;
  fullName?: string;
  subject?: string;
  password?: string;
  authVersion?: string;
}): string {
  return sign({
    u: instructor.username,
    role: "instructor",
    sid: instructor.id,
    name: instructor.fullName,
    subj: instructor.subject,
    pv: instructor.password ? accountPasswordFingerprint(instructor.id, instructor.username, instructor.password, instructor.authVersion) : undefined,
    exp: Date.now() + INSTRUCTOR_TTL_MS,
  });
}

export function soRovTokeni(req: VercelRequest): string {
  const raw = req.headers.authorization;
  const header = Array.isArray(raw) ? raw[0] || "" : raw || "";
  if (header) return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const cookie = req.headers.cookie;
  return (Array.isArray(cookie) ? cookie[0] : cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('xmath_session='))?.slice(14) || '';
}

/**
 * Tokeni yaroqli har qanday foydalanuvchi — rolidan qat'i nazar.
 *
 * Faqat rolga bog'liq bo'lmagan joylarda ishlatiladi: sessiyani tasdiqlash
 * va rekonstruksiya rejimi holatini o'qish.
 */
const soRovKeshi = new WeakMap<VercelRequest, Promise<TokenPayload | null>>();
/** Faqat muvaffaqiyatli login bergan kalit bazaga ro‘yxatga olinadi. */
export async function tokenniRoyxatgaOl(token: string) {
  const payload = imzoniTekshir(token);
  if (!payload?.jti) throw new Error('Sessiya yaratilmagan.');
  const {sessiyaYarat} = await import('./kirishSessiyasi.js');
  await sessiyaYarat(token, payload);
}
export async function requireAnyRole(req: VercelRequest): Promise<TokenPayload | null> {
  const cached = soRovKeshi.get(req);
  if (cached) return cached;
  const result = (async () => {
    const token = soRovTokeni(req);
    if (!token) return null;
    const payload = imzoniTekshir(token);
    if (!payload?.jti) return null;
    const {cookieAmaliRuxsatli, sessiyaFaol} = await import('./kirishSessiyasi.js');
    if (!req.headers.authorization && !cookieAmaliRuxsatli(req)) return null;
    // Handler serverless muhitda ham ishlaydi: bekor qilingan credential va
    // to'xtatilgan hisob faqat Express middleware'iga bog'lanib qolmasin.
    if (payload.role !== 'teacher') {
      const {ensureSchema, studentAccountActive, instructorAccountActive} = await import('./db.js');
      await ensureSchema();
      const faol = payload.role === 'student'
        ? await studentAccountActive(payload.u, payload)
        : await instructorAccountActive(payload.u, payload);
      if (!faol) return null;
    }
    if (!await sessiyaFaol(token, payload.role)) return null;
    if (payload.role === 'student' && !req.url?.split('?')[0].startsWith('/api/auth/') && !req.url?.split('?')[0].startsWith('/auth/')) {
      const { getSql } = await import('./db.js');
      const pending = await getSql()`SELECT 1 FROM royxat_profillari WHERE student_id = ${payload.sid || ''} AND completed_at IS NULL`;
      if (pending.length) return null;
    }
    if (process.env.EXTERNAL_LINK_REQUIRED === 'true' && !req.url?.split('?')[0].startsWith('/api/auth/') && !req.url?.split('?')[0].startsWith('/auth/')) {
      const { hisobHolati } = await import('./hisobUlash.js');
      if ((await hisobHolati(payload)).akkauntUlashKerak) return null;
    }
    return payload;
  })();
  soRovKeshi.set(req, result);
  return result;
}

/**
 * Admin yoki o'quvchi.
 *
 * Fan o'qituvchisi bu tekshiruvdan **ataylab o'tmaydi**. Katalog, sessiyalar,
 * natijalar va qayta yechish so'rovlari shu funksiya orqali himoyalangan va
 * ularning javoblari butun platforma bo'ylab qurilgan — ustozga esa faqat
 * o'ziga biriktirilgan testlar ko'rinishi kerak. Shuning uchun u alohida
 * `/api/instructor/*` marshrutlaridan foydalanadi.
 *
 * Chegara shu bitta joyda turadi: yangi endpoint qo'shilganda ham ustoz
 * unga tasodifan kirib qola olmaydi.
 */
export async function requireUser(req: VercelRequest): Promise<TokenPayload | null> {
  const payload = (await requireAnyRole(req));
  if (!payload || payload.role === "instructor") return null;
  return payload;
}

/**
 * Faqat platforma administratori.
 *
 * `instructor` bu tekshiruvdan o'tmaydi: shu sababli mavjud admin
 * endpointlariga (o'quvchi parollari, rekonstruksiya rejimi, test yaratish)
 * yangi rol qo'shilishi bilan hech qayerda teshik ochilmaydi.
 */
export async function requireTeacher(req: VercelRequest): Promise<TokenPayload | null> {
  const payload = (await requireUser(req));
  if (!payload || payload.role !== "teacher") return null;
  return payload;
}

/**
 * Faqat fan o'qituvchisi.
 *
 * `requireAnyRole` dan quriladi, `requireUser` dan emas: oxirgisi ustozni
 * ataylab rad etadi va bu funksiya undan hech qachon javob olmagan bo'lardi.
 */
export async function requireInstructor(req: VercelRequest): Promise<TokenPayload | null> {
  const payload = (await requireAnyRole(req));
  if (!payload || payload.role !== "instructor") return null;
  return payload;
}

/**
 * Faqat o'quvchi — test yechish bilan bog'liq amallar uchun.
 *
 * Test topshirish tizimda yagona o'quvchi huquqi: admin ham, o'qituvchi
 * ham test yechmaydi. Agar ular yechsa, natijalari o'quvchilar
 * statistikasiga aralashib, o'rtacha ballni va topshirganlar sonini
 * buzardi.
 *
 * Admin savollarni ko'rmoqchi bo'lsa, yechish emas, preview ishlatadi.
 */
export async function requireStudent(req: VercelRequest): Promise<TokenPayload | null> {
  const payload = (await requireAnyRole(req));
  if (!payload || payload.role !== "student") return null;
  return payload;
}

/**
 * Admin yoki o'qituvchi — ikkalasiga ochiq amallar uchun.
 *
 * Masalan qayta yechish so'rovini ikkalasi ham tasdiqlaydi; farqi shundaki,
 * o'qituvchiga so'rovlar ro'yxati biriktirilgan testlari bo'yicha
 * qisqartirilib beriladi.
 */
export async function requireStaff(req: VercelRequest): Promise<TokenPayload | null> {
  const payload = (await requireAnyRole(req));
  if (!payload || (payload.role !== "teacher" && payload.role !== "instructor")) {
    return null;
  }
  return payload;
}

/* ── So‘rov manbasi (rate limiting uchun) ──────────────────────────────── */

export function clientIp(req: VercelRequest): string {
  const haqiqiyIp = (value: unknown): string | null => {
    if (typeof value !== 'string' || !isIP(value.trim())) return null;
    const ip = value.trim().toLowerCase();
    return ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4 ? ip.slice(7) : ip;
  };
  // Express req.ip'ni faqat TRUST_PROXY_CIDRS chegarasidan hisoblaydi.
  // X-Real-IP'ni bevosita o'qish to'g'ridan-to'g'ri ulanishda limitni aylanardi.
  const expressIp = haqiqiyIp(req.ip);
  if (expressIp) return expressIp;
  if (process.env.VERCEL === '1') {
    // Vercel bu sarlavhani platformaning o'zida qayta yozadi.
    const vercelIp = haqiqiyIp(req.headers['x-vercel-forwarded-for']);
    if (vercelIp) return vercelIp;
  }
  return haqiqiyIp(req.socket?.remoteAddress) || 'unknown';
}

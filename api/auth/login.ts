import type { VercelRequest, VercelResponse } from "../_lib/vercel.js";
import { hisobHolati } from '../_lib/hisobUlash.js';
import {
  adminConfigured,
  clientIp,
  encryptPassword,
  isAdminUsername,
  parolniYangilashKerak,
  issueInstructorToken,
  issueStudentToken,
  issueTeacherToken,
  matchServerAdminAsync,
  verifyPasswordAsync,
  requireAnyRole, requireTeacher, soRovTokeni, tokenniRoyxatgaOl,
} from "../_lib/auth.js";
import { ADMIN_COOKIE, brauzerSoRovi, manbaRuxsatli, cookieQiymati, cookieYoz, sessiyaCookie, sessiyaniBekorQil } from '../_lib/kirishSessiyasi.js';
import { consumeRateLimit, ensureSchema, getSql } from "../_lib/db.js";
import {
  checkLockout,
  clearLockout,
  loginKaliti,
  lockoutMessage,
  registerFailure,
} from "../_lib/lockout.js";
import {
  adminContact,
  allowedDuringMaintenance,
  getMaintenance,
  subscriptionFor,
} from "../_lib/settings.js";
import {
  cleanString,
  json,
  methodNotAllowed,
  readJsonBody,
  serverError,
  tooManyRequests,
} from "../_lib/http.js";

/**
 * Bir IP uchun 5 daqiqadagi login so‘rovlari chegarasi (muvaffaqiyatlilari ham).
 *
 * Ilgari 150 edi. Stress-testda bitta NAT ortidan 200 o‘quvchi kirganda
 * 50 tasi 429 oldi — ertalab dars boshida maktabning bir qismi tizimga
 * kira olmasdi. Endi sukut bo‘yicha 1000, `LOGIN_IP_LIMIT` bilan
 * sozlanadi. Bu faqat toshqinni ushlaydi; parol taxmin qilishga qarshi
 * asosiy himoya — `_lib/lockout.ts` dagi bosqichma-bosqich blok.
 */
const IP_LIMIT = (() => {
  const n = Number(process.env.LOGIN_IP_LIMIT);
  return Number.isFinite(n) && n >= 50 ? Math.floor(n) : 1000;
})();
const WINDOW_SECONDS = 5 * 60;

type StudentRow = {
  id: string;
  username?: string;
  password?: string;
  fullName?: string;
  group?: string;
  status?: string;
  authVersion?: string;
  personalPassword?: boolean;
};

type InstructorRow = {
  id: string;
  username?: string;
  password?: string;
  fullName?: string;
  subject?: string;
  status?: string;
  authVersion?: string;
  personalPassword?: boolean;
};

type KirishNatijasi = {token: string; user: {role: string; [key: string]: unknown}; [key: string]: unknown};

export async function kirishJavobi(req: VercelRequest, res: VercelResponse, data: KirishNatijasi, qoshimchaCookie: string[] = [], haqiqiyKirish = false, adminKorigi = false) {
  const holat = await hisobHolati({ role: data.user.role as 'teacher' | 'student' | 'instructor', sid: String(data.user.id), u: String(data.user.username) });
  data = { ...data, user: { ...data.user, ...holat } };
  await tokenniRoyxatgaOl(data.token);
  const old = await requireAnyRole(req);
  const adminniSaqlash = old?.role === 'teacher' && data.user.role !== 'teacher' && (!haqiqiyKirish || adminKorigi);
  // Sessiya tekshiruvi, profil almashishi va admin taqlidi login hisoblanmaydi.
  if (haqiqiyKirish && !adminniSaqlash && data.user.role === 'student') {
    await getSql()`UPDATE students SET last_login_at = clock_timestamp() WHERE id = ${String(data.user.id)}`;
  } else if (haqiqiyKirish && !adminniSaqlash && data.user.role === 'instructor') {
    await getSql()`UPDATE instructors SET last_login_at = clock_timestamp() WHERE id = ${String(data.user.id)}`;
  }
  if (!brauzerSoRovi(req)) return json(res, 200, data);
  const cookies = [sessiyaCookie(req, data.token), ...qoshimchaCookie];
  if (adminniSaqlash) {
    // Adminning qaytish kaliti ham HttpOnly; brauzer kodi uni ko‘rmaydi.
    cookies.push(sessiyaCookie(req, soRovTokeni(req), ADMIN_COOKIE));
  } else {
    await Promise.all([sessiyaniBekorQil(soRovTokeni(req)), sessiyaniBekorQil(cookieQiymati(req, ADMIN_COOKIE))]);
    cookies.push(sessiyaCookie(req, '', ADMIN_COOKIE));
  }
  cookieYoz(res, cookies);
  return json(res, 200, {...data, token: null});
}

export async function haqiqiyKirishJavobi(req: VercelRequest, res: VercelResponse, data: KirishNatijasi, qoshimchaCookie: string[] = [], adminKorigi = false) {
  return kirishJavobi(req, res, data, qoshimchaCookie, true, adminKorigi);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return methodNotAllowed(res, ["POST"]);
  if (!manbaRuxsatli(req)) return json(res, 403, {error: 'So‘rov manbasiga ruxsat yo‘q.'});

  try {
    await ensureSchema();

    const body = readJsonBody(req);
    if (body?.adminKorigi !== undefined && typeof body.adminKorigi !== 'boolean') return json(res, 400, { error: 'Kirish amali noto‘g‘ri.' });
    const adminKorigi = body?.adminKorigi === true;
    if (adminKorigi && !await requireTeacher(req)) return json(res, 403, { error: 'Sessiya ko‘rigi uchun faol admin hisobi kerak.' });
    const username = cleanString(body?.username, 120);
    const password = cleanString(body?.password, 200);
    if (!username || !password) {
      return json(res, 400, { error: "Login va parol kerak" });
    }

    const ip = clientIp(req);
    // Limiter ishlamasa login rad etiladi — bruteforce oynasi ochilib qolmasin.
    const byIp = await consumeRateLimit(`login:ip:${ip}`, IP_LIMIT, WINDOW_SECONDS, true, false);
    if (!byIp.allowed) {
      return tooManyRequests(
        res,
        byIp.retryAfterSeconds,
        "Juda ko‘p urinish. Bir necha daqiqadan so‘ng qayta urinib ko‘ring.",
      );
    }

    /*
     * Blok ikki o‘lchovda: shu login bo‘yicha va shu manzil bo‘yicha.
     *
     * Admin manzil blokidan ozod — aks holda maktabning umumiy manzilidan
     * kelgan o‘quvchi xatolari uni ham chiqarib yuborardi, ya’ni blokni
     * ochish kerak bo‘lgan paytda tizimga kira olmasdi. Uning logini
     * bo‘yicha blok saqlanadi.
     */
    const adminLogin = isAdminUsername(username);
    const [userLock, ipLock] = await Promise.all([
      checkLockout("user", loginKaliti(username, ip)),
      adminLogin ? Promise.resolve(null) : checkLockout("ip", ip),
    ]);
    const activeLock = userLock.locked ? userLock : ipLock?.locked ? ipLock : null;
    // Begona IP loginni bloklab, haqiqiy adminni ham yopib qo‘ymasligi kerak.
    // Blokdagi admin tekshiruvi IP bo‘yicha alohida tor chegara ostida qoladi:
    // global blokni aylanib o‘tib scrypt bilan serverni band qilish mumkin emas.
    let tasdiqlanganAdmin: string | null = null;
    if (activeLock && adminLogin) {
      const tekshiruv = await consumeRateLimit(`login:admin-recovery:${username.toLowerCase()}:${ip}`, 10, WINDOW_SECONDS, true, false);
      if (tekshiruv.allowed) tasdiqlanganAdmin = await matchServerAdminAsync(username, password);
    }
    if (activeLock && !tasdiqlanganAdmin) {
      return tooManyRequests(res, activeLock.retryAfterSeconds, lockoutMessage(activeLock));
    }

    if (!adminConfigured()) {
      console.warn('Administrator sozlanmagan yoki paroli 12 belgidan qisqa — admin kirishi yopiq. Maxfiy sozlamani tekshiring.');
    }

    const adminName = tasdiqlanganAdmin || await matchServerAdminAsync(username, password);
    if (adminName) {
      await Promise.all([clearLockout("user", loginKaliti(username, ip)), clearLockout("ip", ip)]);
      return await haqiqiyKirishJavobi(req, res, {
        token: issueTeacherToken(adminName),
        user: {
          id: "teacher-admin",
          username: adminName,
          fullName: "Administrator",
          role: "teacher",
        },
      });
    }

    const sql = getSql();

    /*
     * Xato urinishni qayd etadi va javobni qaytaradi.
     *
     * Xabar har doim bir xil — qaysi login mavjudligi sizib chiqmasin. Blok
     * darajasi oshib ketgan bo'lsa 429 bilan kutish vaqti beriladi.
     */
    const failLogin = async () => {
      const [afterUser, afterIp] = await Promise.all([
        registerFailure("user", loginKaliti(username, ip)),
        adminLogin ? Promise.resolve(null) : registerFailure("ip", ip),
      ]);
      const locked = afterUser.locked ? afterUser : afterIp?.locked ? afterIp : null;
      if (locked) {
        return tooManyRequests(res, locked.retryAfterSeconds, lockoutMessage(locked));
      }
      return json(res, 401, { error: "Login yoki parol noto‘g‘ri." });
    };

    /*
     * O'qituvchi hisoblari alohida jadvalda. Loginlar ikkala jadval bo'ylab
     * takrorlanmaydi (hisob yaratishda tekshiriladi), shuning uchun qidiruv
     * tartibi natijaga ta'sir qilmaydi.
     */
    const instructorRows = (await sql`
      SELECT data FROM instructors
      WHERE lower(data->>'username') = lower(${username})
      LIMIT 1
    `) as { data: InstructorRow }[];

    const instructor = instructorRows[0]?.data;
    if (instructor?.username) {
      if (!await verifyPasswordAsync(password, instructor.password || "")) return failLogin();
      if (instructor.status === "inactive") {
        return json(res, 403, { error: "Hisob faol emas." });
      }

      await Promise.all([clearLockout("user", loginKaliti(username, ip)), clearLockout("ip", ip)]);

      const maintenance = await getMaintenance();
      if (maintenance.enabled && !allowedDuringMaintenance("instructor", instructor.username)) {
        return json(res, 503, {
          error: maintenance.message,
          maintenance: true,
          contact: adminContact(),
        });
      }

      /*
       * Obunasi tugagan o'qituvchi ham kiradi: o'tgan natijalarni ko'rish
       * ochiq qoladi, cheklov faqat qayta yechishga ruxsat berishda.
       */
      const subscription = await subscriptionFor(instructor.username, "instructor");

      if (!instructor.personalPassword && parolniYangilashKerak(instructor.password || "")) {
        const migrated = { ...instructor, password: encryptPassword(password) };
        const changed = await sql`
          UPDATE instructors SET data = ${migrated as never}, updated_at = NOW()
          WHERE id = ${instructor.id} AND data->>'password'=${instructor.password || ''}
            AND COALESCE(data->>'authVersion','')=${instructor.authVersion || ''} RETURNING id
        `;
        if (!changed.length) return json(res,401,{error:'Hisob holati o‘zgargan. Qayta kiring.'});
        instructor.password = migrated.password;
      }

      return await haqiqiyKirishJavobi(req, res, {
        token: issueInstructorToken({
          id: instructor.id,
          username: instructor.username,
          fullName: instructor.fullName,
          subject: instructor.subject, password: instructor.password, authVersion: instructor.authVersion,
        }),
        user: {
          id: instructor.id,
          username: instructor.username,
          fullName: instructor.fullName || instructor.username,
          role: "instructor",
          subject: instructor.subject,
          subscriptionActive: subscription.active,
          subscriptionExpiresAt: subscription.expiresAt,
          subscriptionDaysLeft: subscription.daysLeft,
          subscription: subscription.subscription ?? undefined,
        },
        contact: adminContact(),
      }, [], adminKorigi);
    }

    const rows = (await sql`
      SELECT data FROM students
      WHERE lower(data->>'username') = lower(${username})
      LIMIT 1
    `) as { data: StudentRow }[];

    const student = rows[0]?.data;
    if (!student || !student.username || !await verifyPasswordAsync(password, student.password || "")) {
      return failLogin();
    }
    if (student.status === "inactive") {
      return json(res, 403, { error: "Hisob faol emas." });
    }

    // Parol to‘g‘ri — hisob ham, daraja ham nollanadi.
    await Promise.all([clearLockout("user", loginKaliti(username, ip)), clearLockout("ip", ip)]);

    /*
     * Rekonstruksiya rejimi. Admin yuqorida qaytib ketgan, bu yerga faqat
     * o‘quvchilar tushadi: ulardan `.env` da ko‘rsatilgan sinov hisobigina
     * o‘tadi.
     */
    const maintenance = await getMaintenance();
    if (maintenance.enabled && !allowedDuringMaintenance("student", student.username)) {
      return json(res, 503, {
        error: maintenance.message,
        maintenance: true,
        contact: adminContact(),
      });
    }

    /*
     * Obuna tugagan bo‘lsa ham kirish ochiq qoladi: o‘quvchi eski
     * natijalarini ko‘ra olishi kerak. To‘siq faqat yangi test boshlashda
     * ishlaydi (`/api/sessions`).
     */
    const subscription = await subscriptionFor(student.username);

    // Eski ochiq parol muvaffaqiyatli login vaqtida shifrlangan formatga ko'chadi.
    if (!student.personalPassword && parolniYangilashKerak(student.password || "")) {
      const migrated = { ...student, password: encryptPassword(password) };
      const changed = await sql`
        UPDATE students SET data = ${migrated as never}, updated_at = NOW()
        WHERE id = ${student.id} AND data->>'password'=${student.password || ''}
          AND COALESCE(data->>'authVersion','')=${student.authVersion || ''} RETURNING id
      `;
      if (!changed.length) return json(res,401,{error:'Hisob holati o‘zgargan. Qayta kiring.'});
      student.password = migrated.password;
    }

    return await haqiqiyKirishJavobi(req, res, {
        token: issueStudentToken({
        id: student.id,
        username: student.username,
        fullName: student.fullName,
        group: student.group, password: student.password, authVersion: student.authVersion,
      }),
      user: {
        id: student.id,
        username: student.username,
        fullName: student.fullName || student.username,
        role: "student",
        group: student.group,
        subscriptionActive: subscription.active,
        subscriptionExpiresAt: subscription.expiresAt,
        subscriptionDaysLeft: subscription.daysLeft,
        // O'quvchi paneli sanani shu ob'ektdan oladi — admin ro'yxati ham
        // aynan shu tavsifni ko'rsatadi.
        subscription: subscription.subscription ?? undefined,
      },
      contact: adminContact(),
    }, [], adminKorigi);
  } catch (err) {
    return serverError(res, err, "auth/login");
  }
}

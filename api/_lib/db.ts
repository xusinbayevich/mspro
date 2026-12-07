import { randomUUID } from "node:crypto";
import { createPgSql, type SqlClient } from "./pgSql.js";
import { accountPasswordFingerprint, constantTimeEquals } from "./auth.js";
import { auditSxemasiniTayyorla } from './auditSxema.js';
import { kirishSxemasiniTayyorla } from './kirishSxemasi.js';

let schemaReady = false;
let schemaPromise: Promise<void> | null = null;
let sqlClient: SqlClient | null = null;

export function getSql(): SqlClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL topilmadi. Vercel Environment Variables ga qo‘ying.");
  }
  if (!sqlClient) {
    sqlClient = createPgSql(url);
  }

  return sqlClient;
}

export async function closeSql(): Promise<void> {
  if (!sqlClient) return;

  await sqlClient.close();
  sqlClient = null;
}

/**
 * Sxemani tayyorlaydi. Barcha DDL bitta tranzaksiyada ketadi —
 * serverless cold start’da bitta HTTP borish-kelishi.
 */
export async function ensureSchema() {
  if (schemaReady) return;
  // Oracle VM kabi uzoq ishlaydigan production processlarda migratsiya deploy
  // bosqichida alohida bajariladi; API cold-start yo'lida DDL ishlamaydi.
  if (process.env.AUTO_MIGRATE?.trim().toLowerCase() === "false") {
    schemaReady = true;
    return;
  }
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = getSql();
      try {
        await sql.transaction([
    // Bir vaqtda ko‘tarilgan ikki nusxaning DDL’i bir-birini qulflab qo‘ymasin (deadlock) — navbat bilan o‘tadi.
    sql`SELECT pg_advisory_xact_lock(hashtext('xmath:ensureSchema'))`,
    sql`CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at TIMESTAMPTZ NOT NULL,
      last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`,
    sql`CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx ON auth_sessions (expires_at)`,
    sql`
      CREATE TABLE IF NOT EXISTS quizzes (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE TABLE IF NOT EXISTS results (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        student_username TEXT,
        attempt_number INT,
        idempotency_key TEXT,
        data JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`ALTER TABLE results ADD COLUMN IF NOT EXISTS student_username TEXT`,
    sql`ALTER TABLE results ADD COLUMN IF NOT EXISTS attempt_number INT`,
    sql`ALTER TABLE results ADD COLUMN IF NOT EXISTS idempotency_key TEXT`,
    sql`
      UPDATE results
      SET student_username = lower(data->>'studentUsername')
      WHERE student_username IS NULL AND data->>'studentUsername' IS NOT NULL
    `,
    sql`
      WITH ranked AS (
        SELECT id,
               row_number() OVER (
                 PARTITION BY quiz_id, lower(student_username)
                 ORDER BY created_at, id
               )::int AS attempt_number
        FROM results
        WHERE student_username IS NOT NULL
      )
      UPDATE results AS result
      SET attempt_number = ranked.attempt_number
      FROM ranked
      WHERE result.id = ranked.id
        AND result.attempt_number IS NULL
    `,
    sql`CREATE INDEX IF NOT EXISTS results_quiz_id_idx ON results (quiz_id)`,
    sql`
      CREATE INDEX IF NOT EXISTS results_student_idx
        ON results (quiz_id, lower(student_username))
    `,
    sql`
      CREATE UNIQUE INDEX IF NOT EXISTS results_attempt_unique_idx
        ON results (quiz_id, lower(student_username), attempt_number)
        WHERE student_username IS NOT NULL AND attempt_number IS NOT NULL
    `,
    sql`
      CREATE UNIQUE INDEX IF NOT EXISTS results_idempotency_unique_idx
        ON results (quiz_id, lower(student_username), idempotency_key)
        WHERE student_username IS NOT NULL AND idempotency_key IS NOT NULL
    `,
    sql`
      CREATE TABLE IF NOT EXISTS subjects (
        name TEXT PRIMARY KEY
      )
    `,
    sql`
      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        hits INT NOT NULL DEFAULT 0,
        window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE UNIQUE INDEX IF NOT EXISTS students_username_unique_idx
        ON students ((lower(data->>'username')))
    `,
    sql`
      CREATE TABLE IF NOT EXISTS test_retake_requests (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        quiz_title TEXT,
        student_username TEXT NOT NULL,
        student_name TEXT NOT NULL,
        student_group TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        reviewed_at TIMESTAMPTZ,
        reviewed_by TEXT,
        note TEXT
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS retake_req_student_idx
        ON test_retake_requests (lower(student_username), quiz_id)
    `,
    sql`
      CREATE INDEX IF NOT EXISTS retake_req_status_idx
        ON test_retake_requests (status)
    `,
    sql`
      CREATE UNIQUE INDEX IF NOT EXISTS retake_req_active_unique_idx
        ON test_retake_requests (quiz_id, lower(student_username))
        WHERE status IN ('pending', 'approved')
    `,
    sql`
      /*
       * Word manba fayli testdan alohida saqlanadi.
       *
       * Ilgari u quizzes.data ichida base64 ko'rinishida turardi: bitta test
       * 5-10 MB ga yetar, chop etish "request entity too large" bilan tugar va
       * katalog so'rovi har safar barcha manba fayllarni ham tortib kelardi.
       * Endi u faqat admin so'raganda o'qiladi.
       */
      CREATE TABLE IF NOT EXISTS quiz_sources (
        quiz_id TEXT PRIMARY KEY,
        file_name TEXT NOT NULL,
        data_url TEXT NOT NULL,
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      /* Eski testlardagi manba fayllar yangi jadvalga ko'chiriladi. */
      INSERT INTO quiz_sources (quiz_id, file_name, data_url, uploaded_at)
      SELECT
        id,
        COALESCE(data->'sourceDocx'->>'fileName', 'manba.docx'),
        data->'sourceDocx'->>'dataUrl',
        COALESCE((data->'sourceDocx'->>'uploadedAt')::timestamptz, NOW())
      FROM quizzes
      WHERE data->'sourceDocx'->>'dataUrl' IS NOT NULL
      ON CONFLICT (quiz_id) DO NOTHING
    `,
    sql`
      /* Ko'chirilgandan keyin test yozuvi yengillashadi. */
      UPDATE quizzes
      SET data = data - 'sourceDocx'
      WHERE data ? 'sourceDocx'
    `,
    sql`
      /*
       * Testning boshlanish vaqti. Taymer brauzerda sanaladi, lekin yakuniy
       * hisob shu yozuvga tayanadi — localStorage o‘zgartirilsa ham server
       * haqiqiy vaqtni biladi.
       */
      CREATE TABLE IF NOT EXISTS quiz_sessions (
        quiz_id TEXT NOT NULL,
        student_username TEXT NOT NULL,
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (quiz_id, student_username)
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS quiz_sessions_started_idx
        ON quiz_sessions (started_at)
    `,
    sql`
      /*
       * Belgilangan javoblar sessiya bilan birga serverda turadi.
       *
       * Ilgari ular faqat brauzerda edi: o'quvchi boshqa qurilmadan kirsa
       * yoki brauzer ma'lumotini tozalasa, yechgan savollari yo'qolardi.
       */
      ALTER TABLE quiz_sessions ADD COLUMN IF NOT EXISTS answers JSONB NOT NULL DEFAULT '{}'::jsonb
    `,
    sql`
      /*
       * Sarflangan vaqt — taymer shu ustunga tayanadi, started_at ga emas.
       *
       * Aloqa uzilib, o'quvchi 12 soatdan keyin qaytsa, real o'tgan vaqt
       * bo'yicha hisoblasak testi allaqachon tugagan bo'lardi. Vaqt esa faqat
       * o'quvchi ekranda bo'lganda oqishi kerak: 60 daqiqalik testda 5 daqiqa
       * ishlab chiqib ketgan bo'lsa, qaytganda 55 daqiqa qoladi.
       */
      ALTER TABLE quiz_sessions ADD COLUMN IF NOT EXISTS time_spent_seconds INT NOT NULL DEFAULT 0
    `,
    sql`
      /** Oxirgi faollik — sarflangan vaqt shu nuqtadan o'lchanadi. */
      ALTER TABLE quiz_sessions ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    `,
    sql`
      /** Sessiya ochilishida band qilingan urinish raqami. */
      ALTER TABLE quiz_sessions ADD COLUMN IF NOT EXISTS attempt_number INT
    `,
    sql`
      /** O'quvchi to'xtagan savol — qaytganda o'sha joydan ochiladi. */
      ALTER TABLE quiz_sessions ADD COLUMN IF NOT EXISTS current_index INT NOT NULL DEFAULT 0
    `,
    sql`ALTER TABLE quiz_sessions ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 0`,
    sql`
      /*
       * O‘chirilgan o‘quvchi loginlari. Bir xil login qayta ishlatilsa yangi
       * o‘quvchi eski natijalarni meros qilib olardi — admin ogohlantiriladi.
       */
      CREATE TABLE IF NOT EXISTS retired_student_logins (
        username TEXT PRIMARY KEY,
        full_name TEXT,
        previous_id TEXT,
        retired_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE TABLE IF NOT EXISTS archived_retake_requests (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        archived_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      /*
       * Platforma sozlamalari — admin panelidan o‘zgaradigan holatlar.
       *
       * Rekonstruksiya rejimi shu yerda saqlanadi: .env da bo‘lsa har
       * yoqish/o‘chirishda container qayta ishga tushishi kerak edi.
       */
      CREATE TABLE IF NOT EXISTS platform_settings (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_by TEXT
      )
    `,
    sql`
      /*
       * Parolni ketma-ket noto‘g‘ri terishga qarshi bosqichma-bosqich blok.
       *
       * rate_limits jadvali sobit oynali: 15 daqiqada N urinish. Bu botni
       * sekinlashtiradi, lekin to‘xtatmaydi — oyna tugashi bilan u yana
       * urinaveradi. Shuning uchun daraja saqlanadi: har 5 ta xatodan keyin
       * blok uzayadi (5 daqiqa → 30 daqiqa → 5 soat).
       *
       * scope ikki xil: user (bitta login nishonga olinganda) va ip
       * (bitta manzildan turli loginlar sinab ko‘rilganda).
       */
      CREATE TABLE IF NOT EXISTS login_lockouts (
        scope TEXT NOT NULL,
        identifier TEXT NOT NULL,
        fails INT NOT NULL DEFAULT 0,
        level INT NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ,
        last_fail_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (scope, identifier)
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS login_lockouts_locked_idx
        ON login_lockouts (locked_until)
    `,
    sql`
      /*
       * Obuna muddati. NULL — obuna hali belgilanmagan.
       *
       * Admin to‘lovni qo‘lda qabul qiladi va shu ustunga muddat qo‘yadi;
       * bir oy 31 kun hisoblanadi.
       */
      ALTER TABLE students ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ
    `,
    sql`
      CREATE INDEX IF NOT EXISTS students_subscription_idx
        ON students (subscription_expires_at)
    `,
    sql`
      /*
       * Oxirgi berilgan paket (1m / 3m / 6m / 1y).
       *
       * Muddatning o‘zidan paketni tiklab bo‘lmaydi — qolgan kunlar to‘lov
       * kuniga va oldingi obuna qoldig‘iga bog‘liq. Paket nomi o‘quvchiga
       * ko‘rsatilgani uchun u taxmin qilinmasdan shu yerda saqlanadi.
       */
      ALTER TABLE students ADD COLUMN IF NOT EXISTS subscription_plan TEXT
    `,
    sql`
      /*
       * Testning avtomatik yakunlanish vaqti.
       *
       * NULL bo'lsa test admin qo'li bilan yopilguncha ochiq turadi.
       * Vaqt kelganda tizim o'zi yopadi: ochiq sessiyalar belgilangan
       * javoblari bo'yicha baholanib, natija sifatida yoziladi.
       */
      ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ
    `,
    sql`
      /* Yopilishi kerak bo'lgan testlarni topish uchun. */
      CREATE INDEX IF NOT EXISTS quizzes_ends_at_idx
        ON quizzes (ends_at)
        WHERE ends_at IS NOT NULL
    `,
    sql`
      /*
       * Arxivlash vaqti.
       *
       * Arxiv — status ustunidan ALOHIDA bayroq, ataylab. Agar arxivlash
       * testni 'closed' ga o'tkazadigan bo'lsa, arxivdan qaytarilganda
       * uning asl holati (ochiq edimi, yopiq edimi) tiklanmas edi.
       * Shu ustun NULL bo'lgani — test faol; sana turgani — arxivda,
       * lekin status o'zgarmagan holda saqlanib turadi.
       *
       * Arxivlangan test katalogga chiqmaydi va yechib bo'lmaydi, ammo
       * natijalari joyida qoladi: o'quvchi o'z ballini tarixda ko'raveradi.
       */
      ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ
    `,
    sql`
      /*
       * Katalog so'rovi arxivlanganlarni chiqarib tashlaydi, shuning uchun
       * indeks aynan faol testlar uchun (qisman indeks — arxiv odatda oz).
       */
      CREATE INDEX IF NOT EXISTS quizzes_archived_at_idx
        ON quizzes (archived_at)
        WHERE archived_at IS NOT NULL
    `,
    sql`
      /*
       * Fan o'qituvchilari (instructor).
       *
       * Admin .env da, o'quvchilar students jadvalida — ustozlar uchun
       * uchinchi saqlash joyi. Tuzilishi students bilan bir xil (JSONB +
       * obunaning alohida ustunlari), shuning uchun parol shifrlash,
       * bloklash va obuna kodlari ikkala jadvalda ham o'zgarishsiz ishlaydi.
       *
       * data ichida: fullName, username, password, subject, status, createdAt
       */
      CREATE TABLE IF NOT EXISTS instructors (
        id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        subscription_expires_at TIMESTAMPTZ,
        subscription_plan TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE UNIQUE INDEX IF NOT EXISTS instructors_username_unique_idx
        ON instructors ((lower(data->>'username')))
    `,
    sql`ALTER TABLE students ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ`,
    sql`ALTER TABLE instructors ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ`,
    sql`
      CREATE INDEX IF NOT EXISTS instructors_subscription_idx
        ON instructors (subscription_expires_at)
    `,
    sql`
      /*
       * Testni ustozga biriktirish.
       *
       * Ustoz faqat shu yerda o'zi ko'rsatilgan testlarning natijalarini
       * ko'radi. Alohida jadval: bugun bitta ustoz biriktiriladi, ammo bir
       * testni ikki ustoz baham ko'rishi kerak bo'lsa sxema o'zgarmaydi.
       */
      CREATE TABLE IF NOT EXISTS quiz_instructors (
        quiz_id TEXT NOT NULL,
        instructor_id TEXT NOT NULL,
        assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        assigned_by TEXT,
        PRIMARY KEY (quiz_id, instructor_id)
      )
    `,
    sql`
      /*
       * O'quvchining sinfi (guruhi) — JSONB dan hisoblanadigan ustun.
       *
       * Guruh asl holida data->>'group' ichida turadi va butun kod o'shandan
       * o'qiydi. Bu yerda uni alohida ustunga KO'CHIRMAYMIZ, balki
       * GENERATED ALWAYS bilan hisoblatamiz: yozuv bitta joyda qoladi,
       * ustun esa o'zi yangilanadi.
       *
       * Sabab — ikki manba xavfi: ustunni qo'lda yangilaydigan bo'lsak,
       * bitta UPDATE unutilganda guruh ikki joyda ikki xil bo'lib qolardi
       * (platformada bu turdagi nomutanosiblik ilgari ham uchragan).
       */
      ALTER TABLE students
        ADD COLUMN IF NOT EXISTS group_name TEXT
        GENERATED ALWAYS AS (data->>'group') STORED
    `,
    sql`
      /* Sinf bo'yicha filtrlash va saralash uchun. */
      CREATE INDEX IF NOT EXISTS students_group_name_idx
        ON students (group_name)
        WHERE group_name IS NOT NULL
    `,
    sql`
      /*
       * O'quvchi ↔ fan o'qituvchisi biriktirishi.
       *
       * Bu bog'lanish o'quvchining test yechishini CHEKLAMAYDI (buni
       * quizzes.audience va guruhlar hal qiladi). U o'qituvchi kimning
       * natijalarini ko'rishini belgilaydi: ustoz faqat o'z o'quvchisini
       * ko'radi — shu jadval yoki guruhi orqali (ustoz_oquvchisimi).
       *
       * ON DELETE CASCADE — o'quvchi yoki o'qituvchi o'chsa, bog'lanish
       * yetim qolmasin.
       */
      CREATE TABLE IF NOT EXISTS instructor_students (
        instructor_id TEXT NOT NULL REFERENCES instructors(id) ON DELETE CASCADE,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (instructor_id, student_id)
      )
    `,
    sql`
      /* "Bu o'quvchi kimlarga biriktirilgan" so'rovi uchun. */
      CREATE INDEX IF NOT EXISTS instructor_students_student_idx
        ON instructor_students (student_id)
    `,
    sql`
      /* "Mening testlarim" so'rovi shu indeks bo'yicha ketadi. */
      CREATE INDEX IF NOT EXISTS quiz_instructors_instructor_idx
        ON quiz_instructors (instructor_id)
    `,
    sql`
      /* Ustoz o'z shaxsiy ro'yxatida testni arxivlash imkoniyati. */
      ALTER TABLE quiz_instructors ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ
    `,
    sql`
      /* Pedagogik tavsiyalar — o'qituvchilar tomonidan o'quvchilarga yozilgan tavsiyalar */
      CREATE TABLE IF NOT EXISTS student_recommendations (
        id TEXT PRIMARY KEY,
        student_id TEXT,
        student_key TEXT NOT NULL,
        student_username TEXT,
        student_name TEXT NOT NULL,
        author_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        author_role TEXT NOT NULL DEFAULT 'instructor',
        quiz_id TEXT,
        text TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        read_at TIMESTAMPTZ,
        deleted_at TIMESTAMPTZ
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS student_rec_key_idx
        ON student_recommendations (student_key, created_at DESC)
    `,
    sql`
      CREATE INDEX IF NOT EXISTS student_rec_author_idx
        ON student_recommendations (author_id, created_at DESC)
    `,
    sql`
      CREATE INDEX IF NOT EXISTS student_rec_student_id_idx
        ON student_recommendations (student_id, created_at DESC)
    `,
    sql`
      /* Testlarni chop etish so'rovlari (Admin ruxsati tizimi) */
      CREATE TABLE IF NOT EXISTS quiz_print_requests (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL,
        quiz_title TEXT NOT NULL,
        instructor_id TEXT NOT NULL,
        instructor_name TEXT NOT NULL,
        rejim TEXT NOT NULL DEFAULT 'toza',
        status TEXT NOT NULL DEFAULT 'pending',
        reason TEXT,
        admin_reply TEXT,
        requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        reviewed_at TIMESTAMPTZ,
        reviewed_by TEXT
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS quiz_print_req_inst_idx
        ON quiz_print_requests (instructor_id, requested_at DESC)
    `,
    sql`
      CREATE INDEX IF NOT EXISTS quiz_print_req_quiz_idx
        ON quiz_print_requests (quiz_id, status)
    `,
    /*
     * ── Guruhlar va testni kimga berish ──
     *
     * Test kimga KO'RINISHINI faqat guruh va alohida o'quvchi biriktirish
     * hal qiladi; ustoz biriktirish (quiz_instructors) esa faqat kim
     * BOSHQARISHINI. Qoidalar bazaning o'zida — pastdagi ikki funksiyada —
     * turadi, endpointlar ularni chaqiradi: shart bir joyda, ko'chirilib
     * har yerda boshqacha yozilib qolmaydi.
     */
    sql`
      /* Guruh (sinf): 7A, 8B, "Tarix kursi". O'chirilmaydi — arxivlanadi. */
      CREATE TABLE IF NOT EXISTS groups (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        subject_id TEXT,
        archived_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE UNIQUE INDEX IF NOT EXISTS groups_name_uq
        ON groups (lower(name)) WHERE archived_at IS NULL
    `,
    sql`
      /* O'quvchi qaysi guruhlarda — bir o'quvchi bir necha guruhda bo'la oladi. */
      CREATE TABLE IF NOT EXISTS group_members (
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (group_id, student_id)
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS group_members_student_idx ON group_members (student_id)
    `,
    sql`
      /* Guruh qaysi ustoz(lar)niki — ustoz kimning natijasini ko'rishini hal qiladi. */
      CREATE TABLE IF NOT EXISTS group_instructors (
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        instructor_id TEXT NOT NULL REFERENCES instructors(id) ON DELETE CASCADE,
        PRIMARY KEY (group_id, instructor_id)
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS group_instructors_instructor_idx
        ON group_instructors (instructor_id)
    `,
    sql`
      /*
       * Test qaysi guruhlarga berilgan. RESTRICT — guruh test ostidan
       * jimgina yo'qolib, test kutilmaganda boshqalarga ochilib qolmasin.
       */
      CREATE TABLE IF NOT EXISTS quiz_groups (
        quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
        group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE RESTRICT,
        PRIMARY KEY (quiz_id, group_id)
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS quiz_groups_group_idx ON quiz_groups (group_id)
    `,
    sql`
      /* Test alohida qaysi o'quvchilarga berilgan (kasal bo'lgan, boshqa guruhdan qo'shilgan). */
      CREATE TABLE IF NOT EXISTS quiz_students (
        quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (quiz_id, student_id)
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS quiz_students_student_idx ON quiz_students (student_id)
    `,
    sql`
      /*
       * Kim onlayn (admin bo'limi). Har foydalanuvchining OXIRGI holati:
       * sahifa ochiq turganda brauzer har daqiqada belgi yuboradi.
       * session_started_at — 5 daqiqadan uzoq tanaffusdan keyin yangilanadi
       * ("qancha vaqtdan beri saytda").
       */
      CREATE TABLE IF NOT EXISTS presence (
        user_key TEXT PRIMARY KEY,
        role TEXT NOT NULL,
        username TEXT NOT NULL,
        full_name TEXT,
        grp TEXT,
        page TEXT,
        quiz_id TEXT,
        device TEXT,
        last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        session_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS presence_last_seen_idx ON presence (last_seen DESC)
    `,
    sql`
      /* Soatlik faollik: kim qaysi kuni qaysi soatda saytda bo'lgan (30 kun). */
      CREATE TABLE IF NOT EXISTS presence_hours (
        user_key TEXT NOT NULL,
        day DATE NOT NULL,
        hour SMALLINT NOT NULL,
        PRIMARY KEY (user_key, day, hour)
      )
    `,
    sql`CREATE INDEX IF NOT EXISTS presence_hours_day_hour_idx ON presence_hours(day, hour, user_key)`,
    sql`CREATE INDEX IF NOT EXISTS results_presence_history_idx ON results(lower(student_username), created_at DESC, id DESC)`,
    sql`
      /*
       * Test kimga ochiq: 'public' — hammaga, 'selected' — faqat biriktirilgan
       * guruh a'zolari va alohida o'quvchilarga.
       *
       * Belgi aniq saqlanadi, "guruhi yo'q bo'lsa ochiq" deb taxmin
       * qilinmaydi: aks holda oxirgi guruh olib tashlanganda nazorat ishi
       * butun platformaga ochilib ketardi. 'selected' test biriktirilgan
       * hech kim qolmasa — hech kimga ko'rinmaydi (xavfsiz tomon).
       * Mavjud testlar 'public' bo'lib qoladi: sayt avvalgidek ishlaydi.
       */
      ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS audience TEXT NOT NULL DEFAULT 'public'
    `,
    sql`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quizzes_audience_valid') THEN
          ALTER TABLE quizzes ADD CONSTRAINT quizzes_audience_valid
            CHECK (audience IN ('public', 'selected'));
        END IF;
      END
      $$
    `,
    sql`
      /*
       * O'quvchi shu ustozniki: ustozga to'g'ridan-to'g'ri biriktirilgan
       * YOKI ustoz dars beradigan (arxivlanmagan) guruh a'zosi.
       * Ustoz faqat shunday o'quvchilarning natijasi va sessiyasini ko'radi.
       */
      CREATE OR REPLACE FUNCTION ustoz_oquvchisimi(p_ustoz TEXT, p_oquvchi TEXT)
      RETURNS boolean LANGUAGE sql STABLE AS $fn$
        SELECT EXISTS (
                 SELECT 1 FROM instructor_students
                 WHERE instructor_id = p_ustoz AND student_id = p_oquvchi
               )
            OR EXISTS (
                 SELECT 1
                 FROM group_members gm
                 JOIN group_instructors gi ON gi.group_id = gm.group_id
                 JOIN groups g ON g.id = gm.group_id AND g.archived_at IS NULL
                 WHERE gi.instructor_id = p_ustoz AND gm.student_id = p_oquvchi
               )
      $fn$
    `,
    sql`
      /*
       * O'quvchi shu testni ko'ra oladi: test hammaga ochiq YOKI o'quvchi
       * testga biriktirilgan guruh a'zosi YOKI testga alohida biriktirilgan.
       * Test topilmasa — false.
       */
      CREATE OR REPLACE FUNCTION oquvchi_testni_koradimi(p_test TEXT, p_oquvchi TEXT)
      RETURNS boolean LANGUAGE sql STABLE AS $fn$
        SELECT COALESCE((SELECT audience = 'public' FROM quizzes WHERE id = p_test), false)
            OR EXISTS (
                 SELECT 1
                 FROM quiz_groups qg
                 JOIN group_members gm ON gm.group_id = qg.group_id
                 JOIN groups g ON g.id = qg.group_id AND g.archived_at IS NULL
                 WHERE qg.quiz_id = p_test AND gm.student_id = p_oquvchi
               )
            OR EXISTS (
                 SELECT 1 FROM quiz_students
                 WHERE quiz_id = p_test AND student_id = p_oquvchi
               )
      $fn$
    `,
    sql`
      /*
       * E'lonlar — faqat admin yozadi. auditoriya: 'barchaga' (odatiy),
       * 'ustozlarga' yoki 'oquvchilarga'. Qadalganlar ro'yxat boshida turadi.
       */
      CREATE TABLE IF NOT EXISTS announcements (
        id TEXT PRIMARY KEY,
        sarlavha TEXT NOT NULL,
        matn TEXT NOT NULL,
        auditoriya TEXT NOT NULL DEFAULT 'barchaga'
          CHECK (auditoriya IN ('barchaga', 'ustozlarga', 'oquvchilarga')),
        qadalgan BOOLEAN NOT NULL DEFAULT FALSE,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE INDEX IF NOT EXISTS announcements_tartib_idx
        ON announcements (qadalgan DESC, created_at DESC)
    `,
    sql`
      /*
       * Landing reklamalari — faqat admin yozadi. joy: 'qator' (yuqori ingichka
       * qator, rasmsiz), 'katta' (birinchi ekrandan oldin), 'banner' (birinchi
       * ekrandan keyin), 'pastki' (yakuniy chaqiruvdan keyin). Rasmlar admin
       * kesgan WebP data URL ko'rinishida; landingga /api/reklama/rasm orqali
       * beriladi. korishlar/bosishlar — faqat umumiy son, kim ekani saqlanmaydi.
       */
      CREATE TABLE IF NOT EXISTS reklamalar (
        id TEXT PRIMARY KEY,
        joy TEXT NOT NULL CHECK (joy IN ('qator', 'katta', 'banner', 'pastki')),
        sarlavha TEXT NOT NULL DEFAULT '',
        matn TEXT NOT NULL DEFAULT '',
        tugma TEXT NOT NULL DEFAULT '',
        havola TEXT NOT NULL DEFAULT '',
        rasm TEXT,
        rasm_mobil TEXT,
        tartib INTEGER NOT NULL DEFAULT 0,
        faol BOOLEAN NOT NULL DEFAULT TRUE,
        boshlanish TIMESTAMPTZ,
        tugash TIMESTAMPTZ,
        korishlar INTEGER NOT NULL DEFAULT 0,
        bosishlar INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      /* Kim qaysi e'lonni ko'rgan (bir kishi — bir marta). user_key presence'dagidek: "rol:id". */
      CREATE TABLE IF NOT EXISTS announcement_views (
        announcement_id TEXT NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
        user_key TEXT NOT NULL,
        seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (announcement_id, user_key)
      )
    `,
    sql`
      /*
       * Kun savoli — kuniga har fandan bitta (Fizika, Matematika…). muddatli: Toshkent vaqti bilan shu kun 23:59 da
       * o'zi yopiladi; aks holda admin yakunlaguncha ochiq. Yopilgach yechim va
       * barcha javoblar o'quvchilarga ochiladi.
       */
      CREATE TABLE IF NOT EXISTS daily_questions (
        id TEXT PRIMARY KEY,
        sana DATE NOT NULL,
        fan TEXT NOT NULL,
        tarkib JSONB NOT NULL,
        qisqa TEXT NOT NULL DEFAULT '',
        togri_javob TEXT NOT NULL,
        aniqlik DOUBLE PRECISION NOT NULL DEFAULT 0,
        ball INT NOT NULL DEFAULT 10,
        qisman_ball INT NOT NULL DEFAULT 5,
        avto_baholash BOOLEAN NOT NULL DEFAULT TRUE,
        muddatli BOOLEAN NOT NULL DEFAULT TRUE,
        yechim TEXT NOT NULL DEFAULT '',
        ai_yechim TEXT NOT NULL DEFAULT '',
        video TEXT NOT NULL DEFAULT '',
        yakunlangan_at TIMESTAMPTZ,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      /* Bir o'quvchi — bir savolga bitta javob (yopilguncha o'zgartiriladi). rasm — siqilgan daftar surati. */
      CREATE TABLE IF NOT EXISTS daily_answers (
        id TEXT PRIMARY KEY,
        question_id TEXT NOT NULL REFERENCES daily_questions(id) ON DELETE CASCADE,
        student_id TEXT NOT NULL,
        ism TEXT NOT NULL,
        sinf TEXT NOT NULL DEFAULT '',
        javob TEXT NOT NULL,
        rasm TEXT,
        baho TEXT CHECK (baho IN ('togri', 'qisman', 'notogri')),
        avto BOOLEAN NOT NULL DEFAULT FALSE,
        izoh TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (question_id, student_id)
      )
    `,
    sql`CREATE INDEX IF NOT EXISTS daily_answers_student_idx ON daily_answers (student_id)`,
    // Dastlab kuniga bitta savol edi (sana UNIQUE) — endi kuniga har fandan bittadan.
    sql`ALTER TABLE daily_questions DROP CONSTRAINT IF EXISTS daily_questions_sana_key`,
    // Ustoz yechimi: matn, formula, jadval va rasm (qog'ozdagi yechim surati) — savol sharti kabi.
    sql`ALTER TABLE daily_questions ADD COLUMN IF NOT EXISTS yechim_tarkib JSONB NOT NULL DEFAULT '[]'::jsonb`,
    // Kuniga bir fandan bir nechta savol ham bo'lishi mumkin (avval har fandan bitta edi).
    sql`DROP INDEX IF EXISTS daily_questions_sana_fan_idx`,
    sql`CREATE INDEX IF NOT EXISTS daily_questions_sana_idx ON daily_questions (sana)`,
    sql`
      /*
       * Milliy sertifikat natijalari e'loni (Rasch). data — qotirilgan o'lchov:
       * bandlar qiyinligi, o'rtacha θ va tafovut (api/_lib/rasch.ts). Alohida
       * jadvalda: testni tahrirlab saqlash (quizzes.data) uni o'chirib yubormasin.
       */
      CREATE TABLE IF NOT EXISTS rasch_elonlari (
        quiz_id TEXT PRIMARY KEY,
        data JSONB NOT NULL,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      /*
       * Admin "Natijalarni hisoblash" bosgan, hali e'lon qilinmagan aniq hisob (muzlatilgan).
       * O'quvchiga ko'rinmaydi: ko'rinish faqat rasch_elonlari ga bog'liq. iz — natijalar to'plami
       * o'zgarsa (test qayta ochilsa, qayta baholansa) eski hisob e'lon qilinmasin.
       */
      CREATE TABLE IF NOT EXISTS rasch_hisoblari (
        quiz_id TEXT PRIMARY KEY REFERENCES quizzes(id) ON DELETE CASCADE,
        data JSONB NOT NULL,
        baholar JSONB NOT NULL,
        iz TEXT NOT NULL,
        created_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      /*
       * Tashqi kalibrlash (masalan, Sertifikat Pro 1132 qatnashchi): band yorlig'i ("1"…"35", "36a"…"45b") →
       * Rasch qiyinligi. Bor bo'lsa savol qiyinligi platforma guruhidan emas, shundan olinadi; norma (μ, σ) baribir
       * shu test qatnashchilaridan. Alohida jadvalda: testni tahrirlab saqlash uni o'chirmasin.
       */
      CREATE TABLE IF NOT EXISTS rasch_tayanchlari (
        quiz_id TEXT PRIMARY KEY REFERENCES quizzes(id) ON DELETE CASCADE,
        manba TEXT NOT NULL,
        qatnashchilar INT,
        qiyinliklar JSONB NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`
      CREATE TABLE IF NOT EXISTS yozma_ishlar (
        id TEXT PRIMARY KEY,
        quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
        student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        student_username TEXT NOT NULL,
        attempt_number INT NOT NULL CHECK (attempt_number > 0),
        question_id TEXT NOT NULL,
        raqam INT NOT NULL CHECK (raqam BETWEEN 41 AND 43),
        maksimal NUMERIC NOT NULL CHECK (maksimal > 0),
        rasmlar JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(rasmlar) = 'array' AND jsonb_array_length(rasmlar) <= 3),
        ball NUMERIC CHECK (ball >= 0 AND ball <= maksimal),
        result_id TEXT REFERENCES results(id) ON DELETE CASCADE,
        baholagan TEXT,
        baholangan_at TIMESTAMPTZ,
        qotirilgan_at TIMESTAMPTZ,
        ozgargan_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (quiz_id, student_username, attempt_number, question_id)
      )
    `,
    sql`CREATE INDEX IF NOT EXISTS yozma_ishlar_natija_idx ON yozma_ishlar (result_id)`,
    sql`ALTER TABLE yozma_ishlar ADD COLUMN IF NOT EXISTS band_baholari JSONB`,
    sql`CREATE TABLE IF NOT EXISTS yozma_mezonlar (
      quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
      question_id TEXT NOT NULL,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (quiz_id, question_id)
    )`,
    sql`
      CREATE TABLE IF NOT EXISTS yozma_baholar_tarixi (
        id BIGSERIAL PRIMARY KEY,
        ish_id TEXT NOT NULL REFERENCES yozma_ishlar(id) ON DELETE CASCADE,
        oldingi_ball NUMERIC,
        yangi_ball NUMERIC NOT NULL,
        baholagan TEXT NOT NULL,
        vaqt TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `,
    sql`ALTER TABLE yozma_baholar_tarixi ADD COLUMN IF NOT EXISTS oldingi_band_baholari JSONB`,
    sql`ALTER TABLE yozma_baholar_tarixi ADD COLUMN IF NOT EXISTS yangi_band_baholari JSONB`,
    sql`
      /*
       * Milliy sertifikat mashq va imtihonining natijasi hali e'lon qilinmagan: ball
       * qatnashchilarga nisbatan hisoblanadi, shuning uchun e'longacha
       * o'quvchiga (natija, tarix, reyting, tahlil) chiqmaydi.
       */
      CREATE OR REPLACE FUNCTION milliy_kutilmoqda(p_test TEXT)
      RETURNS boolean LANGUAGE sql STABLE AS $fn$
        SELECT COALESCE((SELECT data->>'quizType' = 'milliy_sertifikat'
                         FROM quizzes WHERE id = p_test), false)
           AND (NOT EXISTS (SELECT 1 FROM rasch_elonlari WHERE quiz_id = p_test)
             OR NOT EXISTS (SELECT 1 FROM quizzes WHERE id = p_test AND status = 'closed'))
      $fn$
    `,
  ]);

  /*
   * Obuna joriy qilingan paytda mavjud o‘quvchilar saytdan chiqib qolmasin:
   * har biriga bir oylik muddat beriladi. Faqat bir marta bajariladi —
   * keyinroq muddati tugaganlar qayta uzaytirilmaydi.
   */
  await sql`
    WITH first_run AS (
      INSERT INTO platform_settings (key, value)
      VALUES ('subscription_backfill_done', 'true'::jsonb)
      ON CONFLICT (key) DO NOTHING
      RETURNING key
    )
    UPDATE students
    SET subscription_expires_at = NOW() + INTERVAL '31 days'
    WHERE EXISTS (SELECT 1 FROM first_run)
      AND subscription_expires_at IS NULL
  `;


  /*
   * Guruhlar mavjud sinf yozuvlaridan ("24_7A", "7B") bir marta yaratiladi
   * va o'quvchilar o'z sinfiga qo'shiladi. Id nomdan hisoblanadi — qayta
   * ishga tushsa ham, katta-kichik harfi farqli nomlar ham bitta guruh
   * bo'ladi. Guruh testlarning ko'rinishiga o'z-o'zidan ta'sir qilmaydi:
   * test faqat admin uni "tanlanganlarga" qilganda yopiladi.
   */
  await sql`
    WITH first_run AS (
      INSERT INTO platform_settings (key, value)
      VALUES ('groups_backfill_done', 'true'::jsonb)
      ON CONFLICT (key) DO NOTHING
      RETURNING key
    ),
    sinflar AS (
      SELECT DISTINCT ON (lower(btrim(data->>'group')))
        'grp_' || substr(md5(lower(btrim(data->>'group'))), 1, 16) AS id,
        btrim(data->>'group') AS name
      FROM students
      WHERE EXISTS (SELECT 1 FROM first_run)
        AND length(btrim(COALESCE(data->>'group', ''))) > 0
    )
    INSERT INTO groups (id, name)
    SELECT id, name FROM sinflar
    ON CONFLICT DO NOTHING
  `;
  await sql`
    INSERT INTO group_members (group_id, student_id)
    SELECT 'grp_' || substr(md5(lower(btrim(s.data->>'group'))), 1, 16), s.id
    FROM students s
    JOIN groups g ON g.id = 'grp_' || substr(md5(lower(btrim(s.data->>'group'))), 1, 16)
    WHERE length(btrim(COALESCE(s.data->>'group', ''))) > 0
      AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.student_id = s.id)
      AND (SELECT value FROM platform_settings WHERE key = 'groups_members_backfill_done') IS NULL
    ON CONFLICT DO NOTHING
  `;
  await sql`
    INSERT INTO platform_settings (key, value)
    VALUES ('groups_members_backfill_done', 'true'::jsonb)
    ON CONFLICT (key) DO NOTHING
  `;

  // Eski 1-urinishlik index yangi attempt-slot index bilan almashtiriladi.
  try {
    await sql`DROP INDEX IF EXISTS results_one_attempt_idx`;
  } catch (err) {
    console.warn("results_one_attempt_idx o'chirilmadi:", err);
  }

  // O'chirilgan testlardan qolgan eski so'rovlar yo'qolmaydi: avval arxivga
  // olinadi, keyin faol jadvaldan chiqariladi.
  await sql`
    WITH orphaned AS (
      DELETE FROM test_retake_requests AS request
      WHERE NOT EXISTS (
        SELECT 1 FROM quizzes WHERE quizzes.id = request.quiz_id
      )
      RETURNING request.*
    )
    INSERT INTO archived_retake_requests (id, data, archived_at)
    SELECT id, to_jsonb(orphaned), NOW()
    FROM orphaned
    ON CONFLICT (id) DO NOTHING
  `;

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'results_quiz_fk') THEN
        ALTER TABLE results
          ADD CONSTRAINT results_quiz_fk
          FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'results_attempt_positive') THEN
        ALTER TABLE results
          ADD CONSTRAINT results_attempt_positive
          CHECK (attempt_number IS NULL OR attempt_number > 0);
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quiz_sources_quiz_fk') THEN
        DELETE FROM quiz_sources
        WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = quiz_sources.quiz_id);
        ALTER TABLE quiz_sources
          ADD CONSTRAINT quiz_sources_quiz_fk
          FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quiz_sessions_quiz_fk') THEN
        DELETE FROM quiz_sessions
        WHERE NOT EXISTS (SELECT 1 FROM quizzes WHERE quizzes.id = quiz_sessions.quiz_id);
        ALTER TABLE quiz_sessions
          ADD CONSTRAINT quiz_sessions_quiz_fk
          FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'retake_quiz_fk') THEN
        ALTER TABLE test_retake_requests
          ADD CONSTRAINT retake_quiz_fk
          FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'retake_status_valid') THEN
        ALTER TABLE test_retake_requests
          ADD CONSTRAINT retake_status_valid
          CHECK (status IN ('pending', 'approved', 'rejected', 'used'));
      END IF;
    END $$
  `;

        // Legacy guruh migratsiyasi yuqorida faqat bir marta bajariladi.

        await auditSxemasiniTayyorla(sql);
        await kirishSxemasiniTayyorla(sql);
        schemaReady = true;
      } catch (err) {
        schemaPromise = null;
        throw err;
      }
    })();
  }
  await schemaPromise;
}

/** Sinf o'zgargandagina uning a'zoligi ko'chadi; boshqa guruhlarga tegilmaydi. */
export async function setStudentClassMembership(
  sql: SqlClient,
  studentId: string,
  previousGroup: string,
  nextGroup: string,
): Promise<void> {
  const oldName = previousGroup.trim();
  const newName = nextGroup.trim();
  if (oldName.toLowerCase() === newName.toLowerCase()) return;
  if (oldName) {
    await sql`
      DELETE FROM group_members gm USING groups g
      WHERE gm.group_id = g.id AND gm.student_id = ${studentId}
        AND lower(btrim(g.name)) = lower(${oldName})
    `;
  }
  if (!newName || newName.toLowerCase() === "guruhsiz") return;
  const groups = (await sql`
    SELECT id, archived_at FROM groups
    WHERE lower(btrim(name)) = lower(${newName})
    ORDER BY archived_at NULLS FIRST LIMIT 1
  `) as { id: string; archived_at: string | null }[];
  if (groups[0]?.archived_at) return;
  let groupId = groups[0]?.id;
  if (!groupId) {
    await sql`
      INSERT INTO groups (id, name)
      VALUES (${`grp_${randomUUID().replace(/-/g, "").slice(0, 16)}`}, ${newName})
      ON CONFLICT DO NOTHING
    `;
    const rows = (await sql`
      SELECT id FROM groups WHERE lower(name) = lower(${newName}) AND archived_at IS NULL LIMIT 1
    `) as { id: string }[];
    groupId = rows[0]?.id;
  }
  if (groupId) await sql`
    INSERT INTO group_members (group_id, student_id)
    VALUES (${groupId}, ${studentId}) ON CONFLICT DO NOTHING
  `;
}

/**
 * O‘quvchi hisobi hozir ham faolmi?
 *
 * Token 12 soat amal qiladi, shuning uchun bloklangan (`status: inactive`) yoki
 * ro‘yxatdan o‘chirilgan o‘quvchi eski token bilan ishlashda davom etmasligi
 * kerak. Admin hisoblari bazada saqlanmaydi — ular token ichidagi parol barmoq
 * izi orqali tekshiriladi.
 */
export async function studentAccountActive(username: string, token?: { sid?: string; pv?: string }): Promise<boolean> {
  const sql = getSql();
  const rows = (await sql`
    SELECT id, data FROM students
    WHERE lower(data->>'username') = lower(${username}) LIMIT 1
  `) as { id: string; data: { status?: string; username?: string; password?: string; authVersion?: string } }[];
  const row = rows[0];
  if (!row || row.data.status === "inactive") return false;
  if (!token) return true;
  if (token.sid !== row.id || !token.pv || !row.data.password) return false;
  return constantTimeEquals(token.pv, accountPasswordFingerprint(
    row.id, row.data.username || username, row.data.password, row.data.authVersion,
  ));
}

/**
 * O‘qituvchi hisobi hozir ham faolmi?
 *
 * Uning tokeni 7 kun amal qiladi — hisob o‘chirilgan yoki to‘xtatilgan
 * bo‘lsa, eski token bilan kabinetga kirib o‘quvchilar natijalarini ko‘rish
 * imkoni qolmasligi kerak.
 */
export async function instructorAccountActive(username: string, token?: { sid?: string; pv?: string }): Promise<boolean> {
  const sql = getSql();
  const rows = (await sql`
    SELECT id, data FROM instructors
    WHERE lower(data->>'username') = lower(${username}) LIMIT 1
  `) as { id: string; data: { status?: string; username?: string; password?: string; authVersion?: string } }[];
  const row = rows[0];
  if (!row || row.data.status === "inactive") return false;
  if (!token) return true;
  if (token.sid !== row.id || !token.pv || !row.data.password) return false;
  return constantTimeEquals(token.pv, accountPasswordFingerprint(
    row.id, row.data.username || username, row.data.password, row.data.authVersion,
  ));
}

export type RateLimitVerdict = {
  allowed: boolean;
  hits: number;
  retryAfterSeconds: number;
};

const inMemoryRateLimits = new Map<string, { hits: number; windowStart: number }>();

function consumeInMemoryRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  increment: boolean,
): RateLimitVerdict {
  const now = Date.now();
  const entry = inMemoryRateLimits.get(key);
  if (!entry || now - entry.windowStart >= windowSeconds * 1000) {
    if (increment) inMemoryRateLimits.set(key, { hits: 1, windowStart: now });
    return { allowed: true, hits: increment ? 1 : 0, retryAfterSeconds: 0 };
  }
  if (increment) entry.hits += 1;
  const ageSeconds = Math.floor((now - entry.windowStart) / 1000);
  return {
    allowed: entry.hits <= limit,
    hits: entry.hits,
    retryAfterSeconds: Math.max(1, windowSeconds - ageSeconds),
  };
}

/**
 * Oddiy oyna (fixed window) rate limiter. Serverless’da xotira saqlanmagani
 * uchun hisob Neon’da turadi — barcha instansiyalar bitta hisobni ko‘radi.
 */
export async function consumeRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  increment: boolean = true,
  /**
   * Limiter ishlamay qolganda so‘rovga ruxsat berilsinmi?
   *
   * Test topshirish kabi oqimlarda `true` — limiter nosozligi tufayli
   * o‘quvchi javobini yo‘qotmasin. Login uchun esa `false`: aks holda
   * `rate_limits` jadvali ishlamay qolgan paytda bruteforce himoyasi
   * butunlay o‘chib qoladi.
   */
  _failOpen: boolean = true,
): Promise<RateLimitVerdict> {
  const sql = getSql();
  try {
    if (!increment) {
      const rows = (await sql`
        SELECT hits, EXTRACT(EPOCH FROM (NOW() - window_start))::int AS age
        FROM rate_limits
        WHERE key = ${key} AND window_start >= NOW() - make_interval(secs => ${windowSeconds})
      `) as { hits: number; age: number }[];
      const hits = rows[0]?.hits ?? 0;
      const age = rows[0]?.age ?? 0;
      return {
        allowed: hits <= limit,
        hits,
        retryAfterSeconds: Math.max(1, windowSeconds - age),
      };
    }

    const rows = (await sql`
      INSERT INTO rate_limits (key, hits, window_start)
      VALUES (${key}, 1, NOW())
      ON CONFLICT (key) DO UPDATE SET
        hits = CASE
          WHEN rate_limits.window_start < NOW() - make_interval(secs => ${windowSeconds})
          THEN 1 ELSE rate_limits.hits + 1 END,
        window_start = CASE
          WHEN rate_limits.window_start < NOW() - make_interval(secs => ${windowSeconds})
          THEN NOW() ELSE rate_limits.window_start END
      RETURNING hits, EXTRACT(EPOCH FROM (NOW() - window_start))::int AS age
    `) as { hits: number; age: number }[];

    const hits = rows[0]?.hits ?? 1;
    const age = rows[0]?.age ?? 0;
    if (Math.random() < 0.01) {
      try {
        await sql`DELETE FROM rate_limits WHERE window_start < NOW() - INTERVAL '1 day'`;
      } catch {
        // Asosiy rate-limit qarori cleanup xatosiga bog'liq emas.
      }
    }
    return {
      allowed: hits <= limit,
      hits,
      retryAfterSeconds: Math.max(1, windowSeconds - age),
    };
  } catch (err) {
    console.warn("Rate limit tekshiruvi bajarilmadi (in-memory xotira qo'llanmoqda):", err);
    return consumeInMemoryRateLimit(key, limit, windowSeconds, increment);
  }
}

export async function clearRateLimit(key: string): Promise<void> {
  try {
    const sql = getSql();
    await sql`DELETE FROM rate_limits WHERE key = ${key}`;
  } catch {
    // ignore
  }
}

import type { SqlClient } from './pgSql.js';

/** Audit tuzatishlarining idempotent migratsiyasi. Hisob loginlari qayta egallanmaydi. */
export async function auditSxemasiniTayyorla(sql: SqlClient) {
  await sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(724019018)`;
    await tx`CREATE TABLE IF NOT EXISTS account_logins (
      username TEXT PRIMARY KEY, account_kind TEXT NOT NULL, account_id TEXT NOT NULL, reserved_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`;
    await tx`DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM students s JOIN instructors i ON lower(s.data->>'username') = lower(i.data->>'username')) THEN
        RAISE EXCEPTION 'Rollararo takroriy login bor; migratsiyadan oldin hisob egalarini tekshiring';
      END IF;
    END $$`;
    await tx`INSERT INTO account_logins(username, account_kind, account_id)
      SELECT lower(data->>'username'), 'student', id FROM students WHERE length(data->>'username') > 0
      ON CONFLICT DO NOTHING`;
    await tx`INSERT INTO account_logins(username, account_kind, account_id)
      SELECT lower(data->>'username'), 'instructor', id FROM instructors WHERE length(data->>'username') > 0
      ON CONFLICT DO NOTHING`;
    await tx`INSERT INTO account_logins(username, account_kind, account_id)
      SELECT username, 'student', COALESCE(previous_id, 'retired:' || username) FROM retired_student_logins
      ON CONFLICT DO NOTHING`;
    await tx`CREATE OR REPLACE FUNCTION hisob_loginini_band_qil() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE login TEXT; tur TEXT;
      BEGIN
        login := lower(NEW.data->>'username');
        tur := CASE WHEN TG_TABLE_NAME = 'students' THEN 'student' ELSE 'instructor' END;
        IF login IS NULL OR length(login) = 0 THEN RAISE EXCEPTION 'Login kerak' USING ERRCODE = '23514'; END IF;
        INSERT INTO account_logins(username, account_kind, account_id) VALUES (login, tur, NEW.id) ON CONFLICT DO NOTHING;
        IF NOT EXISTS (SELECT 1 FROM account_logins a WHERE a.username = login AND a.account_kind = tur AND a.account_id = NEW.id) THEN
          RAISE EXCEPTION 'Login band yoki eski hisobga tegishli' USING ERRCODE = '23505';
        END IF;
        RETURN NEW;
      END $$`;
    await tx`CREATE OR REPLACE FUNCTION eski_loginni_band_qil() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        INSERT INTO account_logins(username, account_kind, account_id)
          VALUES (NEW.username, 'student', COALESCE(NEW.previous_id, 'retired:' || NEW.username)) ON CONFLICT DO NOTHING;
        RETURN NEW;
      END $$`;
    await tx`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'students_login_reyestri') THEN
        CREATE TRIGGER students_login_reyestri BEFORE INSERT OR UPDATE OF data ON students FOR EACH ROW EXECUTE FUNCTION hisob_loginini_band_qil();
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'instructors_login_reyestri') THEN
        CREATE TRIGGER instructors_login_reyestri BEFORE INSERT OR UPDATE OF data ON instructors FOR EACH ROW EXECUTE FUNCTION hisob_loginini_band_qil();
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'retired_login_reyestri') THEN
        CREATE TRIGGER retired_login_reyestri BEFORE INSERT OR UPDATE ON retired_student_logins FOR EACH ROW EXECUTE FUNCTION eski_loginni_band_qil();
      END IF;
    END $$`;
    // So‘rovlar o‘chirilmaydi: oldingi pending dublikatlar sabab bilan yopiladi.
    await tx`WITH navbat AS (
      SELECT id, first_value(id) OVER (PARTITION BY quiz_id, instructor_id ORDER BY requested_at, id) AS asosiy,
        row_number() OVER (PARTITION BY quiz_id, instructor_id ORDER BY requested_at, id) AS n
      FROM quiz_print_requests WHERE status = 'pending'
    ) UPDATE quiz_print_requests p SET status = 'rejected', reviewed_at = NOW(), reviewed_by = 'audit-migratsiya',
      admin_reply = concat_ws(' ', p.admin_reply, 'Takroriy ariza birlashtirildi. Asosiy ariza: ' || n.asosiy)
      FROM navbat n WHERE p.id = n.id AND n.n > 1`;
    await tx`CREATE UNIQUE INDEX IF NOT EXISTS print_pending_unique_idx ON quiz_print_requests(quiz_id, instructor_id) WHERE status = 'pending'`;
    await tx`CREATE UNIQUE INDEX IF NOT EXISTS yozma_student_attempt_unique_idx ON yozma_ishlar(quiz_id, student_id, attempt_number, question_id)`;
    // Ustun ma’lumoti kanonik: oldingi rename'da JSON ichida qolgan eski loginni tiklash.
    await tx`UPDATE results SET data = jsonb_set(data, '{studentUsername}', to_jsonb(student_username))
      WHERE student_username IS NOT NULL AND data->>'studentUsername' IS DISTINCT FROM student_username`;
  });
}

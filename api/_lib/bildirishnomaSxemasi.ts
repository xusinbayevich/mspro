import type { SqlClient } from './pgSql.js';

/** Sayt va Telegram bitta hodisa jurnalidan foydalanadi, o‘qilgan holatlar mustaqil. */
export async function bildirishnomaSxemasiniTayyorla(sql: SqlClient) {
  await sql.transaction([
    sql`CREATE TABLE IF NOT EXISTS sayt_xabar_sozlama (id INT PRIMARY KEY CHECK(id=1), boshlanish_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
    sql`INSERT INTO sayt_xabar_sozlama(id) VALUES(1) ON CONFLICT DO NOTHING`,
    sql`CREATE TABLE IF NOT EXISTS sayt_xabar_oqilgan (user_key TEXT NOT NULL, hodisa_id BIGINT NOT NULL REFERENCES telegram_hodisalar(id) ON DELETE CASCADE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(user_key,hodisa_id))`,
    sql`CREATE TABLE IF NOT EXISTS natija_tabriklari (student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE, result_id TEXT NOT NULL REFERENCES results(id) ON DELETE CASCADE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(student_id,result_id))`,
    sql`CREATE UNIQUE INDEX IF NOT EXISTS sayt_natija_tayyor_bir_marta ON telegram_hodisalar(turi,manba) WHERE turi='natija_tayyor'`,
    sql`CREATE INDEX IF NOT EXISTS sayt_hodisa_sana ON telegram_hodisalar(created_at DESC,id DESC)`,
    sql`CREATE OR REPLACE FUNCTION sayt_natija_tayyormi(p_data JSONB,p_quiz TEXT) RETURNS BOOLEAN LANGUAGE plpgsql STABLE AS $$
      DECLARE q RECORD; p JSONB;
      BEGIN
        SELECT data,status INTO q FROM quizzes WHERE id=p_quiz;
        IF NOT FOUND OR p_data->>'status' IS DISTINCT FROM 'completed' THEN RETURN FALSE; END IF;
        IF (q.data->>'quizType'='milliy_sertifikat' OR (COALESCE(q.data->>'quizType','standard')<>'block_test' AND q.data->>'oddiyRejim'='imtihon')) AND q.status<>'closed' THEN RETURN FALSE; END IF;
        IF q.data->>'quizType'='milliy_sertifikat' AND (NOT EXISTS(SELECT 1 FROM rasch_elonlari WHERE quiz_id=p_quiz) OR p_data->'rasch' IS NULL) THEN RETURN FALSE; END IF;
        IF q.data->>'quizType'='milliy_sertifikat' THEN
          SELECT data INTO p FROM rasch_elonlari WHERE quiz_id=p_quiz;
          -- t-fan-v3 (matematika, fizika): fan normasi bilan daraja har doim beriladi, «taxminiy» faqat belgi.
          IF (COALESCE(p->>'shkala','')<>'t-fan-v3' AND (COALESCE((p->>'taxminiy')::boolean,TRUE) OR COALESCE((p->>'qatnashchilar')::int,0)<20))
            OR COALESCE((p->>'tafovut')::numeric,0)<=0.000000001 OR jsonb_typeof(p->'ortacha') IS DISTINCT FROM 'number'
            OR (COALESCE(p->>'shkala','')<>'t-fan-v3' AND (SELECT count(*) FROM jsonb_object_keys(CASE WHEN jsonb_typeof(p->'qiyinliklar')='object' THEN p->'qiyinliklar' ELSE '{}'::jsonb END))<2)
            OR (COALESCE(p->>'shkala','')<>'t-fan-v3' AND (COALESCE((p_data->'rasch'->>'taxminiy')::boolean,FALSE) OR COALESCE(p_data->'rasch'->>'sabab','')<>''))
            OR jsonb_typeof(p_data->'rasch'->'ball') IS DISTINCT FROM 'number' THEN RETURN FALSE; END IF;
        END IF;
        IF EXISTS(SELECT 1 FROM jsonb_array_elements(COALESCE(q.data->'questions','[]'::jsonb)) z WHERE z->>'yozmaRaqam' IN ('41','42','43')) AND (p_data->'yozma' IS NULL OR p_data->'yozma'='null'::jsonb) THEN RETURN FALSE; END IF;
        RETURN COALESCE((p_data->'yozma'->>'baholanmagan')::int,0)=0;
      END $$`,
    sql`CREATE OR REPLACE FUNCTION sayt_natija_hodisasi() RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_TABLE_NAME='results' THEN
          IF sayt_natija_tayyormi(NEW.data,NEW.quiz_id) THEN
            INSERT INTO telegram_hodisalar(turi,manba) VALUES('natija_tayyor',NEW.id) ON CONFLICT (turi,manba) WHERE turi='natija_tayyor' DO NOTHING;
          END IF;
        ELSIF NEW.status='closed' AND OLD.status IS DISTINCT FROM NEW.status THEN
          INSERT INTO telegram_hodisalar(turi,manba)
            SELECT 'natija_tayyor',r.id FROM results r WHERE r.quiz_id=NEW.id AND sayt_natija_tayyormi(r.data,r.quiz_id)
            ON CONFLICT (turi,manba) WHERE turi='natija_tayyor' DO NOTHING;
        END IF;
        RETURN NEW;
      END $$`,
    sql`DO $$ BEGIN
      IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='sayt_natija_hodisasi') THEN CREATE TRIGGER sayt_natija_hodisasi AFTER INSERT OR UPDATE OF data ON results FOR EACH ROW EXECUTE FUNCTION sayt_natija_hodisasi(); END IF;
      IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='sayt_yakun_hodisasi') THEN CREATE TRIGGER sayt_yakun_hodisasi AFTER UPDATE OF status ON quizzes FOR EACH ROW EXECUTE FUNCTION sayt_natija_hodisasi(); END IF;
    END $$`,
    // Faqat mavjud e’lonlar ko‘chiriladi; ko‘rilgan holati announcement_views’dan olinadi.
    sql`INSERT INTO telegram_hodisalar(turi,manba,created_at,tarqatildi) SELECT 'elon',a.id,a.created_at,TRUE FROM announcements a WHERE NOT EXISTS(SELECT 1 FROM telegram_hodisalar h WHERE h.turi='elon' AND h.manba=a.id)`,
  ]);
}

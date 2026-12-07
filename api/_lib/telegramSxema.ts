import type { SqlClient } from './pgSql.js';

/** Hodisa manba yozuvi bilan bir tranzaksiyada saqlanadi; tashqi API triggerda chaqirilmaydi. */
export async function telegramSxemasiniTayyorla(sql: SqlClient) {
  await sql.transaction([
    sql`CREATE TABLE IF NOT EXISTS telegram_bridge_nonce (id TEXT PRIMARY KEY, expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW()+INTERVAL '2 minutes')`,
    sql`CREATE TABLE IF NOT EXISTS telegram_majburiy_kanallar (id TEXT PRIMARY KEY,nom TEXT NOT NULL,chat_id TEXT NOT NULL UNIQUE,url TEXT NOT NULL,yaratgan TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
    sql`CREATE TABLE IF NOT EXISTS telegram_ommaviy (id TEXT PRIMARY KEY,matn TEXT NOT NULL,auditoriya TEXT NOT NULL CHECK(auditoriya IN ('barchaga','oquvchilarga','ustozlarga')),yaratgan TEXT NOT NULL,holat TEXT NOT NULL DEFAULT 'qoralama' CHECK(holat IN ('qoralama','yuborilmoqda','bekor')),created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW()+INTERVAL '15 minutes',tasdiqlandi_at TIMESTAMPTZ)`,
    sql`CREATE TABLE IF NOT EXISTS telegram_ommaviy_oluvchilar (xabar_id TEXT NOT NULL REFERENCES telegram_ommaviy(id) ON DELETE CASCADE,hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE,PRIMARY KEY(xabar_id,hisob_id))`,
    sql`ALTER TABLE test_retake_requests ADD COLUMN IF NOT EXISTS requested_attempt INT`,
    sql`CREATE TABLE IF NOT EXISTS telegram_retake_tugmalari (id TEXT PRIMARY KEY, hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE, request_id TEXT NOT NULL REFERENCES test_retake_requests(id) ON DELETE CASCADE, amal TEXT NOT NULL CHECK(amal IN ('approved','rejected')), expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW()+INTERVAL '24 hours')`,
    sql`CREATE INDEX IF NOT EXISTS telegram_retake_tugmalari_muddat ON telegram_retake_tugmalari(expires_at)`,
    sql`ALTER TABLE telegram_bot_ulanishlari ADD COLUMN IF NOT EXISTS yoqildi_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
    sql`CREATE TABLE IF NOT EXISTS telegram_ulash_sorovlari (id TEXT PRIMARY KEY, hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE, telegram_id TEXT, expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '10 minutes', used_at TIMESTAMPTZ)`,
    sql`CREATE TABLE IF NOT EXISTS telegram_hodisalar (id BIGSERIAL PRIMARY KEY, turi TEXT NOT NULL, manba TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), tarqatildi BOOLEAN NOT NULL DEFAULT FALSE)`,
    sql`ALTER TABLE telegram_hodisalar ADD COLUMN IF NOT EXISTS data JSONB NOT NULL DEFAULT '{}'::jsonb`,
    sql`CREATE INDEX IF NOT EXISTS telegram_hodisalar_navbat ON telegram_hodisalar(id) WHERE NOT tarqatildi`,
    sql`ALTER TABLE telegram_hodisalar ADD COLUMN IF NOT EXISTS kalit TEXT`,
    sql`CREATE UNIQUE INDEX IF NOT EXISTS telegram_hodisa_kalit ON telegram_hodisalar(kalit)`,
    sql`CREATE TABLE IF NOT EXISTS telegram_navbat (id BIGSERIAL PRIMARY KEY, hodisa_id BIGINT NOT NULL REFERENCES telegram_hodisalar(id) ON DELETE CASCADE, hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE, holat TEXT NOT NULL DEFAULT 'kutmoqda', urinish INT NOT NULL DEFAULT 0, keyingi_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), qulf TEXT, UNIQUE(hodisa_id, hisob_id))`,
    sql`CREATE INDEX IF NOT EXISTS telegram_navbat_kutish ON telegram_navbat(keyingi_at, id) WHERE holat = 'kutmoqda'`,
    sql`ALTER TABLE telegram_navbat ADD COLUMN IF NOT EXISTS sabab TEXT, ADD COLUMN IF NOT EXISTS yangilandi_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ADD COLUMN IF NOT EXISTS qayta_yuborgan TEXT`,
    sql`CREATE TABLE IF NOT EXISTS telegram_xabar_tanlovlari (hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE, quiz_id TEXT NOT NULL DEFAULT '', turi TEXT NOT NULL, rejim TEXT NOT NULL CHECK(rejim IN ('darhol','jamlama','ochirilgan')), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(hisob_id,quiz_id,turi))`,
    sql`CREATE TABLE IF NOT EXISTS telegram_yetkazilgan (hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE, kalit TEXT NOT NULL, iz TEXT NOT NULL, yuborildi_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(hisob_id, kalit))`,
    sql`CREATE OR REPLACE FUNCTION telegram_hodisasini_yoz() RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_TABLE_NAME = 'test_retake_requests' THEN
          IF TG_OP='INSERT' AND NEW.status='pending' THEN
            INSERT INTO telegram_hodisalar(turi,manba) VALUES('retake_yangi',NEW.id);
          ELSIF TG_OP='UPDATE' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved','rejected') THEN
            INSERT INTO telegram_hodisalar(turi,manba,data) VALUES('retake_qaror',NEW.id,jsonb_build_object('status',NEW.status));
          END IF;
        ELSIF TG_TABLE_NAME = 'announcements' THEN
          INSERT INTO telegram_hodisalar(turi, manba) VALUES ('elon', NEW.id);
        ELSIF TG_TABLE_NAME = 'quizzes' THEN
          IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
            IF NEW.status IN ('closed', 'published') THEN
              INSERT INTO telegram_hodisalar(turi, manba) VALUES (CASE WHEN NEW.status = 'published' THEN 'test_yangi' ELSE 'test_yakun' END, NEW.id);
            END IF;
          END IF;
        ELSIF TG_TABLE_NAME = 'results' THEN
          IF TG_OP = 'INSERT' OR
            jsonb_build_array(NEW.data->'percentage', NEW.data->'totalEarnedPoints', NEW.data->'maxPoints', NEW.data->'rasch', NEW.data->'yozma') IS DISTINCT FROM
            jsonb_build_array(OLD.data->'percentage', OLD.data->'totalEarnedPoints', OLD.data->'maxPoints', OLD.data->'rasch', OLD.data->'yozma') THEN
            INSERT INTO telegram_hodisalar(turi, manba) VALUES ('natija', NEW.id);
            IF TG_OP='UPDATE' THEN INSERT INTO telegram_hodisalar(turi,manba) VALUES('test_natija',NEW.quiz_id); END IF;
          END IF;
        END IF;
        RETURN NEW;
      END $$`,
    sql`CREATE OR REPLACE FUNCTION telegram_biriktirish_hodisasi() RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP='DELETE' THEN
          INSERT INTO telegram_hodisalar(turi,manba,data) VALUES('test_biriktirish',OLD.quiz_id,jsonb_build_object('instructorId',OLD.instructor_id,'amal','olindi'));
          RETURN OLD;
        END IF;
        INSERT INTO telegram_hodisalar(turi,manba,data) VALUES('test_biriktirish',NEW.quiz_id,jsonb_build_object('instructorId',NEW.instructor_id,'amal','berildi'));
        RETURN NEW;
      END $$`,
    sql`CREATE OR REPLACE FUNCTION telegram_obuna_hodisasi() RETURNS TRIGGER LANGUAGE plpgsql AS $$
      DECLARE rol TEXT; turi TEXT; k TEXT;
      BEGIN
        IF NEW.subscription_expires_at IS NOT DISTINCT FROM OLD.subscription_expires_at THEN RETURN NEW; END IF;
        rol:=CASE WHEN TG_TABLE_NAME='students' THEN 'student' ELSE 'instructor' END;
        IF NEW.subscription_expires_at>NOW() THEN turi:='obuna_faol';
        ELSIF OLD.subscription_expires_at IS NOT NULL AND NEW.subscription_expires_at IS NULL THEN turi:='obuna_olindi';
        ELSE RETURN NEW; END IF;
        k:=turi||':'||rol||':'||NEW.id||':'||COALESCE(NEW.subscription_expires_at::text,OLD.subscription_expires_at::text);
        INSERT INTO telegram_hodisalar(turi,manba,data,kalit) VALUES(turi,NEW.id,
          jsonb_build_object('rol',rol,'expiresAt',NEW.subscription_expires_at,'uzaytirildi',COALESCE(OLD.subscription_expires_at>NOW() AND NEW.subscription_expires_at>OLD.subscription_expires_at,FALSE),'yangilandi',COALESCE(OLD.subscription_expires_at>NOW() AND NEW.subscription_expires_at<OLD.subscription_expires_at,FALSE)),k) ON CONFLICT(kalit) DO NOTHING;
        RETURN NEW;
      END $$`,
    sql`CREATE OR REPLACE FUNCTION telegram_hisob_hodisasi() RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        IF TG_OP='INSERT' OR NEW.iz IS DISTINCT FROM OLD.iz THEN
          INSERT INTO telegram_hodisalar(turi,manba,data,kalit) VALUES('hisob_tayyor',NEW.quiz_id,jsonb_build_object('iz',NEW.iz),'hisob:'||NEW.quiz_id||':'||NEW.iz) ON CONFLICT(kalit) DO NOTHING;
        END IF;
        RETURN NEW;
      END $$`,
    sql`DO $$ BEGIN
      IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='telegram_student_obuna') THEN CREATE TRIGGER telegram_student_obuna AFTER UPDATE OF subscription_expires_at ON students FOR EACH ROW EXECUTE FUNCTION telegram_obuna_hodisasi(); END IF;
      IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='telegram_instructor_obuna') THEN CREATE TRIGGER telegram_instructor_obuna AFTER UPDATE OF subscription_expires_at ON instructors FOR EACH ROW EXECUTE FUNCTION telegram_obuna_hodisasi(); END IF;
      IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='telegram_hisob') THEN CREATE TRIGGER telegram_hisob AFTER INSERT OR UPDATE OF iz ON rasch_hisoblari FOR EACH ROW EXECUTE FUNCTION telegram_hisob_hodisasi(); END IF;
    END $$`,
    sql`CREATE OR REPLACE FUNCTION retake_urinishini_belgila() RETURNS TRIGGER LANGUAGE plpgsql AS $$
      BEGIN
        SELECT GREATEST(COUNT(*),COALESCE(MAX(attempt_number),0))+1 INTO NEW.requested_attempt FROM results
          WHERE quiz_id=NEW.quiz_id AND lower(student_username)=lower(NEW.student_username);
        RETURN NEW;
      END $$`,
    sql`DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='telegram_biriktirish') THEN CREATE TRIGGER telegram_biriktirish AFTER INSERT OR DELETE ON quiz_instructors FOR EACH ROW EXECUTE FUNCTION telegram_biriktirish_hodisasi(); END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='retake_urinish_raqami') THEN CREATE TRIGGER retake_urinish_raqami BEFORE INSERT ON test_retake_requests FOR EACH ROW EXECUTE FUNCTION retake_urinishini_belgila(); END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='telegram_retake_hodisa') THEN CREATE TRIGGER telegram_retake_hodisa AFTER INSERT OR UPDATE OF status ON test_retake_requests FOR EACH ROW EXECUTE FUNCTION telegram_hodisasini_yoz(); END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'telegram_elon_hodisa') THEN CREATE TRIGGER telegram_elon_hodisa AFTER INSERT ON announcements FOR EACH ROW EXECUTE FUNCTION telegram_hodisasini_yoz(); END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'telegram_test_hodisa') THEN CREATE TRIGGER telegram_test_hodisa AFTER INSERT OR UPDATE OF status ON quizzes FOR EACH ROW EXECUTE FUNCTION telegram_hodisasini_yoz(); END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'telegram_natija_hodisa') THEN CREATE TRIGGER telegram_natija_hodisa AFTER INSERT OR UPDATE OF data ON results FOR EACH ROW EXECUTE FUNCTION telegram_hodisasini_yoz(); END IF;
    END $$`,
  ]);
}

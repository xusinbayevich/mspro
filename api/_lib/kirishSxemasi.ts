import type { SqlClient } from './pgSql.js';
import { telegramSxemasiniTayyorla } from './telegramSxema.js';
import { bildirishnomaSxemasiniTayyorla } from './bildirishnomaSxemasi.js';

export async function kirishSxemasiniTayyorla(sql: SqlClient) {
  await sql.transaction([
    sql`CREATE TABLE IF NOT EXISTS royxat_profillari (student_id TEXT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE, data JSONB NOT NULL DEFAULT '{}', completed_at TIMESTAMPTZ)`,
    sql`CREATE TABLE IF NOT EXISTS kirish_hisoblari (id TEXT PRIMARY KEY, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
    sql`CREATE TABLE IF NOT EXISTS parol_tiklash (
      id TEXT PRIMARY KEY, username TEXT NOT NULL, username_izi TEXT NOT NULL, brauzer_izi TEXT NOT NULL,
      rol TEXT, profil_id TEXT, hisob_id TEXT REFERENCES kirish_hisoblari(id) ON DELETE CASCADE,
      credential_izi TEXT NOT NULL, boglanish_izi TEXT NOT NULL, telegram_id TEXT NOT NULL, chat_id TEXT NOT NULL,
      kod_izi TEXT, kod_siri TEXT, reset_izi TEXT, holat TEXT NOT NULL, urinishlar INT NOT NULL DEFAULT 0,
      yuborish_urinishlari INT NOT NULL DEFAULT 0, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      keyingi_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW()+INTERVAL '5 minutes')`,
    sql`CREATE INDEX IF NOT EXISTS parol_tiklash_user_idx ON parol_tiklash(username_izi)`,
    sql`CREATE INDEX IF NOT EXISTS parol_tiklash_queue_idx ON parol_tiklash(keyingi_at) WHERE holat='navbatda'`,
    sql`CREATE TABLE IF NOT EXISTS telegram_bot_ulanishlari (hisob_id TEXT PRIMARY KEY REFERENCES kirish_hisoblari(id) ON DELETE CASCADE, telegram_id TEXT NOT NULL UNIQUE, chat_id TEXT NOT NULL UNIQUE, telefon TEXT NOT NULL, telefon_tasdiqlandi_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), bildirishnomalar BOOLEAN NOT NULL DEFAULT FALSE)`,
    sql`CREATE TABLE IF NOT EXISTS telegram_telefon_sorovlari (id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE, hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE, telefon TEXT NOT NULL, telegram_id TEXT, chat_id TEXT, expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '10 minutes', used_at TIMESTAMPTZ)`,
    sql`CREATE INDEX IF NOT EXISTS telegram_telefon_sorov_idx ON telegram_telefon_sorovlari(student_id, expires_at)`,
    sql`CREATE TABLE IF NOT EXISTS telegram_bot_yangilanishlari (id BIGINT PRIMARY KEY, javob JSONB, yuborildi BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
    sql`CREATE TABLE IF NOT EXISTS kirish_profillari (
      hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE,
      rol TEXT NOT NULL CHECK (rol IN ('student', 'instructor', 'teacher')), profil_id TEXT NOT NULL, username TEXT NOT NULL,
      PRIMARY KEY (rol, profil_id), UNIQUE (hisob_id, rol))`,
    sql`CREATE TABLE IF NOT EXISTS tashqi_akkauntlar (
      provayder TEXT NOT NULL CHECK (provayder IN ('google', 'telegram')), sub TEXT NOT NULL,
      hisob_id TEXT NOT NULL REFERENCES kirish_hisoblari(id) ON DELETE CASCADE, ism TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (provayder, sub), UNIQUE (hisob_id, provayder))`,
    sql`ALTER TABLE tashqi_akkauntlar ADD COLUMN IF NOT EXISTS telegram_id TEXT`,
    sql`CREATE UNIQUE INDEX IF NOT EXISTS tashqi_telegram_id_idx ON tashqi_akkauntlar(telegram_id) WHERE provayder = 'telegram' AND telegram_id IS NOT NULL`,
    sql`CREATE TABLE IF NOT EXISTS kirish_sorovlari (
      id TEXT PRIMARY KEY, brauzer_izi TEXT NOT NULL, provayder TEXT NOT NULL,
      amal TEXT NOT NULL CHECK (amal IN ('login', 'link')), hisob_id TEXT REFERENCES kirish_hisoblari(id) ON DELETE CASCADE,
      sessiya_izi TEXT NOT NULL, tekshiruvchi TEXT NOT NULL, nonce TEXT NOT NULL,
      tasdiq JSONB, holat TEXT NOT NULL DEFAULT 'yangi', expires_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '10 minutes')`,
    sql`CREATE INDEX IF NOT EXISTS kirish_sorovlari_muddat_idx ON kirish_sorovlari (expires_at)`,
    sql`CREATE TABLE IF NOT EXISTS ustoz_arizalari (
      hisob_id TEXT PRIMARY KEY REFERENCES kirish_hisoblari(id) ON DELETE CASCADE,
      data JSONB NOT NULL, holat TEXT NOT NULL CHECK (holat IN ('pending', 'approved', 'rejected', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
    sql`CREATE TABLE IF NOT EXISTS ai_obunalari (
      student_id TEXT PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE, expires_at TIMESTAMPTZ NOT NULL,
      kunlik_limit INT NOT NULL DEFAULT 10 CHECK (kunlik_limit BETWEEN 1 AND 100), updated_by TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`,
    sql`CREATE TABLE IF NOT EXISTS shaxsiy_ai_tahlillari (
      id TEXT PRIMARY KEY, student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      result_id TEXT NOT NULL REFERENCES results(id) ON DELETE CASCADE, question_id TEXT NOT NULL, data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), UNIQUE (student_id, result_id, question_id))`,
  ]);
  await telegramSxemasiniTayyorla(sql);
  await bildirishnomaSxemasiniTayyorla(sql);
}

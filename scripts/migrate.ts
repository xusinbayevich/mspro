process.env.AUTO_MIGRATE = "true";

const { closeSql, ensureSchema } = await import("../api/_lib/db.js");

try {
  await ensureSchema();
  console.log("Database migration muvaffaqiyatli tugadi");
} catch (error) {
  console.error("Database migration bajarilmadi", error);
  process.exitCode = 1;
} finally {
  await closeSql();
}

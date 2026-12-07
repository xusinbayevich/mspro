import express, { type NextFunction, type Request, type Response } from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import authLogin from "../api/auth/login.js";
import authSession from "../api/auth/session.js";
import authLogout from "../api/auth/logout.js";
import telegramBotUlash from "../api/auth/telegram-bot.js";
import quizzes from "../api/quizzes/index.js";
import quizById from "../api/quizzes/[id].js";
import results from "../api/results/index.js";
import rasch from "../api/rasch/index.js";
import yozmaIsh from "../api/yozma-ish/index.js";
import { closeSql, getSql, ensureSchema } from "../api/_lib/db.js";
import { statikYolYopiq } from "./statikHimoya.js";
import { sweepExpiredQuizzes } from "../api/_lib/autoClose.js";
import { assertProductionSecrets, requireAnyRole, requireTeacher } from "../api/_lib/auth.js";
import type { VercelRequest, VercelResponse } from "../api/_lib/vercel.js";

assertProductionSecrets();

const app = express();
const port = Number(process.env.PORT || 3100);
const host = process.env.HOST || (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "dist");

app.disable("x-powered-by");
const proxyCidrs = process.env.TRUST_PROXY_CIDRS;
app.set("trust proxy", proxyCidrs === undefined ? "loopback" : proxyCidrs.trim() ? proxyCidrs.split(",").map(s => s.trim()).filter(Boolean) : false);

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  );
  next();
});

// Katta tana (Word manba, yozma ish rasmi) faqat tokeni yaroqli foydalanuvchiga, tana o'qilishidan oldin.
const kattaTanaParseri =
  (ruxsat: (req: VercelRequest) => ReturnType<typeof requireAnyRole>, limit: string) => {
    const oddiy = express.json({ limit: "2mb", strict: true });
    const katta = express.json({ limit, strict: true });
    return (req: Request, res: Response, next: NextFunction) => {
      void (async () => {
        const token = await ruxsat(req as unknown as VercelRequest);
        (token ? katta : oddiy)(req, res, next);
      })().catch(next);
    };
  };
app.use("/api/quizzes", kattaTanaParseri(requireTeacher, "60mb"));
app.use("/api/yozma-ish", kattaTanaParseri(requireAnyRole, "10mb"));
app.use(express.json({ limit: "2mb", strict: true }));

const adapt = (handler: (req: VercelRequest, res: VercelResponse) => unknown) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req as unknown as VercelRequest, res as unknown as VercelResponse)).catch(next);
  };

app.get("/api/healthz", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({ ok: true, app: "mspro" });
});

app.get("/api/readyz", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    await getSql()`SELECT 1 AS ok`;
    res.status(200).json({ ok: true, database: "ready" });
  } catch {
    res.status(503).json({ ok: false, database: "unavailable" });
  }
});

app.all("/api/auth/login", adapt(authLogin));
app.all("/api/auth/session", adapt(authSession));
app.all("/api/auth/logout", adapt(authLogout));
app.all("/api/auth/telegram-bot", adapt(telegramBotUlash));
app.all("/api/quizzes", adapt(quizzes));
app.all("/api/quizzes/:id", adapt(quizById));
app.all("/api/results", adapt(results));
app.all("/api/rasch", adapt(rasch));
app.all("/api/yozma-ish", adapt(yozmaIsh));

app.use("/api", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(404).json({ error: "API endpoint topilmadi" });
});

app.use((req, res, next) => {
  if (!statikYolYopiq(req.path)) return next();
  res.setHeader("Cache-Control", "no-store");
  return res.status(404).json({ error: "Manzil topilmadi" });
});

app.use(express.static(publicDir, { index: false, etag: true }));
app.get("*", (_req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(path.join(publicDir, "index.html"));
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (res.headersSent) return;
  const failure = (err || {}) as { status?: number; statusCode?: number; type?: string };
  const status = failure.status ?? failure.statusCode ?? 500;
  console.error("[express]", { name: err instanceof Error ? err.name : "Error", status, type: failure.type });
  res.setHeader("Cache-Control", "no-store");
  if (status === 413 || failure.type === "entity.too.large") {
    res.status(413).json({ error: "Yuborilgan ma'lumot juda katta. Word faylidagi rasmlarni kichraytiring." });
    return;
  }
  if (status === 400) {
    res.status(400).json({ error: "JSON body noto'g'ri" });
    return;
  }
  res.status(500).json({ error: "Serverda xatolik" });
});

const server = app.listen(port, host, () => {
  console.log(`MS Pro server ${host}:${port} da ishga tushdi`);
});
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

async function sweep() {
  try {
    await ensureSchema();
    const closed = await sweepExpiredQuizzes();
    for (const item of closed) console.log(`Test ${item.quizId} muddati tugadi — yopildi, ${item.gradedSessions} ta urinish baholandi`);
  } catch (err) {
    console.error("Muddati tugagan testlarni tekshirib bo‘lmadi:", err);
  }
}
const sweepTimer = setInterval(() => void sweep(), 60_000);
sweepTimer.unref();
setTimeout(() => void sweep(), 2_000).unref();

function shutdown(signal: string) {
  console.log(`${signal}: server yopilmoqda`);
  server.close(async () => {
    clearInterval(sweepTimer);
    await closeSql();
    process.exit(0);
  });
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

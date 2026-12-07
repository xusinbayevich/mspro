import Anthropic from "@anthropic-ai/sdk";

/**
 * Kun savoli yechimi — faqat Claude (Anthropic API). Oddiy testlarning AI tahlili
 * `ai.ts` dagi DeepSeek'da qoladi.
 *
 * Oson savolni Claude Haiku 5.5, qiyinini Claude Sonnet 5.5 yechadi. "Avtomatik"
 * tanlansa, avval Haiku savolni baholaydi (arzon, qisqa so'rov), keyin yechim mos
 * modelga beriladi. Shartdagi rasm va jadval ham modelga boradi.
 */

export const HAIKU = "claude-haiku-5-5";
export const SONNET = "claude-sonnet-5-5";

export type Qiyinlik = "oson" | "qiyin";
export type QiyinlikTanlovi = Qiyinlik | "avto";

export class ClaudeXato extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "ClaudeXato";
    this.status = status;
  }
}

let mijoz: Anthropic | null = null;

/** `ANTHROPIC_API_KEY` yo'q bo'lsa — null (kalit faqat serverdagi `.env` da). */
export function claudeMijozi(): Anthropic | null {
  if (!process.env.ANTHROPIC_API_KEY?.trim()) return null;
  // Sonnet qiyin masalada bir-ikki daqiqa o'ylashi mumkin. Qayta urinish yo'q: nginx
  // `/api/kun-savoli` ni 240 s kutadi — baholash (~10 s) + yechim (≤180 s) sig'sin.
  mijoz ??= new Anthropic({ timeout: 180_000, maxRetries: 0 });
  return mijoz;
}

type Bolak =
  | { kind: "text"; value: string }
  | { kind: "latex"; value: string }
  | { kind: "image"; name?: string; url?: string }
  | { kind: "table"; rows: { cells: { content: Bolak[] }[] }[] };

const RASM_TURLARI = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const;
type RasmTuri = (typeof RASM_TURLARI)[number];

/** Jadval katagi va matn qismi: formula `$…$` ichida qoladi. */
function qatorMatni(bolaklar: Bolak[]): string {
  return bolaklar
    .map((b) => (b.kind === "text" ? b.value : b.kind === "latex" ? `$${b.value}$` : b.kind === "image" ? "[rasm]" : ""))
    .join("")
    .trim();
}

/** Savol shartini Claude kontent bloklariga aylantiradi: matn, jadval (markdown), rasm. */
function shartBloklari(tarkib: unknown): Anthropic.ContentBlockParam[] {
  const bloklar: Anthropic.ContentBlockParam[] = [];
  let matn = "";
  const matnniYoz = () => {
    if (matn.trim()) bloklar.push({ type: "text", text: matn.trim() });
    matn = "";
  };
  for (const b of (Array.isArray(tarkib) ? tarkib : []) as Bolak[]) {
    if (b?.kind === "text") matn += b.value;
    else if (b?.kind === "latex") matn += `$${b.value}$`;
    else if (b?.kind === "table" && Array.isArray(b.rows)) {
      const qatorlar = b.rows.map((r) => `| ${(r.cells || []).map((c) => qatorMatni(c.content || [])).join(" | ")} |`);
      if (qatorlar.length) {
        const ustunlar = b.rows[0]?.cells?.length || 1;
        qatorlar.splice(1, 0, `|${" --- |".repeat(ustunlar)}`);
        matn += `\n\nJadval:\n${qatorlar.join("\n")}\n\n`;
      }
    } else if (b?.kind === "image" && typeof b.url === "string") {
      const m = b.url.match(/^data:(image\/[a-z+]+);base64,(.+)$/);
      if (m && (RASM_TURLARI as readonly string[]).includes(m[1])) {
        matnniYoz();
        bloklar.push({ type: "image", source: { type: "base64", media_type: m[1] as RasmTuri, data: m[2] } });
      } else if (/^https:\/\//.test(b.url)) {
        matnniYoz();
        bloklar.push({ type: "image", source: { type: "url", url: b.url } });
      } else {
        // SVG/EMF kabi formatlarni model ko'rmaydi — shartda rasm borligi aytiladi.
        matn += " [chizma — modelga yuborilmadi] ";
      }
    }
  }
  matnniYoz();
  return bloklar;
}

const YECHIM_KORSATMASI = `Sen tajribali o'qituvchisan va o'zbek tilida (lotin yozuvida) yozasan.
Senga "kun savoli" sharti, fani va TASDIQLANGAN to'g'ri javob beriladi. Yechimni o'quvchilar savol yakunlangach o'qiydi.

Qoidalar:
1. Yechim aynan berilgan to'g'ri javobga olib borsin. Javobni o'zgartirma va boshqa javob taklif qilma.
2. Har bir son, harf, birlik va formula LaTeX'da, satr ichida: $...$. $$...$$ ishlatma.
3. Qadamlar "1)", "2)" bilan raqamlangan, har biri yangi qatordan. Qisqa va tushunarli yoz.
4. Markdown sarlavha, qalin yozuv va jadval ishlatma — faqat oddiy matn va $...$.
5. Oxirgi qator: "Javob: $...$".
6. Agar hisobing berilgan javobga mos kelmasa, yechimni yozib, oxirida "Diqqat:" bilan qisqa izohla — ustoz shuni tekshiradi.`;

function savolXabari(fan: string, tarkib: unknown, togriJavob: string, oxirgi: string): Anthropic.ContentBlockParam[] {
  return [
    { type: "text", text: `Fan: ${fan || "ko'rsatilmagan"}\n\nSavol sharti:` },
    ...shartBloklari(tarkib),
    { type: "text", text: `Tasdiqlangan to'g'ri javob: $${togriJavob}$\n\n${oxirgi}` },
  ];
}

function matnOl(content: { type: string }[]): string {
  return content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

/** Haiku savolni "oson" yoki "qiyin" deb baholaydi (strukturalangan javob). */
async function qiyinlikniBaholash(client: Anthropic, fan: string, tarkib: unknown, togriJavob: string): Promise<Qiyinlik> {
  const javob = await client.messages.create({
    model: HAIKU,
    max_tokens: 2000,
    output_config: {
      effort: "low",
      format: {
        type: "json_schema",
        schema: {
          type: "object",
          properties: { qiyinlik: { type: "string", enum: ["oson", "qiyin"] } },
          required: ["qiyinlik"],
          additionalProperties: false,
        },
      },
    },
    messages: [
      {
        role: "user",
        content: savolXabari(
          fan,
          tarkib,
          togriJavob,
          "Bu masalani yechish qanchalik qiyin? Bir-ikki formula yoki to'g'ridan-to'g'ri hisob bilan yechilsa — \"oson\"; bir necha bosqichli mulohaza, isbot, chizma tahlili yoki nozik tuzoq bo'lsa — \"qiyin\".",
        ),
      },
    ],
  });
  try {
    return (JSON.parse(matnOl(javob.content)) as { qiyinlik?: Qiyinlik }).qiyinlik === "oson" ? "oson" : "qiyin";
  } catch {
    // Baholab bo'lmasa — xavfsizroq yo'l: kuchli model.
    return "qiyin";
  }
}

export async function kunSavoliYechimi(
  fan: string,
  tarkib: unknown,
  togriJavob: string,
  tanlov: QiyinlikTanlovi,
): Promise<{ matn: string; model: string; qiyinlik: Qiyinlik }> {
  const client = claudeMijozi();
  if (!client) throw new ClaudeXato("Claude API kaliti sozlanmagan (serverdagi .env: ANTHROPIC_API_KEY).", 503);

  try {
    const qiyinlik = tanlov === "avto" ? await qiyinlikniBaholash(client, fan, tarkib, togriJavob) : tanlov;
    const messages: Anthropic.MessageParam[] = [
      { role: "user", content: savolXabari(fan, tarkib, togriJavob, "Shu javobga olib boruvchi yechimni yoz.") },
    ];

    const javob =
      qiyinlik === "oson"
        ? await client.messages.create({
            model: HAIKU,
            max_tokens: 16000,
            system: YECHIM_KORSATMASI,
            output_config: { effort: "medium" },
            messages,
          })
        : // Sonnet xavfsizlik filtri rad etsa, so'rov server tomonida mos modelda qayta yechiladi.
          await client.beta.messages.create({
            model: SONNET,
            max_tokens: 16000,
            system: YECHIM_KORSATMASI,
            output_config: { effort: "high" },
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            messages,
          });

    if (javob.stop_reason === "refusal") throw new ClaudeXato("Model bu savolni yechishdan bosh tortdi. Yechimni qo‘lda yozing.", 422);
    if (javob.stop_reason === "max_tokens") throw new ClaudeXato("Yechim juda uzun chiqib, kesilib qoldi. Qayta urinib ko‘ring.", 502);
    const matn = matnOl(javob.content);
    if (!matn) throw new ClaudeXato("Model bo‘sh javob qaytardi. Qayta urinib ko‘ring.", 502);
    return { matn, model: javob.model, qiyinlik };
  } catch (err) {
    if (err instanceof ClaudeXato) throw err;
    if (err instanceof Anthropic.AuthenticationError) throw new ClaudeXato("Claude API kaliti noto‘g‘ri.", 503);
    if (err instanceof Anthropic.RateLimitError) throw new ClaudeXato("Claude API band — bir daqiqadan keyin qayta urinib ko‘ring.", 429);
    if (err instanceof Anthropic.BadRequestError) throw new ClaudeXato(`Claude so‘rovni qabul qilmadi: ${err.message}`, 400);
    if (err instanceof Anthropic.APIConnectionError) throw new ClaudeXato("Claude API'ga ulanib bo‘lmadi (tarmoq yoki vaqt tugadi).", 504);
    if (err instanceof Anthropic.APIError) throw new ClaudeXato(`Claude API xatosi (${err.status ?? "?"}).`, 502);
    throw err;
  }
}

import Anthropic from "@anthropic-ai/sdk";
import { AiXato, TIZIM_KORSATMASI, savolPrompti, tahlilMatniXatosi, type SavolKirish } from "./ai.js";
import { HAIKU, claudeMijozi } from "./kunSavoliAi.js";

/**
 * Oddiy testlar uchun AI tahlil — Claude orqali (DeepSeek'ga muqobil).
 *
 * Ko'rsatma va savol matni DeepSeek bilan bir xil (`ai.ts`) — natija formati
 * o'zgarmaydi. Tanlangan model avtomatik boshqa provayderga almashmaydi.
 */

export type AiModelId = "deepseek" | "haiku";

/**
 * Bitta urinish muddati va qayta urinishlar: 2 × 100 s + kutish < nginx `/api/ai/` 240 s.
 * SDK o'zi 408/409/429/5xx va tarmoq uzilishida qayta urinadi.
 */
const SOROV = { timeout: 100_000, maxRetries: 1 };

type Mijoz = Pick<Anthropic, "messages">;

export async function claudeTahlil(
  savol: SavolKirish,
  qoshimcha: string | undefined,
  variantlar: { belgi?: string; client?: Mijoz | null } = {},
): Promise<{ matn: string; model: string }> {
  const client = variantlar.client === undefined ? claudeMijozi() : variantlar.client;
  if (!client) throw new AiXato("Claude kaliti sozlanmagan (serverdagi .env: ANTHROPIC_API_KEY).", 503);

  const messages: Anthropic.MessageParam[] = [{ role: "user", content: savolPrompti(savol) }];
  if (qoshimcha?.trim()) {
    messages.push(
      { role: "assistant", content: "Tushundim." },
      { role: "user", content: `O'qituvchining qo'shimcha ko'rsatmasi (unga albatta amal qil):\n${qoshimcha.trim()}` },
    );
  }

  const yorliq = `[ai] ${HAIKU}${variantlar.belgi ? ` ${variantlar.belgi}` : ""}`;
  const t0 = Date.now();
  try {
    const javob = await client.messages.create(
      {
        model: HAIKU,
        max_tokens: 16000,
        thinking: { type: 'adaptive' },
        system: TIZIM_KORSATMASI,
        output_config: { effort: "high" },
        messages,
      },
      SOROV,
    );

    if (javob.stop_reason === "refusal") throw new AiXato("Model bu savolni yechishdan bosh tortdi. Boshqa model tanlang yoki qo‘lda yozing.", 422);
    if (javob.stop_reason === "max_tokens") throw new AiXato("Yechim juda uzun chiqib, kesilib qoldi. Chala tahlil qabul qilinmadi. Qayta urinib ko‘ring.", 422);
    const matn = javob.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    if (!matn) throw new AiXato("AI bo'sh javob qaytardi. Qayta urinib ko'ring.", 502);
    const formatXatosi = tahlilMatniXatosi(matn);
    if (formatXatosi) throw new AiXato(formatXatosi, 422);

    console.info(`${yorliq} ✓ ${Date.now() - t0} ms, ${javob.usage?.output_tokens ?? "?"} token`);
    return { matn, model: javob.model };
  } catch (err) {
    const xato =
      err instanceof AiXato
        ? err
        : err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError
          ? new AiXato("Claude kaliti qabul qilinmadi. `.env` dagi ANTHROPIC_API_KEY ni tekshiring.", 503)
          : err instanceof Anthropic.RateLimitError
            ? new AiXato("Claude band (limit). Biroz kutib qayta urining.", 429)
            : err instanceof Anthropic.BadRequestError
              ? new AiXato("Claude so'rovni qabul qilmadi (savol juda uzun yoki noto'g'ri).", 502)
              : err instanceof Anthropic.APIConnectionTimeoutError
                ? new AiXato("AI javob bermadi (vaqt tugadi). Qayta urinib ko'ring.", 504)
                : err instanceof Anthropic.APIConnectionError
                  ? new AiXato("Claude xizmatiga ulanib bo'lmadi. Internetni tekshiring.", 502)
                  : err instanceof Anthropic.APIError
                    ? new AiXato(`Claude xizmati xato qaytardi (${err.status ?? "?"}).`, 502)
                    : new AiXato("AI tahlilida kutilmagan xato.", 502);
    console.error(`${yorliq} ✗ ${Date.now() - t0} ms, ${xato.status}: ${xato.message}${err instanceof Anthropic.APIError ? ` (${err.status})` : ""}`);
    throw xato;
  }
}

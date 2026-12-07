import type { AiRasm } from './aiRasmlar.js';
import katex from 'katex';
import { formulaQismlari } from '../../src/lib/katex/matn.ts';
import { DEEPSEEK_FLASH } from '../../shared/aiModellari.ts';

/**
 * AI tahlil — tashqi model orqali savolga qadamma-qadam yechim.
 *
 * Provayder OpenAI bilan mos API beradi (DeepSeek, OpenAI va boshqalar),
 * shuning uchun `openai` paketi o'rniga oddiy `fetch` ishlatiladi: yangi
 * bog'liqlik qo'shilmaydi va server bundle'i o'smaydi.
 *
 * Kalit faqat serverda yashaydi. Client hech qachon `AI_API_KEY` ni
 * ko'rmaydi — u faqat o'z endpointimizga murojaat qiladi.
 */

export type AiSozlama = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

/**
 * Fikrlash va yakuniy yechim uchun umumiy chegara. Chala javob saqlanmaydi.
 */
const MAX_TOKENS = 8000;
const THINKING_MAX_TOKENS = 16000;
/**
 * Bitta savol uchun UMUMIY muddat — barcha urinishlar va oradagi kutishlar bilan.
 * Reasoner javobdan oldin 10–90 soniya o'ylaydi. Zanjir: server 210 s <
 * nginx `/api/ai/` 240 s < brauzer (`apiGenerateAiExplanation`) 245 s —
 * aks holda tashqi bo'g'in oldinroq uzib, 504 sahifasini qaytaradi.
 */
const UMUMIY_MUDDAT_MS = 210_000;
/** Qayta urinishga arziydigan eng kam qolgan vaqt: undan kam bo'lsa, model baribir ulgurmaydi. */
const ENG_KAM_QOLDIQ_MS = 40_000;
const URINISHLAR = 3;
/** Urinishlar orasidagi kutish (ms): 1-xatodan keyin ~2 s, 2-sidan keyin ~5 s. */
const KUTISHLAR = [2_000, 5_000];
/** Vaqtinchalik xatolar — qayta urinish foyda beradi. 4xx ning qolgani (kalit, mablag', so'rov) — yo'q. */
const VAQTINCHALIK = new Set([408, 409, 425, 429, 500, 502, 503, 504]);

const yangiDeepSeek = (model: string) => ['deepseek-flash','deepseek-v4-pro','deepseek-v4-flash','deepseek-v4-flash-vision-exp'].includes(model);

export class AiXato extends Error {
  readonly status: number;
  /** Qayta urinish foyda beradimi (tarmoq, 429, 5xx, bo'sh javob). */
  readonly vaqtinchalik: boolean;
  /** Provayder `Retry-After` bilan aytgan kutish (ms). */
  readonly kutishMs?: number;
  constructor(message: string, status = 502, vaqtinchalik = false, kutishMs?: number) {
    super(message);
    this.name = "AiXato";
    this.status = status;
    this.vaqtinchalik = vaqtinchalik;
    this.kutishMs = kutishMs;
  }
}

/** Logga provayder xabari: kalitga o'xshash satrlar yashiriladi, uzunligi cheklanadi. */
const logMatni = (s: unknown) =>
  String(s ?? "")
    .replace(/sk-[A-Za-z0-9_-]{6,}/g, "sk-***")
    .replace(/\s+/g, " ")
    .slice(0, 300);

/**
 * Sozlamani `.env` dan o'qiydi.
 *
 * `DEEPSEEK_API_KEY` birinchi o'rinda tekshiriladi, chunki loyihada shu
 * provayder ishlatilmoqda; `AI_API_KEY` esa boshqa provayderga o'tilganda
 * fayl nomini o'zgartirmasdan almashtirish imkonini beradi.
 */
export function aiSozlama(): AiSozlama | null {
  const apiKey = (process.env.DEEPSEEK_API_KEY || process.env.AI_API_KEY || "").trim();
  if (!apiKey) return null;

  const baseUrl = (process.env.AI_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
  const tanlangan = process.env.AI_MODEL?.trim() || DEEPSEEK_FLASH;
  // Rasmiy API'dagi iste'foga chiqarilgan nomlar yangi Flash'ga o'tadi.
  // Boshqa OpenAI-mos xizmatning model nomi o'zgartirilmaydi.
  const model = /^https:\/\/api\.deepseek\.com(?:\/v1)?$/.test(baseUrl) && ['deepseek-chat','deepseek-reasoner'].includes(tanlangan) ? DEEPSEEK_FLASH : tanlangan;
  return {
    apiKey,
    baseUrl,
    model,
  };
}

/** Shaxsiy tushuntirish alohida kalit va manzil ishlatadi; umumiy AI sozlamasiga qaytmaydi. */
export function shaxsiyAiSozlama(): AiSozlama | null {
  const apiKey = (process.env.SHAXSIY_DEEPSEEK_API_KEY || '').trim();
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.SHAXSIY_DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com').replace(/\/+$/, ''),
    model: DEEPSEEK_FLASH,
  };
}

export const TIZIM_KORSATMASI = `Sen tajribali fan o'qituvchisisan va o'zbek tilida yozasan.

Senga savol, uning variantlari va TASDIQLANGAN TO'G'RI JAVOB beriladi.
Vazifang — aynan shu to'g'ri javobga olib boruvchi qadamma-qadam yechim yozish.

QAT'IY QOIDALAR:
1. To'g'ri javob allaqachon berilgan va u o'zgarmaydi. Sen uni tanqid qilmaysan,
   boshqa javob taklif qilmaysan va "menimcha boshqa javob to'g'ri" demaysan.
2. Yechim aynan berilgan to'g'ri javobga olib borishi shart.
3. Barcha matematik ifodalarni LaTeX formatida yoz: satr ichida $...$,
   alohida qatorda $$...$$. LaTeX belgilarini oddiy matn bilan aralashtirma.
4. Javobni qisqa qadamlarga bo'l. Har qadam "1)", "2)" kabi raqamlansin.
5. Oxirida bitta qator bilan xulosa yoz: qaysi variant to'g'ri va nega.
6. Faqat yechimning o'zini yoz. Kirish so'zlari ("Albatta", "Mana") kerak emas.
7. Markdown sarlavhalari (#, ##) ishlatma. Oddiy matn va LaTeX yetarli.
8. O'zbek tilida yoz, atamalarni o'zbekcha ishlat.
9. Oddiy izoh va qadam raqamlarini formula chegarasiga kiritma. Formulani ochgan
   dollar belgilarini albatta yop. Yechimni ixcham yoz, ortiqcha takrorlardan saqlan.`;

/** Xato formulali javob tayyor tahlil sifatida qabul qilinmaydi. */
export function tahlilMatniXatosi(matn: string): string | null {
  for (const qism of formulaQismlari(matn)) {
    if (qism.type === 'text') {
      if (/(?<!\\)(?:\\[()[\]]|\$)/.test(qism.content)) return 'AI formula chegaralarini to‘liq yopmagan. Tahlil qabul qilinmadi; qayta urinib ko‘ring.';
      if (/\\(?:frac|sqrt|displaystyle|begin|end|cdot|times|mathrm|text)\b/.test(qism.content)) return 'AI formulani oddiy izoh bilan aralashtirgan. Tahlil qabul qilinmadi; qayta urinib ko‘ring.';
      continue;
    }
    try {
      katex.renderToString(qism.content, {throwOnError: true, trust: false, strict: false, maxExpand: 1000, maxSize: 20});
    } catch { return 'AI yechimida noto‘g‘ri LaTeX formulasi bor. Tahlil qabul qilinmadi; qayta urinib ko‘ring.'; }
  }
  return null;
}

export type SavolKirish = {
  /** Shaxsiy AI: server tayyorlagan rasmlar; umumiy AI matnli yo‘li o‘zgarmaydi. */
  rasmlar?: AiRasm[];
  /** Savol matni (LaTeX bo'lishi mumkin). */
  text: string;
  type: string;
  options?: string[];
  correctOptionIndex?: number;
  /** Ochiq savolda qabul qilinadigan javoblar. */
  acceptedAnswers?: string[];
  /** Ko'p shartli ochiq savol. */
  conditions?: {
    label: string;
    title?: string;
    acceptedAnswers?: string[];
  }[];
  subject?: string;
  grade?: string;
};

const HARF = ["A", "B", "C", "D", "E", "F", "G", "H"];

/** Modelga yuboriladigan savol matni — to'g'ri javob aniq ko'rsatiladi. */
export function savolPrompti(savol: SavolKirish): string {
  const qismlar: string[] = [];

  if (savol.subject) qismlar.push(`Fan: ${savol.subject}`);
  if (savol.grade) qismlar.push(`Sinf: ${savol.grade}`);
  qismlar.push(`\nSAVOL:\n${savol.text}`);

  if (savol.type === "multiple_choice" && Array.isArray(savol.options)) {
    const variantlar = savol.options
      .map((opt, i) => `${HARF[i] || i + 1}) ${opt}`)
      .join("\n");
    qismlar.push(`\nVARIANTLAR:\n${variantlar}`);

    const idx = savol.correctOptionIndex;
    if (typeof idx === "number" && savol.options[idx] !== undefined) {
      qismlar.push(
        `\nTASDIQLANGAN TO'G'RI JAVOB: ${HARF[idx] || idx + 1}) ${savol.options[idx]}`,
      );
    }
  } else if (Array.isArray(savol.conditions) && savol.conditions.length) {
    const shartlar = savol.conditions
      .map((c) => {
        const javob = (c.acceptedAnswers || []).join(" yoki ") || "—";
        return `${c.label}) ${c.title || ""}\n   TASDIQLANGAN JAVOB: ${javob}`;
      })
      .join("\n");
    qismlar.push(`\nSHARTLAR VA TASDIQLANGAN JAVOBLAR:\n${shartlar}`);
    qismlar.push("\nHar shart uchun alohida yechim yoz.");
  } else if (Array.isArray(savol.acceptedAnswers) && savol.acceptedAnswers.length) {
    qismlar.push(`\nTASDIQLANGAN TO'G'RI JAVOB: ${savol.acceptedAnswers.join(" yoki ")}`);
  }

  return qismlar.join("\n");
}

type ChatJavob = {
  /** Reasoner fikrlashni `reasoning_content` da, yakuniy yechimni `content` da qaytaradi. */
  choices?: { message?: { content?: string }; finish_reason?: string }[];
  usage?: { completion_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } };
  error?: { message?: string; type?: string; code?: string };
};

/** Sinovlar uchun: kutish va `fetch` almashtiriladi, muddat qisqartiriladi. */
export type TahlilVariantlari = {
  /** Logda so'rovni tanish uchun (masalan `quizId/questionId`). */
  belgi?: string;
  muddatMs?: number;
  kutish?: (ms: number) => Promise<void>;
  fetchFn?: typeof fetch;
};

const uxla = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** `Retry-After` (soniya yoki sana) → ms; 15 s dan oshmaydi. */
function retryAfterMs(javob: Response): number | undefined {
  const h = javob.headers.get("retry-after");
  if (!h) return undefined;
  const s = Number(h);
  const ms = Number.isFinite(s) ? s * 1000 : Date.parse(h) - Date.now();
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 15_000) : undefined;
}

/**
 * Bitta urinish. Taymer javob TANASINI o'qishni ham qamraydi: DeepSeek yuklama
 * paytida sarlavhani darrov yuborib, tanani (bo'sh qatorlar bilan) kechiktiradi.
 * Avval taymer sarlavha kelishi bilan o'chirilardi va tana cheksiz kutilardi —
 * so'rovni nginx 150 s da uzib, brauzer 504 olardi ("bitta qiladi, bir qilmaydi").
 */
async function bittaUrinish(
  sozlama: AiSozlama,
  body: string,
  muddatMs: number,
  fetchFn: typeof fetch,
): Promise<{ matn: string; data: ChatJavob }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), muddatMs);
  try {
    let javob: Response;
    let xom: string;
    try {
      javob = await fetchFn(`${sozlama.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${sozlama.apiKey}` },
        body,
        signal: controller.signal,
      });
      xom = await javob.text();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new AiXato("AI javob bermadi (vaqt tugadi). Qayta urinib ko'ring.", 504, true);
      }
      throw new AiXato("AI xizmatiga ulanib bo'lmadi. Internetni tekshiring.", 502, true);
    }

    let data: ChatJavob | null = null;
    try {
      data = JSON.parse(xom) as ChatJavob;
    } catch {
      data = null;
    }

    if (!javob.ok) {
      /*
       * Provayderning asl xabari faqat server logiga yoziladi (sababni bilish uchun:
       * mablag', kontekst uzunligi, limit…). Foydalanuvchiga tushunarli tarjima boradi —
       * xom javobda ichki tafsilot bo'lishi mumkin.
       */
      console.error(
        `[ai] DeepSeek ${javob.status}: ${logMatni(data?.error?.message ?? xom)}${data?.error?.type ? ` (type=${data.error.type})` : ""}`,
      );
      const s = javob.status;
      // Kalit va mablag' — hamma savolga tegishli: 503 (ommaviy tahlil darhol to'xtaydi).
      if (s === 401 || s === 403) throw new AiXato("AI kaliti qabul qilinmadi. `.env` dagi kalitni tekshiring.", 503);
      if (s === 402) throw new AiXato("AI hisobingizda mablag' tugagan.", 503);
      if (s === 429) throw new AiXato("AI xizmati band (limit). Biroz kutib qayta urining.", 429, true, retryAfterMs(javob));
      if (VAQTINCHALIK.has(s)) {
        throw new AiXato(`AI xizmati vaqtincha javob bermayapti (${s}). Qayta urinib ko'ring.`, 502, true, retryAfterMs(javob));
      }
      if (s === 400 || s === 422) {
        const sabab = `${data?.error?.code || ''} ${data?.error?.message || ''}`;
        if (/context.?length|context.?window|maximum context|too many tokens/i.test(sabab)) {
          throw new AiXato('Savol va izohlar AI kontekst chegarasidan oshdi. Savolning ortiqcha matnini qisqartirib, alohida qayta tahlil qiling.', 422);
        }
        throw new AiXato("AI so'rovni qabul qilmadi (savol juda uzun yoki noto'g'ri).", 422);
      }
      throw new AiXato(`AI xizmati xato qaytardi (${s}).`, 502);
    }

    if (!data) {
      console.error(`[ai] javob JSON emas: ${logMatni(xom)}`);
      throw new AiXato("AI javobini o'qib bo'lmadi.", 502, true);
    }

    const yakun = data.choices?.[0]?.finish_reason;
    if (yakun === 'length') {
      throw new AiXato('AI yechimni oxirigacha yozib ulgurmadi (javob yoki kontekst chegarasiga yetdi). Chala tahlil qabul qilinmadi. Qisqaroq yechim ko‘rsatmasi bilan qayta urinib ko‘ring.', 422);
    }
    if (yakun === 'insufficient_system_resource' || yakun === 'aborted') throw new AiXato('AI yechimi xizmat tomonidan uzildi. Qayta urinib ko‘ring.', 502, true);
    if (yakun && yakun !== 'stop') throw new AiXato('AI yechimni to‘liq yakunlamadi. Chala tahlil qabul qilinmadi.', 422);
    const matn = (data.choices?.[0]?.message?.content || "").trim();
    if (!matn) {
      // Reasoner fikrlashga butun chegarani sarflasa, yechim bo'sh qoladi — qayta urinish
      // ham shuncha vaqt oladi, shuning uchun takrorlanmaydi.
      throw new AiXato("AI bo'sh javob qaytardi. Qayta urinib ko'ring.", 502, true);
    }
    const formatXatosi = tahlilMatniXatosi(matn);
    if (formatXatosi) throw new AiXato(formatXatosi, 422);
    return { matn, data };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Modelga murojaat qiladi va tahlil matnini qaytaradi.
 *
 * Vaqtinchalik xatolarda (tarmoq, 429, 5xx, bo'sh javob) `URINISHLAR` martagacha
 * qayta uriniladi — `KUTISHLAR` + tasodifiy ±25% (bir vaqtda yiqilganlar bir vaqtda
 * qaytmasin), provayder `Retry-After` desa — shuncha. Hammasi `UMUMIY_MUDDAT_MS`
 * ichida: qolgan vaqt `ENG_KAM_QOLDIQ_MS` dan kam bo'lsa, qayta urinilmaydi.
 *
 * `qoshimcha` — o'qituvchining "bu joyini tuzat" ko'rsatmasi. U bo'lsa,
 * model oldingi tahlilni hisobga olib qayta yozadi.
 */
export async function tahlilYarat(
  sozlama: AiSozlama,
  savol: SavolKirish,
  qoshimcha?: string,
  variantlar: TahlilVariantlari = {},
): Promise<{ matn: string; model: string }> {
  if (savol.rasmlar?.length && !['deepseek-flash', 'deepseek-v4-flash', 'deepseek-v4-flash-vision-exp'].includes(sozlama.model)) {
    throw new AiXato('Tanlangan AI modeli rasmni qabul qilmaydi.', 422);
  }
  type Qism = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string; detail: 'high' } };
  const mazmun: string | Qism[] = savol.rasmlar?.length
    ? [{ type: 'text', text: savolPrompti(savol) + '\nChizmalarni ham tekshiring; ko‘rinmagan raqam yoki belgini taxmin qilmang.' },
      ...savol.rasmlar.flatMap((r): Qism[] => [{ type: 'text', text: r.nom }, { type: 'image_url', image_url: { url: r.url, detail: 'high' } }])]
    : savolPrompti(savol);
  const xabarlar: { role: string; content: string | Qism[] }[] = [
    { role: "system", content: TIZIM_KORSATMASI },
    { role: "user", content: mazmun },
  ];

  if (qoshimcha?.trim()) {
    xabarlar.push({
      role: "user",
      content:
        `O'qituvchining qo'shimcha ko'rsatmasi (unga albatta amal qil):\n${qoshimcha.trim()}`,
    });
  }

  const body = JSON.stringify({
    model: sozlama.model,
    messages: xabarlar,
    max_tokens: yangiDeepSeek(sozlama.model) ? THINKING_MAX_TOKENS : MAX_TOKENS,
    ...(yangiDeepSeek(sozlama.model) ? { thinking: { type: 'enabled' }, reasoning_effort: 'high' }
      : sozlama.model.includes('reasoner') ? {} : { temperature: 0.2 }),
  });
  const { belgi = "", muddatMs = UMUMIY_MUDDAT_MS, kutish = uxla, fetchFn = fetch } = variantlar;
  const boshi = Date.now();
  const yorliq = `[ai] ${sozlama.model}${belgi ? ` ${belgi}` : ""}`;

  for (let urinish = 1; ; urinish++) {
    const t0 = Date.now();
    const qoldi = muddatMs - (t0 - boshi);
    try {
      const { matn, data } = await bittaUrinish(sozlama, body, qoldi, fetchFn);
      const u = data.usage;
      const fikr = u?.completion_tokens_details?.reasoning_tokens;
      console.info(
        `${yorliq} ✓ urinish ${urinish}/${URINISHLAR}, ${Date.now() - t0} ms` +
          (u?.completion_tokens ? `, ${u.completion_tokens} token${fikr ? ` (fikrlash ${fikr})` : ""}` : ""),
      );
      return { matn, model: sozlama.model };
    } catch (err) {
      const xato = err instanceof AiXato ? err : new AiXato("AI tahlilida kutilmagan xato.", 502, true);
      const kutishMs = Math.max(
        xato.kutishMs ?? 0,
        Math.round((KUTISHLAR[urinish - 1] ?? KUTISHLAR[KUTISHLAR.length - 1]) * (0.75 + Math.random() * 0.5)),
      );
      const qolgani = muddatMs - (Date.now() - boshi) - kutishMs;
      const yana = xato.vaqtinchalik && urinish < URINISHLAR && qolgani >= ENG_KAM_QOLDIQ_MS;
      console.error(
        `${yorliq} ✗ urinish ${urinish}/${URINISHLAR}, ${Date.now() - t0} ms, ${xato.status}: ${xato.message}` +
          (yana ? ` — ${kutishMs} ms dan keyin qayta` : ""),
      );
      if (!yana) throw xato;
      await kutish(kutishMs);
    }
  }
}

/**
 * Word (.docx) faylidan test blokini o'qiydi.
 *
 * ==========================================================================
 * SHABLON (namuna\namunaviy.docx asosida, 2026-08-11)
 * ==========================================================================
 *   Test nomi: Namunaviy test
 *   1. ⟨tenglama⟩ bo'lsa, x nechaga teng?
 *   [rasm — alohida qatorda]
 *   [jadval — alohida blokda]
 *   A) ⟨tenglama⟩
 *   B) ⟨tenglama⟩
 *   C) ⟨tenglama⟩
 *   *D) ⟨tenglama⟩            ← yulduzcha = TO'G'RI JAVOB
 *   2. ...
 *
 * Savol raqamidan keyingi rasm/jadval/qo'shimcha qatorlar SHU savolga
 * tegishli deb qabul qilinadi (variant boshlanmaguncha). Variant
 * boshlangandan keyingi qatorlar oxirgi variantga qo'shiladi.
 *
 * ==========================================================================
 * FORMULALAR — OMML konvertori KERAK EMAS
 * ==========================================================================
 * Formulalar Word tenglama maydonlarida (`<m:oMath>`) turadi, LEKIN ichida
 * `<m:lit/>` ("literal") belgisi bor — Word ularni matematik ko'rinishga
 * aylantirmagan, xom LaTeX matnini saqlab qolgan. Shuning uchun `<m:t>`
 * matnlarini ketma-ket ulash yetarli, natija to'g'ridan-to'g'ri KaTeX'ga
 * beriladi. O'girish bosqichi yo'q — demak formula buzilishi ham yo'q.
 *
 * ==========================================================================
 * TAXMINLAR
 * ==========================================================================
 * XML regex + chuqurlik sanog'i bilan o'qiladi (DOMParser Node'da yo'q, parser
 * esa brauzerda ham, serverda ham ishlashi kerak). Element chegaralari
 * `endOfElement()` orqali chuqurlikni hisoblab topiladi — shu sababli
 * ichma-ich joylashgan jadvallar ham to'g'ri kesiladi.
 */

import JSZip from "jszip";

import { ommlToLatex, isLiteralMath } from "./ommlToLatex.ts";
import { emfdanRasm } from "./emfRasm.ts";

/* ========================================================================== */
/* Turlar                                                                     */
/* ========================================================================== */

export type TableCell = { content: Segment[] };
export type TableRow = { cells: TableCell[] };

/** Rasm va paragrafning gorizontal joylashuvi. Yo'q bo'lsa chizishda `left`. */
export type ImageAlign = "left" | "center" | "right";

/** Savol/variant tarkibi — matn, LaTeX, rasm va jadval bo'laklari ketma-ketligi. */
export type Segment =
  | { kind: "text"; value: string; italic?: boolean; bold?: boolean; align?: ImageAlign }
  | { kind: "latex"; value: string }
  /** `url` bazaga saqlangandan keyin to'ldiriladi (Supabase Storage havolasi). */
  | { kind: "image"; name: string; url?: string; align?: ImageAlign }
  /** `align` — jadval sahifada chapda (odatiy), o'rtada yoki o'ngda. */
  | { kind: "table"; rows: TableRow[]; align?: ImageAlign };

export type ParsedOption = {
  /** "A" | "B" | "C" | "D" … */
  letter: string;
  /** Word'da qator boshida `*` bo'lgan. */
  isCorrect: boolean;
  content: Segment[];
};

export type ParsedQuestion = {
  /** Word faylidagi tartib raqami. */
  number: number;
  /** Ekspert tekshiradigan yozma ish: javob kaliti talab qilinmaydi. */
  yozmaRaqam?: number;
  content: Segment[];
  options: ParsedOption[];

  /* ---- Milliy Sertifikat uchun qo'shimchalar (2026-08-19) --------------
     ⚠️ Hammasi IXTIYORIY: oddiy testlarda ular umuman to'ldirilmaydi va
     mavjud import oqimi o'zgarishsiz ishlaydi. */

  /**
   * Savol turi. Berilmasa `variant` — ya'ni eski xatti-harakat.
   *
   * `guruh` — javobsiz UMUMIY SHART (36–45 dagi masala matni). Uning
   * ostidagi qismlar `parentNumber` orqali bog'lanadi.
   */
  kind?: "variant" | "yozma" | "guruh";
  /** Qism belgisi — `a` yoki `b`. Faqat `parentNumber` bilan birga. */
  partLabel?: string;
  /** Ixtiyoriy `[ball=5]` band vazni; matndan ajratib olinadi. */
  bandPoints?: number;
  /** Qaysi umumiy shartga tegishli (o'sha shartning `number` qiymati). */
  parentNumber?: number;
  /**
   * Yozma savol uchun QABUL QILINADIGAN javoblar.
   *
   * Word'da (Milliy Sertifikat 36–45): qism ostida yangi qator,
   * boshida `*` — qolgani javob (`* 12 m/s`). Variantlardagi `*B)`
   * bilan bir xil belgi.
   */
  acceptedAnswers?: string[];
  /**
   * Moslashtirish blokining umumiy KO'RSATMASI — jadvalning birinchi,
   * butun kenglikdagi qatori («Topshiriqlar (33−35) va javob variant
   * (A−F) larini o'zaro to'g'ri moslashtiring»).
   *
   * ⚠️ `content` GA KIRMAYDI. Sababi ko'rinish: Word'da bu qator jadvalning
   * tepasida ikkala ustunni qamrab turadi, shart matni esa faqat chap
   * katakda. Bitta massivda bo'lsa, bu ikkisini ajratib bo'lmasdi —
   * segmentlar orasida paragraf chegarasi saqlanmaydi.
   *
   * Bazaga saqlashda u `content` boshiga QAYTA QO'SHILADI (`joinSegments`),
   * ya'ni o'quvchi ko'rsatmani avvalgidek ko'radi va baza sxemasi
   * o'zgarmaydi.
   */
  instruction?: Segment[];
};

export type ParsedImage = {
  name: string;
  bytes: Uint8Array;
  contentType: string;
};

export type ParseIssue = {
  level: "error" | "warning";
  /** Qayerda: "Sarlavha" | "3-savol" | "12-qator" */
  where: string;
  message: string;
};

export type ParsedTest = {
  /** Fan parserining barqaror identifikatori. */
  milliyParser?: string;
  name: string | null;
  code: string | null;
  questions: ParsedQuestion[];
  /** Fayl ichidagi barcha rasmlar (bittasi bir necha savolda ishlatilishi mumkin). */
  images: ParsedImage[];
  /** Sarlavhada uchragan, lekin tanilmagan `Kalit: qiymat` juftliklari. */
  meta: Record<string, string>;
  issues: ParseIssue[];
  /** `error` darajasidagi muammo yo'q bo'lsa true. */
  ok: boolean;
  /**
   * Fayl ESKI `.doc` (Word 97–2003) formatida ekani aniqlandi.
   *
   * ⚠️ Bu ALOHIDA bayroq, oddiy xato emas: interfeys bunday holatda quruq
   * «faylni ochib bo'lmadi» o'rniga aylantirish qadamlarini ko'rsatadi.
   * Xato matnini tekshirib ajratish mo'rt bo'lardi — matn o'zgarsa,
   * ko'rsatma jim yo'qolardi.
   */
  legacyDoc?: boolean;
};

/* ========================================================================== */
/* XML: element chegaralarini chuqurlik bo'yicha topish                       */
/* ========================================================================== */

/**
 * `start` — `<tag…` ning boshlanish indeksi.
 * Qaytaradi: elementning yopilishidan KEYINGI indeks.
 * Ichma-ich joylashgan bir xil nomli elementlarni hisobga oladi.
 */
function endOfElement(xml: string, start: number, tag: string): number {
  const firstGt = xml.indexOf(">", start);
  if (firstGt === -1) return xml.length;
  // O'zi yopilgan element: <w:p/>
  if (xml[firstGt - 1] === "/") return firstGt + 1;

  const openRe = new RegExp(`<${tag}(?=[\\s/>])`, "g");
  const closeTag = `</${tag}>`;
  let depth = 1;
  let i = firstGt + 1;

  while (i < xml.length && depth > 0) {
    const closeIdx = xml.indexOf(closeTag, i);
    openRe.lastIndex = i;
    const open = openRe.exec(xml);

    if (closeIdx === -1) return xml.length;

    if (open && open.index < closeIdx) {
      const gt = xml.indexOf(">", open.index);
      if (gt === -1) return xml.length;
      if (xml[gt - 1] !== "/") depth += 1; // o'zi yopilgan bo'lsa chuqurlik oshmaydi
      i = gt + 1;
      continue;
    }

    depth -= 1;
    i = closeIdx + closeTag.length;
  }

  return i;
}

type Block = { type: "p" | "tbl"; xml: string };

/** Hujjat tanasini yuqori darajadagi bloklarga ajratadi — TARTIBNI saqlab. */
function splitBodyBlocks(bodyXml: string): Block[] {
  const blocks: Block[] = [];
  const finder = /<w:(tbl|p)(?=[\s/>])/g;
  let cursor = 0;

  while (cursor < bodyXml.length) {
    finder.lastIndex = cursor;
    const m = finder.exec(bodyXml);
    if (!m) break;

    const tag = `w:${m[1]}`;
    const end = endOfElement(bodyXml, m.index, tag);
    blocks.push({
      type: m[1] === "tbl" ? "tbl" : "p",
      xml: bodyXml.slice(m.index, end),
    });
    cursor = end;
  }

  return blocks;
}

/** Berilgan XML ichidan `tag` elementlarini yuqori darajada yig'adi. */
function collectElements(xml: string, tag: string): string[] {
  const out: string[] = [];
  const finder = new RegExp(`<${tag}(?=[\\s/>])`, "g");
  let cursor = 0;

  while (cursor < xml.length) {
    finder.lastIndex = cursor;
    const m = finder.exec(xml);
    if (!m) break;
    const end = endOfElement(xml, m.index, tag);
    out.push(xml.slice(m.index, end));
    cursor = end;
  }

  return out;
}

/* ========================================================================== */
/* XML matnini o'qish                                                         */
/* ========================================================================== */

const XML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

function unescapeXml(s: string): string {
  return s
    .replace(/&(?:amp|lt|gt|quot|apos);/g, (m) => XML_ENTITIES[m])
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

/** Paragraf ichidagi qiziqarli tugunlar — JOYLASHUV tartibida. */
const NODE_RE =
  /<m:oMath[\s>][\s\S]*?<\/m:oMath>|<w:drawing[\s>][\s\S]*?<\/w:drawing>|<w:tab\s*\/>|<w:br(?:\s[^>]*)?\/>|<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g;

const MT_RE = /<m:t(?:\s[^>]*)?>([\s\S]*?)<\/m:t>/g;
const EMBED_RE = /r:(?:embed|link)="([^"]+)"/;

/** Ketma-ket bo'sh joylarni bittaga siqadi (Word ko'p bo'shliq qo'yadi). */
function squash(s: string): string {
  return s.replace(/[\t  ]{2,}/g, " ");
}

type TextSegment = Extract<Segment, { kind: "text" }>;

/** Ikki matn bo'lagi bir xil yozilganmi (qalin/kursiv). */
function birXilYozuv(a: TextSegment, b: TextSegment): boolean {
  return !!a.bold === !!b.bold && !!a.italic === !!b.italic;
}

/**
 * Yonma-yon `text` bo'laklarini birlashtiradi, chetlarini tozalaydi.
 *
 * Qalin/kursiv chegarasida bo'laklar ALOHIDA qoladi — aks holda Word'dagi
 * yozuv turi yo'qoladi. Faqat bo'shliqdan iborat bo'lak qo'shnisiga qo'shiladi:
 * uning yozuv turi ko'rinmaydi.
 */
function normalizeSegments(segs: Segment[]): Segment[] {
  const merged: Segment[] = [];
  for (const s of segs) {
    const last = merged[merged.length - 1];
    if (s.kind === "text" && last?.kind === "text" && (birXilYozuv(last, s) || !s.value.trim())) {
      last.value += s.value;
    } else if (s.kind === "text" && last?.kind === "text" && !last.value.trim()) {
      merged[merged.length - 1] = { ...s, value: last.value + s.value };
    } else {
      merged.push({ ...s });
    }
  }
  const first = merged[0];
  if (first?.kind === "text") first.value = first.value.replace(/^\s+/, "");
  const tail = merged[merged.length - 1];
  if (tail?.kind === "text") tail.value = tail.value.replace(/\s+$/, "");
  return merged.filter((s) => !(s.kind === "text" && s.value === ""));
}

/**
 * Paragrafning tekislanishi — `<w:pPr><w:jc w:val="..."/>`.
 *
 * Word qiymatlari: `left` / `start`, `center`, `right` / `end`, `both`
 * (ikki chekkaga tekislash) va `distribute`.
 *
 * ⚠️ FAQAT `<w:pPr>` ICHIDAN olinadi. Paragrafda jadval yoki ichma-ich
 * tuzilma bo'lsa, ichkaridagi `<w:jc>` ham uchraydi va oddiy qidiruv
 * o'sha begona qiymatni olib kelardi.
 *
 * ⚠️ `both` va `distribute` — CHAP deb qaraladi. Ular matn uchun
 * ma'noli, rasm uchun esa Word ularni chapga tekislangandek chizadi.
 */
function paragraphAlign(paraXml: string): ImageAlign | undefined {
  const pPr = /<w:pPr[\s>][\s\S]*?<\/w:pPr>/.exec(paraXml)?.[0];
  if (!pPr) return undefined;

  const val = /<w:jc[^>]*w:val="([^"]+)"/.exec(pPr)?.[1];
  if (!val) return undefined;

  if (val === "center") return "center";
  if (val === "right" || val === "end") return "right";
  return "left";
}

/** `<w:b/>`, `<w:b w:val="1"/>` — yoqilgan; `w:val="0"|"false"|"off"` — o'chirilgan. */
function belgiYoqilgan(rPr: string, tag: "b" | "i"): boolean {
  const m = new RegExp(`<w:${tag}(?:\\s+w:val="([^"]*)")?\\s*/>`).exec(rPr);
  return !!m && !/^(0|false|off)$/i.test(m[1] ?? "");
}

/**
 * `at` o'rnidagi `<w:t>` tegishli run'ning qalin/kursiv belgisi.
 *
 * Word'da yozuv turi matnning o'zida emas, run boshidagi `<w:rPr>` da turadi.
 * Shu sababli `<w:t>` dan orqaga qarab eng yaqin `<w:r>` topiladi. Uslub
 * (Heading, Strong) orqali berilgan qalinlik hisobga olinmaydi — faqat
 * to'g'ridan-to'g'ri B/I tugmasi.
 */
function runYozuvi(paraXml: string, at: number): { bold?: true; italic?: true } {
  const start = Math.max(paraXml.lastIndexOf("<w:r>", at), paraXml.lastIndexOf("<w:r ", at));
  if (start < 0) return {};
  const rPr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(paraXml.slice(start, at))?.[0];
  if (!rPr) return {};
  return {
    ...(belgiYoqilgan(rPr, "b") ? { bold: true as const } : {}),
    ...(belgiYoqilgan(rPr, "i") ? { italic: true as const } : {}),
  };
}

/** Bitta `<w:p>` paragrafini Segment[] ga aylantiradi. */
function paragraphToSegments(paraXml: string, relMap: Map<string, string>, satrlarniSaqlash = false): Segment[] {
  const out: Segment[] = [];

  /* ⚠️ TEKISLASH FAYLDAN OLINADI (foydalanuvchi talabi, 2026-08-27:
     «rasm chapda bo'lsa chapda, o'rtada bo'lsa o'rtada, o'ngda bo'lsa
     o'ngda chiqishi kerak»).

     Ilgari `ImageAlign` turi va `align` maydoni BOR edi, lekin ular
     hech qachon TO'LDIRILMAS edi — fayldan `w:jc` umuman o'qilmasdi.
     Shu sababli har qanday rasm chapda chiqardi. */
  const align = paragraphAlign(paraXml);

  for (const m of paraXml.matchAll(NODE_RE)) {
    const chunk = m[0];

    if (chunk.startsWith("<m:oMath")) {
      /* IKKI XIL tenglama bor va ular BOSHQACHA o'qiladi:

         1) `<m:lit/>` bor — muallif xom LaTeX yozgan, Word uni matematik
            ko'rinishga aylantirmagan. `<m:t>` larni ulash yetarli.

         2) `m:lit` yo'q — bu Word tenglama muharririda tuzilgan HAQIQIY
            tuzilma (kasr, ildiz, indeks). Ilgari bu ham 1-yo'l bilan
            o'qilardi va jimgina buzilardi: `F=G(m₁m₂)/r²` → "F=Gm1m2r2".
            Endi tuzilma rekursiv o'giriladi. */
      let latex: string;
      if (isLiteralMath(chunk)) {
        latex = "";
        for (const t of chunk.matchAll(MT_RE)) latex += unescapeXml(t[1]);
        latex = latex.trim();
      } else {
        latex = ommlToLatex(chunk);
      }
      if (latex) out.push({ kind: "latex", value: latex });
      continue;
    }

    if (chunk.startsWith("<w:drawing")) {
      const rel = EMBED_RE.exec(chunk)?.[1];
      const name = rel ? relMap.get(rel) : undefined;
      out.push({ kind: "image", name: name ?? rel ?? "?", align });
      continue;
    }

    if (chunk.startsWith("<w:tab")) {
      out.push({ kind: "text", value: " " });
      continue;
    }

    /* Matematika Word namunalarida Shift+Enter variantlar va javoblarni ham
       ajratadi. Boshqa formatlarda avvalgi bo'shliq xatti-harakati saqlanadi.
       Sahifa/ustun uzilishi savolni bo'lmaydi. */
    if (chunk.startsWith("<w:br")) {
      const satr = !/w:type="(?:page|column)"/.test(chunk);
      out.push({ kind: "text", value: satrlarniSaqlash && satr ? "\n" : " " });
      continue;
    }

    const inner = chunk.replace(/^<w:t(?:\s[^>]*)?>/, "").replace(/<\/w:t>$/, "");
    out.push({ kind: "text", value: squash(unescapeXml(inner)), ...runYozuvi(paraXml, m.index ?? 0) });
  }

  return normalizeSegments(out);
}

/** Formulalar, rasm va yozuv uslubini saqlab, Shift+Enter qatorlarini ajratadi. */
function paragraphLines(paraXml: string, relMap: Map<string, string>): Segment[][] {
  const lines: Segment[][] = [[]];
  for (const s of paragraphToSegments(paraXml, relMap, true)) {
    if (s.kind !== 'text') {lines[lines.length - 1].push(s); continue;}
    const qismlar = s.value.split('\n');
    qismlar.forEach((value, i) => {
      if (i) lines.push([]);
      if (value) lines[lines.length - 1].push({...s, value});
    });
  }
  return lines.map(normalizeSegments).filter(s => s.length > 0);
}

/** `<w:tbl>` blokini `table` segmentiga aylantiradi. */
function tableToSegment(tblXml: string, relMap: Map<string, string>): Segment {
  const rows: TableRow[] = collectElements(tblXml, "w:tr").map((trXml) => ({
    cells: collectElements(trXml, "w:tc").map((tcXml) => {
      const cellSegs: Segment[] = [];
      for (const pXml of collectElements(tcXml, "w:p")) {
        const segs = paragraphToSegments(pXml, relMap);
        if (segs.length === 0) continue;
        if (cellSegs.length > 0) cellSegs.push({ kind: "text", value: " " });
        cellSegs.push(...segs);
      }
      return { content: normalizeSegments(cellSegs) };
    }),
  }));

  return { kind: "table", rows };
}

/* ========================================================================== */
/* Segment yordamchilari                                                      */
/* ========================================================================== */

/*
 * Qator boshidagi matn bir nechta bo'lakda bo'lishi mumkin: `A)` qalin,
 * javob matni oddiy. Raqam/variant belgisi shu bo'laklar ULANGAN holda
 * tekshiriladi va kesiladi.
 */
/** Tarkibda rasm yoki jadval bormi? */
function hasVisual(segs: Segment[]): boolean {
  return segs.some((s) => s.kind === "image" || s.kind === "table");
}

function leadingText(segs: Segment[]): string {
  let out = "";
  for (const s of segs) {
    if (s.kind !== "text") break;
    out += s.value;
  }
  return out;
}

function stripPrefix(segs: Segment[], n: number): Segment[] {
  if (n <= 0 || segs[0]?.kind !== "text") return segs;
  const copy: Segment[] = segs.map((s) => ({ ...s }));
  let qoldi = n;
  for (const s of copy) {
    if (s.kind !== "text" || qoldi <= 0) break;
    const k = Math.min(qoldi, s.value.length);
    s.value = s.value.slice(k);
    qoldi -= k;
  }
  for (const s of copy) {
    if (s.kind !== "text") break;
    s.value = s.value.replace(/^\s+/, "");
    if (s.value) break;
  }
  return copy.filter((s) => !(s.kind === "text" && s.value === ""));
}

/**
 * Davomiy qatorni mavjud tarkibga qo'shadi.
 * Ajratuvchi bo'shliq faqat matn-matn chegarasida qo'yiladi — rasm yoki
 * jadval oldiga ortiqcha bo'shliq tushmasligi uchun.
 */
function appendSegments(target: Segment[], incoming: Segment[]): void {
  if (incoming.length === 0) return;
  /* ⚠️ Word'dagi HAR paragraf — saytda YANGI QATOR (foydalanuvchi, 2026-08-28).
     Ilgari paragraf lar bo'shliq bilan yopishib, rasm chapda qator
     boshida qolardi. Yangi qatordagi yakka formula/rasm o'rtada chiziladi. */
  if (target.length > 0) {
    const last = target[target.length - 1];
    if (last?.kind === "text") last.value += "\n";
    else target.push({ kind: "text", value: "\n" });
  }
  target.push(...incoming);
  const fixed = normalizeSegments(target);
  target.length = 0;
  target.push(...fixed);
}

/**
 * Ikki segment ro'yxatini bittaga qo'shadi (oraga kerak bo'lsa bo'sh joy
 * qo'yib). Moslashtirish blokining ko'rsatmasini shart matniga qaytarish
 * uchun ishlatiladi — izoh: `ParsedQuestion.instruction`.
 */
export function joinSegments(a: Segment[], b: Segment[]): Segment[] {
  const out: Segment[] = [...a];
  appendSegments(out, b);
  return out;
}

/** Ko'rsatish uchun oddiy matn ko'rinishi (log va xato xabarlarida ishlatiladi). */
export function segmentsToPlain(segs: Segment[]): string {
  return segs
    .map((s) => {
      if (s.kind === "latex") return `$${s.value}$`;
      if (s.kind === "image") return "";
      if (s.kind === "table") {
        const r = s.rows
          .map((row) => row.cells.map((c) => segmentsToPlain(c.content)).join(" | "))
          .join(" ⏎ ");
        return `[jadval: ${r}]`;
      }
      return s.value;
    })
    .join("")
    .trim();
}


/**
 * Oddiy matnni Segment[] ga aylantiradi: `$...$` orasidagi qismlar LaTeX
 * deb belgilanadi. Admin panelda qo'lda yozilgan yechim matni uchun —
 * shunda yechim ham savol bilan bir xil ko'rinishda saqlanadi va render bo'ladi.
 */
export function textToSegments(text: string): Segment[] {
  const out: Segment[] = [];
  const re = /\$([^$]+)\$/g;
  let last = 0;

  for (const m of text.matchAll(re)) {
    const before = text.slice(last, m.index);
    if (before) out.push({ kind: "text", value: before });
    out.push({ kind: "latex", value: m[1].trim() });
    last = (m.index ?? 0) + m[0].length;
  }

  const tail = text.slice(last);
  if (tail) out.push({ kind: "text", value: tail });

  return normalizeSegments(out);
}

/* ========================================================================== */
/* Qator turlarini aniqlash                                                   */
/* ========================================================================== */

const RE_HEADER = /^\s*([\p{L} '‘’`-]+?)\s*:\s*(.*)$/u;
const RE_QUESTION = /^\s*(\d{1,3})\s*[.)]\s*/;
const RE_OPTION = /^\s*(\*?)\s*([A-Za-z])\s*[).]\s*/;

/* ========================================================================== */
/* Milliy Sertifikat shakli                                                   */
/* ========================================================================== */

/**
 * Import shakli.
 *
 * ⚠️ `oddiy` — MAVJUD xatti-harakat, hech narsa o'zgarmaydi. Milliy
 * Sertifikat uchun alohida shakl kerak bo'ldi, chunki bitta belgi ikki
 * xil ma'no anglatadi: oddiy testda `a)` — javob VARIANTI, Milliy
 * Sertifikatda esa (36–45 da) — masalaning QISMI.
 */
export type ParseFormat = "oddiy" | "milliy-sertifikat" | "aralash";

/**
 * Eski yozma javob qatori: `Javob: a) ______*50 m/s`
 *
 * `*` dan KEYINGI hamma narsa — javob. Pastki chiziqlar bezak.
 */
const RE_ANSWER_LINE = /^\s*javob\s*:?\s*([a-z]|\d{1,2})\s*[).]\s*/i;

/**
 * Yozma qism javobi (36–45): yangi qatorda FAQAT yulduzcha, so'ng javob.
 *   a) savol matni
 *   * 12 m/s
 *
 * ⚠️ `*B)` (variant) va `*A33.` (moslashtirish) BOSHQA naqsh —
 * ularni yozma javob deb o'qimaslik kerak.
 */
function isWrittenStarLine(lead: string): boolean {
  if (!/^\s*\*/.test(lead)) return false;
  if (RE_MATCH_Q.test(lead)) return false;
  if (/^\s*\*\s*[A-Za-z]\s*[).]/.test(lead)) return false;
  return true;
}

/** Masala qismi: `a) Yerga urilish tezligini aniqlang` */
const RE_PART = /^\s*([A-Za-z])\s*[).]\s*/;
/** Raqamli bandlar faqat ekspert yozma ishining ichida taniladi. */
const RE_NUMBER_PART = /^\s*([1-9]\d*)\s*([).])\s*/;

/**
 * Moslashtirish jadvalidagi savol: `*A33. Savol matni`
 *
 * ⚠️ Jadvalni TANIYDIGAN asosiy belgi shu. Hujjatda boshqa hech qayerda
 * «yulduzcha + harf + raqam + nuqta» ketma-ketligi uchramaydi, shu sababli
 * qo'lda «bu moslashtirish savoli» deb yozib qo'yish SHART EMAS
 * (foydalanuvchi savoli, 2026-08-19). Qo'lda yozuvning kamchiligi —
 * uni unutish mumkin, va unutilganda fayl jimgina noto'g'ri o'qiladi.
 */
const RE_MATCH_Q = /^\s*\*\s*([A-Za-z])\s*(\d{1,3})\s*[.)]\s*/;

/**
 * O'sha naqsh, lekin YULDUZCHASIZ: `A33. Savol matni`.
 *
 * ⚠️ FAQAT XATO AYTISH uchun. Ilgari bunday qator hech qanday naqshga
 * tushmasdi va jimgina tashlab yuborilardi — bitta unutilgan yulduzcha
 * butun moslashtirish blokini yo'q qilardi va yaratuvchi 45 o'rniga 42 ta
 * savol saqlanganini faqat sanab ko'rgandagina bilardi (2026-08-24 da
 * o'tkazilgan sinovda tasdiqlandi: xato ham, ogohlantirish ham chiqmasdi).
 */
const RE_MATCH_Q_YULDUZSIZ = /^\s*([A-Za-z])\s*(\d{1,3})\s*[.)]\s*/;

/**
 * Jadvalni kataklarga ajratadi: `[qator][katak]` → paragraf Segment'lari.
 *
 * ⚠️ `tableToSegment()` DAN FARQI: u jadvalni CHIZISH uchun bitta segmentga
 * yig'adi. Bu yerda esa katak ichidagi paragraflar ALOHIDA kerak —
 * moslashtirish bloki aynan katak va paragraf chegaralari orqali
 * tuzilgan (variantlar bir katakda, savollar boshqasida).
 */
/** Katak ichidagi paragraflar — har biri alohida qator. */
type CellLines = Segment[][];

function tableCells(tblXml: string, relMap: Map<string, string>, satrlarniAjrat = false): CellLines[][] {
  const rows: CellLines[][] = [];

  for (const trXml of collectElements(tblXml, "w:tr")) {
    const cells: CellLines[] = [];
    for (const tcXml of collectElements(trXml, "w:tc")) {
      const lines: CellLines = [];
      for (const pXml of collectElements(tcXml, "w:p")) {
        for(const segs of satrlarniAjrat ? paragraphLines(pXml,relMap) : [paragraphToSegments(pXml,relMap)]) {
          if (segs.length > 0) lines.push(segs);
        }
      }
      cells.push(lines);
    }
    rows.push(cells);
  }

  return rows;
}

/**
 * Moslashtirish blokini (33–35) savollarga aylantiradi.
 *
 * ⚠️ UCH XIL JOYLASHUV qo'llab-quvvatlanadi — savol qatorlari jadval ICHIDA
 * (alohida qatorda yoki shart katagida) ham, jadvaldan KEYIN ham bo'lishi mumkin:
 *
 *   A-shakl (jadval ichida)          B-shakl (jadvaldan keyin, 2026-08-19)
 *   ┌──────────────────────────┐     ┌──────────────────────────┐
 *   │ «Topshiriqlar … »        │     │ «Topshiriqlar … »        │
 *   ├───────────┬──────────────┤     ├───────────┬──────────────┤
 *   │ shart+rasm│ A) … F)      │     │ shart+rasm│ A) … F)      │
 *   ├───────────┴──────────────┤     └───────────┴──────────────┘
 *   │ *A33.  *F34.  *D35.      │     *A33. Savol matni
 *   └──────────────────────────┘     *F34. Savol matni
 *                                    *D35. Savol matni
 *
 * Nima uchun ikkalasi ham: Word'da jadvalga qator qo'shish noqulay, shu
 * sababli fayl mualliflari savollarni jadvaldan keyin yozishga o'tishdi.
 * Faqat B-shaklni qoldirish mumkin edi, lekin o'shanda ilgari tuzilgan
 * fayllar jimgina noto'g'ri o'qilardi — ular xato bermay, jadvalni savol
 * matni ichiga tashlab yuborardi (aynan shu xato 2026-08-19 da chiqdi).
 *
 * C-shakl (2026-09-28, «I:\Att\MS\MATH\MATEMATIKA MS MOCK-2.docx»):
 * savollar shart bilan BIR KATAKDA — matn, rasm, so'ng `*A33.` qatorlari:
 *
 *   ┌──────────────────────────┐
 *   │ «Topshiriqlar … »        │
 *   ├───────────┬──────────────┤
 *   │ shart     │ A) … F)      │
 *   │ rasm      │              │
 *   │ *A33. …   │              │
 *   │ *B34. …   │              │
 *   │ *E35. …   │              │
 *   └───────────┴──────────────┘
 *
 * Qaysi katakda bo'lmasin, `*A33.` bilan boshlangan qator — savol; u shart
 * matniga qo'shilmaydi.
 *
 * Har bir savol ALOHIDA savol bo'ladi (foydalanuvchi qarori, 2026-08-19):
 * ekranda 33, 34, 35 uchun uchta alohida raqam ko'rinadi. Variantlar esa
 * BIR MARTA — umumiy shart qatorida — saqlanadi.
 *
 * @param tashqiQatorlar Jadvaldan keyingi `*A33.` qatorlari (B-shakl).
 *                       Jadval ichidagilari (A/C-shakl) shu yerda yig'iladi.
 * @returns Topilgan savollar, yoki blok moslashtirish bloki bo'lmasa `null`.
 */
function parseMatchingTable(
  tblXml: string,
  relMap: Map<string, string>,
  issues: ParseIssue[],
  tashqiQatorlar: Segment[][] = [],
  satrlarniAjrat = false,
): ParsedQuestion[] | null {
  const rows = tableCells(tblXml, relMap, satrlarniAjrat);

  /* Savol qatorlari (*A33., *F34., *D35.) — to'g'ri javoblar shularda.
     Avval jadval ichidagilari (katak tartibida), so'ng jadvaldan keyingilari. */
  const savolQatormi = (l: Segment[]) => RE_MATCH_Q.test(leadingText(l));
  const savolQatorlari: Segment[][] = [
    ...rows.flatMap((row) => row.flatMap((cell) => cell.filter(savolQatormi))),
    ...tashqiQatorlar,
  ];

  /* Savol qatorlari bo'lmasa, bu moslashtirish jadvali emas. */
  if (savolQatorlari.length === 0) {
    /* ⚠️ LEKIN jimgina qaytib ketmaymiz, agar jadval moslashtirishga
       O'XSHASA: ichida A) … F) ro'yxati bo'lsa. Ilgari shunday jadval
       oddiy jadval sifatida oldingi savolning matniga qo'shilib ketardi va
       uchala savol (33, 34, 35) hech qanday xatosiz YO'QOLARDI —
       2026-08-24 dagi sinovda tasdiqlangan. */
    const variantKatagiBor = rows.some(
      (row) =>
        row.some(
          (cell) =>
            cell.filter((l) => RE_OPTION.test(leadingText(l))).length >= 3,
        ),
    );

    if (variantKatagiBor) {
      issues.push({
        level: "error",
        where: "Moslashtirish jadvali",
        message:
          "Jadvalda javob variantlari (A) … F)) bor, lekin savollar topilmadi — " +
          "shart ostida yoki jadvaldan keyin «*A33. Savol matni» ko'rinishidagi qatorlar yozilishi kerak.",
      });
    }

    return null;
  }

  /* Jadvaldan variantlarni (A-F) topish */
  let optLines: Segment[][] | null = null;
  let korsatma: Segment[] | null = null;
  const stem: Segment[] = [];

  /* Sarlavha qatori ikki katakli bo'lishi mumkin: «Topshiriqlar …» || «Javoblar».
     Birinchi qatorda variant ham, rasm ham bo'lmasa — bu sarlavha: chap katak
     ko'rsatma, qolganlari ustun nomi (shart matniga qo'shilmaydi). */
  const sarlavhaQatori = (row: CellLines[]) =>
    rows.length > 1 &&
    row === rows[0] &&
    row.length > 1 &&
    row.every((cell) =>
      cell.every((l) => !RE_OPTION.test(leadingText(l)) && !savolQatormi(l) && !hasVisual(l)),
    );

  for (const row of rows) {
    if (sarlavhaQatori(row)) {
      korsatma = [];
      for (const l of row[0]) appendSegments(korsatma, l);
      continue;
    }
    for (const cell of row) {
      /* Variantlar katagi: kamida ikkita `A)` / `B)` qatori bor */
      const optCount = cell.filter((l) => RE_OPTION.test(leadingText(l))).length;
      if (optCount >= 2 && !optLines) {
        optLines = cell;
        continue;
      }
      /* Butun kenglikdagi birinchi qator — umumiy KO'RSATMA */
      if (korsatma === null && row.length === 1) {
        korsatma = [];
        for (const l of cell) appendSegments(korsatma, l);
        continue;
      }
      /* Qolgani — umumiy shart (matn, rasm). Savol qatorlari chiqarib tashlanadi. */
      for (const l of cell) if (!savolQatormi(l)) appendSegments(stem, l);
    }
  }

  if (!optLines) {
    issues.push({
      level: "error",
      where: "Moslashtirish jadvali",
      message:
        "Javob variantlari (A) … F)) topilmadi — ular jadvalda, alohida katakda bo'lishi kerak.",
    });
    return null;
  }

  const options: ParsedOption[] = optLines
    .map((l) => {
      const lead = leadingText(l);
      const m = RE_OPTION.exec(lead);
      if (!m) return null;
      return {
        letter: m[2].toUpperCase(),
        isCorrect: false,
        content: stripPrefix(l, m[0].length),
      };
    })
    .filter((o): o is ParsedOption => o !== null);

  /* Tashqi qatorlardan (*A33., *F34., *D35.) savollar yaratish */
  const bolalar: ParsedQuestion[] = [];

  for (const line of savolQatorlari) {
    const lead = leadingText(line);
    const m = RE_MATCH_Q.exec(lead);
    if (!m) continue;

    const correct = m[1].toUpperCase();
    const number = Number(m[2]);

    if (!options.some((o) => o.letter === correct)) {
      issues.push({
        level: "error",
        where: `${number}-savol`,
        message: `To'g'ri javob "${correct}" deb belgilangan, lekin variantlar orasida bunday harf yo'q.`,
      });
    }

    bolalar.push({
      number,
      /* Savol matni - *A33. dan keyingi matn */
      content: stripPrefix(line, m[0].length),
      kind: "variant",
      options: [],
      acceptedAnswers: [correct],
    });
  }

  if (bolalar.length === 0) return null;

  /* Umumiy guruh savol - jadval mazmuni (rasm + A-F variantlar) */
  const guruh: ParsedQuestion = {
    number: bolalar[0].number,
    content: stem,
    kind: "guruh",
    options,
    ...(korsatma && korsatma.length > 0 ? { instruction: korsatma } : {}),
  };

  for (const b of bolalar) b.parentNumber = guruh.number;

  return [guruh, ...bolalar];
}

const NAME_KEYS = ["test nomi", "nomi", "test name"];
const CODE_KEYS = ["test kodi", "kodi", "kod", "test code"];

const norm = (s: string) =>
  s.toLowerCase().replace(/[‘’`']/g, "'").replace(/\s+/g, " ").trim();

/* ========================================================================== */
/* Eski `.doc` ni aniqlash                                                    */
/* ========================================================================== */

/**
 * OLE2 (Compound File) imzosi — Word 97–2003 `.doc` fayllari shu sakkiz
 * baytdan boshlanadi. `.docx` esa oddiy ZIP (`PK\x03\x04`).
 *
 * ⚠️ Fayl KENGAYTMASI bo'yicha tekshirmaymiz: odam `.docx` deb nomini
 * o'zgartirib qo'yishi mumkin, ichi esa eski format bo'lib qolaveradi —
 * aynan shunday fayllar «faylni ochib bo'lmadi» xatosini berardi.
 */
const OLE2_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

async function isLegacyDoc(
  input: ArrayBuffer | Uint8Array | Blob,
): Promise<boolean> {
  let head: Uint8Array;

  if (input instanceof Uint8Array) {
    head = input.subarray(0, OLE2_SIGNATURE.length);
  } else if (input instanceof ArrayBuffer) {
    head = new Uint8Array(input, 0, Math.min(OLE2_SIGNATURE.length, input.byteLength));
  } else {
    /* Blob — butun faylni o'qimaymiz, faqat boshini. */
    const slice = await input.slice(0, OLE2_SIGNATURE.length).arrayBuffer();
    head = new Uint8Array(slice);
  }

  if (head.length < OLE2_SIGNATURE.length) return false;
  return OLE2_SIGNATURE.every((b, i) => head[i] === b);
}

/* ========================================================================== */
/* Asosiy parser                                                              */
/* ========================================================================== */

export type DocxInput = ArrayBuffer | Uint8Array | Blob;
export type DocxAsosOpts = {
  format?: ParseFormat;
  subject?: string;
  yozmaRaqamlar?: readonly number[];
  ochiqRaqamlar?: readonly number[];
  /** Fan Word namunasida Shift+Enter savol/variant/javob qatorini ajratadi. */
  wordSatrlariniAjrat?: boolean;
};

/** ZIP/XML, formulalar va rasmlarni o'qish; fan qoidalari milliy/ ichida. */
export async function parseDocxAsos(input: DocxInput, opts: DocxAsosOpts = {}): Promise<ParsedTest> {
  const format: ParseFormat = opts.format ?? "oddiy";
  const ekspertRaqamlar = new Set(opts.yozmaRaqamlar ?? []);
  const issues: ParseIssue[] = [];

  /* Eski `.doc` ni ZIPga urinishdan OLDIN ajratamiz. Aks holda JSZip
     tushunarsiz xato berardi va foydalanuvchi nima qilishni bilmasdi. */
  if (await isLegacyDoc(input)) {
    return fail(
      "Bu Word 97–2003 (.doc) fayl. Uni .docx ga aylantirib qayta yuklang.",
      true,
    );
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(input as ArrayBuffer);
  } catch {
    return fail("Faylni ochib bo'lmadi — u .docx formatida emas yoki buzilgan.");
  }

  const docFile = zip.file("word/document.xml");
  if (!docFile) {
    return fail("Bu .docx fayl emas — ichida word/document.xml topilmadi.");
  }

  const xml = await docFile.async("string");

  /* --- rId → media fayl nomi xaritasi --- */
  const relMap = new Map<string, string>();
  const relsFile = zip.file("word/_rels/document.xml.rels");
  if (relsFile) {
    const relsXml = await relsFile.async("string");
    for (const m of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
      const id = /Id="([^"]+)"/.exec(m[0])?.[1];
      const target = /Target="([^"]+)"/.exec(m[0])?.[1];
      if (id && target?.includes("media/")) {
        relMap.set(id, target.replace(/^.*media\//, ""));
      }
    }
  }

  /* --- Rasmlarni chiqarish --- */
  const images: ParsedImage[] = [];
  /* EMF'dan chiqarib olingan rasmlar — ular uchun "format" ogohlantirishi
     berilmaydi: import ularni boshqa rasmlar kabi siqadi. */
  const emfdanOlingan = new Set<string>();
  for (const path of Object.keys(zip.files)) {
    if (!path.startsWith("word/media/")) continue;
    const f = zip.file(path);
    if (!f) continue;
    const name = path.replace("word/media/", "");
    const bytes = await f.async("uint8array");

    /* Brauzer EMF'ni ocholmaydi. Ichida bitta tayyor rasm bo'lsa, o'sha
       chiqarib olinadi va savollardagi havola yangi nomga o'tkaziladi. */
    const rasm = /\.emf$/i.test(name) ? emfdanRasm(bytes) : null;
    if (rasm) {
      const kengaytma = { "image/bmp": "bmp", "image/jpeg": "jpg", "image/png": "png" }[rasm.contentType];
      const yangi = `${name}.${kengaytma}`;
      for (const [id, target] of relMap) if (target === name) relMap.set(id, yangi);
      emfdanOlingan.add(yangi);
      images.push({ bytes: rasm.bytes, name: yangi, contentType: rasm.contentType });
      continue;
    }

    images.push({
      bytes,
      name,
      contentType: guessContentType(name),
    });
  }

  /* --- Tanani bloklarga ajratib, Segment[] ga aylantirish --- */
  const body = /<w:body(?:\s[^>]*)?>([\s\S]*)<\/w:body>/.exec(xml);
  const lines: Segment[][] = [];

  /* ⚠️ Jadvalning XOM XML'i ham saqlanadi: Milliy Sertifikat shaklida
     moslashtirish bloki jadval KATAKLARI orqali tuzilgan va uni chizilgan
     jadval segmentidan qayta ajratib bo'lmaydi. Oddiy shaklda bu massiv
     ishlatilmaydi. */
  const tableXml: (string | null)[] = [];

  for (const block of splitBodyBlocks(body ? body[1] : xml)) {
    if (block.type === "tbl") {
      const seg = tableToSegment(block.xml, relMap);
      if (seg.kind === "table" && seg.rows.length > 0) {
        lines.push([seg]);
        tableXml.push(block.xml);
      }
      continue;
    }
    const satrlar = opts.wordSatrlariniAjrat ? paragraphLines(block.xml, relMap) : [paragraphToSegments(block.xml, relMap)];
    for (const segs of satrlar) if (segs.length > 0) {
      lines.push(segs);
      tableXml.push(null);
    }
  }

  /* Fan parseri ochiq savol raqamlarini beradi: a)/b) bandlarini A/B
     variantlaridan ajratamiz. Aralash importda * kalitlar orqali ham aniqlanadi.
     Ekspert baholaydigan ishlar alohida yozmaRaqamlar orqali belgilanadi. */
  const writtenNumbers = new Set<number>(opts.ochiqRaqamlar ?? []);
  const openPartsMode = format === "milliy-sertifikat" || format === "aralash";
  if (openPartsMode) {
    let lastNumber: number | null = null;
    for (const segs of lines) {
      const lead = leadingText(segs);
      const nb=RE_NUMBER_PART.exec(lead);
      if (lastNumber !== null && ekspertRaqamlar.has(lastNumber) && nb && (nb[2]===')'||Number(nb[1])<lastNumber)) continue;
      const q = RE_QUESTION.exec(lead);
      if (q) {
        lastNumber = Number(q[1]);
        if (opts.ochiqRaqamlar?.includes(lastNumber)) {
          writtenNumbers.add(lastNumber);
        }
        continue;
      }
      if (lastNumber === null) continue;
      if (format === "aralash") {
        /* Aralash: a)/b) qism + * javob → ochiq; A)/B)/C)/D) → yopiq. */
        if (RE_PART.test(lead) && !/^\s*[A-D]\s*[).]/.test(lead)) {
          writtenNumbers.add(lastNumber);
        }
        if (RE_ANSWER_LINE.test(lead) || isWrittenStarLine(lead)) {
          writtenNumbers.add(lastNumber);
        }
      } else if (RE_ANSWER_LINE.test(lead)) {
        writtenNumbers.add(lastNumber);
      }
    }
  }

  /* --- Qatorlarni tasniflash --- */
  let name: string | null = null;
  let code: string | null = null;
  const meta: Record<string, string> = {};
  const questions: ParsedQuestion[] = [];
  let current: ParsedQuestion | null = null;

  /* Yozma blokdagi joriy qism (`a)` yoki `b)`) — javob qatori shunga
     biriktiriladi. */
  let currentPart: ParsedQuestion | null = null;

  /* Moslashtirish bloki YUTIB YUBORGAN qatorlar (jadvaldan keyingi `*A33.`
     lar). Ular jadval bilan birga o'qiladi, shu sababli asosiy tsiklda
     ikkinchi marta qaralmasligi kerak. */
  const yutilgan = new Set<number>();

  lines.forEach((segs, idx) => {
    if (yutilgan.has(idx)) return;

    const lead = leadingText(segs);
    const where = `${idx + 1}-qator`;

    /* 0) Moslashtirish bloki (33–35) — milliy sertifikat va aralash shaklda.
          Aralash shakl — saytdagi import oynasi: u ham moslashtirishni o'qiydi
          (foydalanuvchi, 2026-09-28). Oddiy shaklda bu shart bajarilmaydi.
          `*A33.` qatori bo'lmagan jadval moslashtirish emas — pastda oddiy
          jadval sifatida davom etadi. */
    if ((format === "milliy-sertifikat" || format === "aralash") && tableXml[idx]) {
      /* Jadvaldan KEYINGI `*A33.` qatorlarini yig'amiz (B-shakl). Ketma-ket
         kelganlarigina olinadi: birinchi begona qatorda to'xtaymiz, aks holda
         hujjatning uzoq joyidagi boshqa blok savoli ham tortilib kelardi. */
      const tashqi: Segment[][] = [];
      const tashqiIdx: number[] = [];
      for (let j = idx + 1; j < lines.length; j++) {
        const lead = leadingText(lines[j]);

        if (RE_MATCH_Q.test(lead)) {
          tashqi.push(lines[j]);
          tashqiIdx.push(j);
          continue;
        }

        /* ⚠️ Yulduzchadan keyin BIR NECHTA harf: `*AB33.`. Qoida —
           yulduzchadan keyin faqat BITTA harf keladi (foydalanuvchi
           tasdiqlagan, 2026-08-24), chunki u shu savolning yagona to'g'ri
           javobini bildiradi. Bunday qator hech bir naqshga tushmasdi va
           savol jimgina yo'qolardi. */
        const kop = /^\s*\*\s*([A-Za-z]{2,})\s*(\d{1,3})\s*[.)]/.exec(lead);
        if (kop) {
          issues.push({
            level: "error",
            where: `${kop[2]}-savol`,
            message:
              `Yulduzchadan keyin ${kop[1].length} ta harf yozilgan ` +
              `(«*${kop[1]}${kop[2]}.»). Faqat BITTA to'g'ri javob harfi ` +
              `bo'lishi kerak: «*${kop[1][0].toUpperCase()}${kop[2]}.».`,
          });
          tashqiIdx.push(j);
          continue;
        }

        /* Yulduzchasi unutilgan qator. Uni YUTAMIZ va xato aytamiz —
           tashlab yuborilsa, quyida oddiy matn sifatida oldingi savolga
           yopishib ketardi va yo'qolgani bilinmasdi. */
        const y = RE_MATCH_Q_YULDUZSIZ.exec(lead);
        if (y) {
          issues.push({
            level: "error",
            where: `${y[2]}-savol`,
            message:
              `To'g'ri javob belgilanmagan — «${y[1].toUpperCase()}${y[2]}.» ` +
              `oldiga yulduzcha qo'yilishi kerak: «*${y[1].toUpperCase()}${y[2]}.».`,
          });
          tashqiIdx.push(j);
          continue;
        }

        break;
      }

      const matched = parseMatchingTable(
        tableXml[idx] as string,
        relMap,
        issues,
        tashqi,
        opts.wordSatrlariniAjrat,
      );
      if (matched) {
        /* ⚠️ Jadval oldidagi «33. 34. 35. Moslashtirish savollari» sarlavhasi
           allaqachon SAVOL qilib qo'yilgan (u `33.` bilan boshlanadi). U
           haqiqiy savol emas — nomi, variantlari va javobi yo'q, savollarni
           esa jadvalning o'zi beradi. Shu sababli olib tashlanadi, aks holda
           ro'yxatda variantsiz «33» arvohi turib qolardi. */
        const raqamlar = new Set(matched.map((m) => m.number));
        const oxirgi = questions[questions.length - 1];
        if (
          oxirgi &&
          oxirgi.kind === undefined &&
          oxirgi.options.length === 0 &&
          !oxirgi.acceptedAnswers?.length &&
          raqamlar.has(oxirgi.number)
        ) {
          questions.pop();
          /* Sarlavha matni ("Moslashtiring.") jadvalda shart bo'lmasa, umumiy
             shart sifatida guruhga o'tadi — aks holda guruh matnsiz qolardi. */
          const ota = matched.find((m) => m.kind === "guruh");
          if (ota && segmentsToPlain(ota.content) === "") ota.content = oxirgi.content;
        }

        questions.push(...matched);
        for (const j of tashqiIdx) yutilgan.add(j);
        /* Jadvaldan keyin oldingi savolga davom ettirmaymiz — u tugagan. */
        current = null;
        currentPart = null;
        return;
      }
      /* Moslashtirish jadvali emas — oddiy jadval sifatida davom etadi. */
    }

    /* 1) Savol boshi:  "3. …" */
    const nb = current?.yozmaRaqam ? RE_NUMBER_PART.exec(lead) : null;
    const raqamliBand = nb && (nb[2]===')'||Number(nb[1])<current!.number) ? nb : null;
    const q = raqamliBand ? null : RE_QUESTION.exec(lead);
    if (q) {
      const number = Number(q[1]);
      const yozma =
        ekspertRaqamlar.has(number) ||
        writtenNumbers.has(number);

      current = {
        number,
        content: stripPrefix(segs, q[0].length),
        options: [],
        ...(ekspertRaqamlar.has(number) ? { yozmaRaqam: number } : {}),
        /* Yozma blokda bu qator — javobsiz UMUMIY SHART. Qismlari
           keyingi `a)` / `b)` qatorlaridan hosil bo'ladi. */
        ...(yozma ? { kind: "guruh" as const } : {}),
      };
      questions.push(current);
      currentPart = null;
      return;
    }

    /* 1b) OCHIQ QISM: `a) …` / `b) …` (milliy 36–45 yoki aralash)
           ⚠️ Faqat yozma blok ichida. Aks holda bu oddiy javob varianti. */
    if (openPartsMode && current?.kind === "guruh") {
      const stem = current;

      const p = raqamliBand || RE_PART.exec(lead);
      if (p && !RE_ANSWER_LINE.test(lead) && !isWrittenStarLine(lead)) {
        let content=stripPrefix(segs,p[0].length);
        const vazn=/^\s*\[\s*ball\s*=\s*(\d+(?:[.,]\d+)?)\s*\]\s*/i.exec(leadingText(content));
        if(vazn)content=stripPrefix(content,vazn[0].length);
        else if(/^\s*\[\s*ball\s*=/i.test(leadingText(content)))issues.push({level:'error',where:`${stem.number}-savol`,message:'Band balli [ball=5] shaklida musbat son bilan yozilsin.'});
        currentPart = {
          number: stem.number,
          content,
          ...(vazn?{bandPoints:Number(vazn[1].replace(',','.'))}:{}),
          options: [],
          kind: "yozma",
          partLabel: p[1].toLowerCase(),
          parentNumber: stem.number,
          acceptedAnswers: [],
        };
        questions.push(currentPart);
        return;
      }

      /* 1c) Yozma javob: yangi qatorda `*` + javob (`* 12 m/s`).
            `*B)` va `*A33.` bu yerga tushmaydi (`isWrittenStarLine`).

            Har bir keyingi `*` qatori MUQOBIL javob bo'lib qo'shiladi:
              a) Tezlikni toping.
              * 20 m/s
              * 20
            O'quvchi shulardan istalganini yozsa, to'g'ri hisoblanadi.

            `a)`/`b)` qismi bo'lmasa, javob savolning o'ziga yoziladi —
            bitta javobli oddiy ochiq savol. */
      if (isWrittenStarLine(lead)) {
        const plain = segmentsToPlain(segs);
        const m = /^\s*\*\s*/.exec(plain);
        let answer = m ? plain.slice(m[0].length).trim() : "";
        /* Eski namuna `*javob` edi — bu javob EMAS, joy belgisigina. */
        if (/^javob\s*:?\s*$/i.test(answer)) answer = "";
        if (!answer) return;

        const target = currentPart ?? stem;
        const bor = target.acceptedAnswers ?? [];
        if (!bor.includes(answer)) target.acceptedAnswers = [...bor, answer];
        return;
      }

      /* 1d) Eski shakl: `Javob: a) ______*50 m/s` */
      const a = RE_ANSWER_LINE.exec(lead);
      if (a) {
        const label = a[1].toLowerCase();
        const target =
          questions.find(
            (x) => x.parentNumber === stem.number && x.partLabel === label,
          ) ?? currentPart;

        if (!target) {
          issues.push({
            level: "error",
            where: `${stem.number}-savol`,
            message: `«Javob: ${label})» qatori bor, lekin «${label})» bilan boshlanadigan savol topilmadi.`,
          });
          return;
        }

        /* `*` dan KEYINGI hamma narsa — javob. Undan oldingi pastki
           chiziqlar bezak. */
        const plain = segmentsToPlain(segs);
        const star = plain.indexOf("*");
        const answer = star >= 0 ? plain.slice(star + 1).trim() : "";

        if (answer === "") {
          issues.push({
            level: "error",
            where: `${stem.number}-savol, ${label})`,
            message:
              "To'g'ri javob topilmadi — javob qatorida `*` va undan keyin javob yozilishi kerak.",
          });
        } else {
          target.acceptedAnswers = [answer];
        }
        return;
      }
    }

    /* 2) Variant:  "A) …"  yoki  "*D) …" */
    const o = RE_OPTION.exec(lead);
    if (o && current) {
      current.options.push({
        letter: o[2].toUpperCase(),
        isCorrect: o[1] === "*",
        content: stripPrefix(segs, o[0].length),
      });
      return;
    }

    /* 3) Sarlavha maydonlari — faqat birinchi savoldan OLDIN */
    if (!current) {
      const h = RE_HEADER.exec(lead);
      // Faqat matn (formula, rasm yo'q). `Test nomi:` qalin bo'lsa qator
      // bir nechta matn bo'lagidan iborat bo'ladi — bu ham sarlavha.
      if (h && segs.every((s) => s.kind === "text")) {
        const key = norm(h[1]);
        const value = h[2].trim();
        if (NAME_KEYS.includes(key)) name = value;
        else if (CODE_KEYS.includes(key)) code = value;
        else meta[h[1].trim()] = value;
        return;
      }
      issues.push({
        level: "warning",
        where,
        message: `Birinchi savoldan oldingi tanilmagan qator e'tiborsiz qoldirildi: "${truncate(
          segmentsToPlain(segs),
        )}"`,
      });
      return;
    }

    /* 4) Davomi: rasm, jadval yoki ko'p qatorli matn.
          Variant boshlangan bo'lsa — oxirgi variantga, aks holda savolga. */
    /* ⚠️ Yozma blokda davom qatori QISMGA tegishli, umumiy shartga emas:
       `a)` dan keyingi ikkinchi qator o'sha qismning davomi bo'ladi.
       Shartga yozib yuborilsa, matn boshqa qism ostida paydo bo'lardi. */
    if (openPartsMode && currentPart) {
      appendSegments(currentPart.content, segs);
      return;
    }

    const q4 = current as ParsedQuestion;
    const target =
      q4.options.length > 0 ? q4.options[q4.options.length - 1].content : q4.content;
    appendSegments(target, segs);
  });

  /* --- Validatsiya --- */
  if (!name) {
    issues.push({
      level: "error",
      where: "Sarlavha",
      message: 'Test nomi topilmadi. Fayl boshida "Test nomi: …" qatori bo\'lishi kerak.',
    });
  }
  /* ⚠️ Kod YO'Q bo'lishi xato EMAS — u endi saqlashda serverda generatsiya
     qilinadi (`lib/tests/code.ts`): fan qisqartmasi + 4-5 xonali raqam.
     Faylda "Test kodi: …" qatori bo'lsa ham e'tiborga olinmaydi, shunda
     eski shablonlar bilan ham import ishlayveradi. */
  if (questions.length === 0) {
    issues.push({
      level: "error",
      where: "Fayl",
      message:
        'Savol topilmadi. Har bir savol "1." kabi raqam va nuqta bilan boshlanishi kerak.',
    });
  }

  const usedImages = new Set<string>();
  const seenNumbers = new Set<number>();

  /* ⚠️ Tekshiruvlar SAVOL TURIGA qarab bo'linadi (0018/0019 dan keyin):
     yozma savolda variant bo'lmaydi, umumiy shartda esa javob ham,
     variant ham bo'lmaydi. Ilgari hammasi variantli deb tekshirilardi va
     Milliy Sertifikat fayli o'nlab soxta xato berardi. */
  let kutilganRaqam = 0;

  questions.forEach((qq) => {
    const kind = qq.kind ?? "variant";
    const where =
      qq.partLabel !== undefined
        ? `${qq.number}-savol, ${qq.partLabel})`
        : `${qq.number}-savol`;

    collectImageNames(qq.content, usedImages);

    if (segmentsToPlain(qq.content) === "") {
      issues.push({ level: "error", where, message: "Savol matni bo'sh." });
    }

    /* Qismlar (`a`, `b`) o'z shartining raqamini takrorlaydi — ular
       ketma-ketlik va takrorlanish tekshiruvidan CHETDA qoladi. */
    if (qq.parentNumber === undefined) {
      kutilganRaqam += 1;
      if (qq.number !== kutilganRaqam) {
        issues.push({
          level: "warning",
          where,
          message: `Tartib raqami ketma-ket emas — ${kutilganRaqam} bo'lishi kutilgan edi.`,
        });
        kutilganRaqam = qq.number;
      }
      if (seenNumbers.has(qq.number)) {
        issues.push({ level: "error", where, message: "Bu raqam takrorlangan." });
      }
      seenNumbers.add(qq.number);

      /* ⚠️ MOSLASHTIRISH BLOKI bir nechta raqamni QAMRAYDI: shart 33 deb
         yozilgan bo'lsa ham, uning ostida 33, 34, 35 turadi. Hisobni
         eng katta bolaning raqamiga surmasak, keyingi savol 36 bo'lgani
         uchun «34 bo'lishi kutilgan edi» degan YOLG'ON ogohlantirish
         chiqardi.

         36–45 dagi `a`/`b` qismlariga bu TEGISHLI EMAS: ular shart bilan
         bir xil raqamni takrorlaydi, ya'ni yangi raqam qo'shmaydi. */
      const bolalar = questions.filter(
        (x) => x.parentNumber === qq.number && x !== qq,
      );
      const engKatta = Math.max(qq.number, ...bolalar.map((b) => b.number));
      if (engKatta > kutilganRaqam) {
        for (let n = kutilganRaqam + 1; n <= engKatta; n++) seenNumbers.add(n);
        kutilganRaqam = engKatta;
      }
    }

    if (ekspertRaqamlar.has(qq.parentNumber ?? qq.number)) return;

    if (kind === "yozma") {
      if (!qq.acceptedAnswers || qq.acceptedAnswers.length === 0) {
        issues.push({
          level: "error",
          where,
          message:
            "To'g'ri javob yozilmagan — qism ostida «* 12 m/s» qatori kerak.",
        });
      }
      return;
    }

    if (kind === "guruh") {
      const parts = questions.filter(
        (x) => x.parentNumber === qq.number && x !== qq,
      );
      /* Qismsiz, lekin `*` javobi bor — bitta javobli oddiy ochiq savol. */
      if (parts.length === 0 && !qq.acceptedAnswers?.length) {
        issues.push({
          level: "error",
          where,
          message: "Masala qismlari topilmadi — «a)» va «b)» qatorlari kerak.",
        });
      }
      return;
    }

    /* ⚠️ MOSLASHTIRISH SAVOLI (33–35): variantli, lekin variantlari O'ZIDA
       emas — ular umumiy shart qatorida, bir marta saqlanadi. Shu sababli
       quyidagi «kamida 2 ta variant» va «aynan bitta *» tekshiruvlari unga
       QO'LLANMAYDI: ular 0 ta variant ko'rib, xato deb baqirardi.

       Buning o'rniga to'g'ri javob HARFI otaning variantlari orasida
       bor-yo'qligi tekshiriladi — bu yerdagi haqiqiy xato manbai shu. */
    if (qq.parentNumber !== undefined) {
      const ota = questions.find(
        (x) => x.kind === "guruh" && x.number === qq.parentNumber,
      );
      const harf = qq.acceptedAnswers?.[0];

      if (!harf) {
        issues.push({
          level: "error",
          where,
          message: "To'g'ri javob belgilanmagan — raqam oldiga `*A` kabi yozilishi kerak.",
        });
      } else if (ota && !ota.options.some((o) => o.letter === harf)) {
        issues.push({
          level: "error",
          where,
          message: `To'g'ri javob "${harf}" deb belgilangan, lekin variantlar orasida bunday harf yo'q.`,
        });
      }
      return;
    }

    if (qq.options.length < 2) {
      issues.push({
        level: "error",
        where,
        message: `Variantlar yetarli emas — ${qq.options.length} ta topildi, kamida 2 ta kerak.`,
      });
    }

    const letters = qq.options.map((x) => x.letter);
    const dupes = letters.filter((l, k) => letters.indexOf(l) !== k);
    if (dupes.length > 0) {
      issues.push({
        level: "error",
        where,
        message: `Variant harfi takrorlangan: ${[...new Set(dupes)].join(", ")}.`,
      });
    }

    qq.options.forEach((op) => {
      collectImageNames(op.content, usedImages);
      if (segmentsToPlain(op.content) === "") {
        issues.push({ level: "error", where, message: `${op.letter}) varianti bo'sh.` });
      }
    });

    /* Eng muhim tekshiruv: aynan bitta `*` */
    const correct = qq.options.filter((x) => x.isCorrect);
    if (correct.length === 0) {
      issues.push({
        level: "error",
        where,
        message: "To'g'ri javob belgilanmagan — to'g'ri variant oldiga `*` qo'yish kerak.",
      });
    } else if (correct.length > 1) {
      issues.push({
        level: "error",
        where,
        message: `Bir nechta to'g'ri javob belgilangan (${correct
          .map((c) => c.letter)
          .join(", ")}) — faqat bittasi bo'lishi kerak.`,
      });
    }
  });

  /* Ishlatilmagan rasmlar haqida ogohlantirish */
  for (const img of images) {
    if (!usedImages.has(img.name)) {
      issues.push({
        level: "warning",
        where: "Rasmlar",
        message: `"${img.name}" fayl ichida bor, lekin hech qaysi savolda ishlatilmagan.`,
      });
    }
  }

  /* Rasm formatini tekshirish — faqat PNG va JPG qabul qilinadi.

     ⚠️ NIMA UCHUN BU TEKSHIRUV BOR: ilgari format umuman qaralmasdi. Word
     `.emf` (Windows metafayl) rasmlarini o'zi chizadi, brauzer esa ocholmaydi
     — bunday fayl jimgina saqlanardi va buzuq rasm ancha keyin, o'quvchi test
     yechayotganda ko'rinardi. Endi yaratuvchi buni IMPORT paytida biladi.

     Xabar IKKI XIL, chunki sabab ham ikki xil: EMF/WMF umuman ochilmaydi,
     GIF/WebP/SVG esa ochiladi-yu, shablon talabiga mos kelmaydi. Ikkalasini
     bir xil so'z bilan aytish yaratuvchini chalg'itardi.

     Daraja `warning`: 30 savollik testda bitta shunday rasm bo'lsa, butun
     ishni to'sib qo'yish noto'g'ri bo'lardi. */
  const TUZATISH =
    "Word'da rasm ustiga o'ng tugma bosing → «Rasm sifatida saqlash» → PNG, " +
    "so'ng eskisini o'chirib, saqlangan PNG'ni qo'ying.";

  for (const img of images) {
    if (!usedImages.has(img.name)) continue;
    if (ALLOWED_IMAGE_TYPES.has(img.contentType) || emfdanOlingan.has(img.name)) continue;

    const tur = formatName(img.name);
    const message = BROWSER_RENDERABLE.has(img.contentType)
      ? `"${img.name}" — ${tur} formati. Faqat PNG va JPG qabul qilinadi. ${TUZATISH}`
      : `"${img.name}" — ${tur} formatini brauzer umuman ochmaydi, rasm saytda ` +
        `ko'rinmaydi. Faqat PNG va JPG qabul qilinadi. ${TUZATISH}`;

    issues.push({ level: "warning", where: "Rasmlar", message });
  }



  /* ⚠️ TAKRORLANGAN XABARLARNI OLIB TASHLASH.
     Ba'zi xatolarni ikki joy topadi: masalan «to'g'ri javob harfi
     variantlar orasida yo'q» — `parseMatchingTable()` blokni yig'ayotganda
     va tekshiruv tsikli savolni ko'rayotganda. Ikkalasi ham to'g'ri, lekin
     ekranda bitta nuqson ikki marta chiqardi va uzun ro'yxatda haqiqiy
     xatolar shovqin ichida yo'qolardi (2026-08-24 sinovi: 2 ta qism uchun
     4 ta xabar). Tekshiruvlarning o'zini olib tashlamaymiz — biri
     o'chirilsa, ikkinchi yo'l orqali kelgan fayl xatosiz o'tib ketardi. */
  const korilgan = new Set<string>();
  const tozaIssues = issues.filter((i) => {
    const kalit = `${i.level} ‖ ${i.where} ‖ ${i.message}`;
    if (korilgan.has(kalit)) return false;
    korilgan.add(kalit);
    return true;
  });

  return {
    name,
    code,
    questions,
    images,
    meta,
    issues: tozaIssues,
    ok: !tozaIssues.some((x) => x.level === "error"),
  };

  function fail(message: string, legacyDoc = false): ParsedTest {
    return {
      name: null,
      code: null,
      questions: [],
      images: [],
      meta: {},
      issues: [{ level: "error", where: "Fayl", message }],
      ok: false,
      legacyDoc,
    };
  }
}

/* ========================================================================== */
/* Kichik yordamchilar                                                        */
/* ========================================================================== */

function collectImageNames(segs: Segment[], into: Set<string>): void {
  for (const s of segs) {
    if (s.kind === "image") into.add(s.name);
    else if (s.kind === "table") {
      for (const row of s.rows) {
        for (const cell of row.cells) collectImageNames(cell.content, into);
      }
    }
  }
}

/* ==========================================================================
   Rasm formatlari
   --------------------------------------------------------------------------
   ⚠️ IKKI XIL RO'YXAT BOR VA ULAR ATAYLAB BOSHQACHA.

   `ALLOWED` — import paytida TALAB qilinadigan formatlar (foydalanuvchi
   qarori: faqat PNG va JPG). Boshqasi kelsa ogohlantirish beriladi.

   `BROWSER_RENDERABLE` — brauzer haqiqatan chiza oladigan formatlar. Bu
   ro'yxat KENGROQ va u faqat KO'RSATISH uchun ishlatiladi.

   Nega ikkitasi: agar ko'rsatishda ham `ALLOWED` ni ishlatsak, ilgari
   saqlangan, ekranda mutlaqo normal ochilayotgan GIF yoki WebP rasm
   birdaniga "buzuq" yozuviga almashib qolardi — ya'ni ishlayotgan testni
   buzgan bo'lardik. Qat'iylik YANGI fayllarga, muloyimlik esa ESKI
   ma'lumotga qaratilgan.
   ========================================================================== */

/** Import uchun ruxsat etilgan — faqat PNG va JPG. */
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg"]);

/**
 * Brauzer `<img>` da chiza oladigan formatlar.
 *
 * ⚠️ `image/emf` va `image/wmf` ATAYLAB yo'q: bular Windows metafayllari,
 * Word ularni chizadi, brauzer esa (Chrome, Firefox, Safari — hech biri)
 * ocholmaydi.
 */
const BROWSER_RENDERABLE = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "image/bmp",
]);

/** Import talabiga mos keladimi (PNG yoki JPG)? */
export function isAllowedImage(fileName: string): boolean {
  return ALLOWED_IMAGE_TYPES.has(guessContentType(fileName));
}

/** Brauzer bu faylni ekranda chiza oladimi? */
export function isBrowserImage(fileName: string): boolean {
  return BROWSER_RENDERABLE.has(guessContentType(fileName));
}

/** Ogohlantirishda ko'rsatiladigan format nomi: `image2.emf` → `EMF`. */
function formatName(fileName: string): string {
  const ext = fileName.split(".").pop()?.toUpperCase();
  return ext && ext !== fileName.toUpperCase() ? ext : "noma'lum";
}

function guessContentType(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    svg: "image/svg+xml",
    webp: "image/webp",
    emf: "image/emf",
    wmf: "image/wmf",
    bmp: "image/bmp",
  };
  return map[ext] ?? "application/octet-stream";
}

function truncate(s: string, n = 60): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}


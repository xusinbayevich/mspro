import type { Question, SubCondition } from "../types";
import {
  joinSegments,
  parseTestDocx,
  segmentsToPlain,
  textToSegments,
  type ParsedImage,
  type ParsedQuestion,
  type ParseIssue,
  type ParsedTest,
  type Segment,
} from "../lib/docx/parseTestDocx";
import { contentEmpty } from "../lib/editable";
import { tozaJavoblar } from "./openConditions";
import { matndanDocx } from "../lib/docx/buildTemplateDocx";
import { importJoyBelgisi } from '../lib/docx/importSozlamasi';
import {yozmaAvtoXatosi} from '../../api/_lib/yozmaAvto';

/**
 * Matndagi keraksiz rasm/jadval belgilari va Word docx rasm fayl nomlarini tozalaydi
 * (masalan: `[rasm: image.png]`, `[[rasm:...]]`, `image.png`, `image png`, `rasm1.png` va h.k.).
 */
export function cleanPlaceholderText(text: string): string {
  if (!text) return "";
  return text
    .replace(/\[\[?rasm:\s*[^\]]+\]?\]/gi, "")
    .replace(/\[\[?image:\s*[^\]]+\]?\]/gi, "")
    .replace(/\[\[?jadval:\s*[^\]]+\]?\]/gi, "")
    .replace(/\[\[?table:\s*[^\]]+\]?\]/gi, "")
    .replace(/[\(\[]\s*(?:image|rasm|img)\d*\s*[\._\s-]?\s*(?:png|jpe?g|gif|webp|svg|bmp)\s*[\)\]]/gi, "")
    .replace(/\b(?:word\/media\/)?(?:image|rasm|img)\d*\s*[\._\s-]?\s*(?:png|jpe?g|gif|webp|svg|bmp)\b/gi, "")
    .replace(/\b(?:image|rasm)\s+(?:png|jpe?g|gif|webp)\b/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/*
 * Bo'lak chetidagi bo'shliq: qator ko'chishi bo'lsa o'sha qoladi, aks holda
 * bitta bo'shliq.
 */
function chet(ws: string): string {
  if (!ws) return "";
  const qatorlar = ws.replace(/[^\n]/g, "");
  return qatorlar || " ";
}

/**
 * Tarkibdagi BITTA matn bo'lagini tozalaydi — chetlaridagi bo'shliqni saqlab.
 *
 * `cleanPlaceholderText` butun matn uchun: u chetlarni kesadi. Bo'lakda esa
 * chetdagi bo'shliq ma'noli — u qo'shni qalin/kursiv so'zdan yoki formuladan
 * ajratib turadi. Kesilsa "Rasmdagi **burchak** qiymatini" →
 * "Rasmdagiburchakqiymatini" bo'lib qolardi.
 */
export function cleanSegmentText(text: string): string {
  if (!text) return "";
  const bosh = chet(/^\s*/.exec(text)![0]);
  const oxir = chet(/\s*$/.exec(text)![0]);
  const body = cleanPlaceholderText(text);
  if (!body) return bosh || oxir;
  return bosh + body + oxir;
}

/*
 * Rasm va jadval o'zi alohida qatorda turadi. Ularning yonidagi qator
 * ko'chishi saqlansa, orada bo'sh qator paydo bo'lardi.
 */
function blokYonidanQatorniOl(s: Segment, i: number, all: Segment[]): Segment {
  if (s.kind !== "text") return s;
  const blok = (x?: Segment) => x?.kind === "image" || x?.kind === "table";
  let value = s.value;
  if (blok(all[i - 1])) value = value.replace(/^\n+/, "");
  if (blok(all[i + 1])) value = value.replace(/\n+$/, "");
  return value === s.value ? s : { ...s, value };
}

export function stemOf(question: Question): Segment[] {
  if (question.content && question.content.length > 0) {
    let content = question.content;
    if (question.imageUrl) {
      content = content.map((s) => {
        if (s.kind === "image" && !s.url) {
          return { ...s, url: question.imageUrl };
        }
        return s;
      });
    }
    return content
      .map((s) => {
        if (s.kind === "text") {
          const cleaned = cleanSegmentText(s.value);
          return { ...s, value: cleaned };
        }
        return s;
      })
      .map(blokYonidanQatorniOl)
      .filter((s) => !(s.kind === "text" && s.value === ""));
  }
  const clean = cleanPlaceholderText(question.text || "");
  return textToSegments(clean);
}

export function optionStemOf(question: Question, index: number): Segment[] {
  const rich = question.optionContents?.[index];
  if (rich && rich.length > 0) {
    return rich
      .map((s) => {
        if (s.kind === "text") {
          const cleaned = cleanSegmentText(s.value);
          return { ...s, value: cleaned };
        }
        return s;
      })
      .map(blokYonidanQatorniOl)
      .filter((s) => !(s.kind === "text" && s.value === ""));
  }
  const clean = cleanPlaceholderText(question.options?.[index] || "");
  return textToSegments(clean);
}

export function explanationStemOf(question: Question): Segment[] {
  if (question.explanationContent && question.explanationContent.length > 0) {
    return question.explanationContent
      .map((s) => {
        if (s.kind === "text") {
          const cleaned = cleanSegmentText(s.value);
          return { ...s, value: cleaned };
        }
        return s;
      })
      .map(blokYonidanQatorniOl)
      .filter((s) => !(s.kind === "text" && s.value === ""));
  }
  const clean = cleanPlaceholderText(question.explanation || "");
  return textToSegments(clean);
}

export function withSyncedPlain(question: Question): Question {
  const content = question.content ?? stemOf(question);
  const optionContents =
    question.optionContents ??
    (question.options || []).map((_, i) => optionStemOf(question, i));
  const firstImage = content.find((s) => s.kind === "image" && s.url);

  return {
    ...question,
    // Muharrirdagi bo'sh "Muqobil javob" maydonlari saqlanmaydi.
    ...(question.acceptedAnswers ? { acceptedAnswers: tozaJavoblar(question.acceptedAnswers) } : {}),
    ...(question.conditions
      ? { conditions: question.conditions.map((c) => ({ ...c, acceptedAnswers: tozaJavoblar(c.acceptedAnswers) })) }
      : {}),
    content,
    optionContents,
    text: segmentsToPlain(content) || question.text,
    options: optionContents.map((opt, i) => segmentsToPlain(opt) || question.options?.[i] || ""),
    explanation: question.explanationContent
      ? segmentsToPlain(question.explanationContent)
      : question.explanation,
    imageUrl: firstImage && firstImage.kind === "image" ? firstImage.url : question.imageUrl,
  };
}

function bytesToDataUrl(bytes: Uint8Array, contentType: string): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    for (let j = 0; j < slice.length; j++) binary += String.fromCharCode(slice[j]);
  }
  return `data:${contentType};base64,${btoa(binary)}`;
}

export function imagesToUrlMap(images: ParsedImage[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const img of images) {
    map[img.name] = bytesToDataUrl(img.bytes, img.contentType);
  }
  return map;
}

function attachUrls(segs: Segment[], urls: Record<string, string>): Segment[] {
  return segs.map((s) => {
    if (s.kind === "image") {
      return { ...s, url: s.url || urls[s.name] };
    }
    if (s.kind === "table") {
      return {
        ...s,
        rows: s.rows.map((row) => ({
          cells: row.cells.map((cell) => ({ content: attachUrls(cell.content, urls) })),
        })),
      };
    }
    return s;
  });
}

export function parsedQuestionToQuestion(
  parsed: ParsedQuestion,
  urls: Record<string, string>,
  index: number,
  parts?: ParsedQuestion[],
): Question {
  const content = attachUrls(parsed.content, urls);
  const optionContents = parsed.options.map((o) => attachUrls(o.content, urls));
  const correctIdx = parsed.options.findIndex((o) => o.isCorrect);
  const openParts = (parts || []).filter(
    (p) => p.parentNumber === parsed.number && p.kind === "yozma",
  );
  const isOpenGroup = parsed.kind === "guruh" || openParts.length > 0;
  const isMc = !isOpenGroup && parsed.options.length >= 2;
  const firstImage = content.find((s) => s.kind === "image" && s.url);

  if (parsed.yozmaRaqam) {
    const toliq = openParts.reduce((matn, p) => joinSegments(matn, [
      { kind: 'text', value: `${p.partLabel ?? ''}) ` }, ...attachUrls(p.content, urls),
    ]), content);
    return { id: `docx_q_${Date.now()}_${index + 1}`, manbaRaqami:parsed.number, type: 'open_ended', text: segmentsToPlain(toliq), content: toliq,
      ...(openParts.length ? {conditions:openParts.map((p,i)=>({id:`cond_${parsed.number}_${p.partLabel}_${i}`,label:(p.partLabel??String.fromCharCode(97+i)).toUpperCase(),
        title:segmentsToPlain(p.content),titleContent:attachUrls(p.content,urls),acceptedAnswers:p.acceptedAnswers??[],points:p.bandPoints??0}))} : {}),
      ...(parsed.acceptedAnswers?.length ? {acceptedAnswers:parsed.acceptedAnswers} : {}),
      yozmaRaqam: parsed.yozmaRaqam, yozmaBaholash:'ustoz', points: 0, explanation: '', needsReview: false };
  }

  if (isOpenGroup) {
    const conditions: SubCondition[] =
      openParts.length > 0
        ? openParts.map((p, i) => {
            const label = (p.partLabel || String.fromCharCode(97 + i)).toUpperCase();
            const partContent = attachUrls(p.content, urls);
            const answers = p.acceptedAnswers ?? [];
            return {
              id: `cond_${parsed.number}_${label}_${i}`,
              label,
              title: segmentsToPlain(partContent) || `${label.toLowerCase()})`,
              titleContent: partContent,
              acceptedAnswers: answers,
              points: 3,
            };
          })
        : [];

    return {
      id: `docx_q_${Date.now()}_${index + 1}`,
      manbaRaqami: parsed.number,
      type: "open_ended",
      text: segmentsToPlain(content) || `${parsed.number}-savol`,
      content,
      conditions: conditions.length ? conditions : undefined,
      acceptedAnswers: conditions.length ? conditions[0].acceptedAnswers : parsed.acceptedAnswers ?? [],
      points: conditions.reduce((s, c) => s + c.points, 0) || 3,
      explanation: "",
      imageUrl: firstImage && firstImage.kind === "image" ? firstImage.url : undefined,
      needsReview: conditions.length ? conditions.some((c) => !(c.acceptedAnswers || []).some((a) => a.trim())) : !(parsed.acceptedAnswers || []).some(a=>a.trim()),
    };
  }

  return {
    id: `docx_q_${Date.now()}_${index + 1}`,
    manbaRaqami: parsed.number,
    type: isMc ? "multiple_choice" : "open_ended",
    text: segmentsToPlain(content) || `${parsed.number}-savol`,
    content,
    options: isMc ? optionContents.map((opt) => segmentsToPlain(opt)) : undefined,
    optionContents: isMc ? optionContents : undefined,
    correctOptionIndex: isMc && correctIdx >= 0 ? correctIdx : undefined,
    acceptedAnswers: isMc ? undefined : parsed.acceptedAnswers ?? [],
    conditions: undefined,
    points: isMc ? 2 : 3,
    explanation: isMc && correctIdx >= 0
      ? `To‘g‘ri javob: ${parsed.options[correctIdx].letter}`
      : "",
    imageUrl: firstImage && firstImage.kind === "image" ? firstImage.url : undefined,
    needsReview: isMc ? correctIdx < 0 : !(parsed.acceptedAnswers && parsed.acceptedAnswers.length > 0),
  };
}

/**
 * Moslashtirish blokining bitta savoli (33, 34 yoki 35) → yopiq savol.
 *
 * Baholash va statistika uchun har savol oddiy 6 variantli yopiq savol:
 * `options` / `correctOptionIndex` odatdagidek. Blokka `matchingGroupId`
 * birlashtiradi.
 *
 * ⚠️ Umumiy ko'rsatma va shart (rasm bilan) FAQAT blokning BIRINCHI savolida
 * saqlanadi (`matchingGroupInstruction`, `matchingGroupStem`). Ilgari ular
 * har savolning `content` ida, `imageUrl` ida va guruh maydonida takrorlanardi:
 * bitta rasm 9 marta saqlanib, test hajmi ~1.5 baravar oshardi. Savolni yakka
 * ko'rsatadigan joylar shartni `moslashtirishShartiBilan()` orqali oladi.
 */
function moslashtirishSavoli(
  guruh: ParsedQuestion,
  bola: ParsedQuestion,
  urls: Record<string, string>,
  index: number,
  guruhId: string,
  birinchi: boolean,
): Question {
  const content = attachUrls(bola.content, urls);
  const optionContents = guruh.options.map((o) => attachUrls(o.content, urls));
  const togri = (bola.acceptedAnswers?.[0] ?? "").toUpperCase();
  const correctIdx = guruh.options.findIndex((o) => o.letter === togri);

  return {
    id: `docx_q_${Date.now()}_${index + 1}`,
    type: "multiple_choice",
    text: segmentsToPlain(content) || `${bola.number}-savol`,
    content,
    options: optionContents.map((opt) => segmentsToPlain(opt)),
    optionContents,
    correctOptionIndex: correctIdx >= 0 ? correctIdx : undefined,
    points: 2,
    explanation: correctIdx >= 0 ? `To‘g‘ri javob: ${guruh.options[correctIdx].letter}` : "",
    needsReview: correctIdx < 0,
    matchingGroupId: guruhId,
    matchingSubNumber: bola.number,
    ...(birinchi
      ? {
          ...(guruh.instruction?.length
            ? { matchingGroupInstruction: attachUrls(guruh.instruction, urls) }
            : {}),
          matchingGroupStem: attachUrls(guruh.content, urls),
        }
      : {}),
  };
}

/**
 * Moslashtirish savolining TO'LIQ sharti: blokning umumiy ko'rsatmasi va
 * sharti (birinchi savoldan) + savolning o'z matni. Oddiy savol uchun —
 * `stemOf` ning o'zi.
 *
 * Savol yakka ko'rsatiladigan joylar (tahlil, jonli kuzatuv, chop etish)
 * uchun: umumiy shart faqat birinchi savolda saqlanadi.
 */
export function moslashtirishShartiBilan(q: Question, all: Question[]): Segment[] {
  const oz = stemOf(q);
  if (!q.matchingGroupId) return oz;
  const bosh = all.find((x) => x.matchingGroupId === q.matchingGroupId && (x.matchingGroupStem?.length || x.matchingGroupInstruction?.length));
  if (!bosh) return oz;
  let shart: Segment[] = bosh.matchingGroupInstruction ?? [];
  if (bosh.matchingGroupStem?.length) shart = shart.length ? joinSegments(shart, bosh.matchingGroupStem) : bosh.matchingGroupStem;
  return shart.length ? joinSegments(shart, oz) : oz;
}

/* ------------------------------------------------------------------------ */
/* Test tuzuvchi: moslashtirish bloki (33–35)                                 */
/* ------------------------------------------------------------------------ */

/**
 * Moslashtirish blokining tahrir shakli. Saqlanganda har `items` elementi
 * alohida 6 variantli yopiq savol bo'ladi (`moslashtirishSavollari`).
 * Har bir savol o'zining mustaqil balliga (`points`) ega bo'lishi mumkin.
 */
export type MoslashtirishQiymati = {
  /** Word'dan kelgan ko'rsatma ("Topshiriqlar … moslashtiring"). Tahrirda o'zgarmaydi. */
  instruction?: Segment[];
  /** Umumiy shart: matn, formula, rasm. */
  stem: Segment[];
  /** A–F variantlar. */
  options: Segment[][];
  /** Savollar (33, 34, 35). `id` — mavjud savolni tahrirlashda saqlanadi. `points` — savolning alohida bali. */
  items: { id?: string; content: Segment[]; correct: number | null; points?: number }[];
};

export const MOSLASHTIRISH_VARIANTLARI = 6;

export function boshMoslashtirish(defaultPoints = 2): MoslashtirishQiymati {
  return {
    stem: [],
    options: Array.from({ length: MOSLASHTIRISH_VARIANTLARI }, () => []),
    items: Array.from({ length: 3 }, () => ({ content: [], correct: null, points: defaultPoints })),
  };
}

/** To'ldirilmagan joy bo'lsa — o'qituvchiga ko'rsatiladigan xato matni. */
export function moslashtirishXatosi(v: MoslashtirishQiymati): string | null {
  if (contentEmpty(v.stem)) return "Moslashtirish: umumiy shartni yozing.";
  if (v.options.some((o) => contentEmpty(o))) {
    const harflar = v.options.map((_, i) => String.fromCharCode(65 + i)).join(", ");
    return `Moslashtirish: ${harflar} variantlarning hammasini to‘ldiring.`;
  }
  if (v.items.length < 2) return "Moslashtirish: kamida 2 ta savol kerak.";
  const bosh = v.items.findIndex((x) => contentEmpty(x.content));
  if (bosh >= 0) return `Moslashtirish: ${bosh + 1}-savol matnini yozing.`;
  const javobsiz = v.items.findIndex((x) => x.correct === null);
  if (javobsiz >= 0) return `Moslashtirish: ${javobsiz + 1}-savol uchun to‘g‘ri harfni tanlang.`;
  const xatoBall = v.items.findIndex((x) => typeof x.points === "number" && (isNaN(x.points) || x.points <= 0));
  if (xatoBall >= 0) return `Moslashtirish: ${xatoBall + 1}-savol uchun to‘g‘ri ball kiriting (0 dan katta bo‘lsin).`;
  return null;
}

/**
 * Blok → savollar. Baholash va statistika uchun har savol oddiy yopiq savol;
 * umumiy shart faqat birinchisida saqlanadi (`moslashtirishSavoli` izohi).
 * Har bir savol o'zining individual `it.points` bali bilan saqlanadi.
 */
export function moslashtirishSavollari(
  v: MoslashtirishQiymati,
  groupId: string,
  defaultPoints?: number,
): Question[] {
  return v.items.map((it, i) => {
    const ball =
      typeof it.points === "number" && !isNaN(it.points) && it.points > 0
        ? it.points
        : defaultPoints ?? 2;

    return withSyncedPlain({
      id: it.id || `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${i}`,
      type: "multiple_choice",
      text: "",
      content: it.content,
      optionContents: v.options,
      correctOptionIndex: it.correct ?? undefined,
      points: ball,
      explanation: `${String.fromCharCode(65 + (it.correct ?? 0))} varianti to‘g‘ri javob.`,
      matchingGroupId: groupId,
      ...(i === 0
        ? {
            ...(v.instruction?.length ? { matchingGroupInstruction: v.instruction } : {}),
            matchingGroupStem: v.stem,
          }
        : {}),
    });
  });
}

/** Savollar ichidagi blok → tahrir shakli (tahrirlash oynasi uchun). */
export function moslashtirishniOl(
  questions: Question[],
  groupId: string,
): { qiymat: MoslashtirishQiymati; indekslar: number[]; points: number } | null {
  const indekslar = questions.flatMap((q, i) => (q.matchingGroupId === groupId ? [i] : []));
  if (!indekslar.length) return null;
  const qs = indekslar.map((i) => questions[i]);
  const bosh =
    qs.find((q) => q.matchingGroupStem?.length || q.matchingGroupInstruction?.length) ?? qs[0];
  const soni = Math.max(bosh.optionContents?.length ?? 0, bosh.options?.length ?? 0);
  return {
    qiymat: {
      instruction: bosh.matchingGroupInstruction,
      stem: bosh.matchingGroupStem ?? [],
      options: Array.from({ length: soni }, (_, k) => optionStemOf(bosh, k)),
      items: qs.map((q) => ({
        id: q.id,
        content: stemOf(q),
        correct: q.correctOptionIndex ?? null,
        points: q.points ?? 2,
      })),
    },
    indekslar,
    points: qs[0].points,
  };
}

/** Worddan: yopiq + ochiq (a/b qismlar) + moslashtirish (har savoli yopiq bo'lib). */
export function importedQuestionsFromParsed(
  parsed: ParsedTest,
  urls: Record<string, string>,
): Question[] {
  const all = parsed.questions;
  const out: Question[] = [];

  for (const q of all) {
    if (q.parentNumber !== undefined) continue;
    const kind = q.kind ?? "variant";
    if (q.yozmaRaqam) {
      out.push(parsedQuestionToQuestion(q, urls, out.length, all));
      continue;
    }
    if (kind === "variant") {
      out.push(parsedQuestionToQuestion(q, urls, out.length, all));
      continue;
    }
    if (kind !== "guruh") continue;

    /* Ochiq a)/b) guruh — bitta ochiq savol. Qismsiz, lekin `*` javobi bor
       bo'lsa ham shunday: bitta javobli (muqobillari bilan) oddiy ochiq savol. */
    if (all.some((p) => p.parentNumber === q.number && p.kind === "yozma") || (q.acceptedAnswers?.length ?? 0) > 0) {
      out.push(parsedQuestionToQuestion(q, urls, out.length, all));
      continue;
    }

    /* Moslashtirish guruhi — har bir bolasi alohida yopiq savol, lekin bitta guruhga birikkan. */
    const bolalar = all.filter((p) => p.parentNumber === q.number && (p.kind ?? "variant") === "variant");
    if (q.options.length > 0) {
      const guruhId = `matching_group_${q.number || 33}_${Date.now()}`;
      bolalar.forEach((b, i) => out.push(moslashtirishSavoli(q, b, urls, out.length, guruhId, i === 0)));
    }
  }

  return out;
}

const TITLE_ERROR = "Test nomi topilmadi";

export function softenTitleRequirement(parsed: ParsedTest): ParsedTest {
  const issues: ParseIssue[] = parsed.issues
    .filter((issue) => {
      // Fan parseri topgan tuzilish xatosini oddiy importning yumshatishi yashirmasin.
      if (parsed.milliyParser) return true;
      const where = (issue.where || "").toLowerCase();
      const message = (issue.message || "").toLowerCase();
      return (
        !where.includes("moslashtirish") &&
        !message.includes("moslashtirish") &&
        !where.includes("33–35") &&
        !where.includes("33-35")
      );
    })
    .map((issue) => {
      if (issue.level === "error" && issue.message.includes(TITLE_ERROR)) {
        return {
          ...issue,
          level: "warning" as const,
          message:
            'Test nomi topilmadi. Sarlavhani creatorda qo‘lda yozing yoki fayl boshiga "Test nomi: …" qo‘ying.',
        };
      }
      return issue;
    });
  return {
    ...parsed,
    issues,
    ok: !issues.some((x) => x.level === "error"),
  };
}

/**
 * "Matndan qo'yish" va .txt fayl: matn Word bilan BIR XIL parserdan o'tadi.
 * Shu sababli barcha savol turlari va qoidalar ikkala yo'lda bir xil ishlaydi:
 * A)–E) variantlar, `*` to'g'ri javob, a)/b) qismlar, `*` qatorlaridagi
 * muqobil javoblar, qismsiz ochiq savol. Matndagi `$...$` formula bo'ladi.
 */
export function importFormulalari(raw: ParsedTest): ParsedTest {
  const formula = (segs: Segment[]): Segment[] =>
    segs.flatMap((s): Segment[] => s.kind === 'text'
      ? textToSegments(s.value).map(q => q.kind === 'text' ? { ...s, ...q } : q)
      : s.kind === 'table' ? [{ ...s, rows: s.rows.map(r => ({ ...r, cells: r.cells.map(c => ({ ...c, content: formula(c.content) })) })) }]
      : [s]);
  return {
    ...raw,
    questions: raw.questions.map((q) => ({
      ...q,
      content: formula(q.content),
      ...(q.instruction ? { instruction: formula(q.instruction) } : {}),
      options: q.options.map((o) => ({ ...o, content: formula(o.content) })),
    })),
  };
}

export async function matndanSavollar(matn: string, opts: import('../lib/docx/parseTestDocx').ParseTestOpts = {}): Promise<{ questions: Question[]; issues: ParseIssue[] }> {
  const parsed = importFormulalari(softenTitleRequirement(await parseTestDocx(await matndanDocx(matn), { format: "aralash", ...opts })));
  return {
    questions: importedQuestionsFromParsed(parsed, {}),
    // Matnda sarlavha shart emas — "Test nomi" ogohlantirishi ko'rsatilmaydi.
    issues: parsed.issues.filter((i) => !/Test nomi/i.test(i.message)),
  };
}

/** Matn importida mavjud bo'lmagan variant va chizmalar yashirincha tayyor deb ko'rsatilmaydi. */
export function importKamchiliklari(savollar: Question[]): ParseIssue[] {
  const rasmBor = (segs: Segment[]): boolean => segs.some(s => s.kind === 'image' || s.kind === 'table' && s.rows.some(r => r.cells.some(c => rasmBor(c.content))));
  return savollar.flatMap((q, i): ParseIssue[] => {
    const natija: ParseIssue[] = [];
    const tayyor = importReady(q);
    if (!tayyor.ok) natija.push({ level: 'error', where: `${i + 1}-savol`, message: tayyor.reason! });
    const shart = [...stemOf(q), ...(q.matchingGroupStem ?? []), ...(q.matchingGroupInstruction ?? [])];
    if (/rasm(?:da|dagi)|chizma(?:da|dagi)|bo.yalgan\s+soha/iu.test(segmentsToPlain(shart)) && !q.imageUrl && !rasmBor(shart)) {
      natija.push({ level: 'warning', where: `${i + 1}-savol`, message: 'Matnda chizma yoki bo‘yalgan sohaga murojaat bor, lekin rasm yuklanmagan. Manbadagi rasmni tekshiring.' });
    }
    return natija;
  });
}

const RE_QUESTION = /^\s*(\d{1,3})\s*[.)]\s*(.*)$/;
const RE_OPTION = /^\s*(\*?)\s*([A-Da-d])\s*[).]\s*(.*)$/;

export function parsePlainQuestions(rawText: string): Question[] {
  const lines = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const questions: Question[] = [];
  let current: Question | null = null;
  let optionContents: Segment[][] = [];

  const commit = () => {
    if (!current) return;
    const isMc = optionContents.length >= 2;
    current.type = isMc ? "multiple_choice" : "open_ended";
    current.optionContents = isMc ? optionContents : undefined;
    current.options = isMc ? optionContents.map((o) => segmentsToPlain(o)) : undefined;
    if (isMc) {
      current.needsReview = current.correctOptionIndex === undefined;
      current.acceptedAnswers = undefined;
    } else {
      current.needsReview = !(current.acceptedAnswers && current.acceptedAnswers.length > 0);
    }
    questions.push(withSyncedPlain(current));
    current = null;
    optionContents = [];
  };

  for (const line of lines) {
    const q = RE_QUESTION.exec(line);
    if (q) {
      commit();
      const content = textToSegments(q[2] || "");
      current = {
        id: `txt_q_${Date.now()}_${questions.length + 1}`,
        type: "open_ended",
        text: q[2] || "",
        content,
        points: 2,
        explanation: "",
        acceptedAnswers: [],
        needsReview: true,
      };
      continue;
    }

    const o = RE_OPTION.exec(line);
    if (o && current) {
      optionContents.push(textToSegments(o[3] || ""));
      if (o[1] === "*") {
        current.correctOptionIndex = optionContents.length - 1;
      }
      continue;
    }

    if (current) {
      if (optionContents.length > 0) {
        const last = optionContents[optionContents.length - 1];
        optionContents[optionContents.length - 1] = [...last, { kind: "text", value: " " + line }];
      } else {
        current.content = [...(current.content || []), { kind: "text", value: "\n" + line }];
      }
    }
  }

  commit();
  return questions;
}

export function importReady(question: Question): { ok: boolean; reason?: string } {
  if (contentEmpty(stemOf(question))) {
    return { ok: false, reason: "Savol matni bo‘sh." };
  }
  const matnlar = [segmentsToPlain(stemOf(question)), ...(question.options ?? []),
    ...(question.optionContents ?? []).map(segmentsToPlain), ...(question.conditions ?? []).map(c => c.title)];
  if (matnlar.some(importJoyBelgisi)) return { ok: false, reason: 'Manbada ko‘rinmagan yoki to‘ldirilmagan shart/variant bor. Haqiqiy matnni kiriting.' };
  if (question.type === 'open_ended' && [41, 42, 43].includes(question.yozmaRaqam ?? 0)) {
    const xato=yozmaAvtoXatosi(question,question.points);
    return xato?{ok:false,reason:xato}:{ok:true};
  }
  if (question.type === "multiple_choice") {
    const opts = question.optionContents ?? (question.options || []).map((t) => textToSegments(t));
    if (opts.filter((o) => !contentEmpty(o)).length < 2) {
      return { ok: false, reason: "Kamida 2 ta variant kerak." };
    }
    if (question.correctOptionIndex === undefined || question.correctOptionIndex < 0) {
      return { ok: false, reason: "To‘g‘ri javob belgilanmagan." };
    }
    return { ok: true };
  }
  if (question.type === "open_ended") {
    if (question.conditions && question.conditions.length > 0) {
      const missing = question.conditions.find(
        (c) => !(c.acceptedAnswers || []).some((a) => a.trim()),
      );
      if (missing) {
        return {
          ok: false,
          reason: `${missing.label.toLowerCase()}) sharti: qabul qilinadigan javob kerak.`,
        };
      }
      return { ok: true };
    }
    const hasAnswer = (question.acceptedAnswers || []).some((a) => a.trim());
    if (!hasAnswer) {
      return { ok: false, reason: "Qabul qilinadigan javob kerak." };
    }
    return { ok: true };
  }
  return { ok: true };
}

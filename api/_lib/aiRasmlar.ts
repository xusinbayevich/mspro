import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { aiSavoldaRasmBor } from './aiSavol.ts';

export type AiRasm = { nom: string; url: string };
const MAYDONLAR = ['text', 'questionText', 'content', 'options', 'optionContents', 'tableHtml', 'conditions', 'conditionEvaluations', 'matchingGroupInstruction', 'matchingGroupStem', 'matchingGroupOptions', 'matchingSubStem', 'dataAsset'];
const GURUH = ['matchingGroupInstruction', 'matchingGroupStem', 'matchingGroupOptions'];
const MAX_RASM = 4 * 1024 * 1024, MAX_JAMI = 8 * 1024 * 1024, MAX_SON = 10;
const XABAR = 'Savol rasmini AI uchun tayyorlab bo‘lmadi. Rasmni PNG, JPEG yoki WebP ko‘rinishida qayta yuklang.';
const require = createRequire(import.meta.url);
export class AiRasmXato extends Error {}

/** Asl savol saqlanadi; faqat modelga yuboriladigan matndan rasm kodi olinadi. */
export function aiRasmsizMatn(value: unknown): string {
  return String(value ?? '')
    .replace(/<img\b[^>]*>/gi, '[rasm]')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '[rasm]')
    .replace(/data:image\/[a-z0-9+.-]+;base64,[a-z0-9+/=]+/gi, '[rasm]');
}

/** SVG alohida workerda: tarmoq/fayl havolalari yo‘q, o‘lcham va vaqt chegaralangan. */
async function svgPng(bytes: Buffer): Promise<Buffer> {
  const svg = bytes.toString('utf8');
  if (bytes.length > 512 * 1024 || !/<svg\b/i.test(svg) ||
      /<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|@import|xml:base|<(?:script|foreignObject|image|filter)\b/i.test(svg) ||
      (svg.match(/</g)?.length ?? 0) > 10000 ||
      [...svg.matchAll(/(?:href|src)\s*=\s*["']([^"']*)["']/gi)].some(m => !m[1].startsWith('#')) ||
      [...svg.matchAll(/url\(\s*["']?([^)'"]+)/gi)].some(m => !m[1].trim().startsWith('#'))) throw new AiRasmXato(XABAR);
  return new Promise((resolvePng, reject) => {
    const worker = new Worker([
      "const { parentPort, workerData } = require('node:worker_threads');",
      "try {",
      " const { Resvg } = require(workerData.module);",
      " const font = { loadSystemFonts: false, fontFiles: workerData.fonts, defaultFontFamily: 'CMU Serif' };",
      " const probe = new Resvg(workerData.svg, { font }); const w = probe.width, h = probe.height;",
      " if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) throw Error('size');",
      " const scale = Math.min(2, 1600 / Math.max(w, h));",
      " const png = new Resvg(workerData.svg, { font, background: '#ffffff', fitTo: { mode: 'zoom', value: scale } }).render().asPng();",
      " parentPort.postMessage({ png });",
      "} catch { parentPort.postMessage({ error: true }); }",
    ].join('\n'), { eval: true, workerData: { svg, module: require.resolve('@resvg/resvg-js'), fonts: ['cmu-serif-500-roman.ttf', 'cmu-serif-500-italic.ttf'].map(n => resolve(existsSync('public/fonts/' + n) ? 'public/fonts/' + n : 'dist/fonts/' + n)) },
      resourceLimits: { maxOldGenerationSizeMb: 64, maxYoungGenerationSizeMb: 16 } });
    let tugadi = false;
    const yakun = (png?: Buffer) => {
      if (tugadi) return;
      tugadi = true; clearTimeout(timer); void worker.terminate();
      if (png?.length && png.length <= MAX_RASM) resolvePng(png); else reject(new AiRasmXato(XABAR));
    };
    const timer = setTimeout(() => yakun(), 5000);
    worker.once('message', (m: { png?: Uint8Array }) => yakun(m.png ? Buffer.from(m.png) : undefined));
    worker.once('error', () => yakun());
    worker.once('exit', () => yakun());
  });
}

async function tayyorla(url: string): Promise<string> {
  // Tashqi/mahalliy URLni server orqali yuklamaymiz: ichki fayl yoki tarmoq ochilmaydi.
  const m = url.match(/^data:(image\/(?:png|jpeg|gif|webp|svg\+xml));base64,([A-Za-z0-9+/]*={0,2})$/i);
  if (!m || m[2].length > Math.ceil(MAX_RASM / 3) * 4) throw new AiRasmXato(XABAR);
  let bytes: Buffer = Buffer.from(m[2], 'base64');
  if (!bytes.length || bytes.toString('base64') !== m[2]) throw new AiRasmXato(XABAR);
  let turi = m[1].toLowerCase();
  if (turi === 'image/svg+xml') { bytes = await svgPng(bytes); turi = 'image/png'; }
  const mos = turi === 'image/png' ? bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : turi === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : turi === 'image/gif' ? /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString('ascii'))
    : bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!mos) throw new AiRasmXato(XABAR);
  return 'data:' + turi + ';base64,' + bytes.toString('base64');
}

/** Faqat shu savolning rasm maydonlari; tayyor yechimlar/o‘quvchi hujjatlari olinmaydi. */
export async function shaxsiySavolRasmlari(
  baho: Record<string, unknown>, manba?: Record<string, unknown>, savollar: Record<string, unknown>[] = [],
): Promise<{ rasmlar: AiRasm[]; umumiyMatn: string }> {
  const urls = new Map<string, string>(), umumiy: string[] = [];
  const add = (url: unknown, nom: string) => {
    if (typeof url !== 'string' || !url.trim()) throw new AiRasmXato(XABAR);
    const value = url.trim();
    if (!urls.has(value)) urls.set(value, nom);
    if (urls.size > MAX_SON) throw new AiRasmXato('Bu savolda AI uchun rasmlar juda ko‘p. Bir so‘rovda 10 tagacha rasm yuboriladi.');
  };
  const yur = (value: unknown, nom: string, depth = 0) => {
    if (depth > 32) throw new AiRasmXato(XABAR);
    if (typeof value === 'string') {
      for (const m of value.matchAll(/<img\b[^>]*\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) add(m[1] || m[2] || m[3], nom);
      for (const m of value.matchAll(/!\[[^\]]*\]\(([^\s)]+)(?:\s+["'][^)]*)?\)/g)) add(m[1], nom);
      if (/^data:image\//i.test(value.trim())) add(value, nom);
      return;
    }
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach((v, i) => yur(v, nom + ' ' + (i+1), depth + 1)); return; }
    const row = value as Record<string, unknown>;
    if (row.kind === 'image') { add(row.url, nom); return; }
    const belgi = typeof row.label === 'string' || typeof row.letter === 'string' ? nom + ' ' + (row.label || row.letter) : nom;
    for (const key of ['content', 'rows', 'cells', 'titleContent', 'text', 'value', 'title']) yur(row[key], belgi, depth + 1);
  };
  const ol = (q: Record<string, unknown>) => {
    if (q.imageUrl) add(q.imageUrl, 'Savol chizmasi');
    for (const key of ['images', 'optionImages']) if (Array.isArray(q[key])) {
      (q[key] as unknown[]).forEach((url, i) => { if (url) add(url, key === 'optionImages' ? String.fromCharCode(65+i) + ') variant rasmi' : 'Savol rasmi ' + (i+1)); });
    }
    for (const key of MAYDONLAR) yur(q[key], key === 'optionContents' ? 'Variant rasmi' : 'Savol/band rasmi');
  };
  ol(baho); if (manba) ol(manba);
  const groupId = baho.matchingGroupId || manba?.matchingGroupId;
  if (typeof groupId === 'string' && groupId) {
    const matn = (v: unknown): string => {
      if (typeof v === 'string') return aiRasmsizMatn(v);
      if (Array.isArray(v)) return v.map(matn).filter(Boolean).join(' ');
      if (!v || typeof v !== 'object') return '';
      const row = v as Record<string, unknown>;
      if (row.kind === 'image') return '[rasm]';
      if (row.kind === 'latex') return '$' + row.value + '$';
      return [row.letter, row.value, row.text, row.content, row.rows, row.cells].filter(v => v !== undefined).map(matn).filter(Boolean).join(' ');
    };
    for (const q of [baho, manba, ...savollar].filter((q): q is Record<string, unknown> => !!q && q.matchingGroupId === groupId)) {
      for (const key of GURUH) {
        yur(q[key], 'Moslashtirishning umumiy rasmi');
        const s = matn(q[key]); if (s && !umumiy.includes(s)) umumiy.push(s);
      }
    }
  }
  if (!urls.size && (aiSavoldaRasmBor(baho) || aiSavoldaRasmBor(manba, savollar))) throw new AiRasmXato(XABAR);
  const rasmlar: AiRasm[] = []; let jami = 0;
  for (const [url, nom] of urls) {
    jami += url.length; if (jami > Math.ceil(MAX_JAMI / 3) * 4) throw new AiRasmXato('Bu savol rasmlarining hajmi AI uchun katta. Rasmlarni ixchamlashtirib qayta yuklang.');
    rasmlar.push({ nom, url: await tayyorla(url) });
  }
  if (rasmlar.reduce((s, r) => s + r.url.length, 0) > Math.ceil(MAX_JAMI / 3) * 4) throw new AiRasmXato(XABAR);
  return { rasmlar, umumiyMatn: umumiy.join('\n').slice(0, 6000) };
}

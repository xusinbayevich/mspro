import type { Segment } from "./docx/parseTestDocx";

const PLACEHOLDER_RE =
  /\[\[rasm:([^\]|]+)(?:\|(left|center|right))?\]\]|\[\[jadval:(\d+)\]\]/g;

export function segmentsToEditable(segments: Segment[]): string {
  let tableNo = 0;
  return segments
    .map((s) => {
      if (s.kind === "text") return s.value;
      if (s.kind === "latex") return `$${s.value}$`;
      if (s.kind === "image") {
        return s.align
          ? `[[rasm:${s.name}|${s.align}]]`
          : `[[rasm:${s.name}]]`;
      }
      tableNo += 1;
      return `[[jadval:${tableNo}]]`;
    })
    .join("");
}

export function editableToSegments(
  text: string,
  known: Record<string, string | undefined> = {},
  tables: Extract<Segment, { kind: "table" }>[] = [],
): Segment[] {
  const out: Segment[] = [];

  const pushText = (value: string) => {
    if (!value) return;
    const last = out[out.length - 1];
    if (last?.kind === "text") last.value += value;
    else out.push({ kind: "text", value });
  };

  let cursor = 0;
  for (const m of text.matchAll(PLACEHOLDER_RE)) {
    parseTextAndLatex(text.slice(cursor, m.index), pushText, out);

    if (m[1] !== undefined) {
      const name = m[1].trim();
      const align = m[2] === "left" || m[2] === "center" || m[2] === "right" ? m[2] : undefined;
      out.push({ kind: "image", name, url: known[name], ...(align ? { align } : {}) });
    } else {
      const tbl = tables[Number(m[3]) - 1];
      if (tbl) out.push(tbl);
    }

    cursor = (m.index ?? 0) + m[0].length;
  }
  parseTextAndLatex(text.slice(cursor), pushText, out);

  const first = out[0];
  if (first?.kind === "text") first.value = first.value.replace(/^\s+/, "");
  const tail = out[out.length - 1];
  if (tail?.kind === "text") tail.value = tail.value.replace(/\s+$/, "");

  return out.filter((s) => !(s.kind === "text" && s.value === ""));
}

function parseTextAndLatex(
  chunk: string,
  pushText: (v: string) => void,
  out: Segment[],
): void {
  const re = /\$([^$]+)\$/g;
  let last = 0;

  for (const m of chunk.matchAll(re)) {
    pushText(chunk.slice(last, m.index));
    const latex = m[1].trim();
    if (latex) out.push({ kind: "latex", value: latex });
    last = (m.index ?? 0) + m[0].length;
  }

  pushText(chunk.slice(last));
}

export function contentEmpty(segments: Segment[]): boolean {
  return !segments.some((s) => {
    if (s.kind === "image" || s.kind === "table") return true;
    if (s.kind === "latex") return s.value.trim() !== "";
    return s.value.trim() !== "";
  });
}

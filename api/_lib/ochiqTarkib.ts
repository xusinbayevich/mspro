import type { Segment } from '../../src/lib/docx/parseTestDocx.ts';

/** Boy shartdan faqat chizish uchun kerakli maydonlar: ichki javob kalitlari chiqmaydi. */
export function ochiqTarkib(value: unknown, depth = 0): Segment[] | undefined {
  if (!Array.isArray(value) || depth > 12) return undefined;
  const result: Segment[] = [];
  for (const item of value.slice(0, 2000)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const s = item as Record<string, unknown>;
    const align = s.align === 'left' || s.align === 'center' || s.align === 'right' ? s.align : undefined;
    if (s.kind === 'text' && typeof s.value === 'string') {
      result.push({ kind: 'text', value: s.value, ...(s.bold === true ? { bold: true } : {}), ...(s.italic === true ? { italic: true } : {}), ...(align ? { align } : {}) });
    } else if (s.kind === 'latex' && typeof s.value === 'string') {
      result.push({ kind: 'latex', value: s.value });
    } else if (s.kind === 'image' && typeof s.name === 'string') {
      const url = typeof s.url === 'string' && /^(?:data:image\/|https?:\/\/|blob:|\/)/i.test(s.url) ? s.url : undefined;
      result.push({ kind: 'image', name: s.name, ...(url ? { url } : {}), ...(align ? { align } : {}) });
    } else if (s.kind === 'table' && Array.isArray(s.rows)) {
      const rows = s.rows.slice(0, 500).flatMap(row => {
        if (!row || typeof row !== 'object' || !Array.isArray(row.cells)) return [];
        return [{ cells: row.cells.slice(0, 100).map((cell: unknown) => ({ content: ochiqTarkib(cell && typeof cell === 'object' ? (cell as Record<string, unknown>).content : undefined, depth + 1) || [] })) }];
      });
      result.push({ kind: 'table', rows, ...(align ? { align } : {}) });
    }
  }
  return result;
}

export type FormulaQismi = { type: 'text' | 'math' | 'display-math'; content: string };

/** Izoh va formula chegaralari butun matndan olinadi; ko‘p qatorli formula bo‘linmaydi. */
export function formulaQismlari(matn: string): FormulaQismi[] {
  if (!matn) return [];
  const qismlar: FormulaQismi[] = [];
  const chegara = /(?<!\\)(\$\$([\s\S]+?)(?<!\\)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)(?<!\\)\$)/g;
  let oxiri = 0;
  for (const m of matn.matchAll(chegara)) {
    const boshi = m.index!;
    if (boshi > oxiri) qismlar.push({type: 'text', content: matn.slice(oxiri, boshi)});
    qismlar.push({type: m[2] !== undefined || m[3] !== undefined ? 'display-math' : 'math', content: (m[2] ?? m[3] ?? m[4] ?? m[5]).trim()});
    oxiri = boshi + m[0].length;
  }
  if (oxiri < matn.length) qismlar.push({type: 'text', content: matn.slice(oxiri)});
  // Belgisiz sof LaTeX eski savollarda bor. Oddiy izohni butunlay formulaga aylantirmaymiz.
  if (qismlar.length === 1 && qismlar[0].type === 'text' && /\\[a-zA-Z]+/.test(matn)) {
    const qolgan = matn.replace(/\\(?:text|mathrm|operatorname)\s*\{[^{}]*\}/g, '')
      .replace(/\\(?:begin|end)\{[^{}]*\}/g, '').replace(/\\[a-zA-Z]+/g, '')
      .replace(/\{[a-zA-Z ]+\}/g, '').replace(/\b[A-Z]{2,3}\b/g, '');
    if (!/[a-zA-Z]{2,}/.test(qolgan)) return [{type: 'math', content: matn.trim()}];
  }
  return qismlar;
}

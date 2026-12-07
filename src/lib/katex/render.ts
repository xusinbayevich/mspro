import katex from "katex";

export function displayLatex(source: string): string {
  let s = source.trim();
  if (!s) return s;
  s = s.replace(/̋/g, "''");
  s = s.replace(/́/g, "'");
  s = s.replace(
    /\\(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|coth|arcsin|arccos|arctan|log|ln|lg|exp|det)\(\\left\(([\s\S]*?)\\right\)\)/g,
    "\\$1\\left($2\\right)",
  );
  s = s.replace(
    /\\(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|coth|arcsin|arccos|arctan|log|ln|lg|exp|det)\(\(([\s\S]*?)\)\)/g,
    "\\$1($2)",
  );

  return s.trim();
}

/**
 * Qator ichidagi formulani bosma darslikdagi o'lchamda chizadi.
 *
 * KaTeX sukut bo'yicha inline formulani `textstyle` da beradi: kasrning surat
 * va maxraji 0.7 barobar, ular ichidagi indeks yana 0.7 barobar kichrayadi.
 * `\frac{9:3+11-2}{12:6-2:(-1)}` shu yo'l bilan 9–10 px ga tushib, savol
 * matni yonida o'qib bo'lmas holga kelgan edi.
 *
 * `\displaystyle` kasrni, yig'indi va limit belgilarini to'liq o'lchamda
 * chizadi. Kasrsiz formulaga ta'siri yo'q, shuning uchun hammasiga
 * qo'yaverish xavfsiz. Display rejimdagi formula allaqachon shu holatda
 * bo'lgani uchun unga takror qo'shilmaydi.
 */
export function inlineDisplayStyle(latex: string): string {
  return `\\displaystyle ${latex}`;
}

export function renderLatexHtml(value: string): string {
  let latex = displayLatex(value);
  let isDisplay = false;
  if (latex.startsWith("$$") && latex.endsWith("$$")) {
    isDisplay = true;
    latex = latex.slice(2, -2).trim();
  } else if (/\\begin\{(aligned|matrix|pmatrix|bmatrix|cases|gather|align)\}/.test(latex)) {
    isDisplay = true;
  }
  return katex.renderToString(isDisplay ? latex : inlineDisplayStyle(latex), {
    throwOnError: false,
    output: "html",
    displayMode: isDisplay,
    strict: false,
  });
}

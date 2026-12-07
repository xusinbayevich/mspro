/* ==========================================================================
   OMML (Word tenglamasi) → LaTeX
   --------------------------------------------------------------------------
   NIMA UCHUN BU FAYL BOR
   --------------------------------------------------------------------------
   Ilgari parser tenglama ichidagi `<m:t>` matnlarini shunchaki ketma-ket
   ulardi. Bu FAQAT xom LaTeX yozilgan tenglamalar uchun to'g'ri edi (Word
   ularni `<m:lit/>` bilan belgilaydi).

   O'qituvchi Word tenglama muharririda oddiy formula yozsa, natija jimgina
   buzilardi — tuzilma teglari e'tiborsiz qolib, faqat harflar qolardi:

       F = G·(m₁m₂)/r²   →   "F=Gm1m2r2"      ← eski natija, XATO
                         →   F=G\frac{m_{1}m_{2}}{r^{2}}   ← to'g'ri

   Xato ko'rinmasdi: test saqlanaverardi, o'quvchi esa ma'nosiz formulani
   ko'rardi. Shuning uchun bu modul tuzilmani REKURSIV o'qiydi.

   --------------------------------------------------------------------------
   TAXMINLAR
   --------------------------------------------------------------------------
   · XML regex + chuqurlik sanog'i bilan o'qiladi — `parseTestDocx` dagi
     sabab bilan bir xil: DOMParser Node'da yo'q, kod ikkala tomonda ishlaydi.
   · Tanilmagan teg — bolalariga tushib ketiladi (matn yo'qolmaydi).
   · Natija KaTeX'ga beriladi; KaTeX qo'llab-quvvatlamaydigan buyruq
     ishlatilmaydi.
   ========================================================================== */

/* -------------------------------------------------------------------------- */
/* XML yurgichi                                                               */
/* -------------------------------------------------------------------------- */

type OmmlNode = { tag: string; attrs: string; inner: string };

/** `<tag …>` ning yopilishini chuqurlikni sanab topadi. */
function matchingClose(
  xml: string,
  tag: string,
  from: number,
): { start: number; after: number } {
  const open = new RegExp(`<${tag}(?=[\\s/>])`, "g");
  const close = new RegExp(`</${tag}>`, "g");
  let depth = 1;
  let i = from;

  for (;;) {
    open.lastIndex = i;
    close.lastIndex = i;
    const o = open.exec(xml);
    const c = close.exec(xml);

    if (!c) return { start: xml.length, after: xml.length };

    if (o && o.index < c.index) {
      /* Ochilish o'z-o'zini yopuvchi bo'lsa chuqurlikni oshirmaymiz. */
      const gt = xml.indexOf(">", o.index);
      if (gt > 0 && xml[gt - 1] !== "/") depth += 1;
      i = gt + 1;
      continue;
    }

    depth -= 1;
    if (depth === 0) return { start: c.index, after: c.index + c[0].length };
    i = c.index + c[0].length;
  }
}

/** Bevosita bolalar — Word'dagi TARTIBDA. */
function children(inner: string): OmmlNode[] {
  const out: OmmlNode[] = [];
  let i = 0;

  while (i < inner.length) {
    const lt = inner.indexOf("<", i);
    if (lt < 0) break;
    const gt = inner.indexOf(">", lt);
    if (gt < 0) break;

    const raw = inner.slice(lt + 1, gt);
    if (raw.startsWith("/") || raw.startsWith("!") || raw.startsWith("?")) {
      i = gt + 1;
      continue;
    }

    const selfClosing = raw.endsWith("/");
    const body = selfClosing ? raw.slice(0, -1) : raw;
    const sp = body.search(/\s/);
    const tag = sp < 0 ? body : body.slice(0, sp);
    const attrs = sp < 0 ? "" : body.slice(sp + 1);

    if (selfClosing) {
      out.push({ tag, attrs, inner: "" });
      i = gt + 1;
      continue;
    }

    const end = matchingClose(inner, tag, gt + 1);
    out.push({ tag, attrs, inner: inner.slice(gt + 1, end.start) });
    i = end.after;
  }

  return out;
}

function pick(nodes: OmmlNode[], tag: string): OmmlNode | undefined {
  return nodes.find((n) => n.tag === tag);
}

/** `<m:chr m:val="∑"/>` kabi xossadan qiymat oladi. */
function propVal(parent: OmmlNode | undefined, tag: string): string | null {
  if (!parent) return null;
  const re = new RegExp(`<${tag}\\s[^>]*m:val="([^"]*)"`);
  return re.exec(parent.inner)?.[1] ?? null;
}

/* -------------------------------------------------------------------------- */
/* Matn                                                                       */
/* -------------------------------------------------------------------------- */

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

/**
 * Word matematik harflarni Unicode'ning "Mathematical Alphanumeric Symbols"
 * blokida saqlaydi: `𝑣` (U+1D463) — bu oddiy `v` emas, alohida belgi.
 * KaTeX ularni tanimaydi, shuning uchun oddiy harfga qaytaramiz.
 *
 * ⚠️ NFKD FAQAT shu bloklarga qo'llanadi. Butun matnga qo'llasak, kirill `й`
 * ikkiga bo'linib ketardi (и + qisqalik belgisi).
 */
function foldMathAlphabet(s: string): string {
  return [...s]
    .map((ch) => {
      const cp = ch.codePointAt(0) ?? 0;
      const mathBlock = cp >= 0x1d400 && cp <= 0x1d7ff;
      const letterlike = cp >= 0x2100 && cp <= 0x214f;
      return mathBlock || letterlike ? ch.normalize("NFKD") : ch;
    })
    .join("");
}

/** Word matnida uchraydigan belgilar → KaTeX buyruqlari. */
const SYMBOLS: Record<string, string> = {
  "×": "\\times ",
  "÷": "\\div ",
  "·": "\\cdot ",
  "∙": "\\cdot ",
  "−": "-",
  "±": "\\pm ",
  "∓": "\\mp ",
  "≈": "\\approx ",
  "≠": "\\neq ",
  "≡": "\\equiv ",
  "≤": "\\leq ",
  "≥": "\\geq ",
  "≪": "\\ll ",
  "≫": "\\gg ",
  "∞": "\\infty ",
  "∝": "\\propto ",
  "→": "\\to ",
  "←": "\\leftarrow ",
  "↔": "\\leftrightarrow ",
  "⇒": "\\Rightarrow ",
  "⇔": "\\Leftrightarrow ",
  "∈": "\\in ",
  "∉": "\\notin ",
  "⊂": "\\subset ",
  "∪": "\\cup ",
  "∩": "\\cap ",
  "∅": "\\emptyset ",
  "∀": "\\forall ",
  "∃": "\\exists ",
  "∂": "\\partial ",
  "∇": "\\nabla ",
  "°": "^\\circ ",
  "′": "'",
  "″": "''",
  "‴": "'''",
  /* Word hosilani ba'zan combining aksent qilib yozadi — harf USTIDA
     qoladi. Lagrange yozuvida u funksiyadan KEYIN turadi. */
  "\u0301": "'",
  "\u030B": "''",
  "…": "\\dots ",
  "⋯": "\\cdots ",
  "∘": "\\circ ",
  "⊥": "\\perp ",
  "∥": "\\parallel ",
  "∠": "\\angle ",
  "√": "\\sqrt",
  "∑": "\\sum ",
  "∏": "\\prod ",
  "∫": "\\int ",
  "∬": "\\iint ",
  "∮": "\\oint ",
  /* Yunon — kichik */
  α: "\\alpha ",
  β: "\\beta ",
  γ: "\\gamma ",
  δ: "\\delta ",
  ε: "\\varepsilon ",
  ζ: "\\zeta ",
  η: "\\eta ",
  θ: "\\theta ",
  ι: "\\iota ",
  κ: "\\kappa ",
  λ: "\\lambda ",
  μ: "\\mu ",
  µ: "\\mu ",
  ν: "\\nu ",
  ξ: "\\xi ",
  π: "\\pi ",
  ρ: "\\rho ",
  σ: "\\sigma ",
  τ: "\\tau ",
  υ: "\\upsilon ",
  φ: "\\varphi ",
  ϕ: "\\phi ",
  χ: "\\chi ",
  ψ: "\\psi ",
  ω: "\\omega ",
  /* Yunon — bosh */
  Γ: "\\Gamma ",
  Δ: "\\Delta ",
  Θ: "\\Theta ",
  Λ: "\\Lambda ",
  Ξ: "\\Xi ",
  Π: "\\Pi ",
  Σ: "\\Sigma ",
  Φ: "\\Phi ",
  Ψ: "\\Psi ",
  Ω: "\\Omega ",
};

/** LaTeX'da o'z ma'nosi bor belgilar — qochirilishi shart. */
const ESCAPES: Record<string, string> = {
  "\\": "\\backslash ",
  "{": "\\{",
  "}": "\\}",
  $: "\\$",
  "&": "\\&",
  "%": "\\%",
  "#": "\\#",
  _: "\\_",
  "^": "\\hat{}",
  "~": "\\sim ",
};

/**
 * Tenglama ichidagi oddiy matnni LaTeX'ga aylantiradi.
 *
 * ⚠️ Bu FAQAT tuzilmali (`m:lit` siz) tenglamalarda ishlatiladi. Xom LaTeX
 * yozilgan tenglamalarda qochirish qilinmaydi — u yerda `\frac` allaqachon
 * buyruq, uni `\backslash frac` ga aylantirsak formula buzilardi.
 */
function textToLatex(raw: string): string {
  const s = foldMathAlphabet(unescapeXml(raw));
  let out = "";
  for (const ch of s) {
    if (SYMBOLS[ch]) out += SYMBOLS[ch];
    else if (ESCAPES[ch]) out += ESCAPES[ch];
    else out += ch;
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Tuzilmalar                                                                 */
/* -------------------------------------------------------------------------- */

/** `{}` ichiga oladi; bo'sh bo'lsa ham `{}` qaytaradi (LaTeX buni talab qiladi). */
function group(s: string): string {
  return `{${s}}`;
}

/** Nomlangan bolani LaTeX'ga aylantiradi (yo'q bo'lsa bo'sh satr). */
function part(kids: OmmlNode[], tag: string): string {
  const n = pick(kids, tag);
  return n ? nodesToLatex(children(n.inner)) : "";
}

/**
 * `m:nary` operatori — `m:chr` BO'LMAGANDA ishlatiladigan belgi.
 *
 * ⚠️ INTEGRAL, yig'indi EMAS. Bu yerda ∑ turgan edi va aynan shu sabab
 * integrallar yig'indiga aylanardi (foydalanuvchi xabari, 2026-08-27:
 * «integralni summaga aylantirmoqda»).
 *
 * Word yig'indi uchun `m:chr m:val="∑"` ni OCHIQ yozadi, integral uchun
 * esa uni TUSHIRIB QOLDIRADI — chunki standartda integral standart
 * qiymat. Shu sababli belgisiz `m:nary` deyarli har doim integral.
 *
 * Tasdiq: mustaqil amalga oshirish — docx2hub `omml2mml.xsl` — `m:chr`
 * bo'lmasa yoki bo'sh bo'lsa `&#x222b;` (integral) ishlatadi.
 */
const NARY_DEFAULT = "∫";

/** Word funksiya nomlari → KaTeX buyruqlari. */
const FUNCS = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc",
  "sinh", "cosh", "tanh", "coth",
  "arcsin", "arccos", "arctan",
  "log", "ln", "lg", "exp", "det", "dim", "max", "min", "gcd", "deg",
]);

function nodeToLatex(n: OmmlNode): string {
  const kids = children(n.inner);

  switch (n.tag) {
    /* --- Matnli yugurish --- */
    case "m:r": {
      /* `m:nor` — "oddiy matn" bayrog'i: Word uni kursivsiz chizadi. */
      const normal = /<m:nor\s*\/>/.test(n.inner);
      let t = "";
      for (const m of n.inner.matchAll(/<m:t(?:\s[^>]*)?>([\s\S]*?)<\/m:t>/g)) {
        t += textToLatex(m[1]);
      }
      if (!t) return "";
      return normal ? `\\text{${t}}` : t;
    }

    /* --- Kasr --- */
    case "m:f": {
      const type = propVal(pick(kids, "m:fPr"), "m:type");
      const num = part(kids, "m:num");
      const den = part(kids, "m:den");
      if (type === "lin") return `${group(num)}/${group(den)}`;
      if (type === "noBar") return `\\binom${group(num)}${group(den)}`;
      return `\\frac${group(num)}${group(den)}`;
    }

    /* --- Daraja va indeks --- */
    case "m:sSup":
      return `${group(part(kids, "m:e"))}^${group(part(kids, "m:sup"))}`;
    case "m:sSub":
      return `${group(part(kids, "m:e"))}_${group(part(kids, "m:sub"))}`;
    case "m:sSubSup":
      return `${group(part(kids, "m:e"))}_${group(part(kids, "m:sub"))}^${group(
        part(kids, "m:sup"),
      )}`;
    /* Oldindan qo'yiladigan indeks: ₙCᵣ kabi */
    case "m:sPre":
      return `{}_${group(part(kids, "m:sub"))}^${group(part(kids, "m:sup"))}${group(
        part(kids, "m:e"),
      )}`;

    /* --- Ildiz --- */
    case "m:rad": {
      const hideDeg = propVal(pick(kids, "m:radPr"), "m:degHide") === "1";
      const deg = part(kids, "m:deg");
      const e = part(kids, "m:e");
      return hideDeg || !deg ? `\\sqrt${group(e)}` : `\\sqrt[${deg}]${group(e)}`;
    }

    /* --- Qavslar --- */
    case "m:d": {
      const pr = pick(kids, "m:dPr");
      const beg = propVal(pr, "m:begChr") ?? "(";
      const end = propVal(pr, "m:endChr") ?? ")";
      const sep = propVal(pr, "m:sepChr") ?? ",";
      /* `m:d` bir nechta `m:e` saqlashi mumkin: (a, b, c) */
      const parts = kids
        .filter((k) => k.tag === "m:e")
        .map((k) => nodesToLatex(children(k.inner)));
      const body = parts.join(sep === "|" ? " \\mid " : `${sep} `);
      return `\\left${delim(beg)}${body}\\right${delim(end)}`;
    }

    /* --- Yig'indi, integral, ko'paytma --- */
    case "m:nary": {
      const pr = pick(kids, "m:naryPr");
      const chr = propVal(pr, "m:chr") ?? NARY_DEFAULT;
      const hideSub = propVal(pr, "m:subHide") === "1";
      const hideSup = propVal(pr, "m:supHide") === "1";
      const op = SYMBOLS[chr]?.trim() ?? `\\${chr}`;
      const sub = hideSub ? "" : part(kids, "m:sub");
      const sup = hideSup ? "" : part(kids, "m:sup");
      let s = op;
      if (sub) s += `_${group(sub)}`;
      if (sup) s += `^${group(sup)}`;
      return `${s} ${part(kids, "m:e")}`;
    }

    /* --- Funksiya: sin(x), log(x) ---
       Word `m:func` argumentini ko'pincha `m:d` (qavs) ichida beradi.
       O'sha qavsni yana bir marta o'rab `\cos((\frac{1}{x}))` chiqmasin. */
    case "m:func": {
      const name = part(kids, "m:fName").trim();
      const arg = part(kids, "m:e");
      const bare = name.replace(/^\\text\{|\}$/g, "");
      const cmd = FUNCS.has(bare) ? `\\${bare}` : name;
      if (!arg) return cmd;
      return `${cmd}${alreadyDelimited(arg) ? arg : `(${arg})`}`;
    }

    /* --- Ustki belgi: vektor, o'rtacha, shlyapa ---
       Word hosilani (`f'`, `f''`) AKSENT qilib saqlaydi — belgi harf
       USTIDA. Lagrange yozuvida esa u funksiya bilan qavs ORTASIDA
       turadi: `f'(x)`, `f''(x)`. Prime belgilari shu yerga tushadi. */
    case "m:acc": {
      const chr = propVal(pick(kids, "m:accPr"), "m:chr") ?? "̂";
      const e = part(kids, "m:e");
      const prime = PRIME_ACCENTS[chr];
      if (prime) return `${group(e)}${prime}`;
      return `${ACCENTS[chr] ?? "\\hat"}${group(e)}`;
    }

    /* --- Tepa/past chiziq --- */
    case "m:bar": {
      const pos = propVal(pick(kids, "m:barPr"), "m:pos");
      const cmd = pos === "bot" ? "\\underline" : "\\overline";
      return `${cmd}${group(part(kids, "m:e"))}`;
    }

    /* --- Limit --- */
    case "m:limLow":
      return `${part(kids, "m:e")}_${group(part(kids, "m:lim"))}`;
    case "m:limUpp":
      return `${part(kids, "m:e")}^${group(part(kids, "m:lim"))}`;
    /* `lim` so'zining o'zi `m:funcName` ichida keladi */
    case "m:limLoc":
      return "";

    /* --- Guruh belgisi: ostki qavs --- */
    case "m:groupChr": {
      const chr = propVal(pick(kids, "m:groupChrPr"), "m:chr") ?? "⏟";
      const pos = propVal(pick(kids, "m:groupChrPr"), "m:pos");
      const cmd =
        chr === "⏞" || pos === "top" ? "\\overbrace" : "\\underbrace";
      return `${cmd}${group(part(kids, "m:e"))}`;
    }

    /* --- Matritsa --- */
    case "m:m": {
      const rows = kids
        .filter((k) => k.tag === "m:mr")
        .map((r) =>
          children(r.inner)
            .filter((c) => c.tag === "m:e")
            .map((c) => nodesToLatex(children(c.inner)))
            .join(" & "),
        );
      return `\\begin{matrix}${rows.join(" \\\\ ")}\\end{matrix}`;
    }

    /* --- Tenglamalar ustuni --- */
    case "m:eqArr": {
      const rows = kids
        .filter((k) => k.tag === "m:e")
        .map((k) => nodesToLatex(children(k.inner)));
      return `\\begin{aligned}${rows.join(" \\\\ ")}\\end{aligned}`;
    }

    /* --- Ko'rinmas/bezak qatlamlar: ichkariga o'tamiz --- */
    case "m:box":
    case "m:borderBox":
    case "m:phant":
    case "m:oMath":
    case "m:oMathPara":
    case "m:e":
    case "m:num":
    case "m:den":
      return nodesToLatex(kids);

    /* --- Xossalar bloklari: LaTeX'ga hech narsa bermaydi --- */
    case "m:fPr":
    case "m:rPr":
    case "m:ctrlPr":
    case "m:naryPr":
    case "m:dPr":
    case "m:radPr":
    case "m:accPr":
    case "m:barPr":
    case "m:sSupPr":
    case "m:sSubPr":
    case "m:sSubSupPr":
    case "m:sPrePr":
    case "m:funcPr":
    case "m:groupChrPr":
    case "m:mPr":
    case "m:eqArrPr":
    case "m:limLowPr":
    case "m:limUppPr":
    case "m:argPr":
      return "";

    /* --- Word'ning oddiy matn yugurishi (tenglama ichida uchraydi) --- */
    case "w:r": {
      let t = "";
      for (const m of n.inner.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)) {
        t += textToLatex(m[1]);
      }
      return t ? `\\text{${t}}` : "";
    }

    default:
      /* Tanilmagan teg — matn yo'qolmasligi uchun ichkariga tushamiz. */
      return nodesToLatex(kids);
  }
}

/** Word aksent-galereyasidagi hosila belgilari → postfix `'` / `''`. */
const PRIME_ACCENTS: Record<string, string> = {
  "'": "'",
  "\u2032": "'",
  "\u2033": "''",
  "\u2034": "'''",
  "\u02B9": "'",
  "\u00B4": "'",

  /* BIRIKUVCHI (combining) AKSENTLAR - ENG MUHIM QATORLAR.
     Word'ning aksent galereyasidan hosila qo'yilganda `m:chr` aynan
     SHU kod nuqtalari bilan yoziladi, U+2032 bilan EMAS. Ular bu
     ro'yxatda yo'q edi, shuning uchun pastdagi ACCENTS jadvaliga
     tushib, shtrix harf USTIDA qolardi (foydalanuvchi xabari,
     2026-08-27: «f hosila f ning ustiga chiqib ketgan»).

     U+0301 combining acute, U+030B combining double acute,
     U+0341 combining acute tone mark (eskirgan, lekin uchraydi). */
  "\u0301": "'",
  "\u030B": "''",
  "\u0341": "'",
};

/** Argument allaqachon qavs ichidami (`m:d` → `\left(...\right)`). */
function alreadyDelimited(arg: string): boolean {
  const s = arg.trim();
  if (s.startsWith("\\left(") || s.startsWith("\\left[") || s.startsWith("\\left\\{"))
    return true;
  if (s.startsWith("(") && s.endsWith(")")) return true;
  if (s.startsWith("[") && s.endsWith("]")) return true;
  return false;
}

/** OMML aksent belgisi → KaTeX buyrug'i. */
const ACCENTS: Record<string, string> = {
  "̂": "\\hat",
  "̃": "\\tilde",
  "̄": "\\bar",
  "̅": "\\overline",
  "̆": "\\breve",
  "̇": "\\dot",
  "̈": "\\ddot",
  "̊": "\\mathring",
  "⃗": "\\vec",
  "→": "\\vec",
};

/** Qavs belgisi → LaTeX ko'rinishi (`\left` bilan ishlatiladi). */
function delim(ch: string): string {
  if (ch === "{" || ch === "}") return `\\${ch}`;
  if (ch === "|") return "|";
  if (ch === "⟨") return "\\langle";
  if (ch === "⟩") return "\\rangle";
  if (ch === "⌊") return "\\lfloor";
  if (ch === "⌋") return "\\rfloor";
  if (ch === "⌈") return "\\lceil";
  if (ch === "⌉") return "\\rceil";
  if (ch === "") return ".";
  return ch;
}

function nodesToLatex(nodes: OmmlNode[]): string {
  return nodes.map(nodeToLatex).join("");
}

/* -------------------------------------------------------------------------- */
/* Ommaviy kirish nuqtasi                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Word tenglamasi (`<m:oMath>…</m:oMath>`) → LaTeX.
 *
 * @param omathXml  Butun `<m:oMath>` elementi, teglari bilan.
 */
export function ommlToLatex(omathXml: string): string {
  const nodes = children(omathXml);
  const latex = nodesToLatex(nodes);
  /* Ketma-ket bo'shliqlarni siqamiz — KaTeX ularni baribir e'tiborsiz
     qoldiradi, lekin bazada toza satr saqlangani yaxshi. */
  return latex.replace(/\s{2,}/g, " ").trim();
}

/**
 * Tenglama XOM LaTeX sifatida yozilganmi?
 *
 * Word `<m:lit/>` bayrog'ini "bu matnni matematik ko'rinishga aylantirma"
 * degan ma'noda qo'yadi. Shablon mualliflari aynan shu bilan LaTeX yozadi,
 * shuning uchun bunday tenglamada `<m:t>` larni ulash — TO'G'RI yo'l, va uni
 * qochirish (`\frac` → `\backslash frac`) formulani buzardi.
 */
export function isLiteralMath(omathXml: string): boolean {
  return /<m:lit(\s[^>]*)?\/?>/.test(omathXml);
}

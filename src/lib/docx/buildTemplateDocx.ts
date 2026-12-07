import JSZip from "jszip";
import { standartShablonMatni } from './shablonSavollari.ts';
export { standartShablonMatni } from './shablonSavollari.ts';

/** Minimal OOXML paragraf. */
function p(text: string, keepNext = false): string {
  if (!text.trim()) return '<w:p><w:pPr><w:spacing w:after="0" w:line="100" w:lineRule="exact"/></w:pPr></w:p>';
  const esc = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const style = /^Test nomi:/i.test(text) ? 'Title' : /^(Fan:|Test turi:|Namuna:)/i.test(text) ? 'Subtitle' : 'Normal';
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/>${keepNext ? '<w:keepNext/>' : ''}</w:pPr><w:r><w:t xml:space="preserve">${esc}</w:t></w:r></w:p>`;
}

/**
 * Platforma `aralash` formatida qotmasdan o'qiydigan namuna — barcha savol
 * turlari bilan. Word shabloni ham, "Matndan qo'yish" namunasi ham SHU matndan
 * yasaladi: ikkalasi doim bir xil bo'ladi.
 */
export const SHABLON_MATNI = standartShablonMatni();

export async function buildTemplateDocxBlob(fan?: string): Promise<Blob> {
  return hujjatZip(matnXml(standartShablonMatni(fan))).generateAsync({
    type: "blob",
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

/**
 * Oddiy matnni (har qator — bitta paragraf) xotirada .docx ga aylantiradi.
 *
 * "Matndan qo'yish" va .txt fayllar shu orqali Word bilan BIR XIL parserdan
 * o'tadi: qoidalar (variantlar, `*` javoblar, muqobil javoblar, a)/b) qismlar)
 * ikki joyda alohida yozilib, bir-biridan farq qilib qolmaydi.
 */
export async function matndanDocx(matn: string): Promise<Uint8Array> {
  return hujjatZip(matnXml(matn)).generateAsync({ type: "uint8array" });
}

/** Matn qatorlari → document.xml tanasi (paragraflar, moslashtirish uchun jadval). */
function matnXml(matn: string): string {
  const qatorlar = matn.replace(/\r\n?/g, "\n").split("\n").map((q) => q.trimEnd())
    .filter(q => !/^\s*\[(?:1\s*[x×]\s*1\s+)?(?:WORD\s+)?JADVAL(?:I|DAN)?\b[^\]]*\]\s*$/iu.test(q));
  const VARIANT = /^\s*\*?\s*[A-Fa-f]\s*[).]/;
  const MOSLASH_SAVOL = /^\s*\*\s*[A-Za-z]\s*\d{1,3}\s*[.)]/;
  const qismlar: string[] = [];

  for (let i = 0; i < qatorlar.length; i++) {
    /* Moslashtirish: Word'da variantlar jadvalda turadi. Matnda esa `*B33.`
       qatorlaridan oldingi A)…F) ro'yxati bitta katakli jadvalga o'raladi —
       parser uni Word'dagi kabi taniydi. */
    if (VARIANT.test(qatorlar[i])) {
      let j = i;
      while (j < qatorlar.length && VARIANT.test(qatorlar[j])) j++;
      let k = j;
      while (k < qatorlar.length && qatorlar[k].trim() === "") k++;
      if (j - i >= 3 && k < qatorlar.length && MOSLASH_SAVOL.test(qatorlar[k])) {
        const katak = qatorlar.slice(i, j).map(q => p(q)).join("");
        // Raqamsiz umumiy shart oldingi savolning oxirgi variantiga qo'shilib ketmasin.
        let shartBoshlanishi = i;
        for (let b = i - 1; b >= 0; b--) {
          const qator = qatorlar[b];
          if (VARIANT.test(qator) || /^\s*\d{1,3}\s*[.)]/.test(qator) || MOSLASH_SAVOL.test(qator)) break;
          if (/moslashtir|topshiriqlar\s*\(?\s*\d/i.test(qator)) { shartBoshlanishi = b; break; }
        }
        const shart = qatorlar.slice(shartBoshlanishi, i).filter(q => q.trim()).map(q => p(q)).join('');
        if (shart) qismlar.splice(qismlar.length - (i - shartBoshlanishi));
        const width = shart ? 4800 : 9600;
        qismlar.push(`<w:tbl><w:tblPr><w:tblW w:w="9600" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/></w:tblBorders><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${shart ? '<w:gridCol w:w="4800"/>' : ''}<w:gridCol w:w="${width}"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${shart ? `<w:tc><w:tcPr><w:tcW w:w="4800" w:type="dxa"/></w:tcPr>${shart}</w:tc>` : ''}<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/></w:tcPr>${katak}</w:tc></w:tr></w:tbl>`);
        i = j - 1;
        continue;
      }
    }
    const next = qatorlar[i + 1]?.trim();
    qismlar.push(p(qatorlar[i], !!qatorlar[i].trim() && !!next && !/^\d{1,3}\s*[.)]/.test(next)));
  }
  return qismlar.join("");
}

function hujjatZip(body: string): JSZip {
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypes);
  zip.folder("_rels")!.file(".rels", rels);
  zip.folder("word")!.file("document.xml", documentXml);
  zip.folder('word')!.file('styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Cambria" w:hAnsi="Cambria"/><w:sz w:val="22"/><w:color w:val="000000"/><w:lang w:val="uz-Latn-UZ"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="40" w:line="250" w:lineRule="auto"/><w:widowControl/></w:pPr></w:pPrDefault></w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Subtitle"/><w:pPr><w:keepNext/><w:spacing w:after="160"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="000000"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr><w:rPr><w:sz w:val="20"/><w:color w:val="000000"/></w:rPr></w:style>
</w:styles>`);
  zip.folder('word')!.folder('_rels')!.file('document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  return zip;
}

export const TEMPLATE_DOCX_FILENAME = "xmath-test-shablon.docx";

export async function downloadTemplateDocx(fan?: string): Promise<void> {
  const blob = await buildTemplateDocxBlob(fan);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = TEMPLATE_DOCX_FILENAME;
  a.click();
  URL.revokeObjectURL(url);
}

export async function fileToSourcePayload(file: File): Promise<{
  fileName: string;
  dataUrl: string;
  uploadedAt: string;
}> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk);
    for (let j = 0; j < slice.length; j++) binary += String.fromCharCode(slice[j]);
  }
  const dataUrl = `data:application/vnd.openxmlformats-officedocument.wordprocessingml.document;base64,${btoa(binary)}`;
  return {
    fileName: file.name,
    dataUrl,
    uploadedAt: new Date().toISOString(),
  };
}

export function downloadSourceDocx(source: {
  fileName: string;
  dataUrl: string;
}): void {
  const a = document.createElement("a");
  a.href = source.dataUrl;
  a.download = source.fileName || "test-manba.docx";
  a.click();
}

/**
 * Word’dan olingan jadval HTML’ini tozalaydi.
 *
 * `tableHtml` .docx faylidan keladi va `dangerouslySetInnerHTML` bilan
 * chiziladi — ya’ni tozalanmasa, tayyorlangan Word fayli orqali sahifaga
 * skript joylash mumkin bo‘lardi. Faqat jadval tuzilmasiga ruxsat beramiz.
 */

const ALLOWED_TAGS = new Set([
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption',
  'colgroup', 'col', 'p', 'div', 'span', 'br',
  'strong', 'b', 'em', 'i', 'u', 'sub', 'sup',
  'ul', 'ol', 'li',
]);

/** Ko‘rinishga taʼsir qiladigan, xavfsiz atributlar. */
const ALLOWED_ATTRS = new Set(['colspan', 'rowspan', 'align', 'valign', 'width', 'span']);

/** Ichida hech narsa qolmasligi kerak bo‘lgan teglar — bolalari bilan o‘chiriladi. */
const DROP_WITH_CONTENT = 'script, style, iframe, object, embed, link, meta, form, input, svg, template';

function stripAttributes(el: Element) {
  for (const attr of Array.from(el.attributes)) {
    if (!ALLOWED_ATTRS.has(attr.name.toLowerCase())) {
      el.removeAttribute(attr.name);
    }
  }
}

function cleanElement(root: Element) {
  // Ruxsatsiz teg olib tashlanganda uning bolalari yuqoriga ko‘chadi. Ular ham
  // tekshirilishi shart — aks holda `<foo><img onerror=…></foo>` ichidagi `img`
  // hech qanday nazoratdan o‘tmay DOM’ga tushadi. Shuning uchun ruxsatsiz teg
  // qolmaguncha takrorlaymiz.
  for (let pass = 0; pass < 20; pass++) {
    const invalid = Array.from(root.querySelectorAll('*')).filter(
      (el) => !ALLOWED_TAGS.has(el.tagName.toLowerCase()),
    );
    if (!invalid.length) break;
    for (const el of invalid) {
      // Teg olib tashlanadi, ichidagi matn qoladi.
      el.replaceWith(...Array.from(el.childNodes));
    }
  }

  // Endi faqat ruxsat etilgan teglar qoldi — atributlarini tozalaymiz.
  stripAttributes(root);
  for (const el of Array.from(root.querySelectorAll('*'))) {
    stripAttributes(el);
  }
}

export function sanitizeTableHtml(html: string | undefined | null): string {
  if (!html) return '';
  if (typeof document === 'undefined') return '';

  try {
    // DOMParser hujjatni faol qilmaydi: skript ishga tushmaydi, rasm yuklanmaydi.
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    if (!root) return '';

    root.querySelectorAll(DROP_WITH_CONTENT).forEach((node) => node.remove());

    cleanElement(root);
    return root.innerHTML;
  } catch {
    return '';
  }
}

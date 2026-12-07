/**
 * Testning video yechimi havolasi.
 *
 * Bitta modul ikki tomonda ishlatiladi: server havolani saqlashdan oldin
 * tekshiradi, interfeys esa shu natija bo'yicha pleyerni chizadi. Qoida bir
 * joyda turadi — server qabul qilgan havola ekranda ochilmay qolmaydi.
 *
 * Faqat uch xil manba qabul qilinadi:
 *   - YouTube (watch, youtu.be, shorts, embed, live) — `youtube-nocookie`
 *     orqali o'ynatiladi: o'quvchi brauzeriga reklama cookie'lari yozilmaydi;
 *   - Vimeo (vimeo.com/ID, player.vimeo.com/video/ID);
 *   - to'g'ridan-to'g'ri video fayl (https, .mp4 / .webm / .ogg / .mov).
 *
 * Boshqa har qanday sahifa iframe'ga qo'yilmaydi: admin xato havola
 * kiritsa, begona sayt o'quvchi ko'z o'ngida ochilib qolmasligi kerak.
 * Server CSP'si ham faqat shu manbalarga ruxsat beradi (server/index.ts).
 */

export const MAX_VIDEO_URL = 500;

export type VideoManba =
  | { tur: 'youtube'; id: string; src: string }
  | { tur: 'vimeo'; id: string; src: string }
  | { tur: 'fayl'; src: string };

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** "1m30s", "90s", "90" → soniya. Noma'lum ko'rinish — 0. */
function soniya(qiymat: string | null): number {
  if (!qiymat) return 0;
  if (/^\d+$/.test(qiymat)) return Number(qiymat);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(qiymat);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^(www\.|m\.)/, '');
  const qism = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') return qism[0] ?? null;
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;

  if (qism[0] === 'watch') return url.searchParams.get('v');
  if (['embed', 'shorts', 'live', 'v'].includes(qism[0] ?? '')) return qism[1] ?? null;
  return null;
}

function vimeoId(url: URL): string | null {
  const host = url.hostname.replace(/^www\./, '');
  const qism = url.pathname.split('/').filter(Boolean);
  if (host === 'vimeo.com') return qism.find((q) => /^\d+$/.test(q)) ?? null;
  if (host === 'player.vimeo.com' && qism[0] === 'video') return qism[1] ?? null;
  return null;
}

/**
 * Havolani pleyer manbasiga aylantiradi. Yaroqsiz havola — `null`.
 */
export function videoManbasi(havola: unknown): VideoManba | null {
  if (typeof havola !== 'string') return null;
  const matn = havola.trim();
  if (!matn || matn.length > MAX_VIDEO_URL) return null;

  let url: URL;
  try {
    url = new URL(matn);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const yt = youtubeId(url);
  if (yt !== null) {
    if (!YOUTUBE_ID.test(yt)) return null;
    const boshi = soniya(url.searchParams.get('t') ?? url.searchParams.get('start'));
    return {
      tur: 'youtube',
      id: yt,
      src: `https://www.youtube-nocookie.com/embed/${yt}?rel=0${boshi ? `&start=${boshi}` : ''}`,
    };
  }

  const vm = vimeoId(url);
  if (vm !== null) {
    if (!/^\d{1,12}$/.test(vm)) return null;
    // Yopiq (unlisted) videolarda havolada maxfiy kalit bo'ladi: vimeo.com/ID/KALIT.
    const qism = url.pathname.split('/').filter(Boolean);
    const keyingi = qism[qism.indexOf(vm) + 1] ?? '';
    const kalit =
      url.searchParams.get('h') ??
      (url.hostname.replace(/^www\./, '') === 'vimeo.com' && /^[0-9a-f]{6,40}$/i.test(keyingi) ? keyingi : null);
    if (kalit !== null && !/^[0-9a-f]{6,40}$/i.test(kalit)) return null;
    return {
      tur: 'vimeo',
      id: vm,
      src: `https://player.vimeo.com/video/${vm}${kalit ? `?h=${encodeURIComponent(kalit)}` : ''}`,
    };
  }

  // To'g'ridan-to'g'ri fayl faqat https orqali: aralash kontent bloklanadi.
  if (url.protocol === 'https:' && /\.(mp4|webm|ogg|ogv|mov)$/i.test(url.pathname)) {
    return { tur: 'fayl', src: url.toString() };
  }

  return null;
}

/**
 * Saqlashdan oldin tekshiruv: bo'sh qiymat — ruxsat (video yo'q),
 * aks holda havola tanilishi shart.
 */
export function videoHavolaXatosi(havola: unknown): string | null {
  if (havola === undefined || havola === null) return null;
  if (typeof havola !== 'string') return "Video yechim havolasi matn bo'lishi kerak";
  if (!havola.trim()) return null;
  if (havola.trim().length > MAX_VIDEO_URL) return 'Video yechim havolasi juda uzun';
  if (!videoManbasi(havola)) {
    return "Video yechim havolasi tanilmadi: YouTube, Vimeo yoki https orqali .mp4/.webm fayl bo'lishi kerak";
  }
  return null;
}

/**
 * Milliy sertifikat fanlar spetsifikatsiyasi — sayt ichida o'qiladi
 * (fayl yuklab olinmaydi). To'liq hujjat sahifalari rasm ko'rinishida
 * `public/spetsifikatsiya/<papka>/sahifa-NN.webp`, qisqachasi shu yerda.
 *
 * Yangi fan qo'shish: PDF sahifalarini rasmga aylantirib papkaga qo'yish
 * (`pdftoppm -r 130`) va shu ro'yxatga yozuv qo'shish.
 */

export type TopshiriqQatori = { oraliq: string; tur: string; nom: string; soni: number };
export type YozmaTopshiriq = {
  raqam: number;
  ball: number;
  bandlar: string;
  /** "Umumiy ball" qatori: yechish usuli (M) va arifmetika (A) uchun maksimal ball oraliqlari. */
  usul: string;
  arifmetika: string;
};

export type Spetsifikatsiya = {
  fan: string;
  sarlavha: string;
  /** Hujjat sanasi (PDF yaratilgan kun). */
  tahrir: string;
  papka: string;
  sahifalar: number;
  /** Baholash mezonlari boshlanadigan sahifa. */
  baholashSahifasi: number;
  bandJadvali?: {boshlanish:number;tugash:number};
  vaqt: { test: number; yozma: number; jami: number };
  tuzilish: TopshiriqQatori[];
  turlar: { kod: string; nom: string }[];
  yozma: YozmaTopshiriq[];
  qoidalar: string[];
};

export const SPETSIFIKATSIYALAR: Spetsifikatsiya[] = [
  {
    fan:'Kimyo',sarlavha:'Kimyo fanidan milliy test tizimi uchun test spetsifikatsiyasi',tahrir:'MS2025',papka:'kimyo',sahifalar:10,baholashSahifasi:5,bandJadvali:{boshlanish:6,tugash:9},
    vaqt:{test:100,yozma:80,jami:180},
    turlar:[{kod:'Y1',nom:'bitta to‘g‘ri javobli yopiq test'},{kod:'Y2',nom:'moslashtirish'},{kod:'O1',nom:'qisqa javobli ochiq test'},{kod:'O2',nom:'kengaytirilgan yozma ish'}],
    tuzilish:[{oraliq:'1–32',tur:'Y1',nom:'Umumiy, anorganik, organik kimyo va kimyoviy tahlil',soni:32},{oraliq:'33–35',tur:'Y2',nom:'Moslashtirish',soni:3},{oraliq:'36–40',tur:'O1',nom:'Qisqa javobli masalalar',soni:5},{oraliq:'41–43',tur:'O2',nom:'Yozma ish',soni:3}],
    yozma:[{raqam:41,ball:25,bandlar:'3–5 band',usul:'0–13 … 0–15',arifmetika:'0–10 … 0–12'},{raqam:42,ball:25,bandlar:'3, 4 yoki 7 band',usul:'0–25',arifmetika:'Mavjud emas'},{raqam:43,ball:25,bandlar:'3–5 band; bo‘limga qarab',usul:'Anorganik: 0–13 … 0–15; tahlil: 0–22 … 0–25',arifmetika:'Anorganik: 0–10 … 0–12; tahlil: 0–1 … 0–3'}],
    qoidalar:['1–40 — Rasch test qismi; 41–43 yozma ish alohida, jami 75 ball.','42-organik kimyoda faqat M baholanadi. 43 uchun anorganik kimyo va kimyoviy tahlil jadvallari farqlanadi.','Faqat javob yozilib yechim ko‘rsatilmagan yoki to‘liq xato yechimga 0 ball beriladi.','Band maksimumlari topshiriq xususiyati va yechim bosqichlariga qarab jadvaldan tanlanadi.'],
  },
  {
    fan: 'Biologiya',
    sarlavha: 'Biologiya fanidan milliy test tizimi uchun test spetsifikatsiyasi',
    tahrir: '2024-12-25',
    papka: 'biologiya',
    sahifalar: 13,
    baholashSahifasi: 9,
    vaqt: { test: 100, yozma: 80, jami: 180 },
    turlar: [
      { kod: 'Y1', nom: 'bitta to‘g‘ri javobli yopiq test' },
      { kod: 'Y2', nom: 'moslashtirishni talab qiladigan yopiq test' },
      { kod: 'O1', nom: 'qisqa javobli ochiq test' },
      { kod: 'O2', nom: 'kengaytirilgan javobli ochiq test (yozma ish)' },
    ],
    tuzilish: [
      { oraliq: '1', tur: 'Y1', nom: 'Biologiya hayot haqidagi fan. Tiriklikning xilma-xilligi', soni: 1 },
      { oraliq: '2–11', tur: 'Y1', nom: 'Hujayra, hayotiy jarayonlarning kimyoviy asoslari, ko‘payish, genetika va seleksiya, biotexnologiya', soni: 10 },
      { oraliq: '12', tur: 'Y1', nom: 'Tirik organizmlarning umumiy sistematikasi', soni: 1 },
      { oraliq: '13–19', tur: 'Y1', nom: 'O‘simlik va hayvonot dunyosi', soni: 7 },
      { oraliq: '20–23', tur: 'Y1', nom: 'Odam organizmi, nerv va gumoral boshqaruv, individual rivojlanish', soni: 4 },
      { oraliq: '24–28', tur: 'Y1', nom: 'Hayotning tur va populyatsiya darajasi qonuniyatlari', soni: 5 },
      { oraliq: '29–32', tur: 'Y1', nom: 'Ekosistema va biosfera darajasi. Organik olam filogenezi', soni: 4 },
      { oraliq: '33–35', tur: 'Y2', nom: 'Mantiqiy fikrlashga asoslangan topshiriqlar (moslashtirish)', soni: 3 },
      { oraliq: '36–40', tur: 'O1', nom: 'Umumbiologik qonuniyatlar asosida masala, misol va topshiriqlar', soni: 5 },
      { oraliq: '41–43', tur: 'O2', nom: 'Umumbiologik qonuniyatlar asosida masala (yozma ish)', soni: 3 },
    ],
    yozma: [
      { raqam: 41, ball: 30, bandlar: '4–6 band', usul: '0–12 … 0–15', arifmetika: '0–15 … 0–18' },
      { raqam: 42, ball: 35, bandlar: '5–7 band', usul: '0–15 … 0–18', arifmetika: '0–17 … 0–20' },
      { raqam: 43, ball: 10, bandlar: '3–5 band', usul: '0–4 … 0–6', arifmetika: '0–4 … 0–6' },
    ],
    qoidalar: [
      '1–40 (Y1, Y2, O1) — barcha topshiriqlar Rasch modeli orqali baholanadi.',
      '41–43 yozma ish: har band bo‘yicha yechish usuli (M) va miqdoriy-arifmetik amallar (A) baholanadi; band bali undagi bosqichlar soniga qarab belgilanadi.',
      'Yechim (metodika va arifmetika) ko‘rsatilmasdan faqat javob yozilgan bo‘lsa yoki topshiriq to‘liq xato yechilgan bo‘lsa — 0 ball.',
      'Yozma ish uzviy ketma-ketlikda, javoblar varaqasida to‘liq aks ettirilishi lozim.',
    ],
  },
];

/** Fan nomidan spetsifikatsiya ("Biologiya", "biologiya 11-sinf" …). */
export function spetsifikatsiyaTop(fan?: string | null): Spetsifikatsiya | null {
  const f = (fan || '').toLowerCase();
  if (!f) return null;
  return SPETSIFIKATSIYALAR.find((s) => f.includes(s.fan.toLowerCase().slice(0, 6))) ?? null;
}

export const sahifaManzili = (s: Spetsifikatsiya, n: number) =>
  `/spetsifikatsiya/${s.papka}/sahifa-${String(n).padStart(2, '0')}.webp`;

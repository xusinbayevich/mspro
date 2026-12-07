import {milliyParserFani} from './index.ts';

/** Importga tegishli qoida; baholash yoki sertifikat darajasini va'da qilmaydi. */
export function milliyImportTavsifi(fan: unknown) {
  const nom=milliyParserFani(fan);
  if(!nom)return null;
  const yozma=nom==='Biologiya'||nom==='Kimyo';
  return {
    fan:nom,jami:yozma?43:45,
    tuzilish:yozma?'1–32: yopiq A–D. 33–35: moslashtirish A–F. 36–40: bitta javobli, shartsiz ochiq savol. 41–43: bandli yozma ish.'
      :'1–32: yopiq A–D. 33–35: moslashtirish A–F. 36–45: ochiq savollar.',
    bandlar:yozma?'36–40 da band yozilmaydi; asosiy va muqobil javoblar alohida * qatorlarda bo‘ladi. 41–43 da A), B), C) yoki 1), 2), 3) bandlari o‘qiladi. Avtomatik yozma baholash uchun har bandning [ball=...] vazni va kaliti kerak; aks holda ustoz baholaydi.'
      :nom==='Matematika'||nom==='Fizika'?'Ochiq savollarda a) va b) bandlari bo‘ladi.'
      :'Bandlar soni fayldan olinadi: A), B), C), D), E) va davomlari. Har bandning asosiy va muqobil javoblarini alohida * qatorga yozing. Yozma band vazni: A) [ball=5] shart matni.',
    yozma,
  };
}

// Diqqat: bu yerda `.ts` kengaytmasi ataylab. Fayl unit testlarda Node'ning
// `--experimental-strip-types` rejimida to'g'ridan-to'g'ri yuklanadi va
// `isPlainObject` runtime importi — `.js` yozilsa test modulni topa olmaydi.
// Qolgan fayllar `.js` ishlatadi, chunki ular faqat esbuild bundle'ida uchraydi.
import { cleanEndsAt, isPlainObject } from './http.ts';
import { videoHavolaXatosi } from './videoYechim.ts';
import { yozmaSavollar } from './yozmaMezon.ts';
import {yozmaAvtoXatosi} from './yozmaAvto.ts';

const MAX_QUESTIONS = 500;
const validAnswerId = (value: unknown): value is string => typeof value === 'string' &&
  value.length > 0 && value.length <= 120 && value === value.trim() &&
  !['__proto__', 'prototype', 'constructor'].includes(value);

function validPoints(value: unknown): boolean {
  const points = Number(value);
  return Number.isFinite(points) && points >= 0 && points <= 10_000;
}

/** Kamida bitta bo'sh bo'lmagan javob bormi (muharrirdagi bo'sh muqobil maydon hisob emas). */
function javobBor(javoblar: unknown): boolean {
  return Array.isArray(javoblar) && javoblar.some((j) => typeof j === "string" && j.trim() !== "");
}

/**
 * Boshlanish va tugash vaqti. Milliy sertifikatning "imtihon" rejimida ikkalasi
 * majburiy: hamma bir vaqtda boshlaydi va bir vaqtda tugatadi. "Mashq" (mock)
 * rejimi va boshqa testlarda ixtiyoriy — tayyorlanuvchilar vaqtsiz ham yechadi.
 * Rejim yozilmagan eski milliy testlar mashq hisoblanadi. Admin qayta ochgan
 * sanasiz imtihonda server tekshirgan kontekst orqali jadval ixtiyoriy bo‘ladi.
 */
function vaqtXatosi(quiz: Record<string, unknown>, published: boolean, jadvalIxtiyoriy = false): string | null {
  const bor = (v: unknown) => typeof v === 'string' && v.trim() !== '';
  const boshi = bor(quiz.startsAt) ? cleanEndsAt(quiz.startsAt) : null;
  const oxiri = bor(quiz.endsAt) ? cleanEndsAt(quiz.endsAt) : null;
  if (bor(quiz.startsAt) && !boshi) return "Boshlanish vaqti noto'g'ri";
  if (published && !jadvalIxtiyoriy && quiz.quizType === 'milliy_sertifikat' && quiz.milliyRejim === 'imtihon' && (!boshi || !oxiri)) {
    return "Milliy sertifikat imtihonida boshlanish va tugash vaqti majburiy";
  }
  if (boshi && oxiri && new Date(boshi).getTime() >= new Date(oxiri).getTime()) {
    return "Boshlanish vaqti tugash vaqtidan oldin bo'lishi kerak";
  }
  return null;
}

export function validateQuiz(quiz: Record<string, unknown>, published: boolean, opts: { jadvalIxtiyoriy?: boolean } = {}): string | null {
  if (quiz.oddiyRejim !== undefined && !['mashq', 'imtihon'].includes(String(quiz.oddiyRejim))) return 'Oddiy test rejimi noto‘g‘ri';
  if (quiz.milliyRejim !== undefined && !['mashq', 'imtihon'].includes(String(quiz.milliyRejim))) return 'Milliy test rejimi noto‘g‘ri';
  if (quiz.isFree !== undefined && typeof quiz.isFree !== 'boolean') return 'Bepul test belgisi noto‘g‘ri';
  if (quiz.isSimulation !== undefined && typeof quiz.isSimulation !== 'boolean') return 'Sun’iy sinov belgisi noto‘g‘ri';
  if (published && (typeof quiz.title !== 'string' || !quiz.title.trim())) return 'Test nomi kerak';
  if (quiz.title !== undefined && (typeof quiz.title !== 'string' || !quiz.title.trim() || quiz.title.length > 300)) return 'Test nomi noto‘g‘ri';
  if (quiz.durationMinutes !== undefined && (typeof quiz.durationMinutes !== 'number' || !Number.isFinite(quiz.durationMinutes) || quiz.durationMinutes < 0 || quiz.durationMinutes > 1440)) return 'Test davomiyligi noto‘g‘ri';
  if (quiz.quizType !== undefined && !['standard', 'milliy_sertifikat', 'block_test'].includes(String(quiz.quizType))) return 'Test turi noto‘g‘ri';
  if (quiz.subject !== undefined && (typeof quiz.subject !== 'string' || quiz.subject.length > 120)) return 'Test fani noto‘g‘ri';
  if (quiz.endsAt !== undefined && quiz.endsAt !== null && quiz.endsAt !== '' && !cleanEndsAt(quiz.endsAt)) return 'Tugash vaqti noto‘g‘ri';
  if (quiz.startsAt !== undefined && quiz.startsAt !== null && quiz.startsAt !== '' && !cleanEndsAt(quiz.startsAt)) return "Boshlanish vaqti noto'g'ri";
  if (quiz.status !== undefined && !['draft', 'published', 'closed'].includes(String(quiz.status))) return 'Test holati noto‘g‘ri';
  if (!Array.isArray(quiz.questions)) return "Savollar ro'yxati kerak";
  if (quiz.questions.length > MAX_QUESTIONS) return `Testda ko'pi bilan ${MAX_QUESTIONS} ta savol bo'lishi mumkin`;
  if (published && quiz.questions.length === 0) return "Chop etilgan testda kamida bitta savol bo'lishi kerak";

  const videoXato = videoHavolaXatosi(quiz.videoSolutionUrl);
  if (videoXato) return videoXato;
  const vaqtXato = vaqtXatosi(quiz, published, opts.jadvalIxtiyoriy);
  if (vaqtXato) return vaqtXato;

  const ids = new Set<string>();
  const yozma = new Set(yozmaSavollar(quiz as Parameters<typeof yozmaSavollar>[0]).map(q => q.questionId));
  const yozmaRaqamlar = new Set<number>();
  for (let index = 0; index < quiz.questions.length; index++) {
    const question = quiz.questions[index];
    if (!isPlainObject(question)) return `${index + 1}-savol formati noto'g'ri`;
    const id = question.id;
    // ID javoblar shartnomasi bilan bir xil bo'lsin; aks holda chop etilgan savolga javob berib bo'lmaydi.
    if (!validAnswerId(id)) return `${index + 1}-savol id si noto'g'ri`;
    if (ids.has(id)) return `Takroriy savol id si: ${id}`;
    ids.add(id);
    if (question.text !== undefined && typeof question.text !== 'string') return `${index + 1}-savol matni noto'g'ri`;
    if (question.conditions !== undefined && !Array.isArray(question.conditions)) return `${index + 1}-savol shartlari noto'g'ri`;
    const conditions = Array.isArray(question.conditions) ? question.conditions : [];
    if (conditions.length > 50) return `${index + 1}-savolda ko'pi bilan 50 ta band bo'lishi mumkin`;
    const conditionIds = new Set<string>();
    for (const condition of conditions) {
      if (!isPlainObject(condition) || !validAnswerId(condition.id)) return `${index + 1}-savol band id si noto'g'ri`;
      // Bitta javob bir nechta mustaqil bandga ball bo'lib yozilmasin.
      if (conditionIds.has(condition.id)) return `${index + 1}-savol band id si takrorlangan`;
      conditionIds.add(condition.id);
      if ((condition.title !== undefined && typeof condition.title !== 'string') ||
        (condition.label !== undefined && typeof condition.label !== 'string')) return `${index + 1}-savol band matni noto'g'ri`;
    }

    if (question.type !== 'multiple_choice' && question.type !== 'open_ended') {
      return `${index + 1}-savol turi noto'g'ri`;
    }
    if (!validPoints(question.points)) return `${index + 1}-savol balli noto'g'ri`;
    if (question.yozmaRaqam !== undefined) {
      if (![41, 42, 43].includes(Number(question.yozmaRaqam)) || typeof question.yozmaRaqam !== 'number') return 'Yozma topshiriq raqami noto‘g‘ri';
      if (yozmaRaqamlar.has(question.yozmaRaqam)) return 'Yozma topshiriq raqami takrorlangan';
      yozmaRaqamlar.add(question.yozmaRaqam);
    }
    if (yozma.has(id)) {
      if (question.type !== 'open_ended') return `${index + 1}-yozma topshiriq ochiq turda bo‘lishi kerak`;
      if(question.yozmaBaholash!==undefined&&!['javob','ustoz'].includes(String(question.yozmaBaholash)))return 'Yozma baholash usuli noto‘g‘ri';
      const qoida=yozmaSavollar(quiz as Parameters<typeof yozmaSavollar>[0]).find(q=>q.questionId===id)!;
      if(published){const xato=yozmaAvtoXatosi(question,qoida.ball);if(xato)return `${qoida.raqam}-topshiriq: ${xato}`;}
      continue;
    }

    if (question.type === 'multiple_choice') {
      const options = Array.isArray(question.options) ? question.options : [];
      if (options.length < 2 || options.length > 26) {
        return `${index + 1}-savolda 2–26 ta variant bo'lishi kerak`;
      }
      if (options.some(option => typeof option !== 'string')) return `${index + 1}-savol variantlari matn bo'lishi kerak`;
      if (
        published &&
        (!Number.isInteger(question.correctOptionIndex) ||
          Number(question.correctOptionIndex) < 0 ||
          Number(question.correctOptionIndex) >= options.length)
      ) {
        return `${index + 1}-savolning to'g'ri javobi belgilanmagan`;
      }
      continue;
    }

    if (conditions.length) {
      let conditionPoints = 0;
      for (const condition of conditions) {
        if (!isPlainObject(condition) || !validPoints(condition.points)) {
          return `${index + 1}-savol sharti noto'g'ri`;
        }
        conditionPoints += Number(condition.points);
        if (published && !javobBor(condition.acceptedAnswers)) {
          return `${index + 1}-savol shartining javobi belgilanmagan`;
        }
      }
      if (Math.abs(conditionPoints - Number(question.points)) > 0.001) {
        return `${index + 1}-savol shartlari balli savol balliga teng emas`;
      }
    } else if (
      published &&
      !javobBor(question.acceptedAnswers)
    ) {
      return `${index + 1}-savolning qabul qilinadigan javobi belgilanmagan`;
    }
  }

  return null;
}

import type { Quiz, QuizResult, StudentAccount, TestAuditoriyasi, Guruh } from "../types";
import { yangiUrinishmi } from '../../shared/urinishTartibi.ts';
import {natijaBallQiyosi,milliyNatijami} from './natijaBalli.ts';

const correctAnswersCount = (result: QuizResult): number =>
  (result.multipleChoiceCorrect || 0) + (result.openEndedCorrect || 0);

export type AttemptSort =
  | "date_desc"
  | "date_asc"
  | "name_asc"
  | "grade_asc"
  | "highest_score"
  | "lowest_score"
  | "correct_desc";

export function resultsForQuiz(results: QuizResult[], quizId: string): QuizResult[] {
  return results.filter((r) => r.quizId === quizId);
}

export function latestAttemptByStudent(results: QuizResult[]): QuizResult[] {
  const map = new Map<string, QuizResult>();
  const keyOf = (r: QuizResult) =>
    (r.studentUsername || r.studentName || "").trim().toLowerCase();

  for (const r of results) {
    const key = keyOf(r);
    if (!key) continue;
    const prev = map.get(key);
    if (!prev || yangiUrinishmi(r, prev)) {
      map.set(key, r);
    }
  }
  return [...map.values()];
}

/**
 * Yakuniy baho uchun eng yaxshi urinishni tanlaydi.
 * Teng foizda ko‘proq ball, u ham teng bo‘lsa tezroq bajarilgan urinish ustun.
 */
export function bestAttempt(results: QuizResult[]): QuizResult | null {
  if (results.length === 0) return null;
  return results.reduce((best, candidate) => {
    if(milliyNatijami(candidate)||milliyNatijami(best)){
      const order=natijaBallQiyosi(candidate,best);
      if(order!==0)return order<0?candidate:best;
      return new Date(candidate.completedAt).getTime()>new Date(best.completedAt).getTime()?candidate:best;
    }
    if (candidate.percentage !== best.percentage) {
      return candidate.percentage > best.percentage ? candidate : best;
    }
    if (candidate.totalEarnedPoints !== best.totalEarnedPoints) {
      return candidate.totalEarnedPoints > best.totalEarnedPoints ? candidate : best;
    }
    if (candidate.timeSpentSeconds !== best.timeSpentSeconds) {
      return candidate.timeSpentSeconds < best.timeSpentSeconds ? candidate : best;
    }
    return new Date(candidate.completedAt).getTime() > new Date(best.completedAt).getTime()
      ? candidate
      : best;
  });
}

export function bestAttemptByStudent(results: QuizResult[]): QuizResult[] {
  const grouped = new Map<string, QuizResult[]>();
  for (const result of results) {
    const key = (result.studentUsername || result.studentName || "").trim().toLowerCase();
    if (!key) continue;
    grouped.set(key, [...(grouped.get(key) || []), result]);
  }
  return [...grouped.values()]
    .map(bestAttempt)
    .filter((result): result is QuizResult => result !== null);
}

export function resultMatchesStudent(result: QuizResult, student: StudentAccount): boolean {
  const username = (result.studentUsername || "").toLowerCase();
  if (username) return username === student.username.toLowerCase();
  return result.studentName.trim().toLowerCase() === student.fullName.trim().toLowerCase();
}

export function studentInQuizAudience(student: StudentAccount, quiz: Quiz, explicit?:TestAuditoriyasi, groups:Guruh[]=[]): boolean {
  // Zamonaviy kirish qoidasi SQL bilan bir xil: aniq o'quvchi YOKI faol guruh.
  // Yopiq test metama'lumoti hali kelmasa, umumiy ro'yxatni auditoriya deb olmang.
  const mode=explicit?.audience??quiz.audience;
  if(mode==='selected')return !!explicit&&(explicit.studentIds.includes(student.id)||
    groups.some(g=>!g.archivedAt&&explicit.groupIds.includes(g.id)&&g.studentIds.includes(student.id)));
  if(mode==='public')return true;
  // Auditoriya belgisi yo'q eski lokal obyektlar uchun avvalgi sinf filtri.
  const grade = (quiz.grade || "").trim();
  if (!grade || /^barcha/i.test(grade)) return true;
  const group = (student.group || "").toLowerCase();
  const needle = grade.toLowerCase().replace(/\s*sinf\s*/g, " ").trim();
  if (!needle) return true;
  return group.includes(needle) || group.includes(grade.toLowerCase());
}

export function sortAttempts(results: QuizResult[], sort: AttemptSort): QuizResult[] {
  const copy = [...results];
  copy.sort((a, b) => {
    if (sort === "date_asc") {
      return new Date(a.completedAt).getTime() - new Date(b.completedAt).getTime();
    }
    if (sort === "date_desc") {
      return new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime();
    }
    if (sort === "name_asc") {
      return a.studentName.localeCompare(b.studentName, "uz");
    }
    if (sort === "grade_asc") {
      return (a.studentGroup || "").localeCompare(b.studentGroup || "", "uz");
    }
    if (sort === "highest_score") {
      return natijaBallQiyosi(a,b);
    }
    if (sort === "lowest_score") {
      return natijaBallQiyosi(a,b,true);
    }
    return correctAnswersCount(b) - correctAnswersCount(a);
  });
  return copy;
}

export function classBreakdown(results: QuizResult[], mode: "latest" | "best" = "latest"): {
  group: string;
  solvers: number;
  avgPercent: number;
}[] {
  const map = new Map<string, { solvers: number; sum: number }>();
  const representativeResults = mode === "best"
    ? bestAttemptByStudent(results)
    : latestAttemptByStudent(results);
  for (const r of representativeResults) {
    const group = r.studentGroup || "Guruhsiz";
    const cur = map.get(group) || { solvers: 0, sum: 0 };
    cur.solvers += 1;
    cur.sum += r.percentage;
    map.set(group, cur);
  }
  return [...map.entries()]
    .map(([group, v]) => ({
      group,
      solvers: v.solvers,
      avgPercent: v.solvers ? Math.round(v.sum / v.solvers) : 0,
    }))
    .sort((a, b) => a.group.localeCompare(b.group, "uz"));
}

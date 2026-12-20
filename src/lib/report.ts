import type { Student, Settings } from "./types";
import type { Category } from "./categories";
import { compareHistory, rankByBow } from "./ranking";

export type Week = {
  closed: boolean;
  _id: string;
  weekKey: string;
  title: string;
  environment: string;
  maxScore: number;
  endDate: string;
  startDate: string;
};
export type Score = {
  weekId: string;
  studentId: string;
  score: number | null;
  status: string;
  targetType: "10_ring" | "3_spot";
  shotDate: string | null;
  categorySnapshot: string;
  bowTypeSnapshot: "recurve" | "compound";
};
export type Data = {
  week: Week;
  settings: Settings;
  students: Student[];
  scores: Score[];
  weeks: Week[];
};

export function categoryYears({
  minBirthYear: min,
  maxBirthYear: max,
}: Category) {
  if (min === null) return max === null ? "Tüm yıllar" : `${max} ve öncesi`;
  return max === null ? `${min}+` : `${min}–${max}`;
}

export function weeklyComparison({
  week,
  weeks,
  scores,
}: Pick<Data, "week" | "weeks" | "scores">) {
  const weeksById = new Map(weeks.map((w) => [w._id, w]));
  type Prior = Pick<Week, "weekKey" | "environment" | "startDate"> & {
    score: number;
    targetType: Score["targetType"];
  };
  const history = new Map<string, Prior[]>();
  for (const s of scores) {
    const source = weeksById.get(s.weekId);
    if (
      !source ||
      source.startDate >= week.startDate ||
      source.environment !== week.environment ||
      s.status !== "present" ||
      s.score === null
    )
      continue;
    const key = s.studentId + ":" + s.targetType;
    const list = history.get(key) ?? [];
    list.push({
      weekKey: source.weekKey,
      startDate: source.startDate,
      environment: source.environment,
      score: s.score,
      targetType: s.targetType,
    });
    history.set(key, list);
  }
  for (const list of history.values())
    list.sort((a, b) => b.startDate.localeCompare(a.startDate));

  return (
    studentId: string,
    targetType: Score["targetType"],
    score: number,
  ) => {
    const prior = history.get(studentId + ":" + targetType) ?? [];
    return {
      ...compareHistory(
        { score, targetType, environment: week.environment },
        prior,
      ),
      previous: prior[0] ?? null,
    };
  };
}

export function reportGender(gender: Student["gender"], categoryKey: string) {
  if (gender === "M") return { label: "Erkek", heading: "ERKEKLER" };
  return categoryKey === "genc"
    ? { label: "Kadın", heading: "KADINLAR" }
    : { label: "Kız", heading: "KIZLAR" };
}

export function reportGroups(data: Data) {
  const { week, scores, students, settings } = data;
  const people = new Map(students.map((s) => [s._id, s]));
  const compare = weeklyComparison(data);
  const entries = scores.flatMap((s) => {
    if (s.weekId !== week._id || s.status !== "present" || s.score === null)
      return [];
    const student = people.get(s.studentId);
    if (!student) return [];
    const comparison = compare(s.studentId, s.targetType, s.score);
    return [
      {
        ...s,
        ...student,
        score: s.score,
        bowType: s.bowTypeSnapshot,
        comparison,
      },
    ];
  });
  return (["M", "F"] as const).flatMap((gender) =>
    settings.categories.flatMap((cat) => {
      const group = entries.filter(
        (e) => e.gender === gender && e.categorySnapshot === cat.key,
      );
      return group.length ? [{ gender, cat, ...reportGender(gender, cat.key), ranks: rankByBow(group) }] : [];
    }),
  );
}

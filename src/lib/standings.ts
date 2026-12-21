import { todayIstanbul } from "./dates";
import { reportGender, type Data, type Score, type Week } from "./report";

type Source = Omit<Data, "week">;
type Shot = Score & { score: number; environment: string; month: string };

export function presentShots(
  scores: Score[],
  weeks: Pick<Week, "_id" | "startDate" | "environment">[],
) {
  const byWeek = new Map(weeks.map((w) => [w._id, w]));
  const shots: Shot[] = [];
  for (const s of scores) {
    const week = byWeek.get(s.weekId);
    if (!week || s.status !== "present" || s.score === null) continue;
    shots.push({
      ...s,
      score: s.score,
      environment: week.environment,
      month: (s.shotDate || week.startDate).slice(0, 7),
    });
  }
  return shots;
}

export function summarize(shots: Shot[]) {
  const total = shots.reduce((sum, s) => sum + s.score, 0);
  return {
    total,
    count: shots.length,
    average: shots.length ? total / shots.length : null,
    best: shots.reduce((best, s) => Math.max(best, s.score), 0),
  };
}

export function periodLabel(period: string) {
  return period === "all"
    ? "Tüm Zamanlar"
    : new Intl.DateTimeFormat("tr-TR", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(period + "-01T00:00:00Z"));
}

function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = key(item);
    const list = groups.get(id) ?? [];
    list.push(item);
    groups.set(id, list);
  }
  return groups;
}

export function standingsIndex(data: Source) {
  const people = new Map(data.students.map((s) => [s._id, s]));
  const shots = presentShots(data.scores, data.weeks).filter((s) =>
    people.has(s.studentId),
  );
  const months = groupBy(shots, (s) => s.month);
  return { people, months, shots, categories: data.settings.categories };
}

type Index = ReturnType<typeof standingsIndex>;
const names = new Intl.Collator("tr");

export function standings(
  index: Index,
  period: string,
  currentMonth = todayIstanbul().slice(0, 7),
) {
  const all = period === "all";
  const shots = all ? index.shots : (index.months.get(period) ?? []);
  const weekCount = new Set(shots.map((s) => s.weekId)).size;
  const partitions = groupBy(shots, (s) =>
    JSON.stringify([
      s.categorySnapshot,
      index.people.get(s.studentId)!.gender,
      s.bowTypeSnapshot,
      s.targetType,
      s.environment,
    ]),
  );
  const groups = Array.from(partitions, ([key, group]) => {
    const first = group[0];
    const gender = index.people.get(first.studentId)!.gender;
    const category = first.categorySnapshot;
    const order = index.categories.findIndex((c) => c.key === category);
    const athletes = Array.from(
      groupBy(group, (s) => s.studentId),
      ([id, attempts]) => {
        const stats = summarize(attempts);
        return {
          id,
          fullName: index.people.get(id)!.fullName,
          ...stats,
          average: stats.average!,
        };
      },
    );
    type Athlete = (typeof athletes)[number];
    const compare = (a: Athlete, b: Athlete) =>
      (all
        ? b.average - a.average || b.count - a.count
        : b.total - a.total || b.average - a.average) || b.best - a.best;
    athletes.sort(
      (a, b) => compare(a, b) || names.compare(a.fullName, b.fullName),
    );
    let rank = 0;
    const rows = athletes.map((a, i) => {
      if (!i || compare(a, athletes[i - 1])) rank = i + 1;
      return {
        ...a,
        rank,
        attempts: all ? a.count : `${a.count}/${weekCount}`,
        solo: !all && athletes.length === 1,
        badge:
          all || rank !== 1
            ? ""
            : period < currentMonth
              ? "AYIN 1.Sİ"
              : "LİDER",
      };
    });
    return {
      key,
      gender,
      order,
      category: index.categories[order]?.label ?? category,
      heading: reportGender(gender, category).heading,
      bow: first.bowTypeSnapshot === "compound" ? "Makaralı Yay" : "Klasik Yay",
      target: first.targetType === "10_ring" ? "10H" : "3'lü",
      environment: first.environment === "indoor" ? "Salon" : "Açık Hava",
      rows,
    };
  }).sort((a, b) => a.order - b.order || names.compare(a.key, b.key));
  return {
    all,
    period,
    label: periodLabel(period),
    groups,
    count: shots.length,
    title: all ? "YARIŞMA ORTALAMASI" : "AYLIK MADALYA SIRALAMASI",
    headers: [
      "S.NO",
      "AD SOYAD",
      "ATIŞ",
      ...(all ? ["ORT.", "EN İYİ"] : ["TOPLAM"]),
    ],
  };
}

export type Standings = ReturnType<typeof standings>;

export function monthlyWins(
  data: Source,
  id: string,
  currentMonth = todayIstanbul().slice(0, 7),
) {
  const index = standingsIndex(data);
  let count = 0;
  for (const [month, shots] of index.months) {
    if (month >= currentMonth || !shots.some((s) => s.studentId === id))
      continue;
    for (const group of standings(index, month, currentMonth).groups) {
      if (group.rows.some((r) => r.id === id && r.rank === 1)) count++;
    }
  }
  return count;
}

export type RankedScore = { fullName: string; score: number; bowType: 'recurve' | 'compound' };
const collator = new Intl.Collator('tr');
export function rankScores<T extends RankedScore>(scores: T[]): (T & { rank: number })[] {
  let previous: number | undefined;
  let rank = 0;
  return [...scores].sort((a, b) => b.score - a.score || collator.compare(a.fullName, b.fullName)).map((row, i) => {
    if (row.score !== previous) rank = i + 1;
    previous = row.score;
    return { ...row, rank };
  });
}
export function rankByBow<T extends RankedScore>(scores: T[]) {
  return { recurve: rankScores(scores.filter(s => s.bowType === 'recurve')), compound: rankScores(scores.filter(s => s.bowType === 'compound')) };
}
export function compareHistory(current: { score: number; targetType: string; environment: string }, history: { score: number; targetType: string; environment: string }[]) {
  const comparable = history.filter(h => h.targetType === current.targetType && h.environment === current.environment);
  return { difference: comparable.length ? current.score - comparable[0].score : null, pb: comparable.length > 0 && current.score > Math.max(...comparable.map(h => h.score)) };
}
export function shouldReplaceScore(previous: number | null, next: number | null, policy: 'overwrite' | 'keep_highest') {
  return policy === 'overwrite' || previous === null || (next !== null && next > previous);
}

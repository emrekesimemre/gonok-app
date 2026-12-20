import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { weeklyComparison } from "@/lib/report";

type Comparison = ReturnType<ReturnType<typeof weeklyComparison>>;

export function ScoreDifference({
  comparison,
}: {
  comparison: Comparison | null;
}) {
  if (!comparison?.previous || comparison.difference === null) {
    return <span className="difference-slot" aria-hidden="true" />;
  }

  const { difference, previous } = comparison;
  const Icon = difference > 0 ? ArrowUp : difference < 0 ? ArrowDown : Minus;
  const tone = difference > 0 ? "up" : difference < 0 ? "down" : "flat";
  const value = difference > 0 ? `+${difference}` : String(difference);
  const source = `Önceki atış: ${previous.score} · ${previous.weekKey}`;

  return (
    <span className="difference-slot">
      <span
        className={`score-difference ${tone}`}
        role="img"
        title={source}
        aria-label={`Puan farkı: ${value}. ${source}`}
      >
        <Icon size={12} aria-hidden="true" strokeWidth={2.5} />
        {value}
      </span>
    </span>
  );
}

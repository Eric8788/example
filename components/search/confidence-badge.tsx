import type { Confidence } from "@/lib/queries/types";

export function ConfidenceBadge({ confidence }: { confidence: Confidence | string }) {
  return <span className={`badge ${confidence}`}>{confidence}</span>;
}

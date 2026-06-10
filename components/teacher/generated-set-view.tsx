"use client";

import { Download, ExternalLink, Eye, RefreshCw } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import type { QuestionRow } from "@/lib/queries/types";
import type { TeacherGeneratedQuestion, TeacherGeneratedSet } from "@/lib/teacher-workflow";

type SourcePreview = {
  question: QuestionRow;
  kind: "qp" | "ms";
};

type DistributionLevel = "chapter" | "subchapter";

type DistributionRow = {
  key: string;
  label: string;
  topic: string;
  historicalMarks: number;
  historicalQuestions: number;
  historicalShare: number;
  targetMarks: number;
  selectedMarks: number;
  selectedQuestions: number;
  color: string;
  targetPct: number;
  selectedPct: number;
  deltaMarks: number;
  draftMarks: number;
  draftPct: number;
  draftDeltaMarks: number;
  childCount: number;
};

const chartColors = ["#0f766e", "#2563eb", "#7c3aed", "#c2410c", "#15803d", "#be123c", "#0369a1", "#a16207", "#4338ca", "#047857", "#b45309", "#0e7490"];

function pctLabel(value: number) {
  return `${value.toFixed(1).replace(/\.0$/, "")}%`;
}

function compact(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" · ");
}

function firstSection(value: string) {
  return value.split(";").map((item) => item.trim().split(".").slice(0, 2).join(".")).find(Boolean) ?? "";
}

function chapterKey(value: string) {
  return value.split(".")[0] || value;
}

function questionKey(question: QuestionRow) {
  return `${question.paperId}::${question.questionRef}`;
}

function wholeMarks(question: QuestionRow) {
  return Math.round(question.marksTotal);
}

function compareKeys(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function sourcePdfUrl(question: QuestionRow, kind: "qp" | "ms") {
  const page = kind === "qp" ? question.qpPdfPage : question.msPdfPage;
  return `/api/source-pdf?paperId=${encodeURIComponent(question.paperId)}&kind=${kind}#page=${page}`;
}

function recalcPlan(plan: TeacherGeneratedSet, questions: TeacherGeneratedQuestion[]): TeacherGeneratedSet {
  const actualMarks = questions.reduce((sum, item) => sum + wholeMarks(item.question), 0);
  const buckets = plan.buckets.map((bucket) => {
    const bucketQuestions = questions.filter((item) => item.bucketKey === bucket.key);
    return {
      ...bucket,
      selectedMarks: bucketQuestions.reduce((sum, item) => sum + wholeMarks(item.question), 0),
      selectedQuestions: bucketQuestions.length,
    };
  });
  const redistributedTo = buckets
    .filter((bucket) => bucket.targetMarks === 0 && bucket.selectedMarks > 0)
    .map((bucket) => `${bucket.label} (${bucket.selectedMarks} marks)`);
  return {
    ...plan,
    actualMarks,
    actualQuestions: questions.length,
    exactTarget: actualMarks === plan.targetMarks,
    questions,
    buckets,
    shortageAdjustments: buckets
      .filter((bucket) => bucket.targetMarks > 0 && bucket.selectedMarks < bucket.targetMarks)
      .map((bucket) => ({
        bucketKey: bucket.key,
        bucketLabel: bucket.label,
        targetMarks: bucket.targetMarks,
        selectedMarks: bucket.selectedMarks,
        missingMarks: bucket.targetMarks - bucket.selectedMarks,
        redistributedTo,
      })),
  };
}

function makeGeneratedQuestion(current: TeacherGeneratedQuestion, replacement: QuestionRow, existing: TeacherGeneratedQuestion[]): TeacherGeneratedQuestion {
  const used = new Set(existing.map((item) => questionKey(item.question)));
  return {
    ...current,
    key: questionKey(replacement),
    question: replacement,
    replacementCandidates: current.replacementCandidates.filter((candidate) => !used.has(questionKey(candidate))),
  };
}

function donutSegments(values: number[]) {
  const total = values.reduce((sum, value) => sum + value, 0);
  let offset = 0;
  return values.map((value) => {
    const fraction = total > 0 ? value / total : 0;
    const segment = { value, fraction, offset };
    offset += fraction;
    return segment;
  });
}

function targetMarksFromBuckets(buckets: TeacherGeneratedSet["buckets"]) {
  return Object.fromEntries(buckets.map((bucket) => [bucket.key, bucket.targetMarks]));
}

function bucketSource(buckets: TeacherGeneratedSet["buckets"]) {
  const active = buckets.filter((bucket) => bucket.targetMarks > 0 || bucket.selectedMarks > 0);
  return active.length ? active : buckets.filter((bucket) => bucket.historicalMarks > 0);
}

function allocateIntegerMarks<T>(
  items: T[],
  totalMarks: number,
  weightFor: (item: T) => number,
  keyFor: (item: T) => string
) {
  const safeTotal = Math.max(0, Math.round(totalMarks));
  const weightTotal = items.reduce((sum, item) => sum + Math.max(0, weightFor(item)), 0);
  const equalWeight = weightTotal <= 0 ? 1 : 0;
  const base = items.map((item) => {
    const weight = weightTotal > 0 ? Math.max(0, weightFor(item)) : equalWeight;
    const exact = items.length ? (weight / Math.max(weightTotal || items.length, 1)) * safeTotal : 0;
    return {
      key: keyFor(item),
      marks: Math.floor(exact),
      remainder: exact - Math.floor(exact),
    };
  });
  let remaining = safeTotal - base.reduce((sum, item) => sum + item.marks, 0);
  for (const item of [...base].sort((a, b) => b.remainder - a.remainder || compareKeys(a.key, b.key))) {
    if (remaining <= 0) break;
    item.marks += 1;
    remaining -= 1;
  }
  return new Map(base.map((item) => [item.key, item.marks]));
}

function historicalMarksFromBuckets(buckets: TeacherGeneratedSet["buckets"], targetMarks: number) {
  const source = bucketSource(buckets);
  const allocated = allocateIntegerMarks(source, targetMarks, (bucket) => bucket.historicalMarks, (bucket) => bucket.key);
  return Object.fromEntries(buckets.map((bucket) => [bucket.key, allocated.get(bucket.key) ?? 0]));
}

function draftMarksForRow(
  row: Pick<DistributionRow, "key" | "targetMarks">,
  buckets: TeacherGeneratedSet["buckets"],
  draftMarks: Record<string, number>,
  level: DistributionLevel
) {
  if (level === "chapter") {
    return bucketSource(buckets)
      .filter((bucket) => chapterKey(bucket.key) === row.key)
      .reduce((sum, bucket) => sum + (draftMarks[bucket.key] ?? bucket.targetMarks), 0);
  }
  return draftMarks[row.key] ?? row.targetMarks;
}

function applyDraftMarks(
  rows: Array<Omit<DistributionRow, "draftMarks" | "draftPct" | "draftDeltaMarks">>,
  buckets: TeacherGeneratedSet["buckets"],
  draftMarks: Record<string, number>,
  targetMarks: number,
  level: DistributionLevel
): DistributionRow[] {
  return rows.map((row) => {
    const draft = draftMarksForRow(row, buckets, draftMarks, level);
    return {
      ...row,
      draftMarks: draft,
      draftPct: targetMarks > 0 ? (draft / targetMarks) * 100 : 0,
      draftDeltaMarks: draft - row.targetMarks,
    };
  });
}

function draftRatioText(buckets: TeacherGeneratedSet["buckets"], draftMarks: Record<string, number>) {
  return bucketSource(buckets)
    .map((bucket) => ({ key: bucket.key, marks: Math.max(0, Math.round(draftMarks[bucket.key] ?? 0)) }))
    .filter((item) => item.marks > 0)
    .sort((a, b) => compareKeys(a.key, b.key))
    .map((item) => `${item.key}=${item.marks}`)
    .join(", ");
}

function allocationChanged(buckets: TeacherGeneratedSet["buckets"], draftMarks: Record<string, number>) {
  return bucketSource(buckets).some((bucket) => (draftMarks[bucket.key] ?? 0) !== bucket.targetMarks);
}

function rebalanceRows(rows: DistributionRow[], changedKey: string, nextMarks: number, totalMarks: number) {
  const safeTotal = Math.max(0, Math.round(totalMarks));
  const next = Math.max(0, Math.min(safeTotal, Math.round(nextMarks)));
  const others = rows.filter((row) => row.key !== changedKey);
  const allocated = allocateIntegerMarks(
    others,
    safeTotal - next,
    (row) => (row.draftMarks > 0 ? row.draftMarks : row.historicalMarks),
    (row) => row.key
  );
  return new Map(rows.map((row) => [row.key, row.key === changedKey ? next : allocated.get(row.key) ?? 0]));
}

function distributeChapterMarks(
  buckets: TeacherGeneratedSet["buckets"],
  chapterMarks: Map<string, number>,
  previousDraft: Record<string, number>
) {
  const source = bucketSource(buckets);
  const next = { ...previousDraft };
  for (const chapter of [...chapterMarks.keys()]) {
    const chapterBuckets = source.filter((bucket) => chapterKey(bucket.key) === chapter);
    const allocated = allocateIntegerMarks(chapterBuckets, chapterMarks.get(chapter) ?? 0, (bucket) => bucket.historicalMarks, (bucket) => bucket.key);
    for (const bucket of chapterBuckets) {
      next[bucket.key] = allocated.get(bucket.key) ?? 0;
    }
  }
  return next;
}

function replaceDraftRows(
  previousDraft: Record<string, number>,
  rows: DistributionRow[],
  nextMarks: Map<string, number>
) {
  const next = { ...previousDraft };
  for (const row of rows) {
    next[row.key] = nextMarks.get(row.key) ?? 0;
  }
  return next;
}

function DistributionDonut({
  rows,
  totalMarks,
  onSelect,
  activeKey,
  onHover,
  onLeave,
}: {
  rows: Array<{ key: string; label: string; draftMarks: number; color: string }>;
  totalMarks: number;
  onSelect?: (key: string) => void;
  activeKey: string | null;
  onHover: (key: string) => void;
  onLeave: () => void;
}) {
  const radius = 78;
  const circumference = 2 * Math.PI * radius;
  const segments = donutSegments(rows.map((row) => row.draftMarks));

  return (
    <svg className="donut-chart" viewBox="0 0 220 220" role="img" aria-label="Target mark distribution by subchapter">
      <circle cx="110" cy="110" r={radius} fill="none" stroke="var(--panel-soft)" strokeWidth="28" />
      {segments.map((segment, index) => {
        const row = rows[index];
        const active = activeKey === row?.key;
        const muted = Boolean(activeKey && row && activeKey !== row.key);
        return (
          <circle
            cx="110"
            cy="110"
            fill="none"
            key={row?.key ?? index}
            r={radius}
            stroke={row?.color ?? "#0f766e"}
            strokeDasharray={`${segment.fraction * circumference} ${circumference}`}
            strokeDashoffset={-segment.offset * circumference}
            strokeLinecap={segment.fraction > 0.045 ? "round" : "butt"}
            strokeWidth={active ? "32" : "28"}
            transform="rotate(-90 110 110)"
            className={`donut-segment ${onSelect ? "clickable-segment" : ""} ${active ? "active" : ""} ${muted ? "muted" : ""}`}
            onClick={onSelect && row ? () => onSelect(row.key) : undefined}
            onMouseEnter={row ? () => onHover(row.key) : undefined}
            onMouseLeave={onLeave}
          />
        );
      })}
      <text className="donut-total" textAnchor="middle" x="110" y="104">{totalMarks}</text>
      <text className="donut-caption" textAnchor="middle" x="110" y="128">marks</text>
    </svg>
  );
}

function buildDistributionRows(
  buckets: TeacherGeneratedSet["buckets"],
  targetMarks: number,
  actualMarks: number,
  level: DistributionLevel,
  focusedChapter: string | null
): DistributionRow[] {
  const source = buckets.filter((bucket) => bucket.targetMarks > 0 || bucket.selectedMarks > 0);
  const rows =
    level === "chapter"
      ? buildChapterRows(source)
      : source
          .filter((bucket) => !focusedChapter || chapterKey(bucket.key) === focusedChapter)
          .map((bucket) => ({
            key: bucket.key,
            label: bucket.label,
            topic: bucket.topic,
            historicalMarks: bucket.historicalMarks,
            historicalQuestions: bucket.historicalQuestions,
            historicalShare: bucket.historicalShare,
            targetMarks: bucket.targetMarks,
            selectedMarks: bucket.selectedMarks,
            selectedQuestions: bucket.selectedQuestions,
            childCount: 0,
          }));

  return rows.map((row, index) => ({
    ...row,
    color: chartColors[index % chartColors.length],
    targetPct: targetMarks > 0 ? (row.targetMarks / targetMarks) * 100 : 0,
    selectedPct: actualMarks > 0 ? (row.selectedMarks / actualMarks) * 100 : 0,
    deltaMarks: row.selectedMarks - row.targetMarks,
    draftMarks: row.targetMarks,
    draftPct: targetMarks > 0 ? (row.targetMarks / targetMarks) * 100 : 0,
    draftDeltaMarks: 0,
  }));
}

function buildChapterRows(buckets: TeacherGeneratedSet["buckets"]) {
  const map = new Map<string, Omit<DistributionRow, "color" | "targetPct" | "selectedPct" | "deltaMarks" | "draftMarks" | "draftPct" | "draftDeltaMarks">>();
  const historicalTotal = buckets.reduce((sum, bucket) => sum + bucket.historicalMarks, 0);
  for (const bucket of buckets) {
    const key = chapterKey(bucket.key);
    const current = map.get(key) ?? {
      key,
      label: bucket.topic || `Chapter ${key}`,
      topic: bucket.topic || `Chapter ${key}`,
      historicalMarks: 0,
      historicalQuestions: 0,
      historicalShare: 0,
      targetMarks: 0,
      selectedMarks: 0,
      selectedQuestions: 0,
      childCount: 0,
    };
    current.historicalMarks += bucket.historicalMarks;
    current.historicalQuestions += bucket.historicalQuestions;
    current.targetMarks += bucket.targetMarks;
    current.selectedMarks += bucket.selectedMarks;
    current.selectedQuestions += bucket.selectedQuestions;
    current.childCount += 1;
    map.set(key, current);
  }
  return [...map.values()]
    .map((row) => ({
      ...row,
      historicalShare: historicalTotal > 0 ? (row.historicalMarks / historicalTotal) * 100 : 0,
    }))
    .sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true, sensitivity: "base" }));
}

function deltaLabel(value: number) {
  if (value > 0) return `+${value}`;
  return String(value);
}

function DistributionComparisonBars({
  rows,
  level,
  onDrill,
  activeKey,
  onHover,
  onLeave,
}: {
  rows: DistributionRow[];
  level: DistributionLevel;
  onDrill: (key: string) => void;
  activeKey: string | null;
  onHover: (key: string) => void;
  onLeave: () => void;
}) {
  return (
    <div className="distribution-bars">
      {rows.map((row) => {
        const maxPct = Math.max(row.historicalShare, row.draftPct, row.selectedPct, 1);
        const delta = row.selectedMarks - row.draftMarks;
        const deltaClass = delta === 0 ? "neutral" : delta > 0 ? "over" : "under";
        const targetChanged = row.draftMarks !== row.targetMarks;
        return (
          <button
            className={`distribution-bar-row ${activeKey === row.key ? "active" : ""}`}
            key={row.key}
            type="button"
            onClick={() => level === "chapter" && onDrill(row.key)}
            onMouseEnter={() => onHover(row.key)}
            onMouseLeave={onLeave}
          >
            <div className="distribution-bar-heading">
              <span className="legend-swatch" style={{ background: row.color }} />
              <strong>{row.label}</strong>
              <span className={`delta-pill ${deltaClass}`}>{deltaLabel(delta)} marks</span>
            </div>
            <div className="distribution-bar-meta">
              <span>{level === "chapter" ? `${row.childCount} 小章节` : row.topic}</span>
              <span>
                往年 {pctLabel(row.historicalShare)} · 待应用 {row.draftMarks} ({pctLabel(row.draftPct)}) · 当前 {row.selectedMarks} ({pctLabel(row.selectedPct)})
                {targetChanged ? ` · 原目标 ${row.targetMarks}` : ""}
              </span>
            </div>
            <div className="compare-bars" aria-hidden="true">
              <div className="compare-track historical"><span style={{ width: `${Math.min((row.historicalShare / maxPct) * 100, 100)}%` }} /></div>
              <div className="compare-track target"><span style={{ width: `${Math.min((row.draftPct / maxPct) * 100, 100)}%` }} /></div>
              <div className="compare-track selected"><span style={{ width: `${Math.min((row.selectedPct / maxPct) * 100, 100)}%` }} /></div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function DistributionRatioAllocator({
  rows,
  totalMarks,
  dirty,
  activeKey,
  onHover,
  onLeave,
  onChange,
  onResetCurrent,
  onResetHistorical,
  onApply,
}: {
  rows: DistributionRow[];
  totalMarks: number;
  dirty: boolean;
  activeKey: string | null;
  onHover: (key: string) => void;
  onLeave: () => void;
  onChange: (key: string, marks: number) => void;
  onResetCurrent: () => void;
  onResetHistorical: () => void;
  onApply: () => void;
}) {
  const viewTotal = rows.reduce((sum, row) => sum + row.draftMarks, 0);
  const maxForRow = Math.max(viewTotal, 0);

  return (
    <div className="ratio-allocator">
      <div className="ratio-allocator-header">
        <div>
          <p className="eyebrow">比例分配器</p>
          <h3>{viewTotal} / {totalMarks} marks</h3>
          <p className="muted small-note">{dirty ? "比例已调整，应用后重新组卷" : "当前使用已生成目标比例"}</p>
        </div>
        <div className="toolbar compact-toolbar">
          <button className="button secondary mini-button" type="button" onClick={onResetHistorical}>恢复历史比例</button>
          <button className="button secondary mini-button" type="button" onClick={onResetCurrent}>恢复当前生成</button>
          <button className="button mini-button" type="button" onClick={onApply} disabled={!rows.length}>应用比例并重新生成</button>
        </div>
      </div>
      <div className="ratio-allocator-list">
        {rows.map((row) => {
          const inputId = `ratio-${row.key.replace(/[^a-z0-9_-]/gi, "-")}`;
          const targetChanged = row.draftMarks !== row.targetMarks;
          return (
            <div
              className={`ratio-row ${activeKey === row.key ? "active" : ""}`}
              key={row.key}
              onMouseEnter={() => onHover(row.key)}
              onMouseLeave={onLeave}
            >
              <label htmlFor={inputId}>
                <span>
                  <strong>{row.label}</strong>
                  <small>{pctLabel(row.draftPct)} · 已生成 {row.targetMarks} marks{targetChanged ? ` · 改为 ${row.draftMarks}` : ""}</small>
                </span>
                <input
                  aria-label={`${row.label} target marks`}
                  className="ratio-number"
                  inputMode="numeric"
                  max={maxForRow}
                  min={0}
                  onChange={(event) => onChange(row.key, Number(event.target.value))}
                  type="number"
                  value={row.draftMarks}
                />
              </label>
              <input
                className="ratio-range"
                id={inputId}
                max={maxForRow}
                min={0}
                onChange={(event) => onChange(row.key, Number(event.target.value))}
                style={{ accentColor: row.color }}
                type="range"
                value={row.draftMarks}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GeneratedSetView({
  plan,
  exportPath,
}: {
  plan: TeacherGeneratedSet;
  exportPath: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [questions, setQuestions] = useState(plan.questions);
  const [distributionLevel, setDistributionLevel] = useState<DistributionLevel>("chapter");
  const [focusedChapter, setFocusedChapter] = useState<string | null>(null);
  const [hoveredDistributionKey, setHoveredDistributionKey] = useState<string | null>(null);
  const [draftMarks, setDraftMarks] = useState<Record<string, number>>(() => targetMarksFromBuckets(plan.buckets));
  const [preview, setPreview] = useState<SourcePreview | null>(() => {
    const first = plan.questions[0]?.question;
    return first ? { question: first, kind: "qp" } : null;
  });

  const livePlan = useMemo(() => recalcPlan(plan, questions), [plan, questions]);
  const selectedKeys = useMemo(() => new Set(questions.map((item) => questionKey(item.question))), [questions]);
  const previewUrl = preview ? sourcePdfUrl(preview.question, preview.kind) : "";
  const subchapterRows = useMemo(
    () => applyDraftMarks(buildDistributionRows(livePlan.buckets, livePlan.targetMarks, livePlan.actualMarks, "subchapter", null), livePlan.buckets, draftMarks, livePlan.targetMarks, "subchapter"),
    [draftMarks, livePlan]
  );
  const chartRows = useMemo(
    () => applyDraftMarks(
      buildDistributionRows(livePlan.buckets, livePlan.targetMarks, livePlan.actualMarks, distributionLevel, focusedChapter),
      livePlan.buckets,
      draftMarks,
      livePlan.targetMarks,
      distributionLevel
    ),
    [distributionLevel, draftMarks, focusedChapter, livePlan]
  );
  const focusedChapterLabel = useMemo(
    () => buildDistributionRows(livePlan.buckets, livePlan.targetMarks, livePlan.actualMarks, "chapter", null).find((row) => row.key === focusedChapter)?.label,
    [focusedChapter, livePlan]
  );
  const allocatorDirty = useMemo(() => allocationChanged(livePlan.buckets, draftMarks), [draftMarks, livePlan.buckets]);
  const activeDistributionKey = hoveredDistributionKey && chartRows.some((row) => row.key === hoveredDistributionKey) ? hoveredDistributionKey : null;

  function drillDistribution(key: string) {
    setFocusedChapter(key);
    setDistributionLevel("subchapter");
    setHoveredDistributionKey(null);
  }

  function resetDistribution() {
    setFocusedChapter(null);
    setDistributionLevel("chapter");
    setHoveredDistributionKey(null);
  }

  function showAllSubchapters() {
    setFocusedChapter(null);
    setDistributionLevel("subchapter");
    setHoveredDistributionKey(null);
  }

  function showChapters() {
    setFocusedChapter(null);
    setDistributionLevel("chapter");
    setHoveredDistributionKey(null);
  }

  function changeAllocation(key: string, marks: number) {
    setDraftMarks((current) => {
      const viewTargetMarks = chartRows.reduce((sum, row) => sum + row.draftMarks, 0);
      const nextRowMarks = rebalanceRows(chartRows, key, marks, viewTargetMarks);
      if (distributionLevel === "chapter") {
        return distributeChapterMarks(livePlan.buckets, nextRowMarks, current);
      }
      return replaceDraftRows(current, chartRows, nextRowMarks);
    });
  }

  function resetAllocationToCurrent() {
    setDraftMarks(targetMarksFromBuckets(livePlan.buckets));
  }

  function resetAllocationToHistorical() {
    setDraftMarks(historicalMarksFromBuckets(livePlan.buckets, livePlan.targetMarks));
  }

  function applyAllocation() {
    const params = new URLSearchParams(searchParams.toString());
    params.set("paperType", livePlan.paperType);
    params.set("targetMarks", String(livePlan.targetMarks));
    params.set("ratioText", draftRatioText(livePlan.buckets, draftMarks));
    router.push(`${pathname}?${params.toString()}`);
  }

  function replaceQuestion(index: number, replacement: QuestionRow) {
    setQuestions((current) => {
      const currentItem = current[index];
      if (currentItem) {
        setPreview((active) => (active && questionKey(active.question) === questionKey(currentItem.question) ? { ...active, question: replacement } : active));
      }
      return current.map((item, itemIndex) => (itemIndex === index ? makeGeneratedQuestion(item, replacement, current) : item));
    });
  }

  return (
    <div className="page-stack">
      <section className="grid grid-4">
        <div className="panel panel-pad metric">
          <span className="eyebrow">目标分</span>
          <strong className="metric-value">{livePlan.targetMarks}</strong>
          <span className="muted">marks</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">当前生成</span>
          <strong className="metric-value">{livePlan.actualMarks}</strong>
          <span className="muted">{livePlan.exactTarget ? "刚好达标" : "需要检查偏差"} · {livePlan.actualQuestions} 题</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">默认排除</span>
          <strong className="metric-value">{livePlan.excludedSummary.excludedTotal}</strong>
          <span className="muted">review / low confidence / mismatch</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">模式</span>
          <strong className="metric-value metric-text">{livePlan.mode === "paper" ? "出卷子" : "出作业"}</strong>
          <span className="muted">{livePlan.paperType === "paper1" ? "Paper 1" : "Paper 2"}</span>
        </div>
      </section>

      <section className="panel panel-pad page-stack">
        <div>
          <p className="eyebrow">导出包</p>
          <h2>Excel + QP/MS 原始页 PDF</h2>
          <p className="muted">PDF 第一页是目录，后面复制原卷整页；Excel 包含题目摘要和 QP/MS 页文本用于核对。</p>
        </div>
        <form className="toolbar" action={exportPath} method="post">
          <input type="hidden" name="payload" value={JSON.stringify(livePlan)} />
          <button className="button" type="submit"><Download aria-hidden="true" size={17} /> 导出 zip</button>
        </form>
      </section>

      {livePlan.warnings.length ? (
        <section className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">生成提醒</p>
            <h2>导出前请检查</h2>
          </div>
          <div className="grid">
            {livePlan.warnings.map((warning) => <div className="callout" key={warning}>{warning}</div>)}
          </div>
        </section>
      ) : null}

      <section className="grid grid-2 planner-layout">
        <div className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">分值分布</p>
            <h2>目标 vs 当前选中</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>子章节</th>
                  <th>历史占比</th>
                  <th>目标</th>
                  <th>当前</th>
                </tr>
              </thead>
              <tbody>
                {subchapterRows.map((bucket) => (
                  <tr key={bucket.key}>
                    <td>
                      <strong>{bucket.label}</strong>
                      <p className="muted small-note">{bucket.topic}</p>
                    </td>
                    <td>{pctLabel(bucket.historicalShare)} · {bucket.historicalMarks.toFixed(1)} marks</td>
                    <td>
                      {bucket.draftMarks}
                      {bucket.draftMarks !== bucket.targetMarks ? <p className="muted small-note">原目标 {bucket.targetMarks}</p> : null}
                    </td>
                    <td>
                      <strong>{bucket.selectedMarks}</strong>
                      <p className="muted small-note">{bucket.selectedQuestions} 题</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel panel-pad page-stack">
          <div className="distribution-panel-header">
            <div>
              <p className="eyebrow">75 marks distribution</p>
              <h2>{distributionLevel === "chapter" ? "大章节总览" : focusedChapterLabel ? `${focusedChapterLabel} · 小章节明细` : "全部小章节明细"}</h2>
              <p className="muted small-note">环图看组成，横条对比往年比例、目标分和当前选中。</p>
            </div>
            <div className="toolbar compact-toolbar">
              <button className={`button secondary mini-button ${distributionLevel === "chapter" ? "active-button" : ""}`} type="button" onClick={showChapters}>大章节</button>
              <button className={`button secondary mini-button ${distributionLevel === "subchapter" && !focusedChapter ? "active-button" : ""}`} type="button" onClick={showAllSubchapters}>小章节</button>
              {distributionLevel === "subchapter" && focusedChapter ? (
                <button className="button secondary mini-button" type="button" onClick={resetDistribution}>返回全部章节</button>
              ) : null}
            </div>
          </div>
          <div className="distribution-chart-grid">
            <div className="distribution-visual-column">
              <DistributionDonut
                activeKey={activeDistributionKey}
                onHover={setHoveredDistributionKey}
                onLeave={() => setHoveredDistributionKey(null)}
                rows={chartRows}
                totalMarks={livePlan.targetMarks}
                onSelect={distributionLevel === "chapter" ? drillDistribution : undefined}
              />
              <DistributionRatioAllocator
                activeKey={activeDistributionKey}
                dirty={allocatorDirty}
                onApply={applyAllocation}
                onChange={changeAllocation}
                onHover={setHoveredDistributionKey}
                onLeave={() => setHoveredDistributionKey(null)}
                onResetCurrent={resetAllocationToCurrent}
                onResetHistorical={resetAllocationToHistorical}
                rows={chartRows}
                totalMarks={livePlan.targetMarks}
              />
            </div>
            <DistributionComparisonBars
              activeKey={activeDistributionKey}
              onDrill={drillDistribution}
              onHover={setHoveredDistributionKey}
              onLeave={() => setHoveredDistributionKey(null)}
              rows={chartRows}
              level={distributionLevel}
            />
          </div>
          {livePlan.shortageAdjustments.length ? (
            <div className="callout">
              {livePlan.shortageAdjustments.length} 个小章节题量不足，系统已用同 Paper 可用题补足；具体缺口已写入导出 Excel 的 Warnings。
            </div>
          ) : null}
        </div>
      </section>

      <section className="paper-preview-workspace">
        <div className="panel panel-pad page-stack question-picker-panel">
          <div>
            <p className="eyebrow">预览与一键替换</p>
            <h2>{livePlan.actualQuestions} 题 · {livePlan.actualMarks} marks</h2>
            <p className="muted">左边选题，右边同步显示对应 QP/MS 原页位置。</p>
          </div>
          <div className="question-picker-list">
            {questions.map((item, index) => {
              const candidates = item.replacementCandidates.filter((candidate) => !selectedKeys.has(questionKey(candidate)));
              const active = preview ? questionKey(preview.question) === questionKey(item.question) : false;
              return (
                <article className={`question-picker-card ${active ? "active" : ""}`} key={`${item.key}-${index}`}>
                  <div className="question-picker-top">
                    <span className="badge mono">#{index + 1}</span>
                    <strong>{item.question.paperId} · {item.question.questionRef}</strong>
                    <span className="badge">{item.question.marksTotal} marks</span>
                  </div>
                  <div className="question-picker-meta">
                    <span className="mono">{firstSection(item.question.syllabusRefs)}</span>
                    <span>{compact(item.question.subtopic)}</span>
                  </div>
                  <p className="question-picker-kp">{compact(item.question.knowledgePointCn)}</p>
                  <p className="muted small-note">{item.question.evidence}</p>
                  <div className="toolbar compact-toolbar">
                    <button className="button secondary mini-button" type="button" onClick={() => setPreview({ question: item.question, kind: "qp" })}>
                      <Eye aria-hidden="true" size={14} />
                      QP p{item.question.qpPdfPage}
                    </button>
                    <button className="button secondary mini-button" type="button" onClick={() => setPreview({ question: item.question, kind: "ms" })}>
                      <Eye aria-hidden="true" size={14} />
                      MS p{item.question.msPdfPage}
                    </button>
                  </div>
                  <div className="replacement-strip">
                    {candidates.length ? candidates.slice(0, 4).map((candidate) => (
                      <div className="replacement-card" key={questionKey(candidate)}>
                        <div>
                          <strong>{candidate.paperId} {candidate.questionRef}</strong>
                          <span className="muted"> · {candidate.marksTotal} marks</span>
                        </div>
                        <div className="replacement-actions">
                          <button className="button secondary mini-button" type="button" onClick={() => setPreview({ question: candidate, kind: "qp" })}>
                            <Eye aria-hidden="true" size={14} />
                            QP p{candidate.qpPdfPage}
                          </button>
                          <button className="button secondary mini-button" type="button" onClick={() => setPreview({ question: candidate, kind: "ms" })}>
                            <Eye aria-hidden="true" size={14} />
                            MS p{candidate.msPdfPage}
                          </button>
                          <button className="button mini-button" type="button" onClick={() => replaceQuestion(index, candidate)}>
                            <RefreshCw aria-hidden="true" size={14} />
                            替换
                          </button>
                        </div>
                      </div>
                    )) : <span className="muted small-note">没有接近候选</span>}
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="panel panel-pad page-stack pdf-side-panel">
          {preview ? (
            <>
              <div className="pdf-preview-header">
                <div>
                  <p className="eyebrow">PDF 原页位置</p>
                  <h2>
                    {preview.question.paperId} {preview.question.questionRef} · {preview.kind === "qp" ? "QP" : "MS"} p
                    {preview.kind === "qp" ? preview.question.qpPdfPage : preview.question.msPdfPage}
                  </h2>
                  <p className="muted">原始 PDF 整页预览，不做题目级裁切。</p>
                </div>
                <a className="button secondary mini-button" href={previewUrl} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden="true" size={14} />
                  新窗口
                </a>
              </div>
              <iframe className="pdf-preview-frame" src={previewUrl} title="Source PDF preview" />
            </>
          ) : (
            <div className="callout">选择左侧题目的 QP 或 MS 查看 PDF 原页。</div>
          )}
        </div>
      </section>
    </div>
  );
}

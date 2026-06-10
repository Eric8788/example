"use client";

import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import type { QuestionRow } from "@/lib/queries/types";
import { ConfidenceBadge } from "@/components/search/confidence-badge";

type SortKey = "section" | "paper" | "question" | "marks" | "chapter" | "confidence" | "review";
type SortDirection = "asc" | "desc";
type GroupKey = "section" | "chapter" | "paper" | "none";

const sortLabels: Record<SortKey, string> = {
  section: "子章节",
  paper: "Paper",
  question: "题号",
  marks: "分值",
  chapter: "章节",
  confidence: "Confidence",
  review: "Review",
};

function compactText(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .join(" · ");
}

function normalizeSection(value?: string) {
  return value
    ?.trim()
    .split(".")
    .slice(0, 2)
    .join(".");
}

function sectionRefs(question: QuestionRow) {
  return question.syllabusRefs
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean);
}

function firstSection(question: QuestionRow, preferredSection?: string) {
  const normalizedPreferred = normalizeSection(preferredSection);
  const refs = sectionRefs(question);
  const preferredRef = normalizedPreferred
    ? refs.find((ref) => ref === normalizedPreferred || ref.startsWith(`${normalizedPreferred}.`))
    : undefined;
  const ref = preferredRef ?? refs[0];
  return ref ? ref.split(".").slice(0, 2).join(".") : "";
}

function sectionLabel(question: QuestionRow, preferredSection?: string) {
  const section = firstSection(question, preferredSection);
  const subtopic = question.subtopic
    .split(",")
    .map((item) => item.trim())
    .find((item) => section && item.startsWith(section));
  return subtopic || section || "No section";
}

function firstTopic(question: QuestionRow) {
  return question.topic.split(",").map((item) => item.trim()).find(Boolean) || "No chapter";
}

function questionNumber(value: string) {
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : 0;
}

function compareNatural(a: string, b: string) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function compareQuestions(a: QuestionRow, b: QuestionRow, sortKey: SortKey, preferredSection?: string) {
  if (sortKey === "section") return compareNatural(sectionLabel(a, preferredSection), sectionLabel(b, preferredSection));
  if (sortKey === "paper") return compareNatural(a.paperId, b.paperId);
  if (sortKey === "question") return questionNumber(a.questionRef) - questionNumber(b.questionRef) || compareNatural(a.questionRef, b.questionRef);
  if (sortKey === "marks") return a.marksTotal - b.marksTotal;
  if (sortKey === "chapter") return compareNatural(firstTopic(a), firstTopic(b));
  if (sortKey === "confidence") return compareNatural(a.confidence, b.confidence);
  return a.needsReview - b.needsReview;
}

function groupLabel(question: QuestionRow, groupKey: GroupKey, preferredSection?: string) {
  if (groupKey === "section") return sectionLabel(question, preferredSection);
  if (groupKey === "chapter") return firstTopic(question);
  if (groupKey === "paper") return question.paperId;
  return "";
}

function SortButton({
  label,
  sortKey,
  activeKey,
  direction,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  direction: SortDirection;
  onSort: (key: SortKey) => void;
}) {
  const active = sortKey === activeKey;
  const Icon = active ? (direction === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
  return (
    <button className="sort-button" type="button" onClick={() => onSort(sortKey)} aria-label={`Sort by ${label}`}>
      {label}
      <Icon aria-hidden="true" size={14} />
    </button>
  );
}

export function QuestionTable({
  questions,
  activeSyllabusRef,
  initialSortKey = "section",
  initialSortDirection = "asc",
  initialGroupKey = "section",
}: {
  questions: QuestionRow[];
  activeSyllabusRef?: string;
  initialSortKey?: SortKey;
  initialSortDirection?: SortDirection;
  initialGroupKey?: GroupKey;
}) {
  const [sortKey, setSortKey] = useState<SortKey>(initialSortKey);
  const [direction, setDirection] = useState<SortDirection>(initialSortDirection);
  const [groupKey, setGroupKey] = useState<GroupKey>(initialGroupKey);

  const sortedQuestions = useMemo(() => {
    return [...questions].sort((a, b) => {
      const primary = compareQuestions(a, b, sortKey, activeSyllabusRef);
      const fallback = compareNatural(a.paperId, b.paperId) || questionNumber(a.questionRef) - questionNumber(b.questionRef);
      const result = primary || fallback;
      return direction === "asc" ? result : -result;
    });
  }, [questions, sortKey, direction, activeSyllabusRef]);

  const grouped = useMemo(() => {
    if (groupKey === "none") return [{ label: "", questions: sortedQuestions }];
    const groups = new Map<string, QuestionRow[]>();
    for (const question of sortedQuestions) {
      const label = groupLabel(question, groupKey, activeSyllabusRef);
      groups.set(label, [...(groups.get(label) ?? []), question]);
    }
    return [...groups.entries()].map(([label, groupQuestions]) => ({ label, questions: groupQuestions }));
  }, [activeSyllabusRef, groupKey, sortedQuestions]);

  function handleSort(nextKey: SortKey) {
    if (nextKey === sortKey) {
      setDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(nextKey);
    setDirection(nextKey === "marks" ? "desc" : "asc");
  }

  return (
    <div className="panel question-table-panel">
      <div className="table-controls">
        <div className="field">
          <label htmlFor="group-results">分组</label>
          <select className="control compact-control" id="group-results" value={groupKey} onChange={(event) => setGroupKey(event.target.value as GroupKey)}>
            <option value="section">子章节</option>
            <option value="chapter">章节</option>
            <option value="paper">Paper</option>
            <option value="none">不分组</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="sort-results">排序</label>
          <select className="control compact-control" id="sort-results" value={sortKey} onChange={(event) => setSortKey(event.target.value as SortKey)}>
            {Object.entries(sortLabels).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
        </div>
        <button className="button secondary" type="button" onClick={() => setDirection((current) => (current === "asc" ? "desc" : "asc"))}>
          {direction === "asc" ? <ArrowUp aria-hidden="true" size={16} /> : <ArrowDown aria-hidden="true" size={16} />}
          {direction === "asc" ? "升序" : "降序"}
        </button>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th><SortButton label="Paper" sortKey="paper" activeKey={sortKey} direction={direction} onSort={handleSort} /></th>
              <th>类型</th>
              <th><SortButton label="题号" sortKey="question" activeKey={sortKey} direction={direction} onSort={handleSort} /></th>
              <th><SortButton label="分值" sortKey="marks" activeKey={sortKey} direction={direction} onSort={handleSort} /></th>
              <th>QP/MS 位置</th>
              <th><SortButton label="章节" sortKey="chapter" activeKey={sortKey} direction={direction} onSort={handleSort} /></th>
              <th><SortButton label="子章节 / 知识点" sortKey="section" activeKey={sortKey} direction={direction} onSort={handleSort} /></th>
              <th><SortButton label="Confidence" sortKey="confidence" activeKey={sortKey} direction={direction} onSort={handleSort} /></th>
              <th><SortButton label="Review" sortKey="review" activeKey={sortKey} direction={direction} onSort={handleSort} /></th>
              <th>题目摘要</th>
            </tr>
          </thead>
          <tbody>
            {grouped.map((group) => (
              <Fragment key={group.label || "all-questions"}>
                {group.label ? (
                  <tr className="group-row" key={`${group.label}-group`}>
                    <td colSpan={10}>
                      <strong>{group.label}</strong>
                      <span className="muted"> · {group.questions.length} questions · {group.questions.reduce((sum, question) => sum + question.marksTotal, 0)} marks</span>
                    </td>
                  </tr>
                ) : null}
                {group.questions.map((question) => (
                  <tr key={`${group.label}-${question.paperId}-${question.questionRef}`}>
                    <td className="mono">
                      <Link href={`/papers?paper=${question.paperId}`}>{question.paperId}</Link>
                    </td>
                    <td>{question.paperType}</td>
                    <td className="mono">{question.questionRef}</td>
                    <td>{question.marksTotal}</td>
                    <td className="mono">
                      QP {question.qpPdfPage} / MS {question.msPdfPage}
                      <p className="muted small-note">{question.qpFile}</p>
                      <p className="muted small-note">{question.msFile}</p>
                    </td>
                    <td className="topic-cell">
                      <strong>{firstTopic(question)}</strong>
                      <p className="muted">{compactText(question.subtopic)}</p>
                    </td>
                    <td className="knowledge-cell">
                      <strong>{compactText(question.knowledgePointCn)}</strong>
                        <p className="muted small-note">子章节: {sectionLabel(question, activeSyllabusRef)}</p>
                      <details className="muted small-note">
                        <summary>数据库 IDs</summary>
                        <span className="mono">
                          {question.allTagIds}
                          {question.primaryTagId ? ` · main: ${question.primaryTagId}` : ""}
                        </span>
                      </details>
                    </td>
                    <td>
                      <ConfidenceBadge confidence={question.confidence} />
                    </td>
                    <td>{question.needsReview ? <span className="badge low">yes</span> : <span className="badge">no</span>}</td>
                    <td className="evidence-cell">{question.evidence}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

import Link from "next/link";
import { BarChart3, FileSearch, ListChecks, ScrollText } from "lucide-react";
import { MetricCard } from "@/components/dashboard/metric-card";
import { getDashboardSummary } from "@/lib/queries/tag-bank";
import { getExcludedSummary, paperRules, teacherFilters } from "@/lib/teacher-workflow";

const defaultYearFrom = 2023;
const defaultYearTo = 2025;

function defaultSummary(paperType: "paper1" | "paper2") {
  return getExcludedSummary(
    teacherFilters({
      paperType,
      yearFrom: defaultYearFrom,
      yearTo: defaultYearTo,
      sourceType: "past_paper",
      limit: 2000,
    })
  );
}

function workflowHref(path: string, paperType: "paper1" | "paper2") {
  const section = paperType === "paper1" ? "3.1" : "8.2";
  if (path === "/build-assignment") {
    return `${path}?paperType=${paperType}&targetMarks=30&yearFrom=${defaultYearFrom}&yearTo=${defaultYearTo}&sections=${paperType === "paper1" ? "3.1,3.2" : "8.1,8.2"}`;
  }
  if (path === "/build-paper") return `${path}?paperType=${paperType}&targetMarks=75&yearFrom=${defaultYearFrom}&yearTo=${defaultYearTo}`;
  if (path === "/find-questions") return `${path}?paperType=${paperType}&yearFrom=${defaultYearFrom}&yearTo=${defaultYearTo}&syllabusRef=${section}`;
  return `${path}?paperType=${paperType}&yearFrom=${defaultYearFrom}&yearTo=${defaultYearTo}`;
}

export default function HomePage() {
  const summary = getDashboardSummary();
  const paper1 = defaultSummary("paper1");
  const paper2 = defaultSummary("paper2");
  const workflows = [
    {
      path: "/find-questions",
      title: "题库检索",
      note: "按 3.1 / 8.2 等子章节、知识点、年份范围查往年题。",
      icon: FileSearch,
    },
    {
      path: "/coverage",
      title: "占比分析",
      note: "统计 2023-2025 真题里章节、子章节、知识点的分值占比。",
      icon: BarChart3,
    },
    {
      path: "/build-assignment",
      title: "出作业",
      note: "按子章节比例和总分生成作业，预览后可一键替换。",
      icon: ListChecks,
    },
    {
      path: "/build-paper",
      title: "出卷子",
      note: "Paper 1 / Paper 2 各自生成 75 分，默认使用历史占比。",
      icon: ScrollText,
    },
  ];

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">0478 面板 v3.0</p>
          <h1>出题、组卷与占比分析数据库系统</h1>
          <p className="muted">
            Paper 1 全链路限制章节 1-6，Paper 2 全链路限制章节 7-10。默认使用 2023-2025 past papers，specimen/sample 只在高级选项中加入。
          </p>
        </div>
      </section>

      <section className="paper-switch">
        {(["paper1", "paper2"] as const).map((paperType) => (
          <div className="paper-tab active" key={paperType}>
            <strong>{paperRules[paperType].label}</strong>
            <span>固定章节范围：{paperRules[paperType].chapters.join(", ")}</span>
          </div>
        ))}
      </section>

      <section className="grid grid-4">
        <MetricCard label="原卷" value={summary.papers} note="已索引 source papers" />
        <MetricCard label="题目" value={summary.questions} note="题库 question rows" />
        <MetricCard label="Paper 1 可用" value={paper1.totalAfterTeacherDefaults} note="2023-2025，章节 1-6" />
        <MetricCard label="Paper 2 可用" value={paper2.totalAfterTeacherDefaults} note="2023-2025，章节 7-10" />
      </section>

      <section className="grid grid-4">
        {workflows.map((item) => {
          const Icon = item.icon;
          return (
            <div className="panel panel-pad workflow-card" key={item.path}>
              <Icon aria-hidden="true" size={22} />
              <strong>{item.title}</strong>
              <span className="muted">{item.note}</span>
              <div className="toolbar">
                <Link className="button secondary mini-button" href={workflowHref(item.path, "paper1")}>Paper 1</Link>
                <Link className="button secondary mini-button" href={workflowHref(item.path, "paper2")}>Paper 2</Link>
              </div>
            </div>
          );
        })}
      </section>

      <section className="grid grid-2">
        {(["paper1", "paper2"] as const).map((paperType) => {
          const item = paperType === "paper1" ? paper1 : paper2;
          return (
            <div className="panel panel-pad page-stack" key={paperType}>
              <div>
                <p className="eyebrow">{paperRules[paperType].label}</p>
                <h2>系统级默认规则</h2>
              </div>
              <div className="stat-line">
                <span>允许章节</span>
                <strong>{paperRules[paperType].chapters.join(", ")}</strong>
              </div>
              <div className="stat-line">
                <span>默认排除</span>
                <strong>{item.excludedTotal}</strong>
              </div>
              <div className="stat-line">
                <span>Review / low confidence / mismatch</span>
                <strong>{item.needsReview} / {item.lowConfidence} / {item.paperSyllabusMismatch}</strong>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

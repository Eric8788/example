import Link from "next/link";
import { Search } from "lucide-react";
import { parseQuestionFilter } from "@/lib/filters";
import { getAnalytics, getFilterOptions } from "@/lib/queries/tag-bank";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type View = "coverage" | "subtopic" | "year" | "paper" | "hotspots";

const views: Array<{ key: View; label: string }> = [
  { key: "coverage", label: "Coverage" },
  { key: "subtopic", label: "Subtopic within topic" },
  { key: "year", label: "Year trend" },
  { key: "paper", label: "Paper mix" },
  { key: "hotspots", label: "Knowledge point hotspots" },
];

function paramsFromObject(object: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(object)) {
    if (Array.isArray(value)) {
      if (value[0]) params.set(key, value[0]);
    } else if (value) {
      params.set(key, value);
    }
  }
  return params;
}

function selectedView(value: string | null): View {
  return value === "subtopic" || value === "year" || value === "paper" || value === "hotspots" ? value : "coverage";
}

function valueFor(row: { questionCount: number; marksTotal: number }, metric: "questions" | "marks") {
  return metric === "marks" ? row.marksTotal : row.questionCount;
}

function pctFor(row: { questionPct: number; marksPct: number }, metric: "questions" | "marks") {
  return metric === "marks" ? row.marksPct : row.questionPct;
}

function metricLabel(metric: "questions" | "marks") {
  return metric === "marks" ? "marks" : "questions";
}

function withParams(params: URLSearchParams, patch: Record<string, string>) {
  const next = new URLSearchParams(params);
  for (const [key, value] of Object.entries(patch)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return `/stats?${next.toString()}`;
}

function maxMetric<T extends { questionCount: number; marksTotal: number }>(rows: T[], metric: "questions" | "marks") {
  return Math.max(1, ...rows.map((row) => valueFor(row, metric)));
}

const chartColors = ["#0f766e", "#2563eb", "#b45309", "#be123c", "#047857", "#7c3aed", "#0891b2", "#ca8a04"];

export default async function StatsPage({ searchParams }: PageProps) {
  const rawParams = paramsFromObject(await searchParams);
  const filters = parseQuestionFilter(rawParams);
  const analytics = getAnalytics(filters);
  const options = getFilterOptions();
  const queryString = rawParams.toString();
  const view = selectedView(rawParams.get("view"));
  const metric = analytics.metric;

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Analytics</p>
          <h1>Coverage statistics by teacher-selected range</h1>
          <p className="muted">Every chart uses the current filter as denominator: {analytics.denominatorLabel}.</p>
        </div>
        <Link className="button secondary" href={`/by-topic${queryString ? `?${queryString}` : ""}`}>Open in By Topic</Link>
      </section>

      <section className="panel panel-pad">
        <form className="filter-grid" action="/stats">
          <input type="hidden" name="view" value={view} />
          <div className="field">
            <label htmlFor="yearFrom">Year from</label>
            <select className="control" id="yearFrom" name="yearFrom" defaultValue={filters.yearFrom ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="yearTo">Year to</label>
            <select className="control" id="yearTo" name="yearTo" defaultValue={filters.yearTo ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="metric">Metric</label>
            <select className="control" id="metric" name="metric" defaultValue={metric}>
              <option value="questions">Question count</option>
              <option value="marks">Marks</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="paperType">Paper type</label>
            <select className="control" id="paperType" name="paperType" defaultValue={filters.paperType ?? ""}>
              <option value="">Any</option>
              <option value="paper1">Paper 1</option>
              <option value="paper2">Paper 2</option>
            </select>
          </div>
          <div className="field wide-field">
            <label htmlFor="topic">Topic</label>
            <select className="control" id="topic" name="topic" defaultValue={filters.topic ?? ""}>
              <option value="">Any topic</option>
              {options.topics.map((topic) => (
                <option key={topic} value={topic}>{topic}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="syllabusRef">Syllabus section</label>
            <input className="control" id="syllabusRef" name="syllabusRef" defaultValue={filters.syllabusRef ?? ""} list="section-options" placeholder="1.3" />
            <datalist id="section-options">
              {options.syllabusSections.map((section) => (
                <option key={section.section} value={section.section}>{section.label}</option>
              ))}
            </datalist>
          </div>
          <div className="toolbar form-actions">
            <button className="button" type="submit"><Search aria-hidden="true" size={17} /> Apply</button>
            <Link className="button secondary" href="/stats">Reset</Link>
          </div>
        </form>
      </section>

      <section className="tabs" aria-label="Analytics views">
        {views.map((item) => (
          <Link className={`tab-link ${view === item.key ? "active" : ""}`} href={withParams(rawParams, { view: item.key })} key={item.key}>
            {item.label}
          </Link>
        ))}
      </section>

      <section className="grid grid-4">
        <div className="panel panel-pad metric">
          <span className="eyebrow">Denominator</span>
          <strong className="metric-value">{metric === "marks" ? analytics.totalMarks : analytics.totalQuestions}</strong>
          <span className="muted">{analytics.denominatorLabel}</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Questions</span>
          <strong className="metric-value">{analytics.totalQuestions}</strong>
          <span className="muted">raw question count</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Marks</span>
          <strong className="metric-value">{analytics.totalMarks}</strong>
          <span className="muted">raw total marks</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">View</span>
          <strong className="metric-value metric-text">{views.find((item) => item.key === view)?.label}</strong>
          <span className="muted">showing {metricLabel(metric)}</span>
        </div>
      </section>

      {view === "coverage" ? <CoverageView analytics={analytics} metric={metric} /> : null}
      {view === "subtopic" ? <SubtopicView analytics={analytics} metric={metric} selectedTopic={filters.topic} /> : null}
      {view === "year" ? <YearTrendView analytics={analytics} metric={metric} /> : null}
      {view === "paper" ? <PaperMixView analytics={analytics} metric={metric} /> : null}
      {view === "hotspots" ? <HotspotsView analytics={analytics} metric={metric} /> : null}
    </div>
  );
}

function CoverageView({ analytics, metric }: { analytics: ReturnType<typeof getAnalytics>; metric: "questions" | "marks" }) {
  const maxTopic = maxMetric(analytics.topics, metric);
  const maxSection = maxMetric(analytics.sections, metric);
  return (
    <div className="page-stack">
      <section className="panel panel-pad page-stack">
        <div>
          <p className="eyebrow">Coverage chart</p>
          <h2>Topic share by {metricLabel(metric)}</h2>
          <p className="muted">Percentages use the current filtered range as the denominator, not the full syllabus.</p>
        </div>
        <DonutWithLegend rows={analytics.topics} metric={metric} label={(row) => row.topic} />
      </section>
      <section className="grid grid-2">
        <DistributionPanel title="Topic share" eyebrow="Coverage table" rows={analytics.topics} metric={metric} max={maxTopic} label={(row) => row.topic} />
        <DistributionPanel title="Section share" eyebrow="Syllabus sections" rows={analytics.sections} metric={metric} max={maxSection} label={(row) => `${row.section} ${row.label}`} />
      </section>
    </div>
  );
}

function SubtopicView({ analytics, metric, selectedTopic }: { analytics: ReturnType<typeof getAnalytics>; metric: "questions" | "marks"; selectedTopic?: string }) {
  const rows = selectedTopic ? analytics.subtopics.filter((row) => row.topic === selectedTopic) : analytics.subtopics;
  return (
    <section className="panel panel-pad page-stack">
      <div>
        <p className="eyebrow">Subtopic within topic</p>
        <h2>{selectedTopic ? selectedTopic : "All subtopics"}</h2>
        <p className="muted">Percentages still use the current full filter range as denominator.</p>
      </div>
      <DistributionRows rows={rows.slice(0, 30)} metric={metric} max={maxMetric(rows, metric)} label={(row) => row.subtopic} note={(row) => row.topic} />
    </section>
  );
}

function YearTrendView({ analytics, metric }: { analytics: ReturnType<typeof getAnalytics>; metric: "questions" | "marks" }) {
  return (
    <section className="panel panel-pad page-stack">
      <div>
        <p className="eyebrow">Year trend</p>
        <h2>Coverage by year</h2>
      </div>
      <DistributionRows rows={analytics.yearTrend} metric={metric} max={maxMetric(analytics.yearTrend, metric)} label={(row) => String(row.year)} />
    </section>
  );
}

function PaperMixView({ analytics, metric }: { analytics: ReturnType<typeof getAnalytics>; metric: "questions" | "marks" }) {
  return (
    <div className="page-stack">
      <section className="grid grid-2">
        <div className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Paper mix chart</p>
            <h2>Paper 1 / Paper 2 by {metricLabel(metric)}</h2>
          </div>
          <DonutWithLegend rows={analytics.paperType} metric={metric} label={(row) => row.paperType} />
        </div>
        <DistributionPanel title="Component mix" eyebrow="Components" rows={analytics.components} metric={metric} max={maxMetric(analytics.components, metric)} label={(row) => `${row.component} (${row.paperType})`} />
      </section>
      <DistributionPanel title="Paper 1 / Paper 2 table" eyebrow="Paper mix" rows={analytics.paperType} metric={metric} max={maxMetric(analytics.paperType, metric)} label={(row) => row.paperType} />
    </div>
  );
}

function HotspotsView({ analytics, metric }: { analytics: ReturnType<typeof getAnalytics>; metric: "questions" | "marks" }) {
  return (
    <section className="panel panel-pad page-stack">
      <div>
        <p className="eyebrow">Knowledge point hotspots</p>
        <h2>Most represented knowledge points</h2>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Knowledge point</th>
              <th>Section</th>
              <th>Questions</th>
              <th>Marks</th>
              <th>Share</th>
            </tr>
          </thead>
          <tbody>
            {analytics.knowledgePoints.slice(0, 40).map((kp) => (
              <tr key={kp.tagId}>
                <td>
                  <Link href={`/knowledge-points?tag=${kp.tagId}`}>{kp.knowledgePointCn}</Link>
                  <details className="muted small-note">
                    <summary>Database ID</summary>
                    <span className="mono">{kp.tagId}</span>
                  </details>
                </td>
                <td>{kp.subtopic}</td>
                <td>{kp.questionCount}</td>
                <td>{kp.marksTotal.toFixed(2)}</td>
                <td>{pctFor(kp, metric)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function DistributionPanel<T extends { questionCount: number; marksTotal: number; questionPct: number; marksPct: number }>({
  title,
  eyebrow,
  rows,
  metric,
  max,
  label,
}: {
  title: string;
  eyebrow: string;
  rows: T[];
  metric: "questions" | "marks";
  max: number;
  label: (row: T) => string;
}) {
  return (
    <section className="panel panel-pad page-stack">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      <DistributionRows rows={rows} metric={metric} max={max} label={label} />
    </section>
  );
}

function DonutWithLegend<T extends { questionCount: number; marksTotal: number; questionPct: number; marksPct: number }>({
  rows,
  metric,
  label,
}: {
  rows: T[];
  metric: "questions" | "marks";
  label: (row: T) => string;
}) {
  const chartRows = rows.filter((row) => valueFor(row, metric) > 0);
  const total = chartRows.reduce((sum, row) => sum + valueFor(row, metric), 0);
  const segments = buildDonutSegments(chartRows, metric, label);

  return (
    <div className="chart-grid">
      <svg className="donut-chart" viewBox="0 0 220 220" role="img" aria-label={`Share by ${metricLabel(metric)}`}>
        <circle cx="110" cy="110" r="74" fill="none" stroke="#eef3f8" strokeWidth="34" />
        {segments.map((segment, index) => (
          <circle
            cx="110"
            cy="110"
            fill="none"
            key={`${segment.label}-${index}`}
            r="74"
            stroke={segment.color}
            strokeDasharray={`${segment.length} ${segment.gap}`}
            strokeDashoffset={segment.offset}
            strokeLinecap="butt"
            strokeWidth="34"
            transform="rotate(-90 110 110)"
          />
        ))}
        <text className="donut-total" x="110" y="104" textAnchor="middle">{Number(total.toFixed(1))}</text>
        <text className="donut-caption" x="110" y="126" textAnchor="middle">{metricLabel(metric)}</text>
      </svg>
      <div className="chart-legend">
        {segments.map((segment) => (
          <div className="legend-row" key={segment.label}>
            <span className="legend-swatch" style={{ background: segment.color }} />
            <strong>{segment.label}</strong>
            <span className="muted">{segment.pct}% · {segment.value.toFixed(1).replace(/\.0$/, "")} {metricLabel(metric)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function buildDonutSegments<T extends { questionCount: number; marksTotal: number; questionPct: number; marksPct: number }>(rows: T[], metric: "questions" | "marks", label: (row: T) => string) {
  const circumference = 2 * Math.PI * 74;
  const total = rows.reduce((sum, row) => sum + valueFor(row, metric), 0);
  let offset = 0;

  return rows.map((row, index) => {
    const value = valueFor(row, metric);
    const pct = total > 0 ? (value / total) * 100 : 0;
    const length = (pct / 100) * circumference;
    const segment = {
      label: label(row),
      value,
      pct: Number(pct.toFixed(1)),
      color: chartColors[index % chartColors.length],
      length,
      gap: circumference - length,
      offset: -offset,
    };
    offset += length;
    return segment;
  });
}

function DistributionRows<T extends { questionCount: number; marksTotal: number; questionPct: number; marksPct: number }>({
  rows,
  metric,
  max,
  label,
  note,
}: {
  rows: T[];
  metric: "questions" | "marks";
  max: number;
  label: (row: T) => string;
  note?: (row: T) => string;
}) {
  return (
    <div className="grid">
      {rows.map((row) => {
        const value = valueFor(row, metric);
        const pct = pctFor(row, metric);
        return (
          <div className="topic-row" key={`${label(row)}-${value}`}>
            <div className="topic-row-text">
              <strong>{label(row)}</strong>
              <p className="muted">
                {note ? `${note(row)} · ` : ""}
                {row.questionCount} questions · {row.marksTotal.toFixed(2)} marks · {pct}% of current range
              </p>
            </div>
            <div className="bar" aria-label={`${label(row)} ${metricLabel(metric)}`}>
              <span style={{ width: `${(value / max) * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

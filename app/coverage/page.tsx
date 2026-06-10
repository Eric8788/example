import Link from "next/link";
import { Search } from "lucide-react";
import {
  getTeacherCoverage,
  getTeacherFilterOptions,
  paramsFromObject,
  paperRules,
  parseTeacherQuestionFilters,
} from "@/lib/teacher-workflow";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function pctLabel(value: number) {
  return `${value.toFixed(1).replace(/\.0$/, "")}%`;
}

function marksLabel(value: number) {
  return Number(value.toFixed(2));
}

export default async function CoveragePage({ searchParams }: PageProps) {
  const rawParams = paramsFromObject(await searchParams);
  if (!rawParams.has("paperType")) rawParams.set("paperType", "paper1");
  if (!rawParams.has("yearFrom")) rawParams.set("yearFrom", "2023");
  if (!rawParams.has("yearTo")) rawParams.set("yearTo", "2025");
  const filters = parseTeacherQuestionFilters(rawParams);
  const paperType = filters.paperType ?? "paper1";
  const options = getTeacherFilterOptions(paperType);
  const coverage = getTeacherCoverage(filters);
  const topSection = coverage.sections[0];

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Coverage Analytics</p>
          <h1>占比分析：章节、子章节、知识点分值分布</h1>
          <p className="muted">
            默认统计 2023-2025 past papers。多知识点题目按 weighted marks 拆分，避免重复计分；Paper 1 和 Paper 2 永远分开分析。
          </p>
        </div>
      </section>

      <section className="paper-switch">
        {(["paper1", "paper2"] as const).map((item) => (
          <Link className={`paper-tab ${paperType === item ? "active" : ""}`} href={`/coverage?paperType=${item}&yearFrom=${filters.yearFrom ?? 2023}&yearTo=${filters.yearTo ?? 2025}`} key={item}>
            <strong>{paperRules[item].label}</strong>
            <span>章节 {paperRules[item].chapters.join("-")}</span>
          </Link>
        ))}
      </section>

      <section className="panel panel-pad page-stack">
        <form className="filter-grid teacher-filter" action="/coverage">
          <input type="hidden" name="paperType" value={paperType} />
          <div className="field">
            <label htmlFor="yearFrom">年份起</label>
            <select className="control" id="yearFrom" name="yearFrom" defaultValue={filters.yearFrom ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="yearTo">年份止</label>
            <select className="control" id="yearTo" name="yearTo" defaultValue={filters.yearTo ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="syllabusRef">聚焦子章节</label>
            <input className="control" id="syllabusRef" name="syllabusRef" defaultValue={filters.syllabusRef ?? ""} list="section-options" placeholder={paperType === "paper1" ? "3.1" : "8.2"} />
            <datalist id="section-options">
              {options.syllabusSections.map((section) => <option key={section.section} value={section.section}>{section.label}</option>)}
            </datalist>
          </div>
          <label className="check-field">
            <input type="checkbox" name="includeSpecimen" defaultChecked={!filters.sourceType} />
            包含 specimen/sample
          </label>
          <label className="check-field">
            <input type="checkbox" name="includeReview" defaultChecked={!filters.excludeReview} />
            包含 review rows
          </label>
          <div className="toolbar form-actions">
            <button className="button" type="submit"><Search aria-hidden="true" size={17} /> 分析</button>
            <Link className="button secondary" href={`/coverage?paperType=${paperType}&yearFrom=2023&yearTo=2025`}>重置</Link>
          </div>
        </form>
      </section>

      <section className="grid grid-4">
        <div className="panel panel-pad metric">
          <span className="eyebrow">题目数</span>
          <strong className="metric-value">{coverage.totalQuestions}</strong>
          <span className="muted">当前 Paper 范围内</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">原题总分</span>
          <strong className="metric-value">{marksLabel(coverage.totalMarks)}</strong>
          <span className="muted">whole question marks</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">加权分值</span>
          <strong className="metric-value">{marksLabel(coverage.weightedSectionTotal)}</strong>
          <span className="muted">占比分母</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">最高子章节</span>
          <strong className="metric-value metric-text">{topSection?.section ?? "None"}</strong>
          <span className="muted">{topSection ? `${pctLabel(topSection.marksPct)} · ${marksLabel(topSection.marksTotal)} marks` : "No matching data"}</span>
        </div>
      </section>

      <section className="grid grid-2">
        <div className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Chapter share</p>
            <h2>章节分值占比</h2>
          </div>
          {coverage.topics.map((topic) => (
            <div className="topic-row" key={topic.topic}>
              <div>
                <strong>{topic.topic}</strong>
                <p className="muted">{marksLabel(topic.marksTotal)} weighted marks · {topic.questionCount} 题</p>
              </div>
              <div className="bar-with-label">
                <div className="bar"><span style={{ width: `${Math.min(topic.marksPct, 100)}%` }} /></div>
                <span className="mono">{pctLabel(topic.marksPct)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Subchapter share</p>
            <h2>子章节分值占比</h2>
          </div>
          {coverage.sections.map((section) => (
            <div className="topic-row" key={`${section.section}-${section.label}`}>
              <div>
                <strong>{section.section} {section.label.replace(section.section, "").trim()}</strong>
                <p className="muted">{marksLabel(section.marksTotal)} weighted marks · {section.questionCount} 题</p>
              </div>
              <div className="bar-with-label">
                <div className="bar"><span style={{ width: `${Math.min(section.marksPct, 100)}%` }} /></div>
                <span className="mono">{pctLabel(section.marksPct)}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="grid grid-2">
        <div className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Year trend</p>
            <h2>按年份查看原题总分</h2>
          </div>
          {coverage.yearTrend.map((year) => (
            <div className="stat-line" key={year.year}>
              <div>
                <strong>{year.year}</strong>
                <p className="muted">{year.questionCount} 题</p>
              </div>
              <span className="mono">{marksLabel(year.marksTotal)} marks</span>
            </div>
          ))}
          <div className="callout">
            默认排除：{coverage.excludedSummary.excludedTotal} 行，其中包含 {coverage.excludedSummary.paperSyllabusMismatch} 个 Paper/章节错配。
          </div>
        </div>

        <div className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Knowledge point detail</p>
            <h2>知识点细分占比</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>子章节</th>
                  <th>知识点</th>
                  <th>题数</th>
                  <th>Weighted marks</th>
                  <th>占比</th>
                </tr>
              </thead>
              <tbody>
                {coverage.knowledgePoints.slice(0, 80).map((kp) => (
                  <tr key={kp.tagId}>
                    <td className="mono">{kp.subtopic.match(/\b\d{1,2}\.\d+\b/)?.[0] ?? ""}</td>
                    <td>
                      <strong>{kp.knowledgePointCn}</strong>
                      <p className="muted small-note">{kp.subtopic}</p>
                    </td>
                    <td>{kp.questionCount}</td>
                    <td>{marksLabel(kp.marksTotal)}</td>
                    <td>{pctLabel(kp.marksPct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

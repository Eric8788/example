import Link from "next/link";
import { Download, Search } from "lucide-react";
import { QuestionTable } from "@/components/search/question-table";
import { searchQuestions } from "@/lib/queries/tag-bank";
import {
  getExcludedSummary,
  getTeacherFilterOptions,
  paramsFromObject,
  paperRules,
  parseTeacherQuestionFilters,
} from "@/lib/teacher-workflow";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function FindQuestionsPage({ searchParams }: PageProps) {
  const rawParams = paramsFromObject(await searchParams);
  if (!rawParams.has("paperType")) rawParams.set("paperType", "paper1");
  if (!rawParams.has("yearFrom")) rawParams.set("yearFrom", "2023");
  if (!rawParams.has("yearTo")) rawParams.set("yearTo", "2025");
  const filters = parseTeacherQuestionFilters(rawParams);
  const paperType = filters.paperType ?? "paper1";
  const options = getTeacherFilterOptions(paperType);
  const questions = searchQuestions({ ...filters, limit: 300 });
  const allMatching = searchQuestions({ ...filters, limit: 2000 });
  const excluded = getExcludedSummary(filters);
  const queryString = rawParams.toString();

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Find Questions</p>
          <h1>题库检索：按子章节和知识点查往年题</h1>
          <p className="muted">
            先选择 Paper。Paper 1 只检索章节 1-6，Paper 2 只检索章节 7-10；默认使用 2023-2025 past papers，并排除 review、low confidence 和章节错配题。
          </p>
        </div>
        <div className="toolbar">
          <Link className="button secondary" href="/find-questions?paperType=paper1&yearFrom=2023&yearTo=2025&syllabusRef=3.1">Paper 1 · 3.1</Link>
          <Link className="button secondary" href="/find-questions?paperType=paper2&yearFrom=2023&yearTo=2025&syllabusRef=8.2">Paper 2 · 8.2</Link>
        </div>
      </section>

      <section className="paper-switch">
        {(["paper1", "paper2"] as const).map((item) => (
          <Link className={`paper-tab ${paperType === item ? "active" : ""}`} href={`/find-questions?paperType=${item}&yearFrom=${filters.yearFrom ?? 2023}&yearTo=${filters.yearTo ?? 2025}`} key={item}>
            <strong>{paperRules[item].label}</strong>
            <span>章节 {paperRules[item].chapters.join("-")}</span>
          </Link>
        ))}
      </section>

      <section className="panel panel-pad page-stack">
        <form className="filter-grid teacher-filter" action="/find-questions">
          <input type="hidden" name="paperType" value={paperType} />
          <div className="field">
            <label htmlFor="syllabusRef">子章节</label>
            <input className="control" id="syllabusRef" name="syllabusRef" defaultValue={filters.syllabusRef ?? ""} list="section-options" placeholder={paperType === "paper1" ? "3.1" : "8.2"} />
            <datalist id="section-options">
              {options.syllabusSections.map((section) => (
                <option key={section.section} value={section.section}>{section.label}</option>
              ))}
            </datalist>
          </div>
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
          <div className="field wide-field">
            <label htmlFor="knowledgePointText">知识点关键词</label>
            <input className="control" id="knowledgePointText" name="knowledgePointText" defaultValue={filters.knowledgePointText ?? ""} placeholder="storage, validation, algorithm..." />
          </div>
          <div className="field wide-field">
            <label htmlFor="keyword">题目摘要 / 来源关键词</label>
            <input className="control" id="keyword" name="keyword" defaultValue={filters.keyword ?? ""} placeholder="malware, RAM, trace table..." />
          </div>
          <div className="field">
            <label htmlFor="marksMin">最低分</label>
            <input className="control" id="marksMin" name="marksMin" inputMode="numeric" defaultValue={filters.marksMin ?? ""} placeholder="0" />
          </div>
          <div className="field">
            <label htmlFor="marksMax">最高分</label>
            <input className="control" id="marksMax" name="marksMax" inputMode="numeric" defaultValue={filters.marksMax ?? ""} placeholder="12" />
          </div>
          <label className="check-field">
            <input type="checkbox" name="includeSpecimen" defaultChecked={!filters.sourceType} />
            包含 specimen/sample
          </label>
          <label className="check-field">
            <input type="checkbox" name="includeReview" defaultChecked={!filters.excludeReview} />
            包含 review rows
          </label>
          <label className="check-field">
            <input type="checkbox" name="includeLowConfidence" defaultChecked={!filters.excludeLowConfidence} />
            包含 low confidence
          </label>
          <div className="toolbar form-actions">
            <button className="button" type="submit"><Search aria-hidden="true" size={17} /> 检索题目</button>
            <Link className="button secondary" href={`/find-questions?paperType=${paperType}&yearFrom=2023&yearTo=2025`}>重置</Link>
          </div>
        </form>
      </section>

      <section className="grid grid-4">
        <div className="panel panel-pad metric">
          <span className="eyebrow">当前显示</span>
          <strong className="metric-value">{questions.length}</strong>
          <span className="muted">本页题目行</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">符合条件</span>
          <strong className="metric-value">{allMatching.length}</strong>
          <span className="muted">默认过滤后可用</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">总分值</span>
          <strong className="metric-value">{allMatching.reduce((sum, question) => sum + question.marksTotal, 0)}</strong>
          <span className="muted">whole question marks</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">默认排除</span>
          <strong className="metric-value">{excluded.excludedTotal}</strong>
          <span className="muted">review, low confidence, mismatch</span>
        </div>
      </section>

      <section className="panel panel-pad page-stack">
        <div>
          <p className="eyebrow">使用当前检索范围</p>
          <h2>转到出作业</h2>
          <p className="muted">导出请从出作业或出卷子完成，导出包会包含 Excel、QP 原始页 PDF 和 MS 原始页 PDF。</p>
        </div>
        <div className="toolbar">
          <Link className="button" href={`/build-assignment?${queryString}&sections=${filters.syllabusRef ?? paperRules[paperType].defaultSection}`}>
            <Download aria-hidden="true" size={17} /> 用于出作业
          </Link>
          <Link className="button secondary" href={`/api/questions?${queryString}`}>Results JSON</Link>
        </div>
      </section>

      <QuestionTable questions={questions} activeSyllabusRef={filters.syllabusRef} initialGroupKey="section" initialSortKey="section" />
    </div>
  );
}

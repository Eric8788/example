import Link from "next/link";
import { Download, FileSpreadsheet, Search } from "lucide-react";
import { QuestionTable } from "@/components/search/question-table";
import { parseQuestionFilter } from "@/lib/filters";
import { previewQuestionSet } from "@/lib/question-sets";
import { getAnalytics, getFilterOptions, searchQuestions } from "@/lib/queries/tag-bank";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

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

function pctLabel(value: number) {
  return `${value.toFixed(1).replace(/\.0$/, "")}%`;
}

function paperCount(analytics: ReturnType<typeof getAnalytics>, paperType: string) {
  return analytics.paperType.find((row) => row.paperType === paperType)?.questionCount ?? 0;
}

export default async function ByTopicPage({ searchParams }: PageProps) {
  const rawParams = paramsFromObject(await searchParams);
  const filters = parseQuestionFilter(rawParams);
  const options = getFilterOptions();
  const analytics = getAnalytics(filters);
  const questions = searchQuestions({ ...filters, limit: filters.limit ?? 300 });
  const preview = previewQuestionSet({ ...filters, limit: 2000 });
  const queryString = rawParams.toString();
  const selectedSection = filters.syllabusRef
    ? options.syllabusSections.find((section) => section.section === filters.syllabusRef)
    : null;
  const dominantTopic = analytics.topics[0];
  const focusText = selectedSection?.label ?? (dominantTopic ? `${dominantTopic.topic} · ${pctLabel(dominantTopic.questionPct)} of questions` : "No filter applied");

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">By Topic</p>
          <h1>Plan lessons and build question sets by syllabus</h1>
          <p className="muted">Start from a syllabus section such as 1.3, 3.1, or 8.2, then sort, group, review pages, and export a teacher-friendly question index.</p>
        </div>
        <div className="toolbar">
          <Link className="button secondary" href="/by-topic?syllabusRef=1.3">1.3 Data storage</Link>
          <Link className="button secondary" href="/by-topic?syllabusRef=3.1">3.1 Computer architecture</Link>
        </div>
      </section>

      <section className="panel panel-pad page-stack">
        <form className="filter-grid teacher-filter" action="/by-topic">
          <div className="field">
            <label htmlFor="syllabusRef">Syllabus section</label>
            <input className="control" id="syllabusRef" name="syllabusRef" defaultValue={filters.syllabusRef ?? ""} list="section-options" placeholder="1.3, 3.1, 8.2" />
            <datalist id="section-options">
              {options.syllabusSections.map((section) => (
                <option key={section.section} value={section.section}>{section.label}</option>
              ))}
            </datalist>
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
          <div className="field wide-field">
            <label htmlFor="subtopic">Subtopic</label>
            <select className="control" id="subtopic" name="subtopic" defaultValue={filters.subtopic ?? ""}>
              <option value="">Any subtopic</option>
              {options.subtopics.map((subtopic) => (
                <option key={subtopic} value={subtopic}>{subtopic}</option>
              ))}
            </select>
          </div>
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
            <label htmlFor="paperType">Paper type</label>
            <select className="control" id="paperType" name="paperType" defaultValue={filters.paperType ?? ""}>
              <option value="">Any</option>
              <option value="paper1">Paper 1</option>
              <option value="paper2">Paper 2</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="season">Season</label>
            <select className="control" id="season" name="season" defaultValue={filters.season ?? ""}>
              <option value="">Any</option>
              {options.seasons.map((season) => (
                <option key={season} value={season}>{season}</option>
              ))}
            </select>
          </div>
          <div className="field wide-field">
            <label htmlFor="keyword">Keyword</label>
            <input className="control" id="keyword" name="keyword" defaultValue={filters.keyword ?? ""} placeholder="algorithm, storage, file size" />
          </div>
          <div className="field">
            <label htmlFor="tableGroup">Group table</label>
            <select className="control" id="tableGroup" name="tableGroup" defaultValue={filters.tableGroup ?? "section"}>
              <option value="section">Syllabus section</option>
              <option value="chapter">Chapter</option>
              <option value="paper">Paper</option>
              <option value="none">No grouping</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="sortKey">Sort table</label>
            <select className="control" id="sortKey" name="sortKey" defaultValue={filters.sortKey ?? "section"}>
              <option value="section">Section</option>
              <option value="paper">Paper</option>
              <option value="question">Question</option>
              <option value="marks">Marks</option>
              <option value="chapter">Chapter</option>
            </select>
          </div>
          <input type="hidden" name="sortDirection" value={filters.sortDirection ?? "asc"} />
          <div className="toolbar form-actions">
            <button className="button" type="submit"><Search aria-hidden="true" size={17} /> Find questions</button>
            <Link className="button secondary" href="/by-topic">Reset</Link>
          </div>
        </form>
      </section>

      <section className="grid grid-4">
        <div className="panel panel-pad metric">
          <span className="eyebrow">Questions</span>
          <strong className="metric-value">{preview.totalQuestions}</strong>
          <span className="muted">current syllabus range</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Marks</span>
          <strong className="metric-value">{preview.totalMarks}</strong>
          <span className="muted">total question marks</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Paper mix</span>
          <strong className="metric-value metric-text">P1 {paperCount(analytics, "Paper 1")} · P2 {paperCount(analytics, "Paper 2")}</strong>
          <span className="muted">Paper 1 / Paper 2 questions</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Coverage focus</span>
          <strong className="metric-value metric-text">{selectedSection?.section ?? dominantTopic?.topic.split(" ")[0] ?? "All"}</strong>
          <span className="muted">{focusText}</span>
        </div>
      </section>

      <section className="panel panel-pad page-stack">
        <div>
          <p className="eyebrow">Assignment Builder</p>
          <h2>Export this grouped view</h2>
          <p className="muted">Exports use the same filter and table view settings. They remain index-only: no PDF slicing, OCR, or full question text extraction.</p>
        </div>
        <form className="toolbar" action="/api/question-sets" method="post">
          {Array.from(rawParams.entries()).map(([key, value]) => (
            <input key={`${key}-${value}`} type="hidden" name={key} value={value} />
          ))}
          <input type="hidden" name="tableGroup" value={filters.tableGroup ?? "section"} />
          <input type="hidden" name="sortKey" value={filters.sortKey ?? "section"} />
          <input type="hidden" name="sortDirection" value={filters.sortDirection ?? "asc"} />
          <div className="field grow-field">
            <label htmlFor="title">Set title</label>
            <input className="control" id="title" name="title" defaultValue={filters.syllabusRef ? `0478 section ${filters.syllabusRef} question index` : "0478 by-topic question index"} />
          </div>
          <div className="field">
            <label htmlFor="format">Format</label>
            <select className="control" id="format" name="format" defaultValue="xlsx">
              <option value="xlsx">Excel .xlsx</option>
              <option value="md">Markdown .md</option>
            </select>
          </div>
          <button className="button" type="submit"><Download aria-hidden="true" size={17} /> Save and export</button>
          <Link className="button secondary" href={`/api/questions${queryString ? `?${queryString}` : ""}`}>
            <FileSpreadsheet aria-hidden="true" size={17} /> Results JSON
          </Link>
        </form>
      </section>

      <section className="page-stack">
        <div>
          <p className="eyebrow">Question Index</p>
          <h2>{questions.length} shown</h2>
          <p className="muted">Use the table controls for Excel-like grouping and sorting. Exports include up to 2000 rows for the same filter.</p>
        </div>
        <QuestionTable
          questions={questions}
          activeSyllabusRef={filters.syllabusRef}
          initialGroupKey={filters.tableGroup ?? "section"}
          initialSortKey={filters.sortKey ?? "section"}
          initialSortDirection={filters.sortDirection ?? "asc"}
        />
      </section>
    </div>
  );
}

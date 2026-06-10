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

export default async function QuestionsPage({ searchParams }: PageProps) {
  const rawParams = paramsFromObject(await searchParams);
  const filters = parseQuestionFilter(rawParams);
  const questions = searchQuestions({ ...filters, limit: filters.limit ?? 300 });
  const preview = previewQuestionSet({ ...filters, limit: 2000 });
  const analytics = getAnalytics(filters);
  const options = getFilterOptions();
  const queryString = rawParams.toString();

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Question Finder</p>
          <h1>Build filtered 0478 question sets</h1>
          <p className="muted">Filter by paper, year, chapter, knowledge point, confidence, review flag, marks, and keyword. Export the current result as an index-only assignment set.</p>
        </div>
        <Link className="button secondary" href="/questions?paperId=0478_m26_22&keyword=algorithm&confidence=high">
          M26/22 algorithm high
        </Link>
      </section>

      <section className="panel panel-pad page-stack">
        <form className="filter-grid" action="/questions">
          <div className="field">
            <label htmlFor="paperType">Paper type</label>
            <select className="control" id="paperType" name="paperType" defaultValue={filters.paperType ?? ""}>
              <option value="">Any</option>
              <option value="paper1">Paper 1</option>
              <option value="paper2">Paper 2</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="component">Component</label>
            <select className="control" id="component" name="component" defaultValue={filters.component ?? ""}>
              <option value="">Any</option>
              {options.components.map((component) => (
                <option key={component} value={component}>{component}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="variant">Variant</label>
            <select className="control" id="variant" name="variant" defaultValue={filters.variant ?? ""}>
              <option value="">Any</option>
              {options.variants.map((variant) => (
                <option key={variant} value={variant}>{variant}</option>
              ))}
            </select>
          </div>
          <div className="field wide-field">
            <label htmlFor="paperId">Paper ID</label>
            <select className="control" id="paperId" name="paperId" defaultValue={filters.paperId ?? ""}>
              <option value="">Any paper</option>
              {options.paperIds.map((paperId) => (
                <option key={paperId} value={paperId}>{paperId}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="year">Year</label>
            <select className="control" id="year" name="year" defaultValue={filters.year ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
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
            <label htmlFor="syllabusRef">Syllabus section</label>
            <input className="control" id="syllabusRef" name="syllabusRef" defaultValue={filters.syllabusRef ?? ""} list="section-options" placeholder="1.3, 3.1, 8.2" />
            <datalist id="section-options">
              {options.syllabusSections.map((section) => (
                <option key={section.section} value={section.section}>{section.label}</option>
              ))}
            </datalist>
          </div>
          <div className="field">
            <label htmlFor="tagId">Knowledge point</label>
            <input className="control" id="tagId" name="tagId" defaultValue={filters.tagId ?? ""} list="tag-options" placeholder="Search text or internal ID" />
            <datalist id="tag-options">
              {options.tags.map((tag) => (
                <option key={tag.tagId} value={tag.tagId}>{tag.knowledgePointCn}</option>
              ))}
            </datalist>
          </div>
          <div className="field">
            <label htmlFor="confidence">Confidence</label>
            <select className="control" id="confidence" name="confidence" defaultValue={filters.confidence ?? ""}>
              <option value="">Any</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="marksMin">Marks min</label>
            <input className="control" id="marksMin" name="marksMin" type="number" min="0" step="1" defaultValue={filters.marksMin ?? ""} />
          </div>
          <div className="field">
            <label htmlFor="marksMax">Marks max</label>
            <input className="control" id="marksMax" name="marksMax" type="number" min="0" step="1" defaultValue={filters.marksMax ?? ""} />
          </div>
          <div className="field wide-field">
            <label htmlFor="keyword">Keyword</label>
            <input className="control" id="keyword" name="keyword" defaultValue={filters.keyword ?? ""} placeholder="evidence, topic, paper id, file" />
          </div>
          <label className="check-field">
            <input type="checkbox" name="primaryOnly" defaultChecked={Boolean(filters.primaryOnly)} />
            Main knowledge point only
          </label>
          <label className="check-field">
            <input type="checkbox" name="needsReview" defaultChecked={Boolean(filters.needsReview)} />
            Needs review
          </label>
          <div className="toolbar form-actions">
            <button className="button" type="submit"><Search aria-hidden="true" size={17} /> Filter</button>
            <Link className="button secondary" href="/questions">Reset</Link>
          </div>
        </form>
      </section>

      <section className="grid grid-4">
        <div className="panel panel-pad metric">
          <span className="eyebrow">Current result</span>
          <strong className="metric-value">{preview.totalQuestions}</strong>
          <span className="muted">questions in full export scope</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Total marks</span>
          <strong className="metric-value">{preview.totalMarks}</strong>
          <span className="muted">sum of question marks</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Paper 1</span>
          <strong className="metric-value">{analytics.paperType.find((row) => row.paperType === "Paper 1")?.questionCount ?? 0}</strong>
          <span className="muted">questions in current range</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Paper 2</span>
          <strong className="metric-value">{analytics.paperType.find((row) => row.paperType === "Paper 2")?.questionCount ?? 0}</strong>
          <span className="muted">questions in current range</span>
        </div>
      </section>

      <section className="panel panel-pad page-stack">
        <div>
          <p className="eyebrow">Assignment Builder</p>
          <h2>Export the current question index</h2>
          <p className="muted">v1.2 exports an index only: no PDF slicing, OCR, or full question text extraction.</p>
        </div>
        <form className="toolbar" action="/api/question-sets" method="post">
          {Array.from(rawParams.entries()).map(([key, value]) => (
            <input key={`${key}-${value}`} type="hidden" name={key} value={value} />
          ))}
          <div className="field grow-field">
            <label htmlFor="title">Set title</label>
            <input className="control" id="title" name="title" defaultValue={queryString ? `0478 filtered set - ${new Date().toISOString().slice(0, 10)}` : "0478 all questions index"} />
          </div>
          <div className="field">
            <label htmlFor="format">Format</label>
            <select className="control" id="format" name="format" defaultValue="xlsx">
              <option value="xlsx">Excel .xlsx</option>
              <option value="md">Markdown .md</option>
            </select>
          </div>
          <button className="button" type="submit"><Download aria-hidden="true" size={17} /> Save and export</button>
          <Link className="button secondary" href={`/api/analytics${queryString ? `?${queryString}` : ""}`}>
            Analytics JSON
          </Link>
          <Link className="button secondary" href={`/api/questions${queryString ? `?${queryString}` : ""}`}>
            <FileSpreadsheet aria-hidden="true" size={17} /> Results JSON
          </Link>
        </form>
      </section>

      <section className="page-stack">
        <div>
          <p className="eyebrow">Results</p>
          <h2>{questions.length} shown</h2>
          <p className="muted">Showing up to 300 rows. Exports include up to 2000 rows for the same filter.</p>
        </div>
        <QuestionTable questions={questions} activeSyllabusRef={filters.syllabusRef} />
      </section>
    </div>
  );
}

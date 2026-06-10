import Link from "next/link";
import { Download, Search, Target } from "lucide-react";
import { QuestionTable } from "@/components/search/question-table";
import { generateAssignmentPlan, parseAssignmentPlannerParams } from "@/lib/assignment-planner";
import { getFilterOptions } from "@/lib/queries/tag-bank";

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

export default async function AssignmentPlannerPage({ searchParams }: PageProps) {
  const rawParams = paramsFromObject(await searchParams);
  if (!rawParams.has("targetMarks")) rawParams.set("targetMarks", "75");
  if (!rawParams.has("basis")) rawParams.set("basis", "section");
  if (!rawParams.has("yearFrom")) rawParams.set("yearFrom", "2023");
  if (!rawParams.has("yearTo")) rawParams.set("yearTo", "2025");

  const plannerInput = parseAssignmentPlannerParams(rawParams);
  const plan = generateAssignmentPlan(plannerInput);
  const options = getFilterOptions();
  const queryString = rawParams.toString();
  const questions = plan.questions.map((item) => item.question);
  const dominantBucket = plan.buckets.find((bucket) => bucket.selectedMarks > 0) ?? plan.buckets[0];

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Assignment Planner</p>
          <h1>Generate a 75-mark question index from historical coverage</h1>
          <p className="muted">
            Use past paper mark distribution to suggest a balanced assignment. The output is still a teacher-reviewed index: no PDF slicing, OCR, or full question text extraction.
          </p>
        </div>
        <div className="toolbar">
          <Link className="button secondary" href="/assignment-planner?targetMarks=75&yearFrom=2023&yearTo=2025&basis=section">75 marks by section</Link>
          <Link className="button secondary" href="/assignment-planner?targetMarks=75&yearFrom=2023&yearTo=2025&basis=topic">75 marks by topic</Link>
          <Link className="button secondary" href="/assignment-planner?targetMarks=75&yearFrom=2023&yearTo=2025&basis=knowledgePoint">75 marks by KP</Link>
        </div>
      </section>

      <section className="panel panel-pad page-stack">
        <form className="filter-grid teacher-filter" action="/assignment-planner">
          <div className="field">
            <label htmlFor="targetMarks">Target marks</label>
            <input className="control" id="targetMarks" name="targetMarks" inputMode="numeric" defaultValue={plan.targetMarks} />
          </div>
          <div className="field">
            <label htmlFor="basis">Distribution basis</label>
            <select className="control" id="basis" name="basis" defaultValue={plan.basis}>
              <option value="section">Syllabus section</option>
              <option value="topic">Topic</option>
              <option value="knowledgePoint">Knowledge point</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="yearFrom">Year from</label>
            <select className="control" id="yearFrom" name="yearFrom" defaultValue={plan.filters.yearFrom ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="yearTo">Year to</label>
            <select className="control" id="yearTo" name="yearTo" defaultValue={plan.filters.yearTo ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => (
                <option key={year} value={year}>{year}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="paperType">Paper type</label>
            <select className="control" id="paperType" name="paperType" defaultValue={plan.filters.paperType ?? ""}>
              <option value="">Any</option>
              <option value="paper1">Paper 1</option>
              <option value="paper2">Paper 2</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="syllabusRef">Focus section</label>
            <input className="control" id="syllabusRef" name="syllabusRef" defaultValue={plan.filters.syllabusRef ?? ""} list="section-options" placeholder="optional: 1.3" />
            <datalist id="section-options">
              {options.syllabusSections.map((section) => (
                <option key={section.section} value={section.section}>{section.label}</option>
              ))}
            </datalist>
          </div>
          <div className="field wide-field">
            <label htmlFor="topic">Topic</label>
            <select className="control" id="topic" name="topic" defaultValue={plan.filters.topic ?? ""}>
              <option value="">Any topic</option>
              {options.topics.map((topic) => (
                <option key={topic} value={topic}>{topic}</option>
              ))}
            </select>
          </div>
          <div className="field wide-field">
            <label htmlFor="keyword">Keyword</label>
            <input className="control" id="keyword" name="keyword" defaultValue={plan.filters.keyword ?? ""} placeholder="optional: database, algorithm" />
          </div>
          <div className="toolbar form-actions">
            <button className="button" type="submit"><Search aria-hidden="true" size={17} /> Generate plan</button>
            <Link className="button secondary" href="/assignment-planner">Reset</Link>
          </div>
        </form>
      </section>

      <section className="grid grid-4">
        <div className="panel panel-pad metric">
          <span className="eyebrow">Target</span>
          <strong className="metric-value">{plan.targetMarks}</strong>
          <span className="muted">teacher assignment marks</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Generated</span>
          <strong className="metric-value">{plan.actualMarks}</strong>
          <span className="muted">{plan.exactTarget ? "exact target" : "closest available"} · {plan.actualQuestions} questions</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Basis</span>
          <strong className="metric-value metric-text">{plan.basis === "knowledgePoint" ? "Knowledge point" : plan.basis === "topic" ? "Topic" : "Section"}</strong>
          <span className="muted">{plan.denominatorLabel}</span>
        </div>
        <div className="panel panel-pad metric">
          <span className="eyebrow">Largest selected group</span>
          <strong className="metric-value metric-text">{dominantBucket?.label ?? "None"}</strong>
          <span className="muted">{dominantBucket ? `${dominantBucket.selectedMarks} marks · ${pctLabel(dominantBucket.historicalShare)} historically` : "No matching data"}</span>
        </div>
      </section>

      <section className="panel panel-pad page-stack">
        <div>
          <p className="eyebrow">Export</p>
          <h2>Download this generated assignment index</h2>
          <p className="muted">The workbook contains a planning sheet with historical shares and a filterable question index sheet with QP/MS page numbers.</p>
        </div>
        <form className="toolbar" action="/api/assignment-planner/export" method="post">
          {Array.from(rawParams.entries()).map(([key, value]) => (
            <input key={`${key}-${value}`} type="hidden" name={key} value={value} />
          ))}
          <div className="field grow-field">
            <label htmlFor="title">Workbook title</label>
            <input className="control" id="title" name="title" defaultValue={plan.title} />
          </div>
          <button className="button" type="submit"><Download aria-hidden="true" size={17} /> Export Excel</button>
          <Link className="button secondary" href={`/api/assignment-planner/preview?${queryString}`}>
            <Target aria-hidden="true" size={17} /> Preview JSON
          </Link>
        </form>
      </section>

      <section className="grid grid-2 planner-layout">
        <div className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Distribution Plan</p>
            <h2>Historical share to selected marks</h2>
            <p className="muted">Use this as a sanity check before assigning the generated set.</p>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{plan.basis === "knowledgePoint" ? "Knowledge point" : plan.basis === "topic" ? "Topic" : "Syllabus section"}</th>
                  <th>Historical</th>
                  <th>Target</th>
                  <th>Selected</th>
                </tr>
              </thead>
              <tbody>
                {plan.buckets.filter((bucket) => bucket.targetMarks > 0 || bucket.selectedMarks > 0).map((bucket) => (
                  <tr key={bucket.key}>
                    <td>
                      <strong>{bucket.label}</strong>
                      {bucket.topic && plan.basis !== "topic" ? <p className="muted small-note">{bucket.topic}</p> : null}
                    </td>
                    <td>{pctLabel(bucket.historicalShare)} · {bucket.historicalMarks.toFixed(1)} marks</td>
                    <td>{bucket.targetMarks}</td>
                    <td>
                      <strong>{bucket.selectedMarks}</strong>
                      <p className="muted small-note">{bucket.selectedQuestions} questions</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Notes</p>
            <h2>How to read this plan</h2>
          </div>
          <div className="grid">
            {plan.notes.map((note) => (
              <div className="callout" key={note}>{note}</div>
            ))}
          </div>
        </div>
      </section>

      <section className="page-stack">
        <div>
          <p className="eyebrow">Generated Question Index</p>
          <h2>{plan.actualQuestions} questions · {plan.actualMarks} marks</h2>
          <p className="muted">Review the index before assigning. Database IDs remain folded inside the table for advanced checking only.</p>
        </div>
        <QuestionTable questions={questions} activeSyllabusRef={plan.filters.syllabusRef} initialGroupKey="section" initialSortKey="section" />
      </section>
    </div>
  );
}

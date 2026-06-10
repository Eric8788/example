import Link from "next/link";
import { Search } from "lucide-react";
import { GeneratedSetView } from "@/components/teacher/generated-set-view";
import {
  generateTeacherSet,
  getTeacherFilterOptions,
  paramsFromObject,
  paperRules,
  parseTeacherGenerationParams,
} from "@/lib/teacher-workflow";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BuildAssignmentPage({ searchParams }: PageProps) {
  const rawParams = paramsFromObject(await searchParams);
  if (!rawParams.has("paperType")) rawParams.set("paperType", "paper1");
  if (!rawParams.has("targetMarks")) rawParams.set("targetMarks", "30");
  if (!rawParams.has("yearFrom")) rawParams.set("yearFrom", "2023");
  if (!rawParams.has("yearTo")) rawParams.set("yearTo", "2025");
  if (!rawParams.has("sections")) rawParams.set("sections", rawParams.get("paperType") === "paper2" ? "8.1,8.2" : "3.1,3.2");
  const input = parseTeacherGenerationParams(rawParams, "assignment");
  const paperType = input.paperType;
  const options = getTeacherFilterOptions(paperType);
  const plan = generateTeacherSet(input);
  const planKey = [
    input.mode,
    input.paperType,
    input.targetMarks,
    input.yearFrom,
    input.yearTo,
    input.sections.join(","),
    input.ratioText ?? "",
    input.knowledgePointText ?? "",
    input.includeSpecimen ? "specimen" : "past",
    input.includeReview ? "review" : "clean",
  ].join("|");

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Build Assignment</p>
          <h1>出作业：按子章节比例生成题目</h1>
          <p className="muted">
            默认按子章节分配比例，可用知识点关键词限定范围。预览后可以一键替换，导出 zip 包含 Excel、QP 原始页 PDF 和 MS 原始页 PDF。
          </p>
        </div>
      </section>

      <section className="paper-switch">
        {(["paper1", "paper2"] as const).map((item) => (
          <Link className={`paper-tab ${paperType === item ? "active" : ""}`} href={`/build-assignment?paperType=${item}&targetMarks=30&yearFrom=2023&yearTo=2025&sections=${item === "paper1" ? "3.1,3.2" : "8.1,8.2"}`} key={item}>
            <strong>{paperRules[item].label}</strong>
            <span>章节 {paperRules[item].chapters.join("-")}</span>
          </Link>
        ))}
      </section>

      <section className="toolbar">
        {[30, 50, 75, 100].map((marks) => (
          <Link className={`button secondary ${input.targetMarks === marks ? "active-button" : ""}`} href={`/build-assignment?paperType=${paperType}&targetMarks=${marks}&yearFrom=${input.yearFrom ?? 2023}&yearTo=${input.yearTo ?? 2025}&sections=${input.sections.join(",") || paperRules[paperType].defaultSection}`} key={marks}>
            {marks} marks
          </Link>
        ))}
      </section>

      <section className="panel panel-pad page-stack">
        <form className="filter-grid teacher-filter" action="/build-assignment">
          <input type="hidden" name="paperType" value={paperType} />
          <div className="field">
            <label htmlFor="targetMarks">目标分</label>
            <input className="control" id="targetMarks" name="targetMarks" inputMode="numeric" defaultValue={input.targetMarks} />
          </div>
          <div className="field">
            <label htmlFor="yearFrom">年份起</label>
            <select className="control" id="yearFrom" name="yearFrom" defaultValue={input.yearFrom ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="yearTo">年份止</label>
            <select className="control" id="yearTo" name="yearTo" defaultValue={input.yearTo ?? ""}>
              <option value="">Any</option>
              {options.years.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </div>
          <div className="field wide-field">
            <label htmlFor="sections">子章节</label>
            <input className="control" id="sections" name="sections" defaultValue={input.sections.join(", ")} list="section-options" placeholder={paperType === "paper1" ? "3.1, 3.2" : "8.1, 8.2"} />
            <datalist id="section-options">
              {options.syllabusSections.map((section) => <option key={section.section} value={section.section}>{section.label}</option>)}
            </datalist>
          </div>
          <div className="field wide-field">
            <label htmlFor="ratioText">比例</label>
            <input className="control" id="ratioText" name="ratioText" defaultValue={input.ratioText ?? ""} placeholder="3.1=40, 3.2=60" />
          </div>
          <div className="field wide-field">
            <label htmlFor="knowledgePointText">知识点关键词</label>
            <input className="control" id="knowledgePointText" name="knowledgePointText" defaultValue={input.knowledgePointText ?? ""} placeholder="optional focus text" />
          </div>
          <label className="check-field">
            <input type="checkbox" name="includeSpecimen" defaultChecked={input.includeSpecimen} />
            包含 specimen/sample
          </label>
          <label className="check-field">
            <input type="checkbox" name="includeReview" defaultChecked={input.includeReview} />
            包含 review rows
          </label>
          <div className="toolbar form-actions">
            <button className="button" type="submit"><Search aria-hidden="true" size={17} /> 生成作业</button>
            <Link className="button secondary" href={`/build-assignment?paperType=${paperType}&targetMarks=30&yearFrom=2023&yearTo=2025`}>重置</Link>
          </div>
        </form>
      </section>

      <GeneratedSetView key={planKey} plan={plan} exportPath="/api/teacher-export" />
    </div>
  );
}

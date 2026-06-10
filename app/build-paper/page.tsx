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

export default async function BuildPaperPage({ searchParams }: PageProps) {
  const rawParams = paramsFromObject(await searchParams);
  if (!rawParams.has("paperType")) rawParams.set("paperType", "paper1");
  if (!rawParams.has("targetMarks")) rawParams.set("targetMarks", "75");
  if (!rawParams.has("yearFrom")) rawParams.set("yearFrom", "2023");
  if (!rawParams.has("yearTo")) rawParams.set("yearTo", "2025");
  const input = parseTeacherGenerationParams(rawParams, "paper", { targetMarks: 75 });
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
    input.includeSpecimen ? "specimen" : "past",
    input.includeReview ? "review" : "clean",
  ].join("|");

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Build Paper</p>
          <h1>出卷子：按历史占比生成 75 分卷</h1>
          <p className="muted">
            Paper 1 和 Paper 2 都固定 75 分。默认比例来自 2023-2025 past papers 的 weighted marks，也可以手动覆盖比例。
          </p>
        </div>
      </section>

      <section className="paper-switch">
        {(["paper1", "paper2"] as const).map((item) => (
          <Link className={`paper-tab ${paperType === item ? "active" : ""}`} href={`/build-paper?paperType=${item}&targetMarks=75&yearFrom=2023&yearTo=2025`} key={item}>
            <strong>{paperRules[item].label}</strong>
            <span>75 marks · 章节 {paperRules[item].chapters.join("-")}</span>
          </Link>
        ))}
      </section>

      <section className="panel panel-pad page-stack">
        <form className="filter-grid teacher-filter" action="/build-paper">
          <input type="hidden" name="paperType" value={paperType} />
          <input type="hidden" name="targetMarks" value="75" />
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
            <label htmlFor="sections">限定子章节</label>
            <input className="control" id="sections" name="sections" defaultValue={input.sections.join(", ")} list="section-options" placeholder="留空 = 当前 Paper 全部允许章节" />
            <datalist id="section-options">
              {options.syllabusSections.map((section) => <option key={section.section} value={section.section}>{section.label}</option>)}
            </datalist>
          </div>
          <div className="field wide-field">
            <label htmlFor="ratioText">手动覆盖比例</label>
            <input className="control" id="ratioText" name="ratioText" defaultValue={input.ratioText ?? ""} placeholder={paperType === "paper1" ? "1.3=20, 3.1=25" : "8.1=35, 9.1=20"} />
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
            <button className="button" type="submit"><Search aria-hidden="true" size={17} /> 生成 75 分卷</button>
            <Link className="button secondary" href={`/build-paper?paperType=${paperType}&targetMarks=75&yearFrom=2023&yearTo=2025`}>重置</Link>
          </div>
        </form>
      </section>

      <GeneratedSetView key={planKey} plan={plan} exportPath="/api/teacher-export" />
    </div>
  );
}

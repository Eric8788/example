import Link from "next/link";
import { QuestionTable } from "@/components/search/question-table";
import { getPaperDetail, getPaperSummaries } from "@/lib/queries/tag-bank";

type PageProps = {
  searchParams: Promise<{ paper?: string }>;
};

export default async function PapersPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const selectedPaper = params.paper ?? "0478_m26_22";
  const papers = getPaperSummaries();
  const detail = getPaperDetail(selectedPaper);

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Papers</p>
          <h1>Paper index</h1>
          <p className="muted">Open a paper to inspect question count, marks, validation, source files, and syllabus-linked questions.</p>
        </div>
      </section>

      <form className="panel panel-pad toolbar" action="/papers">
        <div className="field">
          <label htmlFor="paper">Paper id</label>
          <input className="control" id="paper" name="paper" defaultValue={selectedPaper} placeholder="0478_m26_22" />
        </div>
        <button className="button" type="submit">Open</button>
        <Link className="button secondary" href="/papers?paper=0478_m26_22">0478_m26_22</Link>
      </form>

      {detail ? (
        <section className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Selected paper</p>
            <h2 className="mono">{detail.paperId}</h2>
            <p className="muted">{detail.qpFile} · {detail.msFile}</p>
          </div>
          <div className="grid grid-4">
            <div><p className="muted">Questions</p><strong>{detail.questionCount}</strong></div>
            <div><p className="muted">Knowledge links</p><strong>{detail.tagLinkCount}</strong></div>
            <div><p className="muted">Marks</p><strong>{detail.marksTotalSum}</strong></div>
            <div><p className="muted">Status</p><strong>{detail.validationStatus}</strong></div>
          </div>
        </section>
      ) : (
        <section className="panel panel-pad">No paper found for <span className="mono">{selectedPaper}</span>.</section>
      )}

      <section className="grid grid-2">
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Paper</th>
                <th>Questions</th>
                <th>Links</th>
                <th>Review</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {papers.map((paper) => (
                <tr key={paper.paperId}>
                  <td className="mono">
                    <Link href={`/papers?paper=${paper.paperId}`}>{paper.paperId}</Link>
                  </td>
                  <td>{paper.questionCount}</td>
                  <td>{paper.tagLinkCount}</td>
                  <td>{paper.reviewQuestionCount}</td>
                  <td><span className="badge">{paper.validationStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="page-stack">
          <div>
            <p className="eyebrow">Questions</p>
            <h2>{detail ? `${detail.questions.length} rows in ${detail.paperId}` : "No paper selected"}</h2>
          </div>
          {detail ? <QuestionTable questions={detail.questions} /> : null}
        </div>
      </section>
    </div>
  );
}

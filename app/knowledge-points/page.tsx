import Link from "next/link";
import { QuestionTable } from "@/components/search/question-table";
import { getKnowledgePointDetail, searchKnowledgePoints } from "@/lib/queries/tag-bank";

type PageProps = {
  searchParams: Promise<{ q?: string; tag?: string }>;
};

export default async function KnowledgePointsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const query = params.q ?? params.tag ?? "Writing algorithms";
  const selectedTag = params.tag ?? undefined;
  const knowledgePoints = searchKnowledgePoints(query);
  const detail = selectedTag ? getKnowledgePointDetail(selectedTag) : null;
  const selectedSection = detail?.syllabusRef.split(".").slice(0, 2).join(".");

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">Knowledge Points</p>
          <h1>Find syllabus coverage</h1>
          <p className="muted">Search by chapter, syllabus reference, keyword, or knowledge point text. Internal IDs are shown only for traceability.</p>
        </div>
      </section>

      <form className="panel panel-pad toolbar" action="/knowledge-points">
        <div className="field">
          <label htmlFor="q">Search</label>
          <input className="control" id="q" name="q" defaultValue={query} placeholder="algorithm, array, 7.9" />
        </div>
        <button className="button" type="submit">Search</button>
        <Link className="button secondary" href="/knowledge-points?q=algorithm">Algorithm examples</Link>
      </form>

      {detail ? (
        <section className="panel panel-pad page-stack">
          <div>
            <p className="eyebrow">Selected knowledge point</p>
            <h2>{detail.knowledgePointCn}</h2>
            <p className="muted">{detail.topic} · {detail.subtopic}</p>
            <p className="muted">Syllabus reference: {detail.syllabusRef}</p>
            <p className="muted small-note">Internal ID: <span className="mono">{detail.tagId}</span></p>
          </div>
          <div className="toolbar">
            <Link className="button" href={`/questions?tagId=${detail.tagId}`}>Find questions for this point</Link>
            {selectedSection ? (
              <Link className="button secondary" href={`/questions?syllabusRef=${selectedSection}`}>
                Find all questions in section {selectedSection}
              </Link>
            ) : null}
          </div>
          <div className="grid grid-4">
            <div><p className="muted">Questions</p><strong>{detail.distinctQuestionCount}</strong></div>
            <div><p className="muted">Question links</p><strong>{detail.tagLinkCount}</strong></div>
            <div><p className="muted">Weighted marks</p><strong>{detail.weightedMarksTotal.toFixed(2)}</strong></div>
            <div><p className="muted">Review links</p><strong>{detail.reviewLinkCount}</strong></div>
          </div>
        </section>
      ) : null}

      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Knowledge point</th>
              <th>Syllabus</th>
              <th>Chapter</th>
              <th>Questions</th>
              <th>Weighted marks</th>
              <th>Review</th>
            </tr>
          </thead>
          <tbody>
            {knowledgePoints.map((kp) => (
              <tr key={kp.tagId}>
                <td>
                  <Link href={`/knowledge-points?tag=${kp.tagId}`}>
                    <strong>{kp.knowledgePointCn}</strong>
                    <p className="muted small-note">Internal ID: <span className="mono">{kp.tagId}</span></p>
                  </Link>
                </td>
                <td>{kp.syllabusRef}</td>
                <td>
                  <p className="muted">{kp.topic}</p>
                  <p className="muted">{kp.subtopic}</p>
                </td>
                <td>{kp.distinctQuestionCount}</td>
                <td>{kp.weightedMarksTotal.toFixed(2)}</td>
                <td>{kp.reviewLinkCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {detail ? (
        <section className="page-stack">
          <div>
            <p className="eyebrow">Linked questions</p>
            <h2>{detail.questions.length} matching questions</h2>
          </div>
          <QuestionTable questions={detail.questions} activeSyllabusRef={selectedSection} />
        </section>
      ) : null}
    </div>
  );
}

import Link from "next/link";
import { ConfidenceBadge } from "@/components/search/confidence-badge";
import { getReviewQueue } from "@/lib/queries/tag-bank";

export default function ReviewPage() {
  const items = getReviewQueue();

  return (
    <div className="page-stack">
      <section className="page-header">
        <div className="grid">
          <p className="eyebrow">ReviewQueue</p>
          <h1>Manual review items</h1>
          <p className="muted">{items.length} rows are flagged for follow-up from the v1.1 SQLite source.</p>
        </div>
      </section>

      <section className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Paper</th>
              <th>Question</th>
              <th>Marks</th>
              <th>Main ID</th>
              <th>All IDs</th>
              <th>Reason</th>
              <th>Confidence</th>
              <th>Evidence</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={`${item.paperId}-${item.questionRef}`}>
                <td className="mono">
                  <Link href={`/papers?paper=${item.paperId}`}>{item.paperId}</Link>
                </td>
                <td className="mono">{item.questionRef}</td>
                <td>{item.marksTotal}</td>
                <td className="mono">{item.primaryTagId}</td>
                <td className="tag-cell">{item.tagIds}</td>
                <td>{item.reviewReason}</td>
                <td><ConfidenceBadge confidence={item.confidence} /></td>
                <td className="evidence-cell">{item.evidence}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

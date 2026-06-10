import { getDb } from "@/lib/db/sqlite";
import type {
  Analytics,
  Confidence,
  DashboardSummary,
  FilterOptions,
  KnowledgePoint,
  PaperDetail,
  PaperSummary,
  QuestionFilter,
  QuestionRow,
  ReviewItem,
  Stats,
} from "@/lib/queries/types";

function n(value: unknown) {
  return Number(value ?? 0);
}

function normalizeText(value: unknown) {
  return String(value ?? "");
}

function paperTypeExpression(alias = "p") {
  return `
    CASE
      WHEN ${alias}.component IN ('1', '11', '12', '13') THEN 'Paper 1'
      WHEN ${alias}.component IN ('2', '21', '22', '23') THEN 'Paper 2'
      ELSE 'Other'
    END
  `;
}

function chapterExpression(alias = "kp") {
  return `CAST(SUBSTR(${alias}.syllabus_ref, 1, INSTR(${alias}.syllabus_ref || '.', '.') - 1) AS INTEGER)`;
}

function strictPaperSyllabusClause() {
  const chapter = chapterExpression("fkp");
  return `
    EXISTS (
      SELECT 1
      FROM question_tags fqt
      JOIN knowledge_points fkp ON fkp.tag_id = fqt.tag_id
      WHERE fqt.question_id = q.question_id
        AND (
          (p.component IN ('1', '11', '12', '13') AND ${chapter} BETWEEN 1 AND 6)
          OR (p.component IN ('2', '21', '22', '23') AND ${chapter} BETWEEN 7 AND 10)
        )
    )
    AND NOT EXISTS (
      SELECT 1
      FROM question_tags xqt
      JOIN knowledge_points xkp ON xkp.tag_id = xqt.tag_id
      WHERE xqt.question_id = q.question_id
        AND (
          (p.component IN ('1', '11', '12', '13') AND ${chapterExpression("xkp")} NOT BETWEEN 1 AND 6)
          OR (p.component IN ('2', '21', '22', '23') AND ${chapterExpression("xkp")} NOT BETWEEN 7 AND 10)
        )
    )
  `;
}

function pct(value: number, total: number) {
  return total > 0 ? Number(((value / total) * 100).toFixed(2)) : 0;
}

function metricFromFilter(filters: QuestionFilter): "questions" | "marks" {
  return filters.metric === "marks" ? "marks" : "questions";
}

function sectionExpression(alias = "kp") {
  return `SUBSTR(${alias}.syllabus_ref, 1, CASE WHEN INSTR(SUBSTR(${alias}.syllabus_ref, INSTR(${alias}.syllabus_ref, '.') + 1), '.') = 0 THEN LENGTH(${alias}.syllabus_ref) ELSE INSTR(${alias}.syllabus_ref, '.') + INSTR(SUBSTR(${alias}.syllabus_ref, INSTR(${alias}.syllabus_ref, '.') + 1), '.') - 1 END)`;
}

function mapPaper(row: Record<string, unknown>): PaperSummary {
  return {
    paperId: String(row.paper_id),
    year: n(row.year),
    season: normalizeText(row.season),
    component: normalizeText(row.component),
    variant: normalizeText(row.variant),
    questionCount: n(row.question_count),
    tagLinkCount: n(row.tag_link_count),
    reviewQuestionCount: n(row.review_question_count),
    marksTotalSum: n(row.marks_total_sum),
    weightedMarksSum: n(row.weighted_marks_sum),
    validationStatus: normalizeText(row.validation_status),
  };
}

function mapKnowledgePoint(row: Record<string, unknown>): KnowledgePoint {
  return {
    tagId: String(row.tag_id),
    syllabusRef: normalizeText(row.syllabus_ref),
    topic: normalizeText(row.topic),
    subtopic: normalizeText(row.subtopic),
    knowledgePointCn: normalizeText(row.knowledge_point_cn),
    knowledgePointEn: row.knowledge_point_en ? String(row.knowledge_point_en) : null,
    keywords: row.keywords ? String(row.keywords) : null,
    tagLinkCount: n(row.tag_link_count),
    distinctQuestionCount: n(row.distinct_question_count),
    weightedMarksTotal: n(row.weighted_marks_total),
    minConfidenceScore: row.min_confidence_score == null ? null : n(row.min_confidence_score),
    reviewLinkCount: n(row.review_link_count),
  };
}

function mapQuestion(row: Record<string, unknown>): QuestionRow {
  const tagIds = normalizeText(row.all_tag_ids ?? row.tag_ids);

  return {
    paperId: String(row.paper_id),
    paperType: String(row.paper_type ?? "Other") as QuestionRow["paperType"],
    sourceType: normalizeText(row.source_type),
    kpPaper: row.kp_paper == null ? null : String(row.kp_paper),
    year: n(row.year),
    season: normalizeText(row.season),
    component: normalizeText(row.component),
    variant: normalizeText(row.variant),
    questionRef: String(row.question_ref),
    questionOrder: n(row.question_order),
    qpFile: normalizeText(row.qp_file),
    qpPdfPage: n(row.qp_pdf_page),
    msFile: normalizeText(row.ms_file),
    msPdfPage: n(row.ms_pdf_page),
    marksTotal: n(row.marks_total),
    tagCount: n(row.tag_count),
    primaryTagId: row.primary_tag_id ? String(row.primary_tag_id) : null,
    tagIds,
    allTagIds: tagIds,
    topic: normalizeText(row.topic),
    subtopic: normalizeText(row.subtopic),
    knowledgePointCn: normalizeText(row.knowledge_point_cn),
    syllabusRefs: normalizeText(row.syllabus_refs),
    weightedMarksSum: n(row.weighted_marks_sum),
    confidence: String(row.confidence) as Confidence,
    confidenceScore: n(row.confidence_score),
    needsReview: n(row.needs_review),
    evidence: row.evidence ? String(row.evidence) : null,
  };
}

export function getDashboardSummary(): DashboardSummary {
  const row = getDb()
    .prepare(
      `
      SELECT
        (SELECT COUNT(*) FROM papers) AS papers,
        (SELECT COUNT(*) FROM questions) AS questions,
        (SELECT COUNT(*) FROM question_tags) AS tag_links,
        (SELECT COUNT(*) FROM review_items) AS review_items,
        (SELECT COUNT(*) FROM questions WHERE confidence = 'high') AS high_confidence_questions,
        (SELECT COUNT(*) FROM questions WHERE confidence = 'medium') AS medium_confidence_questions,
        (SELECT COUNT(*) FROM questions WHERE confidence = 'low') AS low_confidence_questions
    `
    )
    .get() as Record<string, unknown>;

  return {
    papers: n(row.papers),
    questions: n(row.questions),
    tagLinks: n(row.tag_links),
    reviewItems: n(row.review_items),
    highConfidenceQuestions: n(row.high_confidence_questions),
    mediumConfidenceQuestions: n(row.medium_confidence_questions),
    lowConfidenceQuestions: n(row.low_confidence_questions),
  };
}

export function getPaperSummaries(limit = 200): PaperSummary[] {
  const rows = getDb()
    .prepare(
      `
      SELECT s.*, p.year, p.season, p.component, p.variant
      FROM v_summary_by_paper s
      JOIN papers p ON p.paper_id = s.paper_id
      ORDER BY p.year DESC, p.season DESC, p.component ASC
      LIMIT ?
    `
    )
    .all(limit) as Record<string, unknown>[];

  return rows.map(mapPaper);
}

export function getPaperDetail(paperId: string): PaperDetail | null {
  const paper = getDb()
    .prepare(
      `
      SELECT s.*, p.year, p.season, p.component, p.variant, p.qp_file, p.ms_file, p.qp_pdf_pages, p.ms_pdf_pages
      FROM v_summary_by_paper s
      JOIN papers p ON p.paper_id = s.paper_id
      WHERE p.paper_id = ?
    `
    )
    .get(paperId) as Record<string, unknown> | undefined;

  if (!paper) return null;

  const questions = searchQuestions({ paperId, limit: 300 });
  return {
    ...mapPaper(paper),
    qpFile: normalizeText(paper.qp_file),
    msFile: normalizeText(paper.ms_file),
    qpPdfPages: n(paper.qp_pdf_pages),
    msPdfPages: n(paper.ms_pdf_pages),
    questions,
  };
}

export function searchKnowledgePoints(query = "", limit = 80): KnowledgePoint[] {
  const q = query.trim();
  const rows = getDb()
    .prepare(
      `
      SELECT b.*, kp.knowledge_point_en, kp.keywords
      FROM v_by_knowledge_point b
      JOIN knowledge_points kp ON kp.tag_id = b.tag_id
      WHERE
        ? = ''
        OR b.tag_id = ?
        OR b.syllabus_ref = ?
        OR b.syllabus_ref LIKE ?
        OR b.syllabus_ref LIKE ?
        OR b.topic LIKE ?
        OR b.subtopic LIKE ?
        OR b.knowledge_point_cn LIKE ?
        OR COALESCE(kp.knowledge_point_en, '') LIKE ?
        OR COALESCE(kp.keywords, '') LIKE ?
      ORDER BY b.distinct_question_count DESC, b.weighted_marks_total DESC, b.tag_id ASC
      LIMIT ?
    `
    )
    .all(q, q, q, `${q}.%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, limit) as Record<string, unknown>[];

  return rows.map(mapKnowledgePoint);
}

export function getKnowledgePointDetail(tagId: string) {
  const kp = searchKnowledgePoints(tagId, 1).find((item) => item.tagId === tagId);
  if (!kp) return null;
  return {
    ...kp,
    questions: searchQuestions({ tagId, limit: 300 }),
  };
}

function normalizeFilter(filters: QuestionFilter & { paper?: string; tag?: string } = {}): QuestionFilter {
  return {
    ...filters,
    paperId: filters.paperId ?? filters.paper,
    tagId: filters.tagId ?? filters.tag,
    includeSecondary: filters.includeSecondary ?? !filters.primaryOnly,
  };
}

function buildQuestionFilterWhere(rawFilters: QuestionFilter & { paper?: string; tag?: string } = {}) {
  const filters = normalizeFilter(rawFilters);
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (filters.paperType === "paper1") {
    clauses.push("p.component IN ('1', '11', '12', '13')");
  }

  if (filters.paperType === "paper2") {
    clauses.push("p.component IN ('2', '21', '22', '23')");
  }

  if (filters.sourceType) {
    clauses.push("p.source_type = ?");
    params.push(filters.sourceType);
  }

  if (filters.component) {
    clauses.push("p.component = ?");
    params.push(filters.component);
  }

  if (filters.variant) {
    clauses.push("p.variant = ?");
    params.push(filters.variant);
  }

  if (filters.paperId) {
    clauses.push("p.paper_id = ?");
    params.push(filters.paperId);
  }

  if (filters.year) {
    clauses.push("p.year = ?");
    params.push(filters.year);
  }

  if (filters.yearFrom) {
    clauses.push("p.year >= ?");
    params.push(filters.yearFrom);
  }

  if (filters.yearTo) {
    clauses.push("p.year <= ?");
    params.push(filters.yearTo);
  }

  if (filters.season) {
    clauses.push("p.season = ?");
    params.push(filters.season);
  }

  if (filters.topic) {
    clauses.push(`
      EXISTS (
        SELECT 1
        FROM question_tags fqt
        JOIN knowledge_points fkp ON fkp.tag_id = fqt.tag_id
        WHERE fqt.question_id = q.question_id
          AND fkp.topic = ?
          ${filters.primaryOnly ? "AND fqt.tag_role = 'primary'" : ""}
      )
    `);
    params.push(filters.topic);
  }

  if (filters.subtopic) {
    clauses.push(`
      EXISTS (
        SELECT 1
        FROM question_tags fqt
        JOIN knowledge_points fkp ON fkp.tag_id = fqt.tag_id
        WHERE fqt.question_id = q.question_id
          AND fkp.subtopic = ?
          ${filters.primaryOnly ? "AND fqt.tag_role = 'primary'" : ""}
      )
    `);
    params.push(filters.subtopic);
  }

  if (filters.syllabusRef) {
    clauses.push(`
      EXISTS (
        SELECT 1
        FROM question_tags fqt
        JOIN knowledge_points fkp ON fkp.tag_id = fqt.tag_id
        WHERE fqt.question_id = q.question_id
          AND (fkp.syllabus_ref = ? OR fkp.syllabus_ref LIKE ?)
          ${filters.primaryOnly ? "AND fqt.tag_role = 'primary'" : ""}
      )
    `);
    params.push(filters.syllabusRef, `${filters.syllabusRef}.%`);
  }

  if (filters.tagId) {
    clauses.push(`
      EXISTS (
        SELECT 1
        FROM question_tags fqt
        WHERE fqt.question_id = q.question_id
          AND fqt.tag_id = ?
          ${filters.primaryOnly ? "AND fqt.tag_role = 'primary'" : ""}
      )
    `);
    params.push(filters.tagId);
  }

  const knowledgePointText = filters.knowledgePointText?.trim();
  if (knowledgePointText) {
    clauses.push(`
      EXISTS (
        SELECT 1
        FROM question_tags fqt
        JOIN knowledge_points fkp ON fkp.tag_id = fqt.tag_id
        WHERE fqt.question_id = q.question_id
          AND (
            fkp.knowledge_point_cn LIKE ?
            OR COALESCE(fkp.knowledge_point_en, '') LIKE ?
            OR COALESCE(fkp.keywords, '') LIKE ?
          )
          ${filters.primaryOnly ? "AND fqt.tag_role = 'primary'" : ""}
      )
    `);
    const like = `%${knowledgePointText}%`;
    params.push(like, like, like);
  }

  if (filters.confidence && ["high", "medium", "low"].includes(filters.confidence)) {
    clauses.push("q.confidence = ?");
    params.push(filters.confidence);
  }

  if (filters.needsReview) {
    clauses.push("q.needs_review = 1");
  }

  if (filters.excludeReview) {
    clauses.push("q.needs_review = 0");
  }

  if (filters.excludeLowConfidence) {
    clauses.push("q.confidence != 'low'");
  }

  if (filters.strictPaperSyllabus) {
    clauses.push(strictPaperSyllabusClause());
  }

  if (filters.marksMin != null && Number.isFinite(filters.marksMin)) {
    clauses.push("q.marks_total >= ?");
    params.push(filters.marksMin);
  }

  if (filters.marksMax != null && Number.isFinite(filters.marksMax)) {
    clauses.push("q.marks_total <= ?");
    params.push(filters.marksMax);
  }

  const keyword = filters.keyword?.trim();
  if (keyword) {
    clauses.push(`
      (
        p.paper_id LIKE ?
        OR p.qp_file LIKE ?
        OR p.ms_file LIKE ?
        OR q.question_ref LIKE ?
        OR COALESCE(q.evidence, '') LIKE ?
        OR EXISTS (
          SELECT 1
          FROM question_tags kqt
          JOIN knowledge_points kkp ON kkp.tag_id = kqt.tag_id
          WHERE kqt.question_id = q.question_id
            AND (
              kkp.tag_id LIKE ?
              OR kkp.topic LIKE ?
              OR kkp.subtopic LIKE ?
              OR kkp.knowledge_point_cn LIKE ?
              OR COALESCE(kkp.knowledge_point_en, '') LIKE ?
              OR COALESCE(kkp.keywords, '') LIKE ?
            )
        )
      )
    `);
    const like = `%${keyword}%`;
    params.push(like, like, like, like, like, like, like, like, like, like, like);
  }

  return {
    filters,
    whereSql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "",
    params,
  };
}

export function searchQuestions(rawFilters: QuestionFilter & { paper?: string; tag?: string } = {}): QuestionRow[] {
  const { filters, whereSql, params } = buildQuestionFilterWhere(rawFilters);
  const limit = Math.min(Math.max(Number(filters.limit ?? 250), 1), 2000);

  const rows = getDb()
    .prepare(
      `
      WITH filtered_questions AS (
        SELECT q.question_id
        FROM questions q
        JOIN papers p ON p.paper_id = q.paper_id
        ${whereSql}
      )
      SELECT
        p.paper_id,
        ${paperTypeExpression("p")} AS paper_type,
        p.source_type,
        p.year,
        p.season,
        p.component,
        p.variant,
        p.qp_file,
        p.ms_file,
        q.question_ref,
        q.question_order,
        q.qp_pdf_page,
        q.ms_pdf_page,
        q.marks_total,
        COUNT(qt.question_tag_id) AS tag_count,
        MAX(CASE WHEN qt.tag_role = 'primary' THEN qt.tag_id END) AS primary_tag_id,
        GROUP_CONCAT(qt.tag_id, '; ') AS all_tag_ids,
        GROUP_CONCAT(kp.syllabus_ref, '; ') AS syllabus_refs,
        GROUP_CONCAT(DISTINCT kp.topic) AS topic,
        GROUP_CONCAT(DISTINCT kp.subtopic) AS subtopic,
        GROUP_CONCAT(DISTINCT kp.knowledge_point_cn) AS knowledge_point_cn,
        GROUP_CONCAT(DISTINCT kp.paper) AS kp_paper,
        ROUND(SUM(qt.weighted_marks_for_tag), 3) AS weighted_marks_sum,
        q.confidence,
        q.confidence_score,
        q.needs_review,
        q.evidence
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
      JOIN papers p ON p.paper_id = q.paper_id
      JOIN question_tags qt ON qt.question_id = q.question_id
      JOIN knowledge_points kp ON kp.tag_id = qt.tag_id
      ${filters.primaryOnly ? "WHERE qt.tag_role = 'primary'" : ""}
      GROUP BY q.question_id
      ORDER BY p.year DESC, p.season DESC, p.paper_id ASC, q.question_order ASC
      LIMIT ?
    `
    )
    .all(...params, limit) as Record<string, unknown>[];

  return rows.map(mapQuestion);
}

export function getFilterOptions(): FilterOptions {
  const db = getDb();
  const paperRows = db
    .prepare(
      `
      SELECT paper_id, source_type, year, season, component, variant
      FROM papers
      ORDER BY year DESC, season DESC, component ASC, variant ASC
    `
    )
    .all() as Record<string, unknown>[];

  const tagRows = db
    .prepare(
      `
      SELECT tag_id, syllabus_ref, topic, subtopic, knowledge_point_cn
      FROM knowledge_points
      ORDER BY CAST(SUBSTR(tag_id, 3) AS INTEGER), tag_id
    `
    )
    .all() as Record<string, unknown>[];

  return {
    paperIds: paperRows.map((row) => String(row.paper_id)),
    years: [...new Set(paperRows.map((row) => n(row.year)))].sort((a, b) => b - a),
    seasons: [...new Set(paperRows.map((row) => String(row.season)))].sort(),
    components: [...new Set(paperRows.map((row) => String(row.component)))].sort((a, b) => Number(a) - Number(b)),
    variants: [...new Set(paperRows.map((row) => String(row.variant)))].sort((a, b) => Number(a) - Number(b)),
    topics: [...new Set(tagRows.map((row) => String(row.topic)))],
    subtopics: [...new Set(tagRows.map((row) => String(row.subtopic)))],
    syllabusSections: buildSyllabusSections(tagRows),
    tags: tagRows.map((row) => ({
      tagId: String(row.tag_id),
      topic: normalizeText(row.topic),
      subtopic: normalizeText(row.subtopic),
      knowledgePointCn: normalizeText(row.knowledge_point_cn),
    })),
  };
}

function buildSyllabusSections(rows: Record<string, unknown>[]) {
  const bySection = new Map<string, string>();

  for (const row of rows) {
    const ref = normalizeText(row.syllabus_ref);
    const section = ref.split(".").slice(0, 2).join(".");
    if (!section) continue;
    const subtopic = normalizeText(row.subtopic);
    const topic = normalizeText(row.topic);
    bySection.set(section, subtopic || topic || section);
  }

  return [...bySection.entries()]
    .map(([section, label]) => ({ section, label }))
    .sort((a, b) => a.section.localeCompare(b.section, undefined, { numeric: true }));
}

export function getReviewQueue(): ReviewItem[] {
  const rows = getDb()
    .prepare(
      `
      SELECT *
      FROM v_review_queue
      ORDER BY confidence_score ASC, paper_id ASC, question_order ASC
    `
    )
    .all() as Record<string, unknown>[];

  return rows.map((row) => ({
    paperId: String(row.paper_id),
    year: n(row.year),
    season: normalizeText(row.season),
    component: normalizeText(row.component),
    variant: normalizeText(row.variant),
    questionRef: String(row.question_ref),
    questionOrder: n(row.question_order),
    marksTotal: n(row.marks_total),
    primaryTagId: row.primary_tag_id ? String(row.primary_tag_id) : null,
    tagIds: normalizeText(row.tag_ids),
    reviewReason: normalizeText(row.review_reason),
    confidence: String(row.confidence) as Confidence,
    confidenceScore: n(row.confidence_score),
    evidence: row.evidence ? String(row.evidence) : null,
  }));
}

function distinctQuestionCte(rawFilters: QuestionFilter = {}) {
  const { whereSql, params } = buildQuestionFilterWhere(rawFilters);
  return {
    cte: `
      WITH filtered_questions AS (
        SELECT q.question_id
        FROM questions q
        JOIN papers p ON p.paper_id = q.paper_id
        ${whereSql}
      )
    `,
    params,
  };
}

export function getAnalytics(rawFilters: QuestionFilter = {}): Analytics {
  const normalizedFilters = normalizeFilter(rawFilters);
  const { cte, params } = distinctQuestionCte(rawFilters);
  const db = getDb();

  const total = db
    .prepare(
      `
      ${cte}
      SELECT COUNT(*) AS question_count, COALESCE(SUM(q.marks_total), 0) AS marks_total
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
    `
    )
    .get(...params) as Record<string, unknown>;

  const paperTypeRows = db
    .prepare(
      `
      ${cte}
      SELECT ${paperTypeExpression("p")} AS paper_type, COUNT(*) AS question_count, COALESCE(SUM(q.marks_total), 0) AS marks_total
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
      JOIN papers p ON p.paper_id = q.paper_id
      GROUP BY paper_type
      ORDER BY paper_type
    `
    )
    .all(...params) as Record<string, unknown>[];

  const componentRows = db
    .prepare(
      `
      ${cte}
      SELECT p.component, ${paperTypeExpression("p")} AS paper_type, COUNT(*) AS question_count, COALESCE(SUM(q.marks_total), 0) AS marks_total
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
      JOIN papers p ON p.paper_id = q.paper_id
      GROUP BY p.component, paper_type
      ORDER BY CAST(p.component AS INTEGER), p.component
    `
    )
    .all(...params) as Record<string, unknown>[];

  const topicRows = db
    .prepare(
      `
      ${cte}
      SELECT kp.topic, COUNT(DISTINCT q.question_id) AS question_count, ROUND(SUM(qt.weighted_marks_for_tag), 3) AS marks_total
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
      JOIN question_tags qt ON qt.question_id = q.question_id
      JOIN knowledge_points kp ON kp.tag_id = qt.tag_id
      GROUP BY kp.topic
      ORDER BY marks_total DESC, question_count DESC
    `
    )
    .all(...params) as Record<string, unknown>[];

  const subtopicRows = db
    .prepare(
      `
      ${cte}
      SELECT kp.topic, kp.subtopic, COUNT(DISTINCT q.question_id) AS question_count, ROUND(SUM(qt.weighted_marks_for_tag), 3) AS marks_total
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
      JOIN question_tags qt ON qt.question_id = q.question_id
      JOIN knowledge_points kp ON kp.tag_id = qt.tag_id
      GROUP BY kp.topic, kp.subtopic
      ORDER BY marks_total DESC, question_count DESC
    `
    )
    .all(...params) as Record<string, unknown>[];

  const sectionRows = db
    .prepare(
      `
      ${cte}
      SELECT
        ${sectionExpression("kp")} AS section,
        kp.subtopic AS label,
        kp.topic,
        COUNT(DISTINCT q.question_id) AS question_count,
        ROUND(SUM(qt.weighted_marks_for_tag), 3) AS marks_total
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
      JOIN question_tags qt ON qt.question_id = q.question_id
      JOIN knowledge_points kp ON kp.tag_id = qt.tag_id
      GROUP BY section, kp.subtopic, kp.topic
      ORDER BY section ASC
    `
    )
    .all(...params) as Record<string, unknown>[];

  const kpRows = db
    .prepare(
      `
      ${cte}
      SELECT
        kp.tag_id,
        kp.topic,
        kp.subtopic,
        kp.knowledge_point_cn,
        kp.paper AS kp_paper,
        COUNT(DISTINCT q.question_id) AS question_count,
        ROUND(SUM(qt.weighted_marks_for_tag), 3) AS marks_total
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
      JOIN question_tags qt ON qt.question_id = q.question_id
      JOIN knowledge_points kp ON kp.tag_id = qt.tag_id
      GROUP BY kp.tag_id, kp.topic, kp.subtopic, kp.knowledge_point_cn, kp.paper
      ORDER BY marks_total DESC, question_count DESC, kp.tag_id ASC
    `
    )
    .all(...params) as Record<string, unknown>[];

  const yearRows = db
    .prepare(
      `
      ${cte}
      SELECT p.year, COUNT(*) AS question_count, COALESCE(SUM(q.marks_total), 0) AS marks_total
      FROM filtered_questions fq
      JOIN questions q ON q.question_id = fq.question_id
      JOIN papers p ON p.paper_id = q.paper_id
      GROUP BY p.year
      ORDER BY p.year ASC
    `
    )
    .all(...params) as Record<string, unknown>[];

  const totalQuestions = n(total.question_count);
  const totalMarks = n(total.marks_total);
  const metric = metricFromFilter(normalizedFilters);

  return {
    totalQuestions,
    totalMarks,
    metric,
    denominatorLabel: metric === "marks" ? `${totalMarks} total marks in current range` : `${totalQuestions} questions in current range`,
    paperType: paperTypeRows.map((row) => ({
      paperType: normalizeText(row.paper_type),
      questionCount: n(row.question_count),
      marksTotal: n(row.marks_total),
      questionPct: pct(n(row.question_count), totalQuestions),
      marksPct: pct(n(row.marks_total), totalMarks),
    })),
    components: componentRows.map((row) => ({
      component: normalizeText(row.component),
      paperType: normalizeText(row.paper_type),
      questionCount: n(row.question_count),
      marksTotal: n(row.marks_total),
      questionPct: pct(n(row.question_count), totalQuestions),
      marksPct: pct(n(row.marks_total), totalMarks),
    })),
    topics: topicRows.map((row) => ({
      topic: normalizeText(row.topic),
      questionCount: n(row.question_count),
      marksTotal: n(row.marks_total),
      questionPct: pct(n(row.question_count), totalQuestions),
      marksPct: pct(n(row.marks_total), totalMarks),
    })),
    subtopics: subtopicRows.map((row) => ({
      topic: normalizeText(row.topic),
      subtopic: normalizeText(row.subtopic),
      questionCount: n(row.question_count),
      marksTotal: n(row.marks_total),
      questionPct: pct(n(row.question_count), totalQuestions),
      marksPct: pct(n(row.marks_total), totalMarks),
    })),
    sections: sectionRows.map((row) => ({
      section: normalizeText(row.section),
      label: normalizeText(row.label),
      topic: normalizeText(row.topic),
      questionCount: n(row.question_count),
      marksTotal: n(row.marks_total),
      questionPct: pct(n(row.question_count), totalQuestions),
      marksPct: pct(n(row.marks_total), totalMarks),
    })),
    knowledgePoints: kpRows.map((row) => ({
      tagId: String(row.tag_id),
      topic: normalizeText(row.topic),
      subtopic: normalizeText(row.subtopic),
      knowledgePointCn: normalizeText(row.knowledge_point_cn),
      kpPaper: row.kp_paper == null ? null : String(row.kp_paper),
      questionCount: n(row.question_count),
      marksTotal: n(row.marks_total),
      questionPct: pct(n(row.question_count), totalQuestions),
      marksPct: pct(n(row.marks_total), totalMarks),
    })),
    yearTrend: yearRows.map((row) => ({
      year: n(row.year),
      questionCount: n(row.question_count),
      marksTotal: n(row.marks_total),
      questionPct: pct(n(row.question_count), totalQuestions),
      marksPct: pct(n(row.marks_total), totalMarks),
    })),
  };
}

export function getStats(): Stats {
  const highFrequencyKps = searchKnowledgePoints("", 15);
  const topicRows = getDb()
    .prepare(
      `
      SELECT
        topic,
        COUNT(*) AS tag_link_count,
        COUNT(DISTINCT paper_id || ':' || question_ref) AS distinct_question_count,
        ROUND(SUM(weighted_marks_for_tag), 3) AS weighted_marks_total
      FROM v_question_tag_links
      GROUP BY topic
      ORDER BY weighted_marks_total DESC
    `
    )
    .all() as Record<string, unknown>[];
  const confidenceRows = getDb()
    .prepare(
      `
      SELECT confidence, COUNT(*) AS question_count
      FROM questions
      GROUP BY confidence
      ORDER BY CASE confidence WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END
    `
    )
    .all() as Record<string, unknown>[];

  return {
    highFrequencyKps,
    topicWeightedMarks: topicRows.map((row) => ({
      topic: normalizeText(row.topic),
      tagLinkCount: n(row.tag_link_count),
      distinctQuestionCount: n(row.distinct_question_count),
      weightedMarksTotal: n(row.weighted_marks_total),
    })),
    confidenceBreakdown: confidenceRows.map((row) => ({
      confidence: String(row.confidence) as Confidence,
      questionCount: n(row.question_count),
    })),
  };
}

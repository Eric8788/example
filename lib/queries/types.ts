export type Confidence = "high" | "medium" | "low";

export type DashboardSummary = {
  papers: number;
  questions: number;
  tagLinks: number;
  reviewItems: number;
  highConfidenceQuestions: number;
  mediumConfidenceQuestions: number;
  lowConfidenceQuestions: number;
};

export type PaperSummary = {
  paperId: string;
  year: number;
  season: string;
  component: string;
  variant: string;
  questionCount: number;
  tagLinkCount: number;
  reviewQuestionCount: number;
  marksTotalSum: number;
  weightedMarksSum: number;
  validationStatus: string;
};

export type PaperDetail = PaperSummary & {
  qpFile: string;
  msFile: string;
  qpPdfPages: number;
  msPdfPages: number;
  questions: QuestionRow[];
};

export type KnowledgePoint = {
  tagId: string;
  syllabusRef: string;
  topic: string;
  subtopic: string;
  knowledgePointCn: string;
  knowledgePointEn: string | null;
  keywords: string | null;
  tagLinkCount: number;
  distinctQuestionCount: number;
  weightedMarksTotal: number;
  minConfidenceScore: number | null;
  reviewLinkCount: number;
};

export type QuestionRow = {
  paperId: string;
  paperType: "Paper 1" | "Paper 2" | "Other";
  sourceType: string;
  kpPaper: string | null;
  year: number;
  season: string;
  component: string;
  variant: string;
  questionRef: string;
  questionOrder: number;
  qpFile: string;
  qpPdfPage: number;
  msFile: string;
  msPdfPage: number;
  marksTotal: number;
  tagCount: number;
  primaryTagId: string | null;
  tagIds: string;
  allTagIds: string;
  topic: string;
  subtopic: string;
  knowledgePointCn: string;
  syllabusRefs: string;
  weightedMarksSum: number;
  confidence: Confidence;
  confidenceScore: number;
  needsReview: number;
  evidence: string | null;
};

export type ReviewItem = {
  paperId: string;
  year: number;
  season: string;
  component: string;
  variant: string;
  questionRef: string;
  questionOrder: number;
  marksTotal: number;
  primaryTagId: string | null;
  tagIds: string;
  reviewReason: string;
  confidence: Confidence;
  confidenceScore: number;
  evidence: string | null;
};

export type Stats = {
  highFrequencyKps: KnowledgePoint[];
  topicWeightedMarks: Array<{
    topic: string;
    tagLinkCount: number;
    distinctQuestionCount: number;
    weightedMarksTotal: number;
  }>;
  confidenceBreakdown: Array<{
    confidence: Confidence;
    questionCount: number;
  }>;
};

export type QuestionFilter = {
  paperType?: "paper1" | "paper2";
  sourceType?: "past_paper" | "specimen";
  component?: string;
  variant?: string;
  paperId?: string;
  year?: number;
  yearFrom?: number;
  yearTo?: number;
  season?: string;
  topic?: string;
  subtopic?: string;
  syllabusRef?: string;
  tagId?: string;
  knowledgePointText?: string;
  primaryOnly?: boolean;
  includeSecondary?: boolean;
  confidence?: Confidence;
  needsReview?: boolean;
  excludeReview?: boolean;
  excludeLowConfidence?: boolean;
  strictPaperSyllabus?: boolean;
  marksMin?: number;
  marksMax?: number;
  keyword?: string;
  metric?: "questions" | "marks";
  groupBy?: "topic" | "subtopic" | "section" | "paperType" | "year";
  sortKey?: "section" | "paper" | "question" | "marks" | "chapter" | "confidence" | "review";
  sortDirection?: "asc" | "desc";
  tableGroup?: "section" | "chapter" | "paper" | "none";
  limit?: number;
};

export type AssignmentPlanBasis = "section" | "topic" | "knowledgePoint";

export type AssignmentPlanBucket = {
  key: string;
  label: string;
  topic: string | null;
  historicalQuestions: number;
  historicalMarks: number;
  historicalShare: number;
  targetMarks: number;
  selectedMarks: number;
  selectedQuestions: number;
};

export type AssignmentPlanQuestion = {
  bucketKey: string;
  bucketLabel: string;
  question: QuestionRow;
};

export type AssignmentPlan = {
  title: string;
  basis: AssignmentPlanBasis;
  targetMarks: number;
  actualMarks: number;
  actualQuestions: number;
  exactTarget: boolean;
  filters: QuestionFilter;
  denominatorLabel: string;
  buckets: AssignmentPlanBucket[];
  questions: AssignmentPlanQuestion[];
  notes: string[];
};

export type FilterOptions = {
  paperIds: string[];
  years: number[];
  seasons: string[];
  components: string[];
  variants: string[];
  topics: string[];
  subtopics: string[];
  syllabusSections: Array<{
    section: string;
    label: string;
  }>;
  tags: Array<{
    tagId: string;
    topic: string;
    subtopic: string;
    knowledgePointCn: string;
  }>;
};

export type Analytics = {
  totalQuestions: number;
  totalMarks: number;
  metric: "questions" | "marks";
  denominatorLabel: string;
  paperType: Array<{
    paperType: string;
    questionCount: number;
    marksTotal: number;
    questionPct: number;
    marksPct: number;
  }>;
  components: Array<{
    component: string;
    paperType: string;
    questionCount: number;
    marksTotal: number;
    questionPct: number;
    marksPct: number;
  }>;
  topics: Array<{
    topic: string;
    questionCount: number;
    marksTotal: number;
    questionPct: number;
    marksPct: number;
  }>;
  subtopics: Array<{
    topic: string;
    subtopic: string;
    questionCount: number;
    marksTotal: number;
    questionPct: number;
    marksPct: number;
  }>;
  sections: Array<{
    section: string;
    label: string;
    topic: string;
    questionCount: number;
    marksTotal: number;
    questionPct: number;
    marksPct: number;
  }>;
  knowledgePoints: Array<{
    tagId: string;
    topic: string;
    subtopic: string;
    knowledgePointCn: string;
    kpPaper: string | null;
    questionCount: number;
    marksTotal: number;
    questionPct: number;
    marksPct: number;
  }>;
  yearTrend: Array<{
    year: number;
    questionCount: number;
    marksTotal: number;
    questionPct: number;
    marksPct: number;
  }>;
};

export type QuestionSetPreview = {
  filters: QuestionFilter;
  questions: QuestionRow[];
  totalQuestions: number;
  totalMarks: number;
};

export type QuestionSetRecord = {
  id: number;
  title: string;
  description: string | null;
  filtersJson: string;
  questionCount: number;
  totalMarks: number;
  createdAt: string;
};

export type ExportRecord = {
  id: number;
  questionSetId: number;
  format: "xlsx" | "md";
  filePath: string;
  createdAt: string;
};

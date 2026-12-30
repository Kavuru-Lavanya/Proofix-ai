export type ComplianceStatus =
  | 'SUPPORTED'
  | 'PARTIALLY SUPPORTED'
  | 'UNSUPPORTED'
  | 'INSUFFICIENT EVIDENCE';

export type Severity = 'Critical' | 'High' | 'Medium' | 'Low';

export type PageKey =
  | 'dashboard'
  | 'demo'
  | 'documents'
  | 'requirements'
  | 'audit'
  | 'traceability'
  | 'gaps'
  | 'comparison';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
  is_demo: boolean;
  created_at: string;
  last_login_at?: string | null;
}

export interface AiStatus {
  provider: 'gemini' | 'openai' | 'local';
  is_local_fallback: boolean;
  model: string;
  embedding_engine: string;
  label: string;
  has_gemini_key: boolean;
  has_openai_key: boolean;
}

export interface DocumentItem {
  id: number;
  filename: string;
  original_filename: string;
  file_type: string;
  file_size: number;
  page_count: number;
  page_numbering_mode: string;
  char_count: number;
  chunk_count: number;
  status: string;
  error_message?: string | null;
  is_demo: boolean;
  doc_date?: string | null;
  staleness_warning?: string | null;
  sha256?: string | null;
  created_at: string;
}

export interface DocumentChunk {
  id: number;
  document_id: number;
  chunk_index: number;
  page_number: number;
  section_heading?: string | null;
  text: string;
  char_start: number;
  char_end: number;
  embedding_model?: string | null;
  is_demo?: boolean;
}

export interface RequirementItem {
  id: number;
  req_code: string;
  title: string;
  description: string;
  category: string;
  severity: Severity;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface RetrievedChunk {
  id: number;
  document_id: number;
  document_filename: string;
  page_number: number;
  section_heading?: string | null;
  text: string;
  similarity: number;
  staleness_warning?: string | null;
}

export interface AuditSummary {
  total_requirements: number;
  total_documents: number;
  supported: number;
  partially_supported: number;
  unsupported: number;
  insufficient_evidence: number;
  compliance_coverage_pct: number;
  weighted_readiness_pct?: number;
  contradictions: number;
  outdated_references: number;
  high_severity_gaps: number;
  keyword_false_positives: number;
  chunks_searched: number;
}

export interface AuditRun {
  id: number;
  name: string;
  mode: string;
  embedding_mode: string;
  is_demo: boolean;
  status: 'running' | 'completed' | 'failed';
  current_step?: string | null;
  progress_pct: number;
  document_ids: number[];
  requirement_ids: number[];
  summary?: AuditSummary | null;
  started_at: string;
  completed_at?: string | null;
  error_message?: string | null;
}

export interface AuditResult {
  id: number;
  audit_run_id: number;
  requirement_id: number;
  req_code: string;
  req_title: string;
  req_description: string;
  req_category: string;
  req_severity: Severity;
  status: ComplianceStatus;
  confidence_score: number;
  confidence_label: string;
  evidence_excerpt?: string | null;
  document_id?: number | null;
  document_filename?: string | null;
  page_number?: number | null;
  section_heading?: string | null;
  chunk_id?: number | null;
  evidence_relevance: number;
  explanation: string;
  missing_evidence?: string | null;
  recommended_action?: string | null;
  retrieved_chunks?: RetrievedChunk[] | null;
  keyword_status?: string | null;
  keyword_excerpt?: string | null;
  keyword_document?: string | null;
  keyword_page?: number | null;
  keyword_note?: string | null;
  is_contradiction: boolean;
  contradiction_detail?: string | null;
  is_outdated: boolean;
  outdated_detail?: string | null;
  verification_method: string;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  action: string;
  entity_type: string;
  entity_id?: number | null;
  detail: string;
  created_at: string;
}

export interface DashboardData {
  ai: AiStatus;
  metrics: {
    total_documents: number;
    total_documents_all: number;
    total_requirements_library: number;
    total_requirements_checked: number;
    supported: number;
    partially_supported: number;
    unsupported: number;
    insufficient_evidence: number;
    compliance_coverage_pct: number;
    weighted_readiness_pct: number;
    high_severity_gaps: number;
    contradictions: number;
    outdated_references: number;
    keyword_false_positives: number;
    chunks_indexed: number;
  };
  status_distribution: Array<{ name: string; key: ComplianceStatus; value: number; color: string }>;
  category_breakdown: Array<{
    category: string;
    supported: number;
    partially_supported: number;
    unsupported: number;
    insufficient_evidence: number;
  }>;
  latest_audit_run?: AuditRun | null;
  latest_documents: DocumentItem[];
  latest_findings: AuditResult[];
  recent_activity: ActivityLog[];
  audit_history: AuditRun[];
}

export interface GlobalSearchResult {
  documents: DocumentItem[];
  requirements: RequirementItem[];
  passages: Array<{
    id: number;
    document_id: number;
    page_number: number;
    section_heading?: string | null;
    text: string;
    original_filename: string;
  }>;
}

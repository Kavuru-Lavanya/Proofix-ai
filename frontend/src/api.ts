import type {
  AuditResult,
  AuditRun,
  AuthUser,
  DashboardData,
  DocumentChunk,
  DocumentItem,
  GlobalSearchResult,
  RequirementItem,
  Severity,
} from './types';

const API_BASE = '/api';

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

async function request<T>(
  path: string,
  options?: RequestInit,
  skipAuthRedirect = false
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    ...options,
  });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    if (res.status === 401 && !skipAuthRedirect && unauthorizedHandler) {
      unauthorizedHandler();
    }
    const message = data?.error || `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  getHealth: () => request<{ status: string; ai: DashboardData['ai'] }>('/health', undefined, true),

  getMe: () => request<{ user: AuthUser }>('/auth/me', undefined, true),

  login: (payload: { email: string; password: string }) =>
    request<{ user: AuthUser; token: string }>(
      '/auth/login',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      true
    ),

  register: (payload: { name: string; email: string; password: string; role: string }) =>
    request<{ user: AuthUser; token: string }>(
      '/auth/register',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      true
    ),

  logout: () =>
    request<{ logged_out: boolean }>(
      '/auth/logout',
      { method: 'POST' },
      true
    ),

  updateProfile: (payload: { name: string; role: string }) =>
    request<{ user: AuthUser }>('/auth/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  changePassword: (payload: { current_password: string; new_password: string }) =>
    request<{ updated: boolean }>('/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  getDashboard: () => request<DashboardData>('/dashboard'),

  listDocuments: (includeDemo = true) =>
    request<{ documents: DocumentItem[] }>(`/documents?include_demo=${includeDemo}`),

  uploadDocument: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<{ document: DocumentItem; embedding_model: string }>('/documents/upload', {
      method: 'POST',
      body: formData,
    });
  },

  getDocument: (docId: number) =>
    request<{ document: DocumentItem; chunks: DocumentChunk[] }>(`/documents/${docId}`),

  deleteDocument: (docId: number) =>
    request<{ deleted: boolean; id: number }>(`/documents/${docId}`, { method: 'DELETE' }),

  listRequirements: (params?: { search?: string; category?: string; severity?: string }) => {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.category) qs.set('category', params.category);
    if (params?.severity) qs.set('severity', params.severity);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request<{ requirements: RequirementItem[] }>(`/requirements${suffix}`);
  },

  createRequirement: (payload: {
    req_code: string;
    title: string;
    description: string;
    category: string;
    severity: Severity;
  }) =>
    request<{ requirement: RequirementItem }>('/requirements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  updateRequirement: (
    id: number,
    payload: {
      req_code: string;
      title: string;
      description: string;
      category: string;
      severity: Severity;
    }
  ) =>
    request<{ requirement: RequirementItem }>(`/requirements/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  deleteRequirement: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/requirements/${id}`, { method: 'DELETE' }),

  runAudit: (payload: {
    name?: string;
    document_ids: number[];
    requirement_ids: number[];
    sync?: boolean;
  }) =>
    request<{ audit_run: AuditRun; results?: AuditResult[] }>('/audits/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  listAudits: () => request<{ audits: AuditRun[] }>('/audits'),

  getAudit: (runId: number) =>
    request<{ audit_run: AuditRun; results: AuditResult[]; documents: DocumentItem[] }>(
      `/audits/${runId}`
    ),

  deleteAudit: (runId: number) =>
    request<{ deleted: boolean; id: number }>(`/audits/${runId}`, { method: 'DELETE' }),

  runDemoAudit: (sync = false) =>
    request<{ audit_run: AuditRun; results?: AuditResult[] }>('/demo/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sync }),
    }),

  resetDemoData: () =>
    request<{ status: string; seeded_documents: number; seeded_requirements: number }>(
      '/demo/reset',
      { method: 'POST' }
    ),

  search: (q: string) =>
    request<GlobalSearchResult>(`/search?q=${encodeURIComponent(q)}`),

  pdfReportUrl: (runId: number) => `${API_BASE}/audits/${runId}/report.pdf`,
  jsonExportUrl: (runId: number) => `${API_BASE}/audits/${runId}/export.json`,
  csvExportUrl: (runId: number) => `${API_BASE}/audits/${runId}/export.csv`,
};

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  try {
    const dt = new Date(iso);
    return dt.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

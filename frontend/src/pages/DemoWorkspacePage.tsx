import React from 'react';
import {
  BookOpen,
  Download,
  FileText,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { api, formatBytes } from '../api';
import { SeverityBadge } from '../components/StatusBadge';
import type { AiStatus, AuditRun, DocumentItem, RequirementItem } from '../types';

interface DemoWorkspacePageProps {
  documents: DocumentItem[];
  requirements: RequirementItem[];
  aiStatus?: AiStatus | null;
  latestDemoRun?: AuditRun | null;
  onRunDemoAudit: () => void;
  onResetDemo: () => void;
  onInspectDocument: (docId: number, pageNumber?: number | null) => void;
  onOpenResults: (runId: number) => void;
  isBusy?: boolean;
}

export const DemoWorkspacePage: React.FC<DemoWorkspacePageProps> = ({
  documents,
  requirements,
  aiStatus,
  latestDemoRun,
  onRunDemoAudit,
  onResetDemo,
  onInspectDocument,
  onOpenResults,
  isBusy = false,
}) => {
  const demoDocs = documents.filter((d) => d.is_demo);
  const demoReqs = requirements.filter((r) => r.is_demo);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Banner */}
      <div className="surface-card rounded-2xl border-cyan-500/35 bg-gradient-to-br from-[#0d1f3c] via-[#0f1c33] to-[#083344] p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                Interactive Judge Demo Workspace
              </span>
              <span className="rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                Sample Data — Not Certification
              </span>
            </div>
            <h2 className="mt-3 text-2xl font-extrabold text-white">
              Test Grounded Compliance Verification Live
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">
              Clicking <strong>“Run Live Compliance Audit”</strong> executes the exact production Python pipeline on the preloaded AcmePay PDF, DOCX, and TXT files — extracting text, running semantic cosine retrieval, checking control facets & contradictions, comparing against naive keyword search, and saving results to SQLite.
            </p>
            <p className="mt-2 text-[11px] font-mono text-cyan-300">
              Active Engine: {aiStatus?.label || 'Local Grounded Verification Mode'}
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={onRunDemoAudit}
              className="pulse-cyan inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-3.5 text-sm font-bold text-white shadow-xl hover:opacity-95 disabled:opacity-60 cursor-pointer"
            >
              <PlayCircle className="h-5 w-5" />
              Run Live Compliance Audit
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={onResetDemo}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-500/40 bg-slate-800/60 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/50 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Sample Demo Data
            </button>
          </div>
        </div>

        {latestDemoRun && latestDemoRun.status === 'completed' && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200">
            <span>
              Last Demo Run <strong>#{latestDemoRun.id}</strong> completed:{' '}
              {latestDemoRun.summary?.supported ?? 0} Supported ·{' '}
              {latestDemoRun.summary?.partially_supported ?? 0} Partial ·{' '}
              {latestDemoRun.summary?.unsupported ?? 0} Unsupported ·{' '}
              {latestDemoRun.summary?.insufficient_evidence ?? 0} Insufficient Evidence
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenResults(latestDemoRun.id)}
                className="font-semibold text-emerald-300 hover:underline cursor-pointer"
              >
                Inspect Results →
              </button>
              <a
                href={api.pdfReportUrl(latestDemoRun.id)}
                className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:underline"
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Preloaded Demo Documents */}
      <div className="surface-card rounded-2xl p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <FileText className="h-4 w-4 text-cyan-400" />
          Preloaded Sample Documents ({demoDocs.length})
        </h3>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {demoDocs.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-400">
                    {doc.file_type}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {formatBytes(doc.file_size)}
                  </span>
                </div>
                <p className="mt-2 text-sm font-bold text-[var(--text-primary)] break-words">
                  {doc.original_filename}
                </p>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {doc.page_count} page(s) · {doc.chunk_count} indexed chunks
                </p>
                {doc.staleness_warning && (
                  <p className="mt-2 rounded bg-amber-500/10 px-2 py-1 text-[10px] text-amber-800 dark:text-amber-300">
                    Contains intentional legacy/contradiction test passage
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onInspectDocument(doc.id, 1)}
                className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-400 hover:bg-cyan-500/20 cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Inspect Extracted Text
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Preloaded Demo Requirements */}
      <div className="surface-card rounded-2xl p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Sample Compliance Requirements ({demoReqs.length})
        </h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {demoReqs.map((req) => (
            <div
              key={req.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-cyan-400">{req.req_code}</span>
                <SeverityBadge severity={req.severity} />
              </div>
              <p className="mt-1.5 text-xs font-bold text-[var(--text-primary)]">{req.title}</p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{req.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

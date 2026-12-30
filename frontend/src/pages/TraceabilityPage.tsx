import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Layers,
  Link2,
  ShieldCheck,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import type { AuditResult } from '../types';

interface TraceabilityPageProps {
  results: AuditResult[];
  onInspectDocument: (docId: number, pageNumber?: number | null) => void;
  onSelectResult: (result: AuditResult) => void;
}

export const TraceabilityPage: React.FC<TraceabilityPageProps> = ({
  results,
  onInspectDocument,
  onSelectResult,
}) => {
  const [selectedId, setSelectedId] = useState<number | null>(results[0]?.id ?? null);
  const selected = results.find((r) => r.id === selectedId) || results[0] || null;

  if (results.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-12 text-center animate-fade-in">
        <Link2 className="mx-auto h-10 w-10 text-slate-600" />
        <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
          No traceability chains yet
        </h3>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Run an audit to generate end-to-end evidence traceability links.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12 animate-fade-in">
      {/* Left List of Requirements */}
      <div className="surface-card rounded-2xl p-4 lg:col-span-4 space-y-2 max-h-[calc(100vh-180px)] overflow-y-auto">
        <h3 className="px-2 pb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Select Requirement Trace ({results.length})
        </h3>
        {results.map((r) => {
          const active = selected?.id === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className={`w-full rounded-xl border p-3 text-left transition-all cursor-pointer ${
                active
                  ? 'border-cyan-500/45 bg-cyan-500/10'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-cyan-500/30'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-cyan-400">{r.req_code}</span>
                <StatusBadge status={r.status} compact />
              </div>
              <p className="mt-1 text-xs font-semibold text-[var(--text-primary)] line-clamp-1">
                {r.req_title}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--text-muted)] truncate">
                {r.document_filename
                  ? `${r.document_filename} · p. ${r.page_number}`
                  : 'No source passage cited'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Right Interactive Traceability Chain */}
      {selected && (
        <div className="space-y-5 lg:col-span-8">
          <div className="surface-card rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  End-to-End Evidence Chain
                </h3>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            {/* 5-Node Visual Pipeline */}
            <div className="mt-5 grid gap-3 sm:grid-cols-5">
              {[
                { step: '1. Requirement ID', value: selected.req_code, sub: selected.req_category },
                {
                  step: '2. Retrieved Evidence',
                  value: selected.evidence_excerpt ? 'Excerpt Found' : 'None Found',
                  sub: `sim ${(selected.evidence_relevance * 100).toFixed(1)}%`,
                },
                {
                  step: '3. Source Document',
                  value: selected.document_filename || 'Unmatched',
                  sub: selected.document_filename ? 'Verified file' : 'No citation',
                },
                {
                  step: '4. Page Number',
                  value: selected.page_number ? `Page ${selected.page_number}` : 'N/A',
                  sub: selected.section_heading || 'Section',
                },
                {
                  step: '5. Verdict',
                  value: selected.status,
                  sub: `${Math.round(selected.confidence_score * 100)}% signal`,
                },
              ].map((node, i) => (
                <div key={node.step} className="relative">
                  <div className="h-full rounded-xl border border-cyan-500/25 bg-[var(--bg-elevated)] p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
                      {node.step}
                    </p>
                    <p className="mt-1.5 text-xs font-bold text-[var(--text-primary)] break-words line-clamp-2">
                      {node.value}
                    </p>
                    <p className="mt-1 text-[10px] text-[var(--text-muted)] truncate">{node.sub}</p>
                  </div>
                  {i < 4 && (
                    <ArrowRight className="hidden sm:block absolute -right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400 z-10" />
                  )}
                </div>
              ))}
            </div>

            {/* Grounded Citation Card */}
            <div className="mt-6 rounded-xl border border-cyan-500/30 bg-[var(--bg-card)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400">
                  <FileText className="h-4 w-4" />
                  {selected.document_filename
                    ? `${selected.document_filename} — Page ${selected.page_number}`
                    : 'No source document matched'}
                </span>
                <div className="flex items-center gap-2">
                  {selected.document_id && (
                    <button
                      type="button"
                      onClick={() => onInspectDocument(selected.document_id!, selected.page_number)}
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-500/30 px-3 py-1.5 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25 cursor-pointer"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Inspect Original Passage
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectResult(selected)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    Full Drawer
                  </button>
                </div>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-[var(--text-primary)]">
                {selected.evidence_excerpt ? (
                  <span className="highlight-evidence">“{selected.evidence_excerpt}”</span>
                ) : (
                  <span className="italic text-[var(--text-muted)]">
                    No relevant passage existed in the uploaded corpus. Zero fabricated citations.
                  </span>
                )}
              </p>
            </div>

            {/* Verification Explanation */}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  Verification Explanation
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {selected.explanation}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                <p className="text-xs font-semibold text-amber-400">
                  Missing Evidence / Open Items
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {selected.missing_evidence || 'None identified within uploaded documents.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

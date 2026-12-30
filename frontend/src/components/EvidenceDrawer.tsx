import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Clock,
  FileText,
  Layers,
  ShieldAlert,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { AuditResult } from '../types';
import { SeverityBadge, StatusBadge } from './StatusBadge';
import { Tooltip } from './Tooltip';

interface EvidenceDrawerProps {
  result: AuditResult | null;
  onClose: () => void;
  onInspectDocument?: (docId: number, pageNumber?: number | null) => void;
}

export const EvidenceDrawer: React.FC<EvidenceDrawerProps> = ({
  result,
  onClose,
  onInspectDocument,
}) => {
  if (!result) return null;

  const chunks = result.retrieved_chunks || [];
  const signalPct = Math.round((result.confidence_score || 0) * 100);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl animate-fade-in">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-cyan-400">
                {result.req_code}
              </span>
              <StatusBadge status={result.status} />
              <SeverityBadge severity={result.req_severity} />
            </div>
            <h2 className="mt-2 text-lg font-bold text-[var(--text-primary)] leading-snug">
              {result.req_title}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Category: {result.req_category} · Engine: <span className="font-mono">{result.verification_method}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] hover:border-cyan-500/40 hover:text-[var(--text-primary)] transition-colors"
            aria-label="Close evidence panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Traceability Chain */}
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
              <Layers className="h-3.5 w-3.5" />
              Evidence Traceability Chain
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-primary)]">
              <span className="rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2 py-1 font-mono font-semibold">
                {result.req_code}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2 py-1">
                {result.evidence_excerpt ? 'Retrieved Passage' : 'No Passage Found'}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2 py-1 max-w-[200px] truncate">
                {result.document_filename || 'No Document'}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2 py-1 font-mono">
                {result.page_number ? `Page ${result.page_number}` : 'N/A'}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
              <span className="rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2 py-1 font-semibold">
                Grounded Verdict
              </span>
            </div>
          </div>

          {/* Contradiction / Outdated Risk Warnings */}
          {result.is_contradiction && result.contradiction_detail && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-400">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Contradictory Evidence Detected (Requires Human Review)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-primary)]">
                {result.contradiction_detail}
              </p>
            </div>
          )}

          {result.is_outdated && result.outdated_detail && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                <Clock className="h-4 w-4 shrink-0" />
                Potentially Outdated Source Flag (Potential Risk)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-primary)]">
                {result.outdated_detail}
              </p>
            </div>
          )}

          {/* Original Requirement */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Original Requirement
            </h3>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)]">
              {result.req_description}
            </div>
          </section>

          {/* Signal Strength Meter (explicitly NOT claimed as accuracy!) */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center text-xs font-semibold text-[var(--text-primary)]">
                Verification Signal Strength
                <Tooltip text="Heuristic or model-estimated evidence signal based on semantic similarity and control-facet coverage. This is NOT a verified statistical accuracy percentage." />
              </div>
              <span className="font-mono text-sm font-bold text-cyan-400">{signalPct}% (signal)</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-700/40">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(4, signalPct))}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
              <span>{result.confidence_label}</span>
              <span className="font-mono">
                Retrieval Similarity: {((result.evidence_relevance || 0) * 100).toFixed(1)}%
              </span>
            </div>
          </section>

          {/* Grounded AI Explanation */}
          <section className="space-y-1.5">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              Verification Explanation
            </h3>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5 text-sm leading-relaxed text-[var(--text-primary)]">
              {result.explanation}
            </div>
          </section>

          {/* Primary Highlighted Evidence Passage */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <FileText className="h-3.5 w-3.5 text-blue-400" />
                Primary Cited Evidence
              </h3>
              {result.document_id && onInspectDocument && (
                <button
                  type="button"
                  onClick={() => onInspectDocument(result.document_id!, result.page_number)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Inspect Full Source
                </button>
              )}
            </div>
            {result.evidence_excerpt ? (
              <div className="rounded-xl border border-cyan-500/30 bg-[var(--bg-elevated)] p-4">
                <p className="text-sm leading-relaxed text-[var(--text-primary)]">
                  <span className="highlight-evidence">“{result.evidence_excerpt}”</span>
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                    <FileText className="h-3 w-3 text-cyan-400" />
                    {result.document_filename}
                  </span>
                  <span className="rounded bg-[var(--bg-card)] px-2 py-0.5 font-mono">
                    Page {result.page_number ?? '—'}
                  </span>
                  {result.section_heading && (
                    <span className="truncate max-w-[260px]">Section: {result.section_heading}</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-500/40 bg-[var(--bg-card)] p-4 text-sm text-[var(--text-secondary)]">
                No supporting passage found in the uploaded documents. PROOFIX AI never fabricates citations.
              </div>
            )}
          </section>

          {/* Missing Evidence & Recommended Action */}
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                Missing Evidence
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-primary)]">
                {result.missing_evidence || 'None identified.'}
              </p>
            </section>

            <section className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold text-blue-400">
                <Wrench className="h-3.5 w-3.5" />
                Recommended Action
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-primary)]">
                {result.recommended_action || 'Review documentation with security owner.'}
              </p>
            </section>
          </div>

          {/* All Retrieved Candidate Passages */}
          {chunks.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Top Retrieved Candidate Passages ({chunks.length})
              </h3>
              <div className="space-y-2.5">
                {chunks.map((ch, idx) => (
                  <div
                    key={ch.id || idx}
                    className={`rounded-lg border p-3 ${
                      ch.id === result.chunk_id
                        ? 'border-cyan-500/45 bg-cyan-500/5'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-card)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                        <span className="font-semibold text-[var(--text-primary)]">
                          #{idx + 1} · {ch.document_filename}
                        </span>
                        <span className="font-mono rounded bg-[var(--bg-elevated)] px-1.5 py-0.5">
                          p. {ch.page_number}
                        </span>
                        {ch.id === result.chunk_id && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-semibold text-cyan-400">
                            Primary Citation
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-cyan-400">
                        sim {(ch.similarity * 100).toFixed(1)}%
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {ch.text}
                    </p>
                    {onInspectDocument && (
                      <button
                        type="button"
                        onClick={() => onInspectDocument(ch.document_id, ch.page_number)}
                        className="mt-2 text-[11px] font-medium text-blue-400 hover:text-cyan-400 transition-colors"
                      >
                        Open document at page {ch.page_number} →
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
};

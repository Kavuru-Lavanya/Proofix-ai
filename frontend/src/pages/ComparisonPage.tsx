import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  GitCompareArrows,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { Tooltip } from '../components/Tooltip';
import type { AuditResult } from '../types';

interface ComparisonPageProps {
  results: AuditResult[];
  onSelectResult: (result: AuditResult) => void;
}

export const ComparisonPage: React.FC<ComparisonPageProps> = ({
  results,
  onSelectResult,
}) => {
  if (results.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-12 text-center animate-fade-in">
        <GitCompareArrows className="mx-auto h-10 w-10 text-slate-600" />
        <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
          No comparison data available yet
        </h3>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Run an audit to compare naive keyword matching against evidence-grounded semantic verification on the same documents.
        </p>
      </div>
    );
  }

  const keywordMatches = results.filter((r) => (r.keyword_status || '').startsWith('KEYWORD MATCH'));
  const falsePositives = keywordMatches.filter((r) => r.status !== 'SUPPORTED');
  const agreements = results.filter(
    (r) =>
      ((r.keyword_status || '').startsWith('KEYWORD MATCH') && r.status === 'SUPPORTED') ||
      (!(r.keyword_status || '').startsWith('KEYWORD MATCH') && r.status === 'UNSUPPORTED')
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Honest Summary */}
      <div className="surface-card rounded-2xl border-cyan-500/30 bg-gradient-to-r from-[#0f2547] to-[#0f1c33] p-5">
        <div className="flex items-start gap-3">
          <GitCompareArrows className="mt-0.5 h-6 w-6 shrink-0 text-cyan-400" />
          <div>
            <h3 className="text-base font-bold text-white">
              Why Keyword Matching Fails Compliance Verification
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Both methods below ran against the <strong>exact same documents and requirements</strong>. No synthetic benchmark numbers are shown — these counts come directly from the active audit run.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]/90 p-3.5">
            <p className="text-[11px] text-[var(--text-secondary)]">Keyword Matcher Claimed Pass</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-400">{keywordMatches.length}</p>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5">
            <p className="flex items-center text-[11px] text-rose-200">
              False-Positive Disagreements
              <Tooltip text="Requirements where naive keyword search matched isolated terms and claimed compliance, but grounded semantic verification found insufficient, partial, negated, or conflicting evidence." />
            </p>
            <p className="mt-1 text-2xl font-extrabold text-rose-400">{falsePositives.length}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <p className="text-[11px] text-emerald-200">Both Methods Aligned</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-400">{agreements.length}</p>
          </div>
        </div>
      </div>

      {/* Side-by-Side Comparison Cards */}
      <div className="space-y-4">
        {results.map((r) => {
          const isKwPass = (r.keyword_status || '').startsWith('KEYWORD MATCH');
          const isFalsePositive = isKwPass && r.status !== 'SUPPORTED';
          return (
            <div
              key={r.id}
              onClick={() => onSelectResult(r)}
              className={`surface-card surface-card-interactive rounded-2xl p-5 cursor-pointer ${
                isFalsePositive ? 'border-rose-500/40' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-cyan-400">{r.req_code}</span>
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">{r.req_title}</h4>
                  {isFalsePositive && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                      <AlertTriangle className="h-3 w-3" />
                      KEYWORD FALSE POSITIVE CAUGHT
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[var(--text-muted)]">Click to inspect full evidence →</span>
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {/* Basic Keyword Matching */}
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Basic Keyword Matcher
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isKwPass
                          ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                          : 'bg-slate-600/20 text-slate-400 border border-slate-500/30'
                      }`}
                    >
                      {isKwPass ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <XCircle className="h-3 w-3" />
                      )}
                      {r.keyword_status || 'NO MATCH'}
                    </span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {r.keyword_note || 'Basic term matching.'}
                  </p>
                  {r.keyword_excerpt && (
                    <blockquote className="mt-2.5 rounded-lg bg-[var(--bg-card)] p-2.5 text-[11px] italic text-[var(--text-secondary)] border-l-2 border-slate-500">
                      “{r.keyword_excerpt}”
                      {r.keyword_document && (
                        <span className="mt-1 block not-italic font-mono text-[10px] text-[var(--text-muted)]">
                          {r.keyword_document} · p. {r.keyword_page ?? '—'}
                        </span>
                      )}
                    </blockquote>
                  )}
                </div>

                {/* PROOFIX Grounded Semantic Verification */}
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      PROOFIX Grounded Verification
                    </span>
                    <StatusBadge status={r.status} compact />
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-[var(--text-primary)]">
                    {r.explanation}
                  </p>
                  {r.evidence_excerpt && (
                    <blockquote className="mt-2.5 rounded-lg bg-[var(--bg-card)] p-2.5 text-[11px] text-[var(--text-primary)] border-l-2 border-cyan-400">
                      “{r.evidence_excerpt}”
                      <span className="mt-1 block font-mono text-[10px] text-cyan-400">
                        {r.document_filename} · p. {r.page_number ?? '—'}
                      </span>
                    </blockquote>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

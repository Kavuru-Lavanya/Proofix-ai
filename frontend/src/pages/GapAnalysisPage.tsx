import React from 'react';
import {
  AlertTriangle,
  Clock,
  ShieldAlert,
  Wrench,
  XCircle,
} from 'lucide-react';
import { SeverityBadge, StatusBadge } from '../components/StatusBadge';
import type { AuditResult } from '../types';

interface GapAnalysisPageProps {
  results: AuditResult[];
  onSelectResult: (result: AuditResult) => void;
}

export const GapAnalysisPage: React.FC<GapAnalysisPageProps> = ({
  results,
  onSelectResult,
}) => {
  if (results.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-12 text-center animate-fade-in">
        <ShieldAlert className="mx-auto h-10 w-10 text-slate-600" />
        <h3 className="mt-3 text-base font-bold text-[var(--text-primary)]">
          No gap analysis available yet
        </h3>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Run a compliance audit to surface missing evidence, contradictions, and high-severity gaps.
        </p>
      </div>
    );
  }

  const noEvidence = results.filter((r) => r.status === 'UNSUPPORTED');
  const incomplete = results.filter(
    (r) => r.status === 'PARTIALLY SUPPORTED' || r.status === 'INSUFFICIENT EVIDENCE'
  );
  const highSeverityGaps = results.filter(
    (r) => r.status !== 'SUPPORTED' && (r.req_severity === 'Critical' || r.req_severity === 'High')
  );
  const contradictions = results.filter((r) => r.is_contradiction);
  const outdated = results.filter((r) => r.is_outdated);

  const renderCard = (item: AuditResult, kindLabel: string, kindColor: string, note?: string | null) => (
    <div
      key={`${kindLabel}-${item.id}`}
      onClick={() => onSelectResult(item)}
      className="surface-card surface-card-interactive rounded-xl p-4 cursor-pointer"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-bold text-cyan-400">{item.req_code}</span>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${kindColor}`}>
            {kindLabel}
          </span>
          <SeverityBadge severity={item.req_severity} />
        </div>
        <StatusBadge status={item.status} compact />
      </div>
      <h4 className="mt-2 text-sm font-bold text-[var(--text-primary)]">{item.req_title}</h4>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
        {note || item.missing_evidence || item.explanation}
      </p>
      {item.recommended_action && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-blue-500/25 bg-blue-500/8 p-2.5 text-[11px] text-blue-800 dark:text-blue-200">
          <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-500 dark:text-blue-400" />
          <span>
            <strong>Corrective Action:</strong> {item.recommended_action}
          </span>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Distinction Banner */}
      <div className="surface-card rounded-2xl border-cyan-500/30 bg-cyan-500/5 p-4 text-xs text-[var(--text-secondary)] leading-relaxed">
        <strong className="text-cyan-400">Transparency Principle:</strong> PROOFIX AI separates{' '}
        <span className="text-red-400 font-semibold">Actual Verified Gaps</span> (missing or incomplete evidence directly observed in uploaded documents) from{' '}
        <span className="text-amber-400 font-semibold">Potential Risks for Human Review</span> (contradictory statements across documents or legacy/outdated document dates).
      </div>

      {/* Summary Counters */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'No Evidence (Actual)', value: noEvidence.length, color: 'text-red-400', icon: XCircle },
          { label: 'Incomplete (Actual)', value: incomplete.length, color: 'text-amber-400', icon: AlertTriangle },
          { label: 'High-Sev Gaps', value: highSeverityGaps.length, color: 'text-rose-400', icon: ShieldAlert },
          { label: 'Contradictions (Risk)', value: contradictions.length, color: 'text-fuchsia-400', icon: ShieldAlert },
          { label: 'Outdated Docs (Risk)', value: outdated.length, color: 'text-sky-400', icon: Clock },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="surface-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">{s.label}</span>
                <Icon className={`h-4 w-4 ${s.color}`} />
              </div>
              <p className={`mt-2 text-2xl font-extrabold ${s.color}`}>{s.value}</p>
            </div>
          );
        })}
      </div>

      {/* High-Severity Actual Gaps */}
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
          Actual Finding — High-Severity & Critical Compliance Gaps ({highSeverityGaps.length})
        </h3>
        {highSeverityGaps.length === 0 ? (
          <p className="surface-card rounded-xl p-5 text-xs text-[var(--text-muted)]">
            No Critical or High-severity compliance gaps identified.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {highSeverityGaps.map((g) =>
              renderCard(g, 'ACTUAL GAP', 'border-red-500/40 bg-red-500/10 text-red-400')
            )}
          </div>
        )}
      </section>

      {/* No Evidence & Incomplete Evidence */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            Actual Finding — Unsupported / No Evidence ({noEvidence.length})
          </h3>
          {noEvidence.length === 0 ? (
            <p className="surface-card rounded-xl p-5 text-xs text-[var(--text-muted)]">
              Every requirement had at least partial evidence.
            </p>
          ) : (
            <div className="space-y-3">
              {noEvidence.map((g) =>
                renderCard(g, 'NO EVIDENCE', 'border-red-500/35 bg-red-500/10 text-red-400')
              )}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            Actual Finding — Incomplete / Ambiguous Evidence ({incomplete.length})
          </h3>
          {incomplete.length === 0 ? (
            <p className="surface-card rounded-xl p-5 text-xs text-[var(--text-muted)]">
              No incomplete or ambiguous requirements found.
            </p>
          ) : (
            <div className="space-y-3">
              {incomplete.map((g) =>
                renderCard(g, 'INCOMPLETE', 'border-amber-500/35 bg-amber-500/10 text-amber-400')
              )}
            </div>
          )}
        </section>
      </div>

      {/* Potential Risks Requiring Human Review */}
      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          Potential Risk (Needs Human Review) — Contradictions & Outdated Documentation
        </h3>
        {contradictions.length === 0 && outdated.length === 0 ? (
          <p className="surface-card rounded-xl p-5 text-xs text-[var(--text-muted)]">
            No cross-document contradictions or outdated document references flagged.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {contradictions.map((g) =>
              renderCard(
                g,
                'POTENTIAL RISK · CONTRADICTION',
                'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
                g.contradiction_detail
              )
            )}
            {outdated.map((g) =>
              renderCard(
                g,
                'POTENTIAL RISK · OUTDATED DOC',
                'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
                g.outdated_detail
              )
            )}
          </div>
        )}
      </section>
    </div>
  );
};

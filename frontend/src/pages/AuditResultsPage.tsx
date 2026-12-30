import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Play,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { api, formatDateTime } from '../api';
import { SeverityBadge, StatusBadge } from '../components/StatusBadge';
import { Tooltip } from '../components/Tooltip';
import type { AuditResult, AuditRun, ComplianceStatus, Severity } from '../types';

interface AuditResultsPageProps {
  audits: AuditRun[];
  activeRun: AuditRun | null;
  results: AuditResult[];
  onSelectRun: (runId: number) => void;
  onSelectResult: (result: AuditResult) => void;
  onStartCustomAudit: () => void;
}

const STATUS_FILTERS: Array<'ALL' | ComplianceStatus> = [
  'ALL',
  'SUPPORTED',
  'PARTIALLY SUPPORTED',
  'UNSUPPORTED',
  'INSUFFICIENT EVIDENCE',
];

export const AuditResultsPage: React.FC<AuditResultsPageProps> = ({
  audits,
  activeRun,
  results,
  onSelectRun,
  onSelectResult,
  onStartCustomAudit,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComplianceStatus>('ALL');
  const [severityFilter, setSeverityFilter] = useState<'All' | Severity>('All');

  const counts = useMemo(() => {
    const c = {
      SUPPORTED: 0,
      'PARTIALLY SUPPORTED': 0,
      UNSUPPORTED: 0,
      'INSUFFICIENT EVIDENCE': 0,
    };
    for (const r of results) {
      c[r.status] = (c[r.status] || 0) + 1;
    }
    return c;
  }, [results]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return results.filter((r) => {
      const matchStatus = statusFilter === 'ALL' || r.status === statusFilter;
      const matchSev = severityFilter === 'All' || r.req_severity === severityFilter;
      const matchQ =
        !q ||
        r.req_code.toLowerCase().includes(q) ||
        r.req_title.toLowerCase().includes(q) ||
        r.req_description.toLowerCase().includes(q) ||
        (r.document_filename || '').toLowerCase().includes(q) ||
        (r.evidence_excerpt || '').toLowerCase().includes(q);
      return matchStatus && matchSev && matchQ;
    });
  }, [results, search, statusFilter, severityFilter]);

  const completedAudits = audits.filter((a) => a.status === 'completed');

  if (!activeRun || results.length === 0) {
    return (
      <div className="surface-card rounded-2xl p-12 text-center animate-fade-in">
        <FileText className="mx-auto h-12 w-12 text-slate-600" />
        <h3 className="mt-4 text-base font-bold text-[var(--text-primary)]">
          No completed audit results yet
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-[var(--text-secondary)]">
          Select uploaded documents and requirements to execute a live evidence-grounded compliance verification audit.
        </p>
        <button
          type="button"
          onClick={onStartCustomAudit}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Start Compliance Audit
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Audit Run Selector + Exports */}
      <div className="surface-card flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Active Audit Run
            </label>
            <select
              value={activeRun.id}
              onChange={(e) => onSelectRun(Number(e.target.value))}
              className="mt-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
            >
              {completedAudits.map((run) => (
                <option key={run.id} value={run.id}>
                  #{run.id} — {run.name} ({run.summary?.compliance_coverage_pct ?? 0}%)
                </option>
              ))}
            </select>
          </div>
          <div className="text-[11px] text-[var(--text-secondary)]">
            <span className="font-mono text-cyan-400 uppercase">{activeRun.mode}</span> ·{' '}
            {formatDateTime(activeRun.completed_at || activeRun.started_at)}
            {activeRun.is_demo && (
              <span className="ml-2 rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-400">
                DEMO DATA
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.pdfReportUrl(activeRun.id)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95 transition-opacity"
          >
            <Download className="h-3.5 w-3.5" />
            PDF Report
          </a>
          <a
            href={api.csvExportUrl(activeRun.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-cyan-500/40"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
            CSV
          </a>
          <a
            href={api.jsonExportUrl(activeRun.id)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:border-cyan-500/40"
          >
            <FileJson className="h-3.5 w-3.5 text-cyan-400" />
            JSON
          </a>
        </div>
      </div>

      {/* Interactive Status Filter Cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {[
          { status: 'SUPPORTED' as ComplianceStatus, label: 'Supported', color: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400', count: counts.SUPPORTED },
          { status: 'PARTIALLY SUPPORTED' as ComplianceStatus, label: 'Partially Supported', color: 'border-amber-500/40 bg-amber-500/10 text-amber-400', count: counts['PARTIALLY SUPPORTED'] },
          { status: 'UNSUPPORTED' as ComplianceStatus, label: 'Unsupported', color: 'border-red-500/40 bg-red-500/10 text-red-400', count: counts.UNSUPPORTED },
          { status: 'INSUFFICIENT EVIDENCE' as ComplianceStatus, label: 'Insufficient Evidence', color: 'border-slate-500/40 bg-slate-500/15 text-slate-700 dark:text-slate-300', count: counts['INSUFFICIENT EVIDENCE'] },
        ].map((card) => {
          const isActive = statusFilter === card.status;
          return (
            <button
              key={card.status}
              type="button"
              onClick={() => setStatusFilter(isActive ? 'ALL' : card.status)}
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                isActive ? card.color : 'surface-card hover:border-cyan-500/35'
              }`}
            >
              <p className="text-xs font-medium text-[var(--text-secondary)]">{card.label}</p>
              <p className="mt-1.5 text-2xl font-extrabold text-[var(--text-primary)]">
                {card.count}
              </p>
            </button>
          );
        })}
      </div>

      {/* Search & Filter Bar */}
      <div className="surface-card flex flex-wrap items-center gap-3 rounded-2xl p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search requirements, cited docs, or evidence quotes..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] focus:border-cyan-500/50 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ComplianceStatus)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
        >
          {STATUS_FILTERS.map((st) => (
            <option key={st} value={st}>
              {st === 'ALL' ? 'All Statuses' : st}
            </option>
          ))}
        </select>
        <select
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value as 'All' | Severity)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
        >
          <option value="All">All Severities</option>
          <option value="Critical">Critical</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
      </div>

      {/* Results Table */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              <tr>
                <th className="px-4 py-3 font-semibold">Requirement</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Severity</th>
                <th className="px-4 py-3 font-semibold">
                  <span className="inline-flex items-center">
                    Evidence Signal
                    <Tooltip text="Heuristic or model-estimated signal score — NOT verified statistical accuracy." />
                  </span>
                </th>
                <th className="px-4 py-3 font-semibold">Source Citation</th>
                <th className="px-4 py-3 font-semibold text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-xs text-[var(--text-muted)]">
                    No findings match the current search or filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => onSelectResult(r)}
                    className="cursor-pointer hover:bg-[var(--bg-card-hover)] transition-colors"
                  >
                    <td className="px-4 py-3.5 max-w-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-400">
                          {r.req_code}
                        </span>
                        {r.is_contradiction && (
                          <span
                            title="Contradictory evidence detected"
                            className="inline-flex items-center rounded bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-400"
                          >
                            <ShieldAlert className="mr-0.5 h-3 w-3" />
                            CONFLICT
                          </span>
                        )}
                        {r.is_outdated && (
                          <span
                            title="Potentially outdated source cited"
                            className="inline-flex items-center rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-400"
                          >
                            <AlertTriangle className="mr-0.5 h-3 w-3" />
                            STALE
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                        {r.req_title}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">
                        {r.req_description}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <StatusBadge status={r.status} compact />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <SeverityBadge severity={r.req_severity} />
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-700/40">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400"
                            style={{ width: `${Math.round((r.confidence_score || 0) * 100)}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                          {Math.round((r.confidence_score || 0) * 100)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-[var(--text-secondary)]">
                      {r.document_filename ? (
                        <div>
                          <p className="truncate max-w-[180px] font-medium text-[var(--text-primary)]">
                            {r.document_filename}
                          </p>
                          <p className="font-mono text-[10px] text-cyan-400">
                            Page {r.page_number ?? '—'}
                          </p>
                        </div>
                      ) : (
                        <span className="italic text-[var(--text-muted)]">No citation found</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <span className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-400">
                        Inspect →
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

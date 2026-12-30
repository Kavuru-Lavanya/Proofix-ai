import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  History,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, formatBytes, formatDateTime } from '../api';
import { StatusBadge } from '../components/StatusBadge';
import { Tooltip } from '../components/Tooltip';
import type { AuditResult, DashboardData, PageKey } from '../types';

interface DashboardPageProps {
  data: DashboardData | null;
  loading: boolean;
  onNavigate: (page: PageKey) => void;
  onSelectResult: (result: AuditResult) => void;
  onSelectAuditRun: (runId: number) => void;
  onRunDemoAudit: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  data,
  loading,
  onNavigate,
  onSelectResult,
  onSelectAuditRun,
  onRunDemoAudit,
}) => {
  if (loading && !data) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="surface-card h-28 rounded-2xl" />
        ))}
        <div className="surface-card h-72 rounded-2xl sm:col-span-2" />
        <div className="surface-card h-72 rounded-2xl sm:col-span-2" />
      </div>
    );
  }

  const m = data?.metrics;
  const hasAudit = (m?.total_requirements_checked ?? 0) > 0;
  const donutData = (data?.status_distribution || []).filter((d) => d.value > 0);
  const categoryData = data?.category_breakdown || [];

  const kpis = [
    {
      label: 'Documents Indexed',
      value: m?.total_documents ?? 0,
      sub: `${m?.chunks_indexed ?? 0} searchable chunks`,
      icon: FileText,
      accent: 'text-cyan-400',
      bg: 'bg-cyan-500/12 border-cyan-500/25',
    },
    {
      label: 'Requirements Checked',
      value: m?.total_requirements_checked ?? 0,
      sub: `${m?.total_requirements_library ?? 0} total in library`,
      icon: ShieldCheck,
      accent: 'text-blue-400',
      bg: 'bg-blue-500/12 border-blue-500/25',
    },
    {
      label: 'Supported',
      value: m?.supported ?? 0,
      sub: 'Grounded with evidence',
      icon: CheckCircle2,
      accent: 'text-emerald-400',
      bg: 'bg-emerald-500/12 border-emerald-500/25',
    },
    {
      label: 'Partially Supported',
      value: m?.partially_supported ?? 0,
      sub: 'Exceptions or partial scope',
      icon: AlertTriangle,
      accent: 'text-amber-400',
      bg: 'bg-amber-500/12 border-amber-500/25',
    },
    {
      label: 'Unsupported',
      value: m?.unsupported ?? 0,
      sub: 'Missing or negated controls',
      icon: XCircle,
      accent: 'text-red-400',
      bg: 'bg-red-500/12 border-red-500/25',
    },
    {
      label: 'Insufficient Evidence',
      value: m?.insufficient_evidence ?? 0,
      sub: 'Vague or ambiguous claims',
      icon: HelpCircle,
      accent: 'text-slate-600 dark:text-slate-300',
      bg: 'bg-slate-500/15 border-slate-500/30',
    },
    {
      label: 'Compliance Coverage',
      value: `${m?.compliance_coverage_pct ?? 0}%`,
      sub: 'Fully supported ratio',
      tooltip:
        'Percentage of evaluated requirements strictly marked SUPPORTED with grounded documentary evidence. Partial/insufficient items are excluded from full coverage.',
      icon: Activity,
      accent: 'text-cyan-400',
      bg: 'bg-gradient-to-br from-blue-600/20 to-cyan-500/15 border-cyan-500/35',
    },
    {
      label: 'High-Severity Gaps',
      value: m?.high_severity_gaps ?? 0,
      sub: `${m?.contradictions ?? 0} contradiction flag(s)`,
      icon: ShieldAlert,
      accent: 'text-rose-400',
      bg: 'bg-rose-500/12 border-rose-500/25',
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Hero Callout when no audit run has happened yet */}
      {!hasAudit && (
        <div className="surface-card rounded-2xl border-cyan-500/35 bg-gradient-to-r from-[#0f2547] via-[#0f1c33] to-[#083344] p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/35 bg-cyan-500/15 px-3 py-1 font-mono text-[11px] font-semibold text-cyan-300">
                READY FOR VERIFICATION
              </span>
              <h2 className="mt-3 text-xl font-bold text-white sm:text-2xl">
                Don’t just claim compliance. <span className="text-cyan-400">Prove it with evidence.</span>
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                PROOFIX AI has loaded the sample AcmePay architecture PDF, API security policy DOCX, legacy 2021 notes, and 8 security requirements. Run your first live grounded compliance audit to populate every metric, traceability chain, and gap finding.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onRunDemoAudit}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-cyan-500/20 hover:opacity-95 transition-opacity cursor-pointer"
              >
                <PlayCircle className="h-4 w-4" />
                Run Live Compliance Audit
              </button>
              <button
                type="button"
                onClick={() => onNavigate('documents')}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-500/40 bg-slate-800/50 px-4 py-3 text-sm font-medium text-slate-200 hover:border-cyan-400/50 transition-colors cursor-pointer"
              >
                Upload Your Own Doc
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Demo Transparency Banner */}
      {data?.latest_audit_run?.is_demo && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-xs text-cyan-800 dark:text-cyan-200">
          <span>
            <strong>Demo Data Notice:</strong> Latest metrics reflect{' '}
            <span className="font-semibold">{data.latest_audit_run.name}</span> executed on sample demonstration documents (not real-world certification).
          </span>
          <a
            href={api.pdfReportUrl(data.latest_audit_run.id)}
            className="inline-flex items-center gap-1.5 font-semibold text-cyan-700 dark:text-cyan-300 hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            Download PDF Report
          </a>
        </div>
      )}

      {/* 8 Dynamic KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="surface-card rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center text-xs font-medium text-[var(--text-secondary)]">
                    <span className="truncate">{kpi.label}</span>
                    {kpi.tooltip && <Tooltip text={kpi.tooltip} />}
                  </div>
                  <p className="mt-2 text-2xl font-extrabold tracking-tight text-[var(--text-primary)]">
                    {kpi.value}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">{kpi.sub}</p>
                </div>
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${kpi.bg}`}>
                  <Icon className={`h-5 w-5 ${kpi.accent}`} />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Analytics Row: Donut + Category Bar */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card rounded-2xl p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Compliance Status Breakdown
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Distribution from latest completed audit
              </p>
            </div>
            {data?.latest_audit_run && (
              <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[10px] text-[var(--text-secondary)]">
                Run #{data.latest_audit_run.id}
              </span>
            )}
          </div>

          {hasAudit && donutData.length > 0 ? (
            <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
              <div className="relative h-52 w-52 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={58}
                      outerRadius={82}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip
                      contentStyle={{
                        backgroundColor: '#0b1528',
                        border: '1px solid rgba(56,189,248,0.35)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#f1f5f9',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-extrabold text-[var(--text-primary)]">
                    {m?.compliance_coverage_pct ?? 0}%
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Coverage
                  </span>
                </div>
              </div>
              <div className="w-full space-y-2.5">
                {(data?.status_distribution || []).map((item) => (
                  <div key={item.key} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono font-bold text-[var(--text-primary)]">
                      {item.value}
                    </span>
                  </div>
                ))}
                {(m?.keyword_false_positives ?? 0) > 0 && (
                  <div className="mt-3 rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-2 text-[11px] text-cyan-800 dark:text-cyan-300">
                    <strong>{m?.keyword_false_positives}</strong> naive keyword false positive(s) prevented in this audit.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex h-52 flex-col items-center justify-center text-center">
              <ShieldCheck className="h-10 w-10 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-[var(--text-secondary)]">
                No audit results yet
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Run an audit to visualize compliance coverage.
              </p>
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Coverage by Compliance Domain
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Control verification outcome grouped by category
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              View full results <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {hasAudit && categoryData.length > 0 ? (
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis
                    dataKey="category"
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#94a3b8', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <RechartsTooltip
                    contentStyle={{
                      backgroundColor: '#0b1528',
                      border: '1px solid rgba(56,189,248,0.35)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#f1f5f9',
                    }}
                  />
                  <Bar dataKey="supported" name="Supported" stackId="a" fill="#10B981" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="partially_supported" name="Partially Supported" stackId="a" fill="#F59E0B" />
                  <Bar dataKey="unsupported" name="Unsupported" stackId="a" fill="#EF4444" />
                  <Bar dataKey="insufficient_evidence" name="Insufficient Evidence" stackId="a" fill="#64748B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-56 flex-col items-center justify-center text-center">
              <Activity className="h-10 w-10 text-slate-600" />
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Domain breakdown appears after completing an audit.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Findings + Documents */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Latest Compliance Findings
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('audit')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Inspect all →
            </button>
          </div>

          {data?.latest_findings && data.latest_findings.length > 0 ? (
            <div className="space-y-2.5">
              {data.latest_findings.slice(0, 6).map((finding) => (
                <button
                  key={finding.id}
                  type="button"
                  onClick={() => onSelectResult(finding)}
                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-3 text-left hover:border-cyan-500/40 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-cyan-400">
                        {finding.req_code}
                      </span>
                      <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                        {finding.req_title}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                      {finding.document_filename
                        ? `${finding.document_filename} · Page ${finding.page_number}`
                        : 'No matching source passage found'}
                    </p>
                  </div>
                  <StatusBadge status={finding.status} compact />
                </button>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No findings recorded yet. Click “Run Live Compliance Audit” to evaluate requirements.
            </p>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Latest Documents
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
            >
              Manage →
            </button>
          </div>
          {data?.latest_documents && data.latest_documents.length > 0 ? (
            <div className="space-y-2.5">
              {data.latest_documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 font-mono text-[10px] font-bold text-blue-400">
                      {doc.file_type}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {doc.original_filename}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {doc.page_count} pg · {doc.chunk_count} chunks · {formatBytes(doc.file_size)}
                      </p>
                    </div>
                  </div>
                  {doc.is_demo && (
                    <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-400">
                      DEMO
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              No documents uploaded yet.
            </p>
          )}
        </div>
      </div>

      {/* Audit History & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card rounded-2xl p-5 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <History className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Audit History</h3>
          </div>
          {data?.audit_history && data.audit_history.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                    <th className="pb-2.5 pr-3 font-semibold">Audit Run</th>
                    <th className="pb-2.5 pr-3 font-semibold">Mode</th>
                    <th className="pb-2.5 pr-3 font-semibold">Coverage</th>
                    <th className="pb-2.5 pr-3 font-semibold">Date</th>
                    <th className="pb-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {data.audit_history.map((run) => (
                    <tr key={run.id} className="hover:bg-[var(--bg-card-hover)] transition-colors">
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-cyan-400">#{run.id}</span>
                          <span className="font-medium text-[var(--text-primary)] truncate max-w-[180px]">
                            {run.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 pr-3 uppercase font-mono text-[10px] text-[var(--text-secondary)]">
                        {run.mode}
                      </td>
                      <td className="py-3 pr-3 font-mono font-semibold text-emerald-400">
                        {run.summary ? `${run.summary.compliance_coverage_pct}%` : run.status}
                      </td>
                      <td className="py-3 pr-3 text-[var(--text-muted)] whitespace-nowrap">
                        {formatDateTime(run.completed_at || run.started_at)}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onSelectAuditRun(run.id)}
                          className="text-cyan-400 hover:underline font-medium mr-3"
                        >
                          Open
                        </button>
                        {run.status === 'completed' && (
                          <a
                            href={api.pdfReportUrl(run.id)}
                            className="text-blue-400 hover:underline font-medium"
                          >
                            PDF
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">
              Audit run history will appear here once you execute an audit.
            </p>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5 lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-400" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Recent Audit Activity</h3>
          </div>
          {data?.recent_activity && data.recent_activity.length > 0 ? (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {data.recent_activity.map((act) => (
                <div key={act.id} className="flex gap-2.5 text-xs">
                  <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-cyan-400" />
                  <div className="min-w-0">
                    <p className="text-[var(--text-primary)] leading-snug">{act.detail}</p>
                    <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {formatDateTime(act.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">No activity yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};

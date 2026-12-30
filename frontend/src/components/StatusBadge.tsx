import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  XCircle,
} from 'lucide-react';
import type { ComplianceStatus, Severity } from '../types';

export const STATUS_META: Record<
  ComplianceStatus,
  {
    label: string;
    short: string;
    color: string;
    bg: string;
    border: string;
    text: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  SUPPORTED: {
    label: 'Supported',
    short: 'Supported',
    color: '#10B981',
    bg: 'bg-emerald-500/12',
    border: 'border-emerald-500/35',
    text: 'text-emerald-400 light:text-emerald-700',
    icon: CheckCircle2,
  },
  'PARTIALLY SUPPORTED': {
    label: 'Partially Supported',
    short: 'Partial',
    color: '#F59E0B',
    bg: 'bg-amber-500/12',
    border: 'border-amber-500/35',
    text: 'text-amber-400 light:text-amber-700',
    icon: AlertTriangle,
  },
  UNSUPPORTED: {
    label: 'Unsupported',
    short: 'Unsupported',
    color: '#EF4444',
    bg: 'bg-red-500/12',
    border: 'border-red-500/35',
    text: 'text-red-400 light:text-red-700',
    icon: XCircle,
  },
  'INSUFFICIENT EVIDENCE': {
    label: 'Insufficient Evidence',
    short: 'Insufficient',
    color: '#64748B',
    bg: 'bg-slate-500/15',
    border: 'border-slate-500/35',
    text: 'text-slate-300 light:text-slate-700',
    icon: HelpCircle,
  },
};

export const StatusBadge: React.FC<{ status: ComplianceStatus; compact?: boolean }> = ({
  status,
  compact = false,
}) => {
  const meta = STATUS_META[status] || STATUS_META['INSUFFICIENT EVIDENCE'];
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${meta.bg} ${meta.border} ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      style={{ color: meta.color }}
    >
      <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
      {compact ? meta.short : meta.label.toUpperCase()}
    </span>
  );
};

export const SeverityBadge: React.FC<{ severity: Severity }> = ({ severity }) => {
  const styles: Record<Severity, string> = {
    Critical: 'bg-rose-500/15 text-rose-400 border-rose-500/35',
    High: 'bg-orange-500/15 text-orange-400 border-orange-500/35',
    Medium: 'bg-sky-500/15 text-sky-400 border-sky-500/35',
    Low: 'bg-slate-500/15 text-slate-400 border-slate-500/35',
  };
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${styles[severity] || styles.Medium}`}
    >
      {severity}
    </span>
  );
};

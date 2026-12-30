import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import { api } from '../api';
import type { AuditRun } from '../types';

interface LiveAuditModalProps {
  runId: number | null;
  onComplete: (run: AuditRun) => void;
  onClose: () => void;
}

const PIPELINE_STEPS = [
  { key: 'read', label: 'Reading documents', threshold: 12 },
  { key: 'extract', label: 'Extracting text', threshold: 28 },
  { key: 'retrieve', label: 'Retrieving relevant evidence', threshold: 45 },
  { key: 'verify', label: 'Verifying requirements', threshold: 62 },
  { key: 'generate', label: 'Generating audit results', threshold: 94 },
];

export const LiveAuditModal: React.FC<LiveAuditModalProps> = ({
  runId,
  onComplete,
  onClose,
}) => {
  const [run, setRun] = useState<AuditRun | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRun(null);
    setError(null);
    if (!runId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    const poll = async () => {
      try {
        const res = await api.getAudit(runId);
        if (cancelled) return;
        setRun(res.audit_run);

        if (res.audit_run.status === 'completed') {
          onComplete(res.audit_run);
          return;
        }
        if (res.audit_run.status === 'failed') {
          setError(res.audit_run.error_message || 'Audit pipeline failed.');
          return;
        }
        timer = setTimeout(poll, 320);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Lost connection to verification engine.');
        }
      }
    };

    poll();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [runId, onComplete]);

  if (!runId) return null;

  const progress = run?.progress_pct ?? 5;
  const isDone = run?.status === 'completed';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="surface-card w-full max-w-lg rounded-2xl p-6 animate-fade-in">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg">
            {error ? (
              <XCircle className="h-6 w-6" />
            ) : isDone ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <ShieldCheck className="h-6 w-6 animate-pulse" />
            )}
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {error
                ? 'Audit Pipeline Error'
                : isDone
                ? 'Compliance Verification Complete'
                : 'Running Live Compliance Audit'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {run?.current_step || 'Connecting to verification backend...'}
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-[var(--text-secondary)]">Pipeline Progress</span>
            <span className="font-mono font-semibold text-cyan-400">{progress}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-700/40">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                error
                  ? 'bg-red-500'
                  : isDone
                  ? 'bg-emerald-500'
                  : 'bg-gradient-to-r from-blue-500 via-cyan-400 to-emerald-400'
              }`}
              style={{ width: `${Math.min(100, Math.max(5, progress))}%` }}
            />
          </div>
        </div>

        {/* Live Step Checklist */}
        <div className="mt-5 space-y-2.5">
          {PIPELINE_STEPS.map((step, i) => {
            const nextThresh = PIPELINE_STEPS[i + 1]?.threshold ?? 100;
            const completed = isDone || progress >= nextThresh;
            const active = !isDone && !error && progress >= step.threshold && progress < nextThresh;
            return (
              <div
                key={step.key}
                className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-xs transition-colors ${
                  completed
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : active
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                }`}
              >
                <span className="flex items-center gap-2.5 font-medium">
                  {completed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : active ? (
                    <Loader2 className="h-4 w-4 animate-spin text-cyan-400 shrink-0" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-500/60 mx-1 shrink-0" />
                  )}
                  {i + 1}. {step.label}
                </span>
                <span className="font-mono text-[10px] uppercase">
                  {completed ? 'Done' : active ? 'Active' : 'Queued'}
                </span>
              </div>
            );
          })}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {(isDone || error) && (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
            >
              {isDone ? 'Inspect Audit Results' : 'Close'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

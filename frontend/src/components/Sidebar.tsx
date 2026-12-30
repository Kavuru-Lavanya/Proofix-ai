import React from 'react';
import {
  BookCheck,
  FileSearch,
  FileUp,
  GitCompareArrows,
  LayoutDashboard,
  Link2,
  LogOut,
  PlayCircle,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { AiStatus, AuthUser, PageKey } from '../types';

interface SidebarProps {
  activePage: PageKey;
  onNavigate: (page: PageKey) => void;
  aiStatus?: AiStatus | null;
  user?: AuthUser | null;
  onOpenProfile?: () => void;
  onLogout?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  key: PageKey;
  label: string;
  badge?: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'demo', label: 'Demo Workspace', badge: 'LIVE', icon: PlayCircle },
  { key: 'documents', label: 'Documents', icon: FileUp },
  { key: 'requirements', label: 'Requirements', icon: BookCheck },
  { key: 'audit', label: 'Audit Results', icon: FileSearch },
  { key: 'traceability', label: 'Traceability', icon: Link2 },
  { key: 'gaps', label: 'Gap Analysis', icon: ShieldAlert },
  { key: 'comparison', label: 'Keyword vs AI', icon: GitCompareArrows },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  onNavigate,
  aiStatus,
  user,
  onOpenProfile,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const initials = (user?.name || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  const navContent = (
    <div className="flex h-full flex-col bg-[var(--bg-surface)] border-r border-[var(--border-subtle)]">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-blue-500 to-cyan-400 text-white shadow-lg shadow-cyan-500/20">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[15px] font-extrabold tracking-tight text-[var(--text-primary)]">
                PROOFIX
              </span>
              <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-400">
                AI
              </span>
            </div>
            <p className="text-[10px] font-medium text-[var(--text-muted)] tracking-wide">
              Spec-to-Compliance
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-card)]"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
          Platform
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                onNavigate(item.key);
                onCloseMobile();
              }}
              className={`group relative flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                active
                  ? 'bg-gradient-to-r from-blue-600/20 to-cyan-500/10 text-[var(--text-primary)] border border-cyan-500/30 shadow-sm'
                  : 'text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-card)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-4 w-4 shrink-0 transition-colors ${
                    active ? 'text-cyan-400' : 'text-[var(--text-muted)] group-hover:text-cyan-400'
                  }`}
                />
                {item.label}
              </span>
              {item.badge && (
                <span className="rounded-full bg-cyan-500/15 border border-cyan-500/30 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-400">
                  {item.badge}
                </span>
              )}
              {active && (
                <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-cyan-400" />
              )}
            </button>
          );
        })}
      </nav>

      {/* User Profile & Engine Status Footer */}
      <div className="border-t border-[var(--border-subtle)] p-4 space-y-3">
        {user && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
            <button
              type="button"
              onClick={() => {
                onOpenProfile?.();
                onCloseMobile();
              }}
              className="flex flex-1 items-center gap-2.5 min-w-0 text-left hover:opacity-90 transition-opacity cursor-pointer"
              title="Open Account & Security Settings"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 text-xs font-bold text-white">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {user.name}
                </p>
                <p className="truncate text-[10px] text-[var(--text-muted)]">
                  {user.is_demo ? 'Demo · ' : ''}
                  {user.role}
                </p>
              </div>
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-card)] hover:text-red-400 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                aiStatus
                  ? aiStatus.is_local_fallback
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                  : 'bg-slate-500'
              }`}
            />
            <span className="text-[11px] font-semibold text-[var(--text-primary)]">
              {aiStatus
                ? aiStatus.is_local_fallback
                  ? 'Local Grounded Mode'
                  : `${aiStatus.provider.toUpperCase()} AI Connected`
                : 'Checking engine...'}
            </span>
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-[var(--text-muted)]">
            {aiStatus?.is_local_fallback
              ? 'Semantic TF-IDF + rule-based grounded verification (add API key in .env for LLM).'
              : aiStatus?.model || 'Connecting to Flask API...'}
          </p>
        </div>
        <p className="mt-3 text-center text-[10px] text-[var(--text-muted)] italic">
          “Don’t just claim compliance. Prove it with evidence.”
        </p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0 z-30">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm" onClick={onCloseMobile} />
          <div className="relative z-10 w-64 max-w-[82vw] h-full shadow-2xl">{navContent}</div>
        </div>
      )}
    </>
  );
};

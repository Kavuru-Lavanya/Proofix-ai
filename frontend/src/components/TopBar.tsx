import React, { useEffect, useRef, useState } from 'react';
import {
  FileText,
  Menu,
  Moon,
  Play,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { api } from '../api';
import { useTheme } from '../context/ThemeContext';
import type { GlobalSearchResult, PageKey } from '../types';

interface TopBarProps {
  activePage: PageKey;
  onOpenMobile: () => void;
  onRunQuickAudit: () => void;
  onNavigate: (page: PageKey) => void;
  onInspectDocument: (docId: number, pageNumber?: number | null) => void;
  isAuditing?: boolean;
}

const PAGE_TITLES: Record<PageKey, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Compliance Intelligence Dashboard',
    subtitle: 'Real-time grounded verification overview across documents and requirements',
  },
  demo: {
    title: 'Judge Demo Workspace',
    subtitle: 'Preloaded AcmePay specs & requirements — executes the real verification pipeline',
  },
  documents: {
    title: 'Document Repository & Text Extraction',
    subtitle: 'Upload PDF, DOCX, or TXT files with page preservation and semantic chunking',
  },
  requirements: {
    title: 'Compliance Requirement Library',
    subtitle: 'Manage formal security controls checked during each verification audit',
  },
  audit: {
    title: 'Audit Results & Evidence Explorer',
    subtitle: 'Inspect grounded findings, missing evidence, and remediation actions',
  },
  traceability: {
    title: 'Evidence Traceability Matrix',
    subtitle: 'Requirement ID → Retrieved Evidence → Source Document → Page → Explanation',
  },
  gaps: {
    title: 'Compliance Gap Analysis',
    subtitle: 'Separate actual missing-evidence gaps from potential contradiction & staleness risks',
  },
  comparison: {
    title: 'Keyword Matching vs Grounded Semantic AI',
    subtitle: 'Side-by-side comparison on the exact same documents and requirements',
  },
};

export const TopBar: React.FC<TopBarProps> = ({
  activePage,
  onOpenMobile,
  onRunQuickAudit,
  onNavigate,
  onInspectDocument,
  isAuditing = false,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GlobalSearchResult | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.search(trimmed);
        setResults(res);
        setSearchOpen(true);
      } catch {
        // ignore transient search error
      }
    }, 240);
    return () => clearTimeout(timer);
  }, [query]);

  const info = PAGE_TITLES[activePage];
  const hasAnyResult =
    results &&
    (results.documents.length > 0 ||
      results.requirements.length > 0 ||
      results.passages.length > 0);

  return (
    <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 px-4 py-3.5 backdrop-blur-md sm:px-6">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          className="lg:hidden rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          aria-label="Open menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold text-[var(--text-primary)] sm:text-lg">
            {info.title}
          </h1>
          <p className="hidden truncate text-xs text-[var(--text-secondary)] sm:block">
            {info.subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        {/* Global Search */}
        <div ref={searchRef} className="relative hidden md:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => results && setSearchOpen(true)}
            placeholder="Search docs, reqs, evidence..."
            className="w-60 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-9 pr-8 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-cyan-500/50 focus:outline-none transition-colors lg:w-72"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults(null);
                setSearchOpen(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {searchOpen && results && (
            <div className="absolute right-0 mt-2 w-96 max-h-96 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-2xl z-50">
              {!hasAnyResult ? (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  No matches found for “{query}”.
                </p>
              ) : (
                <div className="space-y-3">
                  {results.requirements.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
                        Requirements ({results.requirements.length})
                      </p>
                      <div className="space-y-1">
                        {results.requirements.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              onNavigate('requirements');
                            }}
                            className="flex w-full items-start gap-2 rounded-lg p-2 text-left hover:bg-[var(--bg-card)] transition-colors"
                          >
                            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-400" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                {r.req_code}: {r.title}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)] truncate">
                                {r.description}
                              </p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {results.documents.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
                        Documents ({results.documents.length})
                      </p>
                      <div className="space-y-1">
                        {results.documents.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              onInspectDocument(d.id, 1);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-[var(--bg-card)] transition-colors"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                            <span className="truncate text-xs text-[var(--text-primary)]">
                              {d.original_filename}
                            </span>
                            <span className="ml-auto font-mono text-[10px] text-[var(--text-muted)]">
                              {d.file_type}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {results.passages.length > 0 && (
                    <div>
                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
                        Indexed Passages ({results.passages.length})
                      </p>
                      <div className="space-y-1">
                        {results.passages.slice(0, 5).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              onInspectDocument(p.document_id, p.page_number);
                            }}
                            className="block w-full rounded-lg p-2 text-left hover:bg-[var(--bg-card)] transition-colors"
                          >
                            <div className="flex items-center justify-between text-[10px] text-cyan-400">
                              <span className="truncate font-semibold">{p.original_filename}</span>
                              <span className="font-mono shrink-0">p. {p.page_number}</span>
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-secondary)]">
                              {p.text}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2 text-[var(--text-secondary)] hover:border-cyan-500/40 hover:text-cyan-400 transition-colors"
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Quick Audit Button */}
        <button
          type="button"
          onClick={onRunQuickAudit}
          disabled={isAuditing}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span className="hidden sm:inline">{isAuditing ? 'Auditing...' : 'Run Audit'}</span>
        </button>
      </div>
    </header>
  );
};

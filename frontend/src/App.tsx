import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckSquare, Loader2, Play, ShieldCheck, Square, X } from 'lucide-react';
import { api, setUnauthorizedHandler } from './api';
import { EvidenceDrawer } from './components/EvidenceDrawer';
import { LiveAuditModal } from './components/LiveAuditModal';
import { ProfileModal } from './components/ProfileModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { ThemeProvider } from './context/ThemeContext';
import { AuditResultsPage } from './pages/AuditResultsPage';
import { ComparisonPage } from './pages/ComparisonPage';
import { DashboardPage } from './pages/DashboardPage';
import { DemoWorkspacePage } from './pages/DemoWorkspacePage';
import { DocumentsPage } from './pages/DocumentsPage';
import { GapAnalysisPage } from './pages/GapAnalysisPage';
import { LoginPage } from './pages/LoginPage';
import { RequirementsPage } from './pages/RequirementsPage';
import { TraceabilityPage } from './pages/TraceabilityPage';
import type {
  AuditResult,
  AuditRun,
  AuthUser,
  DashboardData,
  DocumentItem,
  PageKey,
  RequirementItem,
} from './types';

function AppShell() {
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const [activePage, setActivePage] = useState<PageKey>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [requirements, setRequirements] = useState<RequirementItem[]>([]);
  const [audits, setAudits] = useState<AuditRun[]>([]);
  const [activeRun, setActiveRun] = useState<AuditRun | null>(null);
  const [activeResults, setActiveResults] = useState<AuditResult[]>([]);

  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState<string | null>(null);

  const [selectedResult, setSelectedResult] = useState<AuditResult | null>(null);
  const [liveAuditRunId, setLiveAuditRunId] = useState<number | null>(null);
  const [docViewerTarget, setDocViewerTarget] = useState<{
    docId: number;
    page?: number | null;
  } | null>(null);

  // Custom Audit Builder Modal
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [auditName, setAuditName] = useState('');
  const [chosenDocIds, setChosenDocIds] = useState<number[]>([]);
  const [chosenReqIds, setChosenReqIds] = useState<number[]>([]);

  const loadAuditDetail = useCallback(async (runId: number) => {
    try {
      const res = await api.getAudit(runId);
      setActiveRun(res.audit_run);
      setActiveResults(res.results || []);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to load audit run.');
    }
  }, []);

  const refreshAll = useCallback(
    async (keepRunId?: number | null) => {
      try {
        setApiError(null);
        const [dashRes, docsRes, reqsRes, auditsRes] = await Promise.all([
          api.getDashboard(),
          api.listDocuments(true),
          api.listRequirements(),
          api.listAudits(),
        ]);
        setDashboard(dashRes);
        setDocuments(docsRes.documents);
        setRequirements(reqsRes.requirements);
        setAudits(auditsRes.audits);

        const targetRunId =
          keepRunId ??
          dashRes.latest_audit_run?.id ??
          auditsRes.audits.find((a) => a.status === 'completed')?.id ??
          null;

        if (targetRunId) {
          await loadAuditDetail(targetRunId);
        } else {
          setActiveRun(null);
          setActiveResults([]);
        }
      } catch (err) {
        setApiError(
          err instanceof Error
            ? `Backend API error: ${err.message}. Ensure Flask server is running on port 5000.`
            : 'Cannot reach PROOFIX AI backend.'
        );
      } finally {
        setLoading(false);
      }
    },
    [loadAuditDetail]
  );

  const clearAppState = useCallback(() => {
    setCurrentUser(null);
    setDashboard(null);
    setDocuments([]);
    setRequirements([]);
    setAudits([]);
    setActiveRun(null);
    setActiveResults([]);
    setSelectedResult(null);
    setLiveAuditRunId(null);
    setDocViewerTarget(null);
    setAuditModalOpen(false);
    setProfileModalOpen(false);
    setApiError(null);
    setActivePage('dashboard');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAppState();
    });
    return () => setUnauthorizedHandler(null);
  }, [clearAppState]);

  useEffect(() => {
    let active = true;
    api
      .getMe()
      .then((res) => {
        if (active) setCurrentUser(res.user);
      })
      .catch(() => {
        if (active) setCurrentUser(null);
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (currentUser) {
      setLoading(true);
      refreshAll();
    }
  }, [currentUser, refreshAll]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore logout transport error and clear local state anyway
    } finally {
      clearAppState();
    }
  };

  const processedDocs = documents.filter((d) => d.status === 'processed');

  const openCustomAuditModal = () => {
    setChosenDocIds(processedDocs.map((d) => d.id));
    setChosenReqIds(requirements.map((r) => r.id));
    setAuditName('');
    setAuditModalOpen(true);
  };

  const handleLaunchCustomAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (chosenDocIds.length === 0 || chosenReqIds.length === 0) return;
    try {
      setApiError(null);
      setAuditModalOpen(false);
      const res = await api.runAudit({
        name: auditName.trim() || undefined,
        document_ids: chosenDocIds,
        requirement_ids: chosenReqIds,
        sync: false,
      });
      setLiveAuditRunId(res.audit_run.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to start audit.');
    }
  };

  const handleRunDemoAudit = async () => {
    try {
      setApiError(null);
      const res = await api.runDemoAudit(false);
      setLiveAuditRunId(res.audit_run.id);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to start demo audit.');
    }
  };

  const handleResetDemo = async () => {
    try {
      setApiError(null);
      await api.resetDemoData();
      await refreshAll(null);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to reset demo workspace.');
    }
  };

  const handleLiveAuditComplete = useCallback(
    async (completedRun: AuditRun) => {
      await refreshAll(completedRun.id);
    },
    [refreshAll]
  );

  const handleCloseLiveModal = () => {
    const finishedId = liveAuditRunId;
    setLiveAuditRunId(null);
    if (finishedId) {
      loadAuditDetail(finishedId);
      setActivePage('audit');
    }
  };

  const handleInspectDocument = (docId: number, pageNumber?: number | null) => {
    setSelectedResult(null);
    setDocViewerTarget({ docId, page: pageNumber });
    setActivePage('documents');
  };

  const handleSelectAuditRun = async (runId: number) => {
    await loadAuditDetail(runId);
    setActivePage('audit');
  };

  const toggleId = (list: number[], id: number) =>
    list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

  const latestDemoRun = audits.find((a) => a.is_demo && a.status === 'completed') || null;

  if (authChecking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] cyber-grid-bg">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-cyan-500/20">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-[var(--text-secondary)]">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
          Checking session...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage onAuthenticated={(user) => setCurrentUser(user)} />;
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] cyber-grid-bg">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        aiStatus={dashboard?.ai}
        user={currentUser}
        onOpenProfile={() => setProfileModalOpen(true)}
        onLogout={handleLogout}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activePage={activePage}
          onOpenMobile={() => setMobileOpen(true)}
          onRunQuickAudit={openCustomAuditModal}
          onNavigate={setActivePage}
          onInspectDocument={handleInspectDocument}
          isAuditing={liveAuditRunId !== null}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 space-y-5">
          {apiError && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              <span className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {apiError}
              </span>
              <button type="button" onClick={() => setApiError(null)} aria-label="Dismiss error">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardPage
              data={dashboard}
              loading={loading}
              onNavigate={setActivePage}
              onSelectResult={setSelectedResult}
              onSelectAuditRun={handleSelectAuditRun}
              onRunDemoAudit={handleRunDemoAudit}
            />
          )}

          {activePage === 'demo' && (
            <DemoWorkspacePage
              documents={documents}
              requirements={requirements}
              aiStatus={dashboard?.ai}
              latestDemoRun={latestDemoRun}
              onRunDemoAudit={handleRunDemoAudit}
              onResetDemo={handleResetDemo}
              onInspectDocument={handleInspectDocument}
              onOpenResults={handleSelectAuditRun}
              isBusy={liveAuditRunId !== null}
            />
          )}

          {activePage === 'documents' && (
            <DocumentsPage
              documents={documents}
              onRefresh={() => refreshAll(activeRun?.id)}
              viewerDocId={docViewerTarget?.docId}
              viewerPage={docViewerTarget?.page}
              onClearViewer={() => setDocViewerTarget(null)}
            />
          )}

          {activePage === 'requirements' && (
            <RequirementsPage
              requirements={requirements}
              onRefresh={() => refreshAll(activeRun?.id)}
            />
          )}

          {activePage === 'audit' && (
            <AuditResultsPage
              audits={audits}
              activeRun={activeRun}
              results={activeResults}
              onSelectRun={loadAuditDetail}
              onSelectResult={setSelectedResult}
              onStartCustomAudit={openCustomAuditModal}
            />
          )}

          {activePage === 'traceability' && (
            <TraceabilityPage
              results={activeResults}
              onInspectDocument={handleInspectDocument}
              onSelectResult={setSelectedResult}
            />
          )}

          {activePage === 'gaps' && (
            <GapAnalysisPage results={activeResults} onSelectResult={setSelectedResult} />
          )}

          {activePage === 'comparison' && (
            <ComparisonPage results={activeResults} onSelectResult={setSelectedResult} />
          )}
        </main>
      </div>

      {/* Evidence Detail Drawer */}
      <EvidenceDrawer
        result={selectedResult}
        onClose={() => setSelectedResult(null)}
        onInspectDocument={handleInspectDocument}
      />

      {/* Live Audit Progress Modal */}
      <LiveAuditModal
        runId={liveAuditRunId}
        onComplete={handleLiveAuditComplete}
        onClose={handleCloseLiveModal}
      />

      {/* Account & Security Settings Modal */}
      <ProfileModal
        open={profileModalOpen}
        user={currentUser}
        aiStatus={dashboard?.ai}
        onClose={() => setProfileModalOpen(false)}
        onUserUpdated={(updated) => setCurrentUser(updated)}
        onLogout={handleLogout}
      />

      {/* Custom Audit Builder Modal */}
      {auditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="surface-card flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl p-6 animate-fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  Configure Compliance Audit
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Choose which indexed documents and requirements to evaluate.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuditModalOpen(false)}
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleLaunchCustomAudit} className="mt-4 flex flex-col gap-4 overflow-y-auto pr-1">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Audit Name (optional)
                </label>
                <input
                  type="text"
                  value={auditName}
                  onChange={(e) => setAuditName(e.target.value)}
                  placeholder="e.g., Q4 Architecture Security Review"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-cyan-500/50 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Documents ({chosenDocIds.length}/{processedDocs.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setChosenDocIds(
                        chosenDocIds.length === processedDocs.length
                          ? []
                          : processedDocs.map((d) => d.id)
                      )
                    }
                    className="text-[11px] font-medium text-cyan-600 dark:text-cyan-400 hover:underline cursor-pointer"
                  >
                    {chosenDocIds.length === processedDocs.length ? 'Clear all' : 'Select all'}
                  </button>
                </div>
                <div className="grid gap-2 max-h-40 overflow-y-auto sm:grid-cols-2">
                  {processedDocs.map((doc) => {
                    const checked = chosenDocIds.includes(doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => setChosenDocIds(toggleId(chosenDocIds, doc.id))}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          checked
                            ? 'border-cyan-500/45 bg-cyan-500/10 text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 shrink-0 text-cyan-400" />
                        ) : (
                          <Square className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <span className="truncate">{doc.original_filename}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    Requirements ({chosenReqIds.length}/{requirements.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setChosenReqIds(
                        chosenReqIds.length === requirements.length
                          ? []
                          : requirements.map((r) => r.id)
                      )
                    }
                    className="text-[11px] font-medium text-cyan-400 hover:underline cursor-pointer"
                  >
                    {chosenReqIds.length === requirements.length ? 'Clear all' : 'Select all'}
                  </button>
                </div>
                <div className="grid gap-2 max-h-44 overflow-y-auto sm:grid-cols-2">
                  {requirements.map((req) => {
                    const checked = chosenReqIds.includes(req.id);
                    return (
                      <button
                        key={req.id}
                        type="button"
                        onClick={() => setChosenReqIds(toggleId(chosenReqIds, req.id))}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          checked
                            ? 'border-cyan-500/45 bg-cyan-500/10 text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4 shrink-0 text-cyan-400" />
                        ) : (
                          <Square className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <span className="truncate">
                          <span className="font-mono font-bold text-cyan-400 mr-1">
                            {req.req_code}
                          </span>
                          {req.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
                <button
                  type="button"
                  onClick={() => setAuditModalOpen(false)}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={chosenDocIds.length === 0 || chosenReqIds.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-40 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Launch Verification Audit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

import React, { useState } from 'react';
import {
  AlertTriangle,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api';
import { SeverityBadge } from '../components/StatusBadge';
import type { RequirementItem, Severity } from '../types';

interface RequirementsPageProps {
  requirements: RequirementItem[];
  onRefresh: () => void;
}

const CATEGORIES = [
  'All',
  'Data Protection',
  'Network Security',
  'Identity & Access',
  'Audit & Monitoring',
  'Application Security',
  'Cryptography',
  'Governance',
  'General Security',
];

const SEVERITIES: Array<'All' | Severity> = ['All', 'Critical', 'High', 'Medium', 'Low'];

export const RequirementsPage: React.FC<RequirementsPageProps> = ({
  requirements,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [severityFilter, setSeverityFilter] = useState<'All' | Severity>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RequirementItem | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    req_code: '',
    title: '',
    description: '',
    category: 'Data Protection',
    severity: 'High' as Severity,
  });

  const openAdd = () => {
    setEditing(null);
    setForm({
      req_code: `SEC-${String(requirements.length + 1).padStart(3, '0')}`,
      title: '',
      description: '',
      category: 'Data Protection',
      severity: 'High',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (req: RequirementItem) => {
    setEditing(req);
    setForm({
      req_code: req.req_code,
      title: req.title,
      description: req.description,
      category: req.category,
      severity: req.severity,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!form.req_code.trim() || !form.title.trim() || !form.description.trim()) {
      setFormError('Requirement ID, title, and description are all required.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.updateRequirement(editing.id, form);
      } else {
        await api.createRequirement(form);
      }
      setModalOpen(false);
      onRefresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save requirement.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (req: RequirementItem) => {
    setPageError(null);
    try {
      await api.deleteRequirement(req.id);
      onRefresh();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to delete requirement.');
    }
  };

  const filtered = requirements.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      r.req_code.toLowerCase().includes(q) ||
      r.title.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q);
    const matchCat = categoryFilter === 'All' || r.category === categoryFilter;
    const matchSev = severityFilter === 'All' || r.severity === severityFilter;
    return matchQ && matchCat && matchSev;
  });

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Toolbar */}
      <div className="surface-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search requirement ID, title, or description..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-9 pr-3 py-2 text-xs text-[var(--text-primary)] focus:border-cyan-500/50 focus:outline-none"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'All' ? 'All Categories' : c}
              </option>
            ))}
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'All' | Severity)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
          >
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s === 'All' ? 'All Severities' : s}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 hover:opacity-95 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Requirement
        </button>
      </div>

      {/* Inline Error Banner */}
      {pageError && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          <span className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            {pageError}
          </span>
          <button type="button" onClick={() => setPageError(null)} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Requirement Cards Grid */}
      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl p-12 text-center">
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            No requirements match your filters.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((req) => (
            <div
              key={req.id}
              className="surface-card surface-card-interactive flex flex-col justify-between rounded-2xl p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 font-mono text-xs font-bold text-cyan-400">
                      {req.req_code}
                    </span>
                    <SeverityBadge severity={req.severity} />
                    {req.is_demo && (
                      <span className="rounded bg-slate-200 text-slate-700 dark:bg-slate-700/50 dark:text-slate-300 px-1.5 py-0.5 font-mono text-[9px]">
                        DEMO
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-[var(--text-muted)]">
                    {req.category}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-[var(--text-primary)]">{req.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {req.description}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
                <button
                  type="button"
                  onClick={() => openEdit(req)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-cyan-500/40 hover:text-cyan-400 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(req)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-red-400 hover:border-red-500/40 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
          <div className="surface-card w-full max-w-lg rounded-2xl p-6 animate-fade-in">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {editing ? `Edit Requirement ${editing.req_code}` : 'Add Compliance Requirement'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {formError && (
                <div className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {formError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Requirement ID
                  </label>
                  <input
                    type="text"
                    value={form.req_code}
                    onChange={(e) => setForm({ ...form, req_code: e.target.value.toUpperCase() })}
                    placeholder="SEC-009"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-cyan-500/50 focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Severity Level
                  </label>
                  <select
                    value={form.severity}
                    onChange={(e) => setForm({ ...form, severity: e.target.value as Severity })}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                >
                  {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Title
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Short descriptive title"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-cyan-500/50 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Full Requirement Description
                </label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={4}
                  placeholder="All sensitive data must be encrypted at rest using AES-256..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-cyan-500/50 focus:outline-none"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Requirement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

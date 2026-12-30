import React, { useCallback, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { api, formatBytes, formatDateTime } from '../api';
import type { DocumentChunk, DocumentItem } from '../types';

interface DocumentsPageProps {
  documents: DocumentItem[];
  onRefresh: () => void;
  viewerDocId?: number | null;
  viewerPage?: number | null;
  onClearViewer: () => void;
}

export const DocumentsPage: React.FC<DocumentsPageProps> = ({
  documents,
  onRefresh,
  viewerDocId,
  viewerPage,
  onClearViewer,
}) => {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<DocumentItem | null>(null);
  const [chunks, setChunks] = useState<DocumentChunk[]>([]);
  const [chunkLoading, setChunkLoading] = useState(false);
  const [chunkFilter, setChunkFilter] = useState('');
  const [pageFilter, setPageFilter] = useState<string>('all');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openViewer = useCallback(async (docId: number, initialPage?: number | null) => {
    setChunkLoading(true);
    setError(null);
    try {
      const res = await api.getDocument(docId);
      setSelectedDoc(res.document);
      setChunks(res.chunks);
      setPageFilter(initialPage ? String(initialPage) : 'all');
      setChunkFilter('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load document chunks.');
    } finally {
      setChunkLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (viewerDocId) {
      openViewer(viewerDocId, viewerPage);
    }
  }, [viewerDocId, viewerPage, openViewer]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setSuccessMsg(null);
    setUploading(true);

    let uploadedCount = 0;
    const errors: string[] = [];

    for (const file of Array.from(fileList)) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!['pdf', 'docx', 'txt'].includes(ext)) {
        errors.push(`"${file.name}": Unsupported format. Upload PDF, DOCX, or TXT only.`);
        continue;
      }
      try {
        await api.uploadDocument(file);
        uploadedCount += 1;
      } catch (err) {
        errors.push(`"${file.name}": ${err instanceof Error ? err.message : 'Upload failed.'}`);
      }
    }

    setUploading(false);
    if (uploadedCount > 0) {
      setSuccessMsg(`Successfully extracted, chunked, and indexed ${uploadedCount} document(s).`);
      onRefresh();
    }
    if (errors.length > 0) {
      setError(errors.join(' '));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDelete = async (doc: DocumentItem) => {
    setError(null);
    try {
      await api.deleteDocument(doc.id);
      if (selectedDoc?.id === doc.id) {
        setSelectedDoc(null);
        setChunks([]);
        onClearViewer();
      }
      setSuccessMsg(`Deleted "${doc.original_filename}".`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document.');
    }
  };

  const distinctPages = Array.from(new Set(chunks.map((c) => c.page_number))).sort((a, b) => a - b);
  const filteredChunks = chunks.filter((c) => {
    const matchPage = pageFilter === 'all' || String(c.page_number) === pageFilter;
    const matchQuery =
      !chunkFilter.trim() || c.text.toLowerCase().includes(chunkFilter.trim().toLowerCase());
    return matchPage && matchQuery;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`surface-card rounded-2xl border-2 border-dashed p-8 text-center transition-all ${
          dragging
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-[var(--border-subtle)] hover:border-cyan-500/40'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.txt"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600/20 to-cyan-500/20 border border-cyan-500/30 text-cyan-400">
          {uploading ? (
            <Loader2 className="h-7 w-7 animate-spin" />
          ) : (
            <UploadCloud className="h-7 w-7" />
          )}
        </div>
        <h3 className="mt-4 text-base font-bold text-[var(--text-primary)]">
          {uploading
            ? 'Extracting text, chunking & indexing embeddings...'
            : 'Drag & drop software documentation here'}
        </h3>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Supports <strong>PDF</strong>, <strong>DOCX</strong>, and <strong>TXT</strong> (max 20 MB per file). Text is parsed server-side with page numbers preserved.
        </p>
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-blue-600/20 hover:opacity-95 disabled:opacity-50 cursor-pointer"
        >
          Browse Files
        </button>
      </div>

      {/* Feedback Alerts */}
      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          <span className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {successMsg}
          </span>
          <button type="button" onClick={() => setSuccessMsg(null)} aria-label="Dismiss message">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Documents Table */}
      <div className="surface-card rounded-2xl p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Uploaded & Indexed Documents ({documents.length})
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Click “Inspect” to browse exact extracted chunks and preserved page numbers.
            </p>
          </div>
        </div>

        {documents.length === 0 ? (
          <div className="py-12 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-[var(--text-secondary)]">
              No documents indexed yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Upload a PDF, DOCX, or TXT architecture specification to begin.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  <th className="pb-3 pr-4 font-semibold">Filename</th>
                  <th className="pb-3 pr-4 font-semibold">Type / Size</th>
                  <th className="pb-3 pr-4 font-semibold">Pages / Chunks</th>
                  <th className="pb-3 pr-4 font-semibold">Status</th>
                  <th className="pb-3 pr-4 font-semibold">Uploaded</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-[var(--bg-card-hover)] transition-colors">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/15 font-mono text-[10px] font-bold text-blue-400">
                          {doc.file_type}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-semibold text-[var(--text-primary)] max-w-[260px]">
                              {doc.original_filename}
                            </span>
                            {doc.is_demo && (
                              <span className="rounded bg-cyan-500/15 border border-cyan-500/30 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-400">
                                DEMO
                              </span>
                            )}
                          </div>
                          {doc.staleness_warning && (
                            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-amber-400">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Potential outdated/legacy doc ({doc.doc_date || 'review needed'})
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-[var(--text-secondary)] whitespace-nowrap">
                      {doc.file_type} · {formatBytes(doc.file_size)}
                    </td>
                    <td className="py-3.5 pr-4 font-mono text-[var(--text-secondary)] whitespace-nowrap">
                      {doc.page_count} pg ({doc.page_numbering_mode}) · {doc.chunk_count} chunks
                    </td>
                    <td className="py-3.5 pr-4">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" />
                        {doc.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 text-[var(--text-muted)] whitespace-nowrap">
                      {formatDateTime(doc.created_at)}
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openViewer(doc.id, null)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-cyan-400 hover:border-cyan-500/40 mr-2 cursor-pointer"
                      >
                        <BookOpen className="h-3 w-3" />
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(doc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-red-400 hover:border-red-500/40 cursor-pointer"
                        title="Delete document"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Extracted Chunks Inspector Drawer / Modal */}
      {(selectedDoc || chunkLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => {
              setSelectedDoc(null);
              setChunks([]);
              onClearViewer();
            }}
          />
          <aside className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl animate-fade-in">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
              <div className="min-w-0">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
                  Extracted Document Chunks
                </span>
                <h3 className="mt-1 truncate text-base font-bold text-[var(--text-primary)]">
                  {selectedDoc?.original_filename || 'Loading...'}
                </h3>
                {selectedDoc && (
                  <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                    {selectedDoc.page_count} page(s) ({selectedDoc.page_numbering_mode}) ·{' '}
                    {selectedDoc.chunk_count} chunks · {selectedDoc.char_count.toLocaleString()} chars
                    {selectedDoc.sha256 && ` · SHA256 ${selectedDoc.sha256.slice(0, 10)}`}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedDoc(null);
                  setChunks([]);
                  onClearViewer();
                }}
                className="rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedDoc?.staleness_warning && (
              <div className="mx-6 mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
                <strong>Staleness Risk Notice:</strong> {selectedDoc.staleness_warning}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2.5 border-b border-[var(--border-subtle)] px-6 py-3">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={chunkFilter}
                  onChange={(e) => setChunkFilter(e.target.value)}
                  placeholder="Filter extracted passages..."
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-cyan-500/50 focus:outline-none"
                />
              </div>
              <select
                value={pageFilter}
                onChange={(e) => setPageFilter(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
              >
                <option value="all">All Pages</option>
                {distinctPages.map((p) => (
                  <option key={p} value={String(p)}>
                    Page {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              {chunkLoading ? (
                <div className="flex items-center justify-center py-12 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="mr-2 h-4 w-4 animate-spin text-cyan-400" />
                  Loading extracted passages...
                </div>
              ) : filteredChunks.length === 0 ? (
                <p className="py-12 text-center text-xs text-[var(--text-muted)]">
                  No chunks match the current filter.
                </p>
              ) : (
                filteredChunks.map((ch) => (
                  <div
                    key={ch.id}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-cyan-400">
                        {ch.section_heading || `Page ${ch.page_number}`}
                      </span>
                      <div className="flex items-center gap-2 font-mono text-[10px] text-[var(--text-muted)]">
                        <span className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-primary)]">
                          Page {ch.page_number}
                        </span>
                        <span>Chunk #{ch.chunk_index + 1}</span>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-primary)]">
                      {ch.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

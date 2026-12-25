import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { EmptyState } from '../components/EmptyState.tsx';
import { StatusText } from '../components/StatusText.tsx';
import type { PageId } from '../layouts/AppLayout.tsx';
import { api } from '../services/api.ts';
import type { PaginatedHistoryResponse } from '../types/api.ts';
import { formatTimestamp } from '../utils/format.ts';

interface HistoryPageProps {
  compactTables: boolean;
  dateFormat: 'relative' | 'iso' | 'local';
  onNavigate: (page: PageId) => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export function HistoryPage({
  compactTables,
  dateFormat,
  onNavigate,
  onSuccess,
  onError,
}: HistoryPageProps) {
  const [data, setData] = useState<PaginatedHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState<'created_at' | 'original_value' | 'status' | 'validation_type'>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null);
  const [clearAllOpen, setClearAllOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadHistory = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.getHistory({
        search: debouncedSearch,
        type: typeFilter,
        status: statusFilter,
        from: fromDate,
        to: toDate,
        sortBy,
        sortDir,
        page,
        pageSize: 15,
      });
      setData(response);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to load validation history.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, typeFilter, statusFilter, fromDate, toDate, sortBy, sortDir, page, onError]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const handleDeleteOne = async () => {
    if (deleteTargetId === null) return;
    try {
      setBusy(true);
      await api.deleteHistoryItem(deleteTargetId);
      setDeleteTargetId(null);
      onSuccess('History record deleted.');
      void loadHistory();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete record.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    try {
      setBusy(true);
      const result = await api.clearHistory();
      setClearAllOpen(false);
      setPage(1);
      onSuccess(`Cleared ${result.deletedCount} history record${result.deletedCount === 1 ? '' : 's'}.`);
      void loadHistory();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not clear validation history.');
    } finally {
      setBusy(false);
    }
  };

  const hasFilters =
    debouncedSearch !== '' || typeFilter !== 'all' || statusFilter !== 'all' || fromDate !== '' || toDate !== '';
  const rowPad = compactTables ? 'py-2' : 'py-3';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
            Validation History
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
            Search, filter, sort, export, or remove previously checked emails and usernames.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={api.getHistoryExportUrl(typeFilter)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Export CSV</span>
          </a>
          <button
            type="button"
            disabled={!data || data.total === 0}
            onClick={() => setClearAllOpen(true)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-[#DC2626] transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] disabled:opacity-40 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Clear History</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search email, username, or category..."
              aria-label="Search validation history"
              className="w-full rounded-lg border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={typeFilter}
              aria-label="Filter by validation type"
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="all">All types</option>
              <option value="email">Emails</option>
              <option value="username">Usernames</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={statusFilter}
              aria-label="Filter by validation status"
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="all">All statuses</option>
              <option value="Valid Format">Valid Format</option>
              <option value="Invalid Format">Invalid Format</option>
              <option value="Unsupported Format">Unsupported Format</option>
              <option value="Valid">Valid (Username)</option>
              <option value="Invalid">Invalid (Username)</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={fromDate}
              aria-label="From date"
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="md:col-span-2">
            <input
              type="date"
              value={toDate}
              aria-label="To date"
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setTypeFilter('all');
                setStatusFilter('all');
                setFromDate('');
                setToDate('');
                setPage(1);
              }}
              className="text-xs font-medium text-[#4F46E5] hover:underline dark:text-indigo-400"
            >
              Reset all filters
            </button>
          </div>
        )}
      </section>

      {/* Results Table or Empty State */}
      {!loading && data && data.items.length === 0 ? (
        <EmptyState
          icon={History}
          title={hasFilters ? 'No matching records found' : 'Your validation history is empty'}
          description={
            hasFilters
              ? 'Try adjusting or clearing your search term, status filter, or date range.'
              : 'Every email check, username check, and unique bulk entry will appear here when history saving is enabled in Settings.'
          }
          actionLabel={hasFilters ? 'Reset Filters' : 'Validate an Email'}
          onAction={() => {
            if (hasFilters) {
              setSearch('');
              setDebouncedSearch('');
              setTypeFilter('all');
              setStatusFilter('all');
              setFromDate('');
              setToDate('');
              setPage(1);
            } else {
              onNavigate('email');
            }
          }}
        />
      ) : (
        <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-slate-50/70 text-xs font-medium text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <th className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('original_value')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-slate-100"
                    >
                      <span>Entry</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('validation_type')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-slate-100"
                    >
                      <span>Type</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-slate-100"
                    >
                      <span>Status</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-4 py-3">Category / Availability</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('created_at')}
                      className="inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-slate-100"
                    >
                      <span>Checked</span>
                      <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {loading
                  ? Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx}>
                        <td colSpan={6} className="px-5 py-3.5">
                          <div className="h-5 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
                        </td>
                      </tr>
                    ))
                  : (data?.items ?? []).map((item) => (
                      <tr
                        key={item.id}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td
                          className={`max-w-[260px] truncate px-5 ${rowPad} font-mono text-[13px] text-[#0F172A] dark:text-slate-100`}
                          title={item.originalValue}
                        >
                          {item.originalValue}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 ${rowPad} text-xs capitalize text-[#64748B] dark:text-slate-400`}
                        >
                          {item.validationType}
                        </td>
                        <td className={`whitespace-nowrap px-4 ${rowPad}`}>
                          <StatusText status={item.status} />
                        </td>
                        <td
                          className={`max-w-[240px] truncate px-4 ${rowPad} text-xs text-[#64748B] dark:text-slate-400`}
                          title={item.validationType === 'email' ? item.category : item.availability ?? ''}
                        >
                          {item.validationType === 'email'
                            ? item.category || 'Unable to Classify'
                            : item.availability || 'Not Checked'}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 ${rowPad} font-mono text-xs tabular-nums text-[#64748B] dark:text-slate-400`}
                        >
                          {formatTimestamp(item.createdAt, dateFormat)}
                        </td>
                        <td className={`whitespace-nowrap px-5 ${rowPad} text-right`}>
                          <button
                            type="button"
                            onClick={() => setDeleteTargetId(item.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-[#DC2626] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626] dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            aria-label={`Delete record for ${item.originalValue}`}
                            title="Delete record"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>

          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-5 py-3 text-xs text-[#64748B] dark:border-slate-800 dark:text-slate-400">
              <span className="tabular-nums">
                Showing page {data.page} of {data.totalPages} · {data.total} total record
                {data.total === 1 ? '' : 's'}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={data.page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages || loading}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                  aria-label="Next page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={deleteTargetId !== null}
        title="Delete validation record?"
        description="This removes the selected record from your local validation history. This action cannot be undone."
        confirmLabel="Delete"
        destructive
        busy={busy}
        onConfirm={() => void handleDeleteOne()}
        onCancel={() => setDeleteTargetId(null)}
      />

      <ConfirmDialog
        open={clearAllOpen}
        title="Clear all validation history?"
        description={`This permanently removes all ${data?.total ?? 0} saved email and username validation records from the database.`}
        confirmLabel="Clear All"
        destructive
        busy={busy}
        onConfirm={() => void handleClearAll()}
        onCancel={() => setClearAllOpen(false)}
      />
    </div>
  );
}

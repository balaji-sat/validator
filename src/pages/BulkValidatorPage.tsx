import { useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Loader2,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { StatusText } from '../components/StatusText.tsx';
import { api } from '../services/api.ts';
import type { BulkValidationResponse, ValidationType } from '../types/api.ts';
import { fileToBase64, formatBytes } from '../utils/format.ts';

interface BulkValidatorPageProps {
  compactTables: boolean;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const SAMPLE_EMAIL_BATCH = [
  'alex+work@proton.me',
  'student@mit.edu',
  'officer@india.gov.in',
  'temp@mailinator.com',
  'contact@mywebsite.in',
  'alex+work@proton.me',
  'bad..address@domain',
  'missing-at-symbol.com',
].join('\n');

const SAMPLE_USERNAME_BATCH = [
  'maya.patel_01',
  'dev_sarah',
  'admin',
  'ab',
  'maya.patel_01',
  '.leading.dot',
  'no spaces allowed',
].join('\n');

const PAGE_SIZE = 20;

interface CsvPreviewState {
  fileName: string;
  contentBase64: string;
  sizeBytes: number;
  hasHeader: boolean;
  headers: string[];
  selectedColumn: number;
  totalRows: number;
  sampleRows: string[][];
}

export function BulkValidatorPage({
  compactTables,
  onSuccess,
  onError,
}: BulkValidatorPageProps) {
  const [validationType, setValidationType] = useState<ValidationType>('email');
  const [mode, setMode] = useState<'paste' | 'csv'>('paste');
  const [pasteText, setPasteText] = useState('');
  const [processing, setProcessing] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [csvPreview, setCsvPreview] = useState<CsvPreviewState | null>(null);
  const [result, setResult] = useState<BulkValidationResponse | null>(null);
  const [resultFilter, setResultFilter] = useState<'all' | 'valid' | 'invalid' | 'duplicate'>('all');
  const [page, setPage] = useState(1);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePasteSubmit = async () => {
    const lines = pasteText.split(/\r?\n/);
    const nonEmptyCount = lines.filter((l) => l.trim().length > 0).length;
    if (nonEmptyCount === 0) {
      onError('Paste at least one entry before running validation.');
      return;
    }
    if (nonEmptyCount > 500) {
      onError(`You entered ${nonEmptyCount} entries. Maximum batch size is 500 entries.`);
      return;
    }

    try {
      setProcessing(true);
      const data =
        validationType === 'email'
          ? await api.validateEmailBulk(lines)
          : await api.validateUsernameBulk(lines);
      setResult(data);
      setResultFilter('all');
      setPage(1);
      onSuccess(`Processed ${data.totalEntries} entries successfully.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Bulk validation failed.');
    } finally {
      setProcessing(false);
    }
  };

  const inspectFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      onError('Only .csv files are allowed. Please select a UTF-8 CSV file.');
      return;
    }
    if (file.size === 0) {
      onError('The selected file is empty.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      onError('File exceeds the 2 MB CSV upload limit.');
      return;
    }

    try {
      setPreviewLoading(true);
      const contentBase64 = await fileToBase64(file);
      const preview = await api.previewCsvUpload({
        fileName: file.name,
        contentBase64,
        validationType,
      });
      setCsvPreview({
        fileName: preview.fileName,
        contentBase64,
        sizeBytes: preview.sizeBytes,
        hasHeader: preview.hasHeader,
        headers: preview.headers,
        selectedColumn: preview.detectedColumnIndex,
        totalRows: preview.totalRows,
        sampleRows: preview.sampleRows,
      });
    } catch (err) {
      setCsvPreview(null);
      onError(err instanceof Error ? err.message : 'Unable to read CSV file.');
    } finally {
      setPreviewLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void inspectFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void inspectFile(file);
  };

  const handleCsvProcess = async () => {
    if (!csvPreview) return;
    try {
      setProcessing(true);
      const data = await api.uploadCsvBulk({
        fileName: csvPreview.fileName,
        contentBase64: csvPreview.contentBase64,
        validationType,
        columnIndex: csvPreview.selectedColumn,
      });
      setResult(data);
      setResultFilter('all');
      setPage(1);
      onSuccess(`Validated ${data.totalEntries} rows from "${data.fileName ?? 'CSV'}".`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to validate CSV batch.');
    } finally {
      setProcessing(false);
    }
  };

  const filteredItems = useMemo(() => {
    if (!result) return [];
    return result.items.filter((item) => {
      if (resultFilter === 'valid') {
        return item.status === 'Valid Format' || item.status === 'Valid';
      }
      if (resultFilter === 'invalid') {
        return item.status !== 'Valid Format' && item.status !== 'Valid';
      }
      if (resultFilter === 'duplicate') {
        return item.isDuplicate;
      }
      return true;
    });
  }, [result, resultFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const paginatedItems = filteredItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const rowPad = compactTables ? 'py-2' : 'py-3';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
            Bulk Validator
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
            Validate up to 500 email addresses or usernames per batch by pasting lines or uploading
            a UTF-8 CSV file (max 2 MB).
          </p>
        </div>

        {/* Validation Type Segmented Control */}
        <div
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800"
          role="group"
          aria-label="Validation type"
        >
          <button
            type="button"
            onClick={() => {
              setValidationType('email');
              setCsvPreview(null);
            }}
            className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              validationType === 'email'
                ? 'bg-white text-[#0F172A] shadow-sm dark:bg-slate-900 dark:text-slate-100'
                : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Bulk Emails
          </button>
          <button
            type="button"
            onClick={() => {
              setValidationType('username');
              setCsvPreview(null);
            }}
            className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              validationType === 'username'
                ? 'bg-white text-[#0F172A] shadow-sm dark:bg-slate-900 dark:text-slate-100'
                : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Bulk Usernames
          </button>
        </div>
      </div>

      {/* Input Workspace Card */}
      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex border-b border-[#E2E8F0] px-6 dark:border-slate-800" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'paste'}
            onClick={() => setMode('paste')}
            className={`whitespace-nowrap border-b-2 px-1 py-3.5 text-sm font-medium transition-colors ${
              mode === 'paste'
                ? 'border-[#4F46E5] text-[#4F46E5] dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Paste Entries
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'csv'}
            onClick={() => setMode('csv')}
            className={`ml-6 whitespace-nowrap border-b-2 px-1 py-3.5 text-sm font-medium transition-colors ${
              mode === 'csv'
                ? 'border-[#4F46E5] text-[#4F46E5] dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            Upload CSV
          </button>
        </div>

        <div className="p-6">
          {mode === 'paste' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="bulk-paste-input"
                  className="text-sm font-medium text-[#0F172A] dark:text-slate-100"
                >
                  Enter one {validationType} per line
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setPasteText(
                      validationType === 'email' ? SAMPLE_EMAIL_BATCH : SAMPLE_USERNAME_BATCH
                    )
                  }
                  className="whitespace-nowrap text-xs font-medium text-[#4F46E5] hover:underline dark:text-indigo-400"
                >
                  Load sample batch
                </button>
              </div>
              <textarea
                id="bulk-paste-input"
                rows={8}
                spellCheck={false}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={
                  validationType === 'email'
                    ? 'alex@example.com\nstudent@mit.edu\ntemp@mailinator.com'
                    : 'maya.patel_01\ndev_sarah\nadmin'
                }
                className="w-full rounded-lg border border-[#E2E8F0] bg-white p-3.5 font-mono text-sm leading-relaxed text-[#0F172A] placeholder:text-slate-400 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs tabular-nums text-[#64748B] dark:text-slate-400">
                  {pasteText.split(/\r?\n/).filter((l) => l.trim().length > 0).length} / 500
                  non-empty lines
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPasteText('')}
                    disabled={!pasteText || processing}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#64748B] transition-colors hover:bg-slate-50 hover:text-[#0F172A] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePasteSubmit()}
                    disabled={processing || pasteText.trim().length === 0}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#4F46E5] px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-50"
                  >
                    {processing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Processing...</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" aria-hidden="true" />
                        <span>Run Validation</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
                  dragActive
                    ? 'border-[#4F46E5] bg-indigo-50/50 dark:bg-indigo-950/20'
                    : 'border-[#E2E8F0] bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/30'
                }`}
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-[#4F46E5] shadow-sm dark:bg-slate-800 dark:text-indigo-400">
                  {previewLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <p className="mt-3 text-sm font-medium text-[#0F172A] dark:text-slate-100">
                  Drop a UTF-8 CSV file here, or browse
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                  Accepts .csv files · Max 2 MB · Up to 500 rows · Auto-detects header columns
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                  id="csv-file-upload"
                />
                <button
                  type="button"
                  disabled={previewLoading}
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-4 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  Choose CSV File
                </button>
              </div>

              {csvPreview && (
                <div className="rounded-xl border border-[#E2E8F0] bg-slate-50/40 p-5 dark:border-slate-800 dark:bg-slate-800/30">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <FileSpreadsheet
                        className="mt-0.5 h-5 w-5 shrink-0 text-[#4F46E5] dark:text-indigo-400"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                          {csvPreview.fileName}
                        </p>
                        <p className="text-xs tabular-nums text-[#64748B] dark:text-slate-400">
                          {formatBytes(csvPreview.sizeBytes)} · {csvPreview.totalRows} row
                          {csvPreview.totalRows === 1 ? '' : 's'} ·{' '}
                          {csvPreview.hasHeader ? 'Header detected' : 'No header row'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <label className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-slate-400">
                        <span>Column:</span>
                        <select
                          value={csvPreview.selectedColumn}
                          onChange={(e) =>
                            setCsvPreview((prev) =>
                              prev ? { ...prev, selectedColumn: Number(e.target.value) } : null
                            )
                          }
                          className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        >
                          {csvPreview.headers.map((header, idx) => (
                            <option key={idx} value={idx}>
                              {header}
                            </option>
                          ))}
                        </select>
                      </label>

                      <button
                        type="button"
                        disabled={processing}
                        onClick={() => void handleCsvProcess()}
                        className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#4F46E5] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {processing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Validate CSV</span>
                      </button>
                    </div>
                  </div>

                  {csvPreview.sampleRows.length > 0 && (
                    <div className="mt-4 overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white dark:border-slate-700 dark:bg-slate-900">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#E2E8F0] bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60">
                            {csvPreview.headers.map((header, idx) => (
                              <th
                                key={idx}
                                className={`whitespace-nowrap px-3 py-2 font-medium ${
                                  idx === csvPreview.selectedColumn
                                    ? 'text-[#4F46E5] dark:text-indigo-400'
                                    : 'text-[#64748B] dark:text-slate-400'
                                }`}
                              >
                                {header}
                                {idx === csvPreview.selectedColumn ? ' (selected)' : ''}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                          {csvPreview.sampleRows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {csvPreview.headers.map((_, cIdx) => (
                                <td
                                  key={cIdx}
                                  className="max-w-[220px] truncate px-3 py-2 font-mono text-[#0F172A] dark:text-slate-200"
                                >
                                  {row[cIdx] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Bulk Results Summary & Table */}
      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-[#64748B] dark:text-slate-400">Total entries</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
                {result.totalEntries}
              </p>
              {result.emptyRowsSkipped > 0 && (
                <p className="mt-0.5 text-xs text-slate-400">
                  {result.emptyRowsSkipped} blank skipped
                </p>
              )}
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-[#64748B] dark:text-slate-400">Valid</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#16A34A] dark:text-emerald-400">
                {result.validEntries}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-[#64748B] dark:text-slate-400">Invalid / Unsupported</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#DC2626] dark:text-red-400">
                {result.invalidEntries}
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-[#64748B] dark:text-slate-400">Duplicates</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#D97706] dark:text-amber-400">
                {result.duplicateEntries}
              </p>
            </div>
          </div>

          <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-3 border-b border-[#E2E8F0] px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                {(
                  [
                    { id: 'all', label: `All (${result.totalEntries})` },
                    { id: 'valid', label: `Valid (${result.validEntries})` },
                    { id: 'invalid', label: `Invalid (${result.invalidEntries})` },
                    { id: 'duplicate', label: `Duplicates (${result.duplicateEntries})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setResultFilter(tab.id);
                      setPage(1);
                    }}
                    className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium tabular-nums transition-colors ${
                      resultFilter === tab.id
                        ? 'bg-white text-[#0F172A] shadow-sm dark:bg-slate-900 dark:text-slate-100'
                        : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <a
                href={api.getBulkExportUrl(result.jobId)}
                className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download CSV</span>
              </a>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-slate-50/70 text-xs font-medium text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                    <th className="px-5 py-3">Row</th>
                    <th className="px-4 py-3">Entry</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">
                      {result.validationType === 'email' ? 'Category' : 'Availability'}
                    </th>
                    <th className="px-4 py-3">Duplicate</th>
                    <th className="px-5 py-3">Error details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                  {paginatedItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-5 py-8 text-center text-sm text-[#64748B] dark:text-slate-400"
                      >
                        No rows match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedItems.map((item) => (
                      <tr
                        key={item.rowIndex}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                      >
                        <td
                          className={`whitespace-nowrap px-5 ${rowPad} font-mono text-xs tabular-nums text-[#64748B] dark:text-slate-400`}
                        >
                          {item.rowIndex}
                        </td>
                        <td
                          className={`max-w-[240px] truncate px-4 ${rowPad} font-mono text-[13px] text-[#0F172A] dark:text-slate-100`}
                          title={item.originalValue}
                        >
                          {item.originalValue}
                        </td>
                        <td className={`whitespace-nowrap px-4 ${rowPad}`}>
                          <StatusText status={item.status} />
                        </td>
                        <td
                          className={`max-w-[220px] truncate px-4 ${rowPad} text-xs text-[#64748B] dark:text-slate-400`}
                        >
                          {item.validationType === 'email' ? (
                            item.categories.length > 0 ? (
                              item.categories.join(', ')
                            ) : (
                              item.classificationStatus || 'Unable to Classify'
                            )
                          ) : (
                            <StatusText status={item.availabilityStatus || 'Not Checked'} />
                          )}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 ${rowPad} text-xs ${
                            item.isDuplicate
                              ? 'font-medium text-[#D97706] dark:text-amber-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {item.isDuplicate ? `Yes (row ${item.duplicateOfRow})` : 'No'}
                        </td>
                        <td
                          className={`max-w-[260px] truncate px-5 ${rowPad} text-xs text-[#DC2626] dark:text-red-400`}
                          title={item.errors.join(' | ')}
                        >
                          {item.errors.length > 0 ? (
                            item.errors.join(' · ')
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-[#E2E8F0] px-5 py-3 text-xs text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                <span className="tabular-nums">
                  Page {page} of {totalPages} · {filteredItems.length} rows
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E8F0] hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

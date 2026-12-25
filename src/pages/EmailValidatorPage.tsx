import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Info,
  Loader2,
  MailCheck,
  RotateCcw,
} from 'lucide-react';
import { StatusText } from '../components/StatusText.tsx';
import { api } from '../services/api.ts';
import type { EmailValidationResult } from '../types/api.ts';
import { copyTextToClipboard } from '../utils/format.ts';

interface EmailValidatorPageProps {
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const SAMPLE_EMAILS = [
  { label: 'Privacy + alias', value: 'alex+news@proton.me' },
  { label: 'Education (.ac.in)', value: 'student@iitb.ac.in' },
  { label: 'Government (.gov.in)', value: 'officer@india.gov.in' },
  { label: 'Disposable', value: 'temp@mailinator.com' },
  { label: 'Custom domain', value: 'contact@mywebsite.in' },
  { label: 'Invalid syntax', value: 'user..name@domain' },
];

export function EmailValidatorPage({ onSuccess, onError }: EmailValidatorPageProps) {
  const [emailInput, setEmailInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<EmailValidationResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const runValidation = async (target: string) => {
    const value = target;
    if (value.trim().length === 0) {
      onError('Please enter an email address to validate.');
      return;
    }

    try {
      setLoading(true);
      const data = await api.validateEmail(value, true);
      setResult(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to validate email address.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runValidation(emailInput);
  };

  const handleClear = () => {
    setEmailInput('');
    setResult(null);
  };

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      onSuccess('Copied to clipboard.');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } else {
      onError('Unable to copy to clipboard.');
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
          Email Validator
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
          Check email syntax against RFC-aware formatting standards and inspect domain provider
          classification separately.
        </p>
      </div>

      {/* Explicit verification boundary notice */}
      <div className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-slate-50 px-4 py-3 text-xs leading-relaxed text-[#64748B] dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5] dark:text-indigo-400" aria-hidden="true" />
        <p>
          <span className="font-medium text-[#0F172A] dark:text-slate-200">
            Syntax and classification only:
          </span>{' '}
          VALIDIFY validates address structure and known provider categories. It never sends test
          emails, performs inbox checks, or claims that a mailbox exists or belongs to anyone.
        </p>
      </div>

      {/* Input Card */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <label
          htmlFor="email-validator-input"
          className="block text-sm font-medium text-[#0F172A] dark:text-slate-100"
        >
          Email address
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <input
              id="email-validator-input"
              type="text"
              inputMode="email"
              autoComplete="off"
              spellCheck={false}
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="e.g. name@university.edu.in"
              className="w-full rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-slate-400 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="submit"
              disabled={loading || emailInput.trim().length === 0}
              className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#4F46E5] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 disabled:opacity-50 dark:focus-visible:ring-offset-slate-900 sm:flex-none"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Validating...</span>
                </>
              ) : (
                <>
                  <MailCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Validate</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={loading && !emailInput}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm font-medium text-[#64748B] transition-colors hover:bg-slate-50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              aria-label="Clear email input"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Interactive sample selectors */}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#64748B] dark:text-slate-400">
          <span>Try sample:</span>
          {SAMPLE_EMAILS.map((sample) => (
            <button
              key={sample.value}
              type="button"
              onClick={() => {
                setEmailInput(sample.value);
                void runValidation(sample.value);
              }}
              className="whitespace-nowrap font-medium text-[#4F46E5] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:text-indigo-400"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </form>

      {/* Result Card */}
      {result && (
        <section
          aria-live="polite"
          className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Header with separate format & classification status */}
          <div className="flex flex-col gap-4 border-b border-[#E2E8F0] px-6 py-5 dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Submitted email address
              </p>
              <div className="mt-1 flex items-center gap-2">
                <p className="break-all font-mono text-lg font-semibold text-[#0F172A] dark:text-slate-100">
                  {result.originalValue}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopy(result.normalizedValue || result.originalValue, 'email')}
                  className="shrink-0 rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  aria-label="Copy email address"
                  title="Copy normalized email"
                >
                  {copiedKey === 'email' ? (
                    <Check className="h-4 w-4 text-[#16A34A]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-2 text-sm text-[#64748B] dark:text-slate-400">{result.message}</p>
            </div>

            <button
              type="button"
              onClick={() => void handleCopy(JSON.stringify(result, null, 2), 'json')}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedKey === 'json' ? (
                <Check className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Copy JSON</span>
            </button>
          </div>

          {/* Separate Format vs Classification Grid */}
          <div className="grid grid-cols-1 divide-y divide-[#E2E8F0] dark:divide-slate-800 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="px-6 py-4">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Format status
              </p>
              <div className="mt-1.5">
                <StatusText status={result.formatStatus} />
              </div>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Independent of provider recognition
              </p>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Classification status
              </p>
              <div className="mt-1.5">
                <StatusText status={result.classificationStatus} />
              </div>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                {result.providerName ? `Provider: ${result.providerName}` : 'No specific provider identified'}
              </p>
            </div>
          </div>

          {/* Parsed Structure Details */}
          <div className="grid grid-cols-1 gap-4 border-t border-[#E2E8F0] bg-slate-50/50 px-6 py-4 text-sm dark:border-slate-800 dark:bg-slate-800/20 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs text-[#64748B] dark:text-slate-400">Local part</p>
              <p className="mt-0.5 truncate font-mono text-[13px] font-medium text-[#0F172A] dark:text-slate-100">
                {result.localPart ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] dark:text-slate-400">Domain</p>
              <p className="mt-0.5 truncate font-mono text-[13px] font-medium text-[#0F172A] dark:text-slate-100">
                {result.domain ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] dark:text-slate-400">Extension (TLD)</p>
              <p className="mt-0.5 font-mono text-[13px] font-medium text-[#0F172A] dark:text-slate-100">
                {result.tld ?? '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B] dark:text-slate-400">Alias / IDN</p>
              <p className="mt-0.5 text-[13px] font-medium text-[#0F172A] dark:text-slate-100">
                {result.hasSubaddressAlias ? 'Plus alias detected' : 'No plus alias'}
                <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                {result.isIdn ? 'IDN' : 'ASCII'}
              </p>
            </div>
          </div>

          {/* Detected Categories */}
          {result.categoryDetails.length > 0 && (
            <div className="border-t border-[#E2E8F0] px-6 py-4 dark:border-slate-800">
              <h2 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                Detected categories ({result.categoryDetails.length})
              </h2>
              <ul className="mt-3 divide-y divide-[#E2E8F0] dark:divide-slate-800">
                {result.categoryDetails.map((cat) => (
                  <li key={cat.id} className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                    <span className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
                      {cat.label}
                    </span>
                    <span className="text-xs text-[#64748B] dark:text-slate-400">{cat.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Errors */}
          {result.errors.length > 0 && (
            <div className="border-t border-[#E2E8F0] bg-red-50/40 px-6 py-4 dark:border-slate-800 dark:bg-red-950/20">
              <h2 className="text-xs font-semibold text-[#DC2626] dark:text-red-400">
                Validation errors
              </h2>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-[#DC2626] dark:text-red-300">
                {result.errors.map((errMsg, idx) => (
                  <li key={idx}>{errMsg}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Warnings */}
          {result.warnings.length > 0 && (
            <div className="border-t border-[#E2E8F0] bg-amber-50/40 px-6 py-4 dark:border-slate-800 dark:bg-amber-950/20">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold text-[#D97706] dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Notes</span>
              </h2>
              <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-amber-800 dark:text-amber-300">
                {result.warnings.map((warn, idx) => (
                  <li key={idx}>{warn}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import {
  AtSign,
  Check,
  CheckCircle2,
  Loader2,
  RotateCcw,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { StatusText } from '../components/StatusText.tsx';
import { api } from '../services/api.ts';
import type { AppSettings, UsernameValidationResult } from '../types/api.ts';

interface UsernameValidatorPageProps {
  usernameRules: AppSettings['username'];
  onOpenSettings: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export function UsernameValidatorPage({
  usernameRules,
  onOpenSettings,
  onSuccess,
  onError,
}: UsernameValidatorPageProps) {
  const [usernameInput, setUsernameInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [result, setResult] = useState<UsernameValidationResult | null>(null);

  const allowedList = [
    usernameRules.allowLetters ? 'letters' : null,
    usernameRules.allowNumbers ? 'numbers' : null,
    usernameRules.allowUnderscore ? 'underscore (_)' : null,
    usernameRules.allowPeriod ? 'period (.)' : null,
    usernameRules.allowHyphen ? 'hyphen (-)' : null,
    usernameRules.allowWhitespace ? 'spaces' : null,
  ].filter(Boolean) as string[];

  const runValidation = async (target: string) => {
    if (target.trim().length === 0) {
      onError('Please enter a username to validate.');
      return;
    }

    try {
      setLoading(true);
      const data = await api.validateUsername(target, true);
      setResult(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to validate username.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runValidation(usernameInput);
  };

  const handleRegisterLocally = async () => {
    if (!result || result.formatStatus !== 'Valid') return;
    try {
      setRegistering(true);
      await api.registerUsername({
        username: result.originalValue.trim(),
        note: 'Added from Username Validator',
      });
      onSuccess(`"${result.originalValue.trim()}" registered in your local directory.`);
      const refreshed = await api.validateUsername(result.originalValue, false);
      setResult(refreshed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not register username locally.');
    } finally {
      setRegistering(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
          Username Validator
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
          Validate usernames against your configurable rule set, reserved words list, and local
          VALIDIFY directory. Availability checks apply only to this application&apos;s database.
        </p>
      </div>

      {/* Configured Rules Summary */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
            Active username rules
          </h2>
          <button
            type="button"
            onClick={onOpenSettings}
            className="whitespace-nowrap text-xs font-medium text-[#4F46E5] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:text-indigo-400"
          >
            Configure rules
          </button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B] dark:text-slate-400">
          <span className="tabular-nums">
            Length: {usernameRules.minLength}–{usernameRules.maxLength} chars
          </span>
          <span aria-hidden="true">·</span>
          <span>Allowed: {allowedList.join(', ')}</span>
          {!usernameRules.allowWhitespace && (
            <>
              <span aria-hidden="true">·</span>
              <span>No whitespace</span>
            </>
          )}
          {usernameRules.disallowLeadingTrailingPeriods && (
            <>
              <span aria-hidden="true">·</span>
              <span>No edge periods</span>
            </>
          )}
          {usernameRules.disallowConsecutivePeriods && (
            <>
              <span aria-hidden="true">·</span>
              <span>No &ldquo;..&rdquo;</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>
            {usernameRules.caseSensitiveUniqueness
              ? 'Case-sensitive uniqueness'
              : 'Case-insensitive uniqueness'}
          </span>
        </div>
      </section>

      {/* Input Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
      >
        <label
          htmlFor="username-validator-input"
          className="block text-sm font-medium text-[#0F172A] dark:text-slate-100"
        >
          Username
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            id="username-validator-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={usernameInput}
            onChange={(e) => setUsernameInput(e.target.value)}
            placeholder="e.g. maya.patel_01"
            className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 font-mono text-sm text-[#0F172A] placeholder:font-sans placeholder:text-slate-400 focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="submit"
              disabled={loading || usernameInput.trim().length === 0}
              className="inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#4F46E5] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 disabled:opacity-50 dark:focus-visible:ring-offset-slate-900 sm:flex-none"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <AtSign className="h-4 w-4" aria-hidden="true" />
                  <span>Validate</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setUsernameInput('');
                setResult(null);
              }}
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm font-medium text-[#64748B] transition-colors hover:bg-slate-50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-[#64748B] dark:text-slate-400">
          <span>Try sample:</span>
          {['maya.patel_01', 'admin', '.bad..name!', 'ab'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setUsernameInput(sample);
                void runValidation(sample);
              }}
              className="whitespace-nowrap font-mono font-medium text-[#4F46E5] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:text-indigo-400"
            >
              {sample}
            </button>
          ))}
        </div>
      </form>

      {/* Result Section */}
      {result && (
        <section
          aria-live="polite"
          className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-col gap-4 border-b border-[#E2E8F0] px-6 py-5 dark:border-slate-800 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Submitted username
              </p>
              <p className="mt-1 break-all font-mono text-lg font-semibold text-[#0F172A] dark:text-slate-100">
                {result.originalValue}
              </p>
              <p className="mt-2 text-sm text-[#64748B] dark:text-slate-400">{result.message}</p>
            </div>

            {result.formatStatus === 'Valid' && result.availabilityStatus === 'Available' && (
              <button
                type="button"
                disabled={registering}
                onClick={() => void handleRegisterLocally()}
                className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {registering ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5 text-[#4F46E5] dark:text-indigo-400" aria-hidden="true" />
                )}
                <span>Register in Local Directory</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#E2E8F0] dark:divide-slate-800 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="px-6 py-4">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Rule status</p>
              <div className="mt-1.5">
                <StatusText status={result.formatStatus} />
              </div>
            </div>
            <div className="px-6 py-4">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Local directory availability
              </p>
              <div className="mt-1.5">
                <StatusText status={result.availabilityStatus} />
              </div>
            </div>
          </div>

          {/* Errors */}
          {result.errors.length > 0 && (
            <div className="border-t border-[#E2E8F0] bg-red-50/40 px-6 py-4 dark:border-slate-800 dark:bg-red-950/20">
              <h2 className="text-xs font-semibold text-[#DC2626] dark:text-red-400">
                Validation errors
              </h2>
              <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-[#DC2626] dark:text-red-300">
                {result.errors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Suggestions */}
          {result.suggestions.length > 0 && (
            <div className="border-t border-[#E2E8F0] px-6 py-4 dark:border-slate-800">
              <h2 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                Suggested alternatives
              </h2>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {result.suggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      setUsernameInput(suggestion);
                      void runValidation(suggestion);
                    }}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-slate-50 px-3 py-1.5 font-mono text-xs font-medium text-[#0F172A] transition-colors hover:border-[#4F46E5] hover:text-[#4F46E5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:border-indigo-400 dark:hover:text-indigo-300"
                  >
                    <Check className="h-3 w-3 text-[#16A34A]" aria-hidden="true" />
                    <span>{suggestion}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Rules Passed / Failed Breakdown */}
          <div className="grid grid-cols-1 divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="px-6 py-4">
              <h2 className="text-xs font-semibold text-[#16A34A] dark:text-emerald-400">
                Rules passed ({result.rulesPassed.length})
              </h2>
              {result.rulesPassed.length === 0 ? (
                <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">None passed.</p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {result.rulesPassed.map((rule) => (
                    <li key={rule.id} className="flex items-start gap-2 text-xs">
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-medium text-[#0F172A] dark:text-slate-100">
                          {rule.label}
                        </p>
                        <p className="text-[#64748B] dark:text-slate-400">{rule.description}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="px-6 py-4">
              <h2 className="text-xs font-semibold text-[#DC2626] dark:text-red-400">
                Rules failed ({result.rulesFailed.length})
              </h2>
              {result.rulesFailed.length === 0 ? (
                <p className="mt-2 text-xs text-[#64748B] dark:text-slate-400">
                  All configured validation rules passed.
                </p>
              ) : (
                <ul className="mt-2.5 space-y-2">
                  {result.rulesFailed.map((rule) => (
                    <li key={rule.id} className="flex items-start gap-2 text-xs">
                      <XCircle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-medium text-[#0F172A] dark:text-slate-100">
                          {rule.label}
                        </p>
                        <p className="text-[#64748B] dark:text-slate-400">{rule.description}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  ArrowRight,
  AtSign,
  BarChart3,
  FileSpreadsheet,
  MailCheck,
  RefreshCw,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { EmptyState } from '../components/EmptyState.tsx';
import { StatusText } from '../components/StatusText.tsx';
import type { PageId } from '../layouts/AppLayout.tsx';
import { api } from '../services/api.ts';
import type { DashboardStatsResponse } from '../types/api.ts';
import { formatTimestamp } from '../utils/format.ts';

interface DashboardPageProps {
  onNavigate: (page: PageId) => void;
  dateFormat: 'relative' | 'iso' | 'local';
  isDark: boolean;
  onError: (message: string) => void;
}

export function DashboardPage({ onNavigate, dateFormat, isDark, onError }: DashboardPageProps) {
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadStats = async (isManual = false) => {
    try {
      if (isManual) setRefreshing(true);
      else setLoading(true);
      const data = await api.getDashboardStats();
      setStats(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load dashboard analytics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void loadStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    borderRadius: '8px',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
  };

  const hasData = (stats?.totals.totalValidations ?? 0) > 0;
  const hasPieData = (stats?.validVsInvalid ?? []).some((item) => item.value > 0);
  const hasCategoryData = (stats?.categoryDistribution.length ?? 0) > 0;

  return (
    <div className="space-y-8">
      {/* Welcome Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100 sm:text-[28px]">
            Welcome to VALIDIFY
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
            Validate email syntax, classify domains across ten provider categories, check username
            rules against your local directory, and inspect batch CSV results from one workspace.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStats(true)}
          disabled={refreshing || loading}
          className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0F172A] transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Quick Validation Shortcuts */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('email')}
          className="group flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 text-left transition-colors hover:border-[#4F46E5]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/60"
        >
          <div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300">
              <MailCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Email Validator
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
              Standards-aware syntax check with separate 10-category provider classification.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] dark:text-indigo-400">
            <span>Open tool</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('username')}
          className="group flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 text-left transition-colors hover:border-[#4F46E5]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/60"
        >
          <div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300">
              <AtSign className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Username Validator
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
              Verify configurable rules, reserved words, and local directory availability.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] dark:text-indigo-400">
            <span>Open tool</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bulk')}
          className="group flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-5 text-left transition-colors hover:border-[#4F46E5]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/60"
        >
          <div>
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-[#4F46E5] dark:bg-indigo-950/60 dark:text-indigo-300">
              <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Bulk Validator
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
              Paste lists or upload UTF-8 CSV files with duplicate detection and safe export.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#4F46E5] dark:text-indigo-400">
            <span>Open tool</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </button>
      </div>

      {/* KPI Summary Strip */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[104px] animate-pulse rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Total validations
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
              {stats?.totals.totalValidations ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              {stats?.totals.bulkJobs ?? 0} bulk batch{stats?.totals.bulkJobs === 1 ? '' : 'es'}
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Valid emails</p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#16A34A] dark:text-emerald-400">
              {stats?.totals.validEmails ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Syntax passed</p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Invalid emails
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#DC2626] dark:text-red-400">
              {(stats?.totals.invalidEmails ?? 0) + (stats?.totals.unsupportedEmails ?? 0)}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              {stats?.totals.unsupportedEmails ?? 0} unsupported syntax
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Valid usernames
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#16A34A] dark:text-emerald-400">
              {stats?.totals.validUsernames ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              {stats?.totals.registeredUsernames ?? 0} registered locally
            </p>
          </div>

          <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-1">
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
              Invalid usernames
            </p>
            <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[#DC2626] dark:text-red-400">
              {stats?.totals.invalidUsernames ?? 0}
            </p>
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Rule check failed</p>
          </div>
        </div>
      )}

      {/* Main Content: Empty State OR Real Analytics Charts */}
      {!loading && !hasData ? (
        <EmptyState
          icon={BarChart3}
          title="No validation records yet"
          description="All analytics, charts, and activity tables on this dashboard are generated directly from your SQLite validation history. Run an email check, username check, or bulk CSV upload to populate your dashboard."
          actionLabel="Validate an Email"
          onAction={() => onNavigate('email')}
          secondaryLabel="Upload a CSV Batch"
          onSecondaryAction={() => onNavigate('bulk')}
        />
      ) : (
        <>
          {/* Trend Charts Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Email validation trends
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Last 14 days · Valid vs invalid/unsupported format checks
                </p>
              </div>
              <div className="h-64 w-full">
                {loading ? (
                  <div className="h-full w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={stats?.emailTrends ?? []}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: tickColor }}
                        tickLine={false}
                        axisLine={{ stroke: gridColor }}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: tickColor }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Area
                        type="monotone"
                        dataKey="valid"
                        name="Valid Format"
                        stroke="#16A34A"
                        fill="#16A34A"
                        fillOpacity={0.12}
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="invalid"
                        name="Invalid / Unsupported"
                        stroke="#DC2626"
                        fill="#DC2626"
                        fillOpacity={0.08}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Username validation trends
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Last 14 days · Checks meeting vs failing configured rules
                </p>
              </div>
              <div className="h-64 w-full">
                {loading ? (
                  <div className="h-full w-full animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats?.usernameTrends ?? []}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: tickColor }}
                        tickLine={false}
                        axisLine={{ stroke: gridColor }}
                        interval="preserveStartEnd"
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: tickColor }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="valid"
                        name="Valid"
                        fill="#4F46E5"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                      />
                      <Bar
                        dataKey="invalid"
                        name="Invalid"
                        fill="#D97706"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>
          </div>

          {/* Distribution Charts Row */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Valid vs invalid distribution
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Combined email and username checks
                </p>
              </div>
              <div className="h-64 w-full">
                {hasPieData ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats?.validVsInvalid ?? []}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={86}
                        paddingAngle={2}
                      >
                        {(stats?.validVsInvalid ?? []).map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-[#64748B] dark:text-slate-400">
                    No checks recorded yet.
                  </div>
                )}
              </div>
            </section>

            <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div className="mb-4">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Email category distribution
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Multi-label domain classification counts for valid emails
                </p>
              </div>
              <div className="h-64 w-full">
                {hasCategoryData ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats?.categoryDistribution ?? []}
                      layout="vertical"
                      margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fontSize: 11, fill: tickColor }}
                        tickLine={false}
                        axisLine={{ stroke: gridColor }}
                      />
                      <YAxis
                        type="category"
                        dataKey="category"
                        width={175}
                        tick={{ fontSize: 11, fill: tickColor }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar
                        dataKey="count"
                        name="Emails"
                        fill="#6366F1"
                        radius={[0, 4, 4, 0]}
                        maxBarSize={20}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-[#64748B] dark:text-slate-400">
                    Validate an email address with valid syntax to see category distribution.
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Recent Activity Table */}
          <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Recent validation activity
                </h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400">
                  Latest checks saved to your database
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="whitespace-nowrap text-xs font-medium text-[#4F46E5] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:text-indigo-400"
              >
                View all history
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-slate-50/70 text-xs font-medium text-[#64748B] dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                    <th className="px-5 py-3">Entry</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-5 py-3 text-right">Checked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                  {(stats?.recentActivity ?? []).map((item) => (
                    <tr
                      key={item.id}
                      className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="max-w-[260px] truncate px-5 py-3 font-mono text-[13px] text-[#0F172A] dark:text-slate-100">
                        {item.originalValue}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs capitalize text-[#64748B] dark:text-slate-400">
                        {item.validationType}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusText status={item.status} />
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-xs text-[#64748B] dark:text-slate-400">
                        {item.category || '—'}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-mono text-xs tabular-nums text-[#64748B] dark:text-slate-400">
                        {formatTimestamp(item.createdAt, dateFormat)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

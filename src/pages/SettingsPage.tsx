import { useCallback, useEffect, useState } from 'react';
import {
  Database,
  Download,
  History,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { api } from '../services/api.ts';
import type {
  AppSettings,
  ProviderDomainRecord,
  RegisteredUsernameRecord,
  ReservedUsernameRecord,
  StorageInfoResponse,
} from '../types/api.ts';
import { formatBytes } from '../utils/format.ts';

type SettingsTab = 'general' | 'email' | 'username' | 'history' | 'data';

const PROVIDER_CATEGORIES = [
  'Personal Email',
  'Educational Email',
  'Business / Corporate Email',
  'Government Email',
  'Organization / Non-profit Email',
  'Temporary / Disposable Email',
  'Privacy-focused Email',
  'ISP Email',
  'Custom Domain Email',
  'Email Forwarding / Alias',
];

interface SettingsPageProps {
  settings: AppSettings;
  onSettingsSaved: (next: AppSettings) => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="block cursor-pointer text-sm font-medium text-[#0F172A] dark:text-slate-100"
        >
          {label}
        </label>
        <p className="mt-0.5 text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
          {description}
        </p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 ${
          checked ? 'bg-[#4F46E5]' : 'bg-slate-200 dark:bg-slate-700'
        }`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsPage({
  settings,
  onSettingsSaved,
  onSuccess,
  onError,
}: SettingsPageProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [clearHistoryOpen, setClearHistoryOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  // Provider domains manager
  const [providers, setProviders] = useState<ProviderDomainRecord[]>([]);
  const [providerSearch, setProviderSearch] = useState('');
  const [newDomain, setNewDomain] = useState('');
  const [newProviderName, setNewProviderName] = useState('');
  const [newCategory, setNewCategory] = useState<string>('Custom Domain Email');

  // Reserved usernames manager
  const [reserved, setReserved] = useState<ReservedUsernameRecord[]>([]);
  const [newReservedName, setNewReservedName] = useState('');
  const [newReservedReason, setNewReservedReason] = useState('');

  // Local registered usernames manager
  const [registered, setRegistered] = useState<RegisteredUsernameRecord[]>([]);
  const [newRegName, setNewRegName] = useState('');
  const [newRegNote, setNewRegNote] = useState('');

  // Storage info
  const [storage, setStorage] = useState<StorageInfoResponse | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const loadTabData = useCallback(
    async (tab: SettingsTab) => {
      try {
        if (tab === 'email') {
          setProviders(await api.getProviders());
        } else if (tab === 'username') {
          const [resList, regList] = await Promise.all([
            api.getReservedUsernames(),
            api.getRegisteredUsernames(),
          ]);
          setReserved(resList);
          setRegistered(regList);
        } else if (tab === 'data' || tab === 'history') {
          setStorage(await api.getStorageInfo());
        }
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Unable to load settings data.');
      }
    },
    [onError]
  );

  useEffect(() => {
    void loadTabData(activeTab);
  }, [activeTab, loadTabData]);

  const handleSave = async () => {
    if (draft.username.maxLength < draft.username.minLength) {
      onError('Username maximum length must be greater than or equal to minimum length.');
      return;
    }
    try {
      setSaving(true);
      const saved = await api.updateSettings(draft);
      onSettingsSaved(saved);
      onSuccess('Settings saved successfully.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    try {
      setBusyAction(true);
      const saved = await api.resetSettings();
      setDraft(saved);
      onSettingsSaved(saved);
      setResetDialogOpen(false);
      onSuccess('Settings reset to defaults.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to reset settings.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddProvider = async () => {
    if (!newDomain.trim() || !newProviderName.trim()) {
      onError('Enter both a domain name and provider label.');
      return;
    }
    try {
      const created = await api.addProvider({
        domain: newDomain.trim(),
        category: newCategory,
        providerName: newProviderName.trim(),
      });
      setProviders((prev) => [created, ...prev]);
      setNewDomain('');
      setNewProviderName('');
      onSuccess(`Added "${created.domain}" to ${created.category}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add provider domain.');
    }
  };

  const handleDeleteProvider = async (id: number) => {
    try {
      await api.deleteProvider(id);
      setProviders((prev) => prev.filter((p) => p.id !== id));
      onSuccess('Provider domain removed.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not remove provider domain.');
    }
  };

  const handleAddReserved = async () => {
    if (!newReservedName.trim()) {
      onError('Enter a username to reserve.');
      return;
    }
    try {
      const created = await api.addReservedUsername({
        username: newReservedName.trim(),
        reason: newReservedReason.trim() || 'Custom reserved word',
      });
      setReserved((prev) => [...prev, created].sort((a, b) => a.username.localeCompare(b.username)));
      setNewReservedName('');
      setNewReservedReason('');
      onSuccess(`Added "${created.username}" to reserved usernames.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not add reserved username.');
    }
  };

  const handleDeleteReserved = async (id: number) => {
    try {
      await api.deleteReservedUsername(id);
      setReserved((prev) => prev.filter((r) => r.id !== id));
      onSuccess('Reserved username removed.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not delete reserved username.');
    }
  };

  const handleAddRegistered = async () => {
    if (!newRegName.trim()) {
      onError('Enter a username to register in your local directory.');
      return;
    }
    try {
      const created = await api.registerUsername({
        username: newRegName.trim(),
        note: newRegNote.trim(),
      });
      setRegistered((prev) => [created, ...prev]);
      setNewRegName('');
      setNewRegNote('');
      onSuccess(`Registered "${created.username}" locally.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not register username.');
    }
  };

  const handleDeleteRegistered = async (id: number) => {
    try {
      await api.deleteRegisteredUsername(id);
      setRegistered((prev) => prev.filter((r) => r.id !== id));
      onSuccess('Username released from local directory.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not release username.');
    }
  };

  const handleApplyRetention = async () => {
    try {
      setBusyAction(true);
      const res = await api.applyRetentionPolicy();
      onSuccess(
        `Retention cleanup completed: ${res.removedCount} record${res.removedCount === 1 ? '' : 's'} older than ${res.retentionDays} days removed.`
      );
      setStorage(await api.getStorageInfo());
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not apply retention policy.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleClearHistory = async () => {
    try {
      setBusyAction(true);
      const res = await api.clearHistory();
      setClearHistoryOpen(false);
      onSuccess(`Cleared ${res.deletedCount} history record${res.deletedCount === 1 ? '' : 's'}.`);
      setStorage(await api.getStorageInfo());
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not clear history.');
    } finally {
      setBusyAction(false);
    }
  };

  const filteredProviders = providers.filter((p) => {
    const q = providerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.domain.toLowerCase().includes(q) ||
      p.providerName.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    );
  });

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'general', label: 'General' },
    { id: 'email', label: 'Email Classification' },
    { id: 'username', label: 'Username Rules' },
    { id: 'history', label: 'History & Privacy' },
    { id: 'data', label: 'Data Management' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
            Settings
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
            Configure validation rules, provider classification datasets, interface preferences,
            and data retention without changing code.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setResetDialogOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#64748B] transition-colors hover:bg-slate-50 hover:text-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset to Defaults</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#4F46E5] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F46E5] disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Save className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Save Changes</span>
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="overflow-x-auto border-b border-[#E2E8F0] dark:border-slate-800">
        <div className="flex min-w-max gap-6" role="tablist" aria-label="Settings sections">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'border-[#4F46E5] text-[#4F46E5] dark:border-indigo-400 dark:text-indigo-400'
                  : 'border-transparent text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* General Tab */}
      {activeTab === 'general' && (
        <section className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white px-6 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          <div className="py-5">
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Application information
            </h2>
            <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
              VALIDIFY Email &amp; Username Validator · Local SQLite persistence · Syntax &amp;
              classification engine
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 py-5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="setting-theme"
                className="block text-sm font-medium text-[#0F172A] dark:text-slate-100"
              >
                Theme preference
              </label>
              <select
                id="setting-theme"
                value={draft.general.theme}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    general: {
                      ...prev.general,
                      theme: e.target.value as AppSettings['general']['theme'],
                    },
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">Match system</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="setting-date-format"
                className="block text-sm font-medium text-[#0F172A] dark:text-slate-100"
              >
                Timestamp display format
              </label>
              <select
                id="setting-date-format"
                value={draft.general.dateFormat}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    general: {
                      ...prev.general,
                      dateFormat: e.target.value as AppSettings['general']['dateFormat'],
                    },
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none focus:ring-2 focus:ring-[#4F46E5]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="relative">Relative (e.g. 5m ago)</option>
                <option value="local">Local date &amp; time</option>
                <option value="iso">ISO UTC (YYYY-MM-DD HH:mm:ss)</option>
              </select>
            </div>
          </div>

          <div className="py-1">
            <ToggleRow
              id="setting-compact-tables"
              label="Compact data tables"
              description="Reduce vertical row padding in bulk results and validation history tables."
              checked={draft.general.compactTables}
              onChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  general: { ...prev.general, compactTables: checked },
                }))
              }
            />
          </div>
        </section>
      )}

      {/* Email Settings Tab */}
      {activeTab === 'email' && (
        <div className="space-y-6">
          <section className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white px-6 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
            <ToggleRow
              id="email-disposable"
              label="Disposable domain classification"
              description="Flag known temporary email domains using the maintained disposable-domain database."
              checked={draft.email.enableDisposableDetection}
              onChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  email: { ...prev.email, enableDisposableDetection: checked },
                }))
              }
            />
            <ToggleRow
              id="email-org"
              label="Organization (.org) classification"
              description="Assign Organization / Non-profit Email label for .org domains (with non-verified disclaimer)."
              checked={draft.email.enableOrgClassification}
              onChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  email: { ...prev.email, enableOrgClassification: checked },
                }))
              }
            />
            <ToggleRow
              id="email-custom"
              label="Custom domain fallback label"
              description="Label valid unrecognized or role-based domains as Custom Domain Email rather than Unable to Classify."
              checked={draft.email.enableCustomDomainClassification}
              onChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  email: { ...prev.email, enableCustomDomainClassification: checked },
                }))
              }
            />
            <ToggleRow
              id="email-alias"
              label='Subaddressing ("+" alias) detection'
              description='Add the Email Forwarding / Alias label when a local part uses "+" tagging (e.g. name+work@domain.com).'
              checked={draft.email.enableSubaddressAliasDetection}
              onChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  email: { ...prev.email, enableSubaddressAliasDetection: checked },
                }))
              }
            />
            <ToggleRow
              id="email-idn"
              label="Internationalized domain normalization (IDN)"
              description="Convert non-ASCII domain names to Punycode ASCII before syntax verification."
              checked={draft.email.enableIdnNormalization}
              onChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  email: { ...prev.email, enableIdnNormalization: checked },
                }))
              }
            />
          </section>

          {/* Provider Domains Database Editor */}
          <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-[#E2E8F0] px-6 py-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Provider classification database ({providers.length} domains)
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Add custom corporate, educational, government, privacy, forwarding, or disposable
                domains to tailor classification.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                <input
                  type="text"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  placeholder="domain.com"
                  aria-label="New provider domain"
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:col-span-3"
                />
                <input
                  type="text"
                  value={newProviderName}
                  onChange={(e) => setNewProviderName(e.target.value)}
                  placeholder="Provider or organization name"
                  aria-label="New provider name"
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:col-span-4"
                />
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  aria-label="Provider category"
                  className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:col-span-3"
                >
                  {PROVIDER_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleAddProvider()}
                  className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#4F46E5] px-3 py-2 text-xs font-medium text-white hover:bg-indigo-700 sm:col-span-2"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>

              <div className="relative mt-3 max-w-sm">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={providerSearch}
                  onChange={(e) => setProviderSearch(e.target.value)}
                  placeholder="Filter domains..."
                  className="w-full rounded-lg border border-[#E2E8F0] bg-white py-1.5 pl-8 pr-3 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800">
                  <tr className="border-b border-[#E2E8F0] text-[#64748B] dark:border-slate-700 dark:text-slate-400">
                    <th className="px-6 py-2.5 font-medium">Domain</th>
                    <th className="px-4 py-2.5 font-medium">Provider</th>
                    <th className="px-4 py-2.5 font-medium">Category</th>
                    <th className="px-6 py-2.5 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                  {filteredProviders.slice(0, 80).map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-6 py-2 font-mono text-[#0F172A] dark:text-slate-100">
                        {item.domain}
                      </td>
                      <td className="px-4 py-2 text-[#64748B] dark:text-slate-400">
                        {item.providerName}
                      </td>
                      <td className="px-4 py-2 text-[#64748B] dark:text-slate-400">
                        {item.category}
                      </td>
                      <td className="px-6 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteProvider(item.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          aria-label={`Remove ${item.domain}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {filteredProviders.length > 80 && (
              <p className="border-t border-[#E2E8F0] px-6 py-2 text-xs text-[#64748B] dark:border-slate-800 dark:text-slate-400">
                Showing first 80 of {filteredProviders.length} matching domains. Use search to narrow.
              </p>
            )}
          </section>
        </div>
      )}

      {/* Username Rules Tab */}
      {activeTab === 'username' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Length &amp; character rules
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="user-min-len"
                  className="block text-xs font-medium text-[#64748B] dark:text-slate-400"
                >
                  Minimum length
                </label>
                <input
                  id="user-min-len"
                  type="number"
                  min={1}
                  max={64}
                  value={draft.username.minLength}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      username: {
                        ...prev.username,
                        minLength: Math.max(1, Number(e.target.value) || 1),
                      },
                    }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="user-max-len"
                  className="block text-xs font-medium text-[#64748B] dark:text-slate-400"
                >
                  Maximum length
                </label>
                <input
                  id="user-max-len"
                  type="number"
                  min={2}
                  max={128}
                  value={draft.username.maxLength}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      username: {
                        ...prev.username,
                        maxLength: Math.max(2, Number(e.target.value) || 2),
                      },
                    }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {(
                [
                  { key: 'allowLetters', label: 'Letters (A–Z, a–z)' },
                  { key: 'allowNumbers', label: 'Numbers (0–9)' },
                  { key: 'allowUnderscore', label: 'Underscore (_)' },
                  { key: 'allowPeriod', label: 'Period (.)' },
                  { key: 'allowHyphen', label: 'Hyphen (-)' },
                  { key: 'allowWhitespace', label: 'Whitespace' },
                ] as const
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center gap-2.5 text-sm text-[#0F172A] dark:text-slate-200"
                >
                  <input
                    type="checkbox"
                    checked={draft.username[item.key]}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        username: { ...prev.username, [item.key]: e.target.checked },
                      }))
                    }
                    className="h-4 w-4 rounded border-slate-300 text-[#4F46E5] focus:ring-[#4F46E5]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            <div className="mt-4 divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] dark:divide-slate-800 dark:border-slate-800">
              <ToggleRow
                id="user-edge-periods"
                label="Disallow leading or trailing periods"
                description='Reject usernames that begin or end with ".".'
                checked={draft.username.disallowLeadingTrailingPeriods}
                onChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    username: { ...prev.username, disallowLeadingTrailingPeriods: checked },
                  }))
                }
              />
              <ToggleRow
                id="user-edge-special"
                label="Disallow leading or trailing special characters"
                description="Reject usernames starting or ending with any allowed symbol (_, ., -)."
                checked={draft.username.disallowLeadingTrailingSpecial}
                onChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    username: { ...prev.username, disallowLeadingTrailingSpecial: checked },
                  }))
                }
              />
              <ToggleRow
                id="user-consec-periods"
                label="Disallow consecutive periods"
                description='Prevent ".." sequences inside usernames.'
                checked={draft.username.disallowConsecutivePeriods}
                onChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    username: { ...prev.username, disallowConsecutivePeriods: checked },
                  }))
                }
              />
              <ToggleRow
                id="user-consec-special"
                label="Disallow consecutive special characters"
                description="Prevent back-to-back symbols such as __, ._, or --."
                checked={draft.username.disallowConsecutiveSpecial}
                onChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    username: { ...prev.username, disallowConsecutiveSpecial: checked },
                  }))
                }
              />
              <ToggleRow
                id="user-case-sensitive"
                label="Case-sensitive uniqueness"
                description='When off (default), "Alice" and "alice" are treated as the same local username.'
                checked={draft.username.caseSensitiveUniqueness}
                onChange={(checked) =>
                  setDraft((prev) => ({
                    ...prev,
                    username: { ...prev.username, caseSensitiveUniqueness: checked },
                  }))
                }
              />
            </div>
          </section>

          {/* Reserved Usernames Manager */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-[#E2E8F0] px-5 py-4 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Reserved usernames ({reserved.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  Blocked regardless of capitalization.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={newReservedName}
                    onChange={(e) => setNewReservedName(e.target.value)}
                    placeholder="username"
                    aria-label="Reserved username"
                    className="w-1/2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={newReservedReason}
                    onChange={(e) => setNewReservedReason(e.target.value)}
                    placeholder="Reason"
                    aria-label="Reason"
                    className="w-1/2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddReserved()}
                    className="shrink-0 rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Add
                  </button>
                </div>
              </div>
              <ul className="max-h-60 divide-y divide-[#E2E8F0] overflow-y-auto dark:divide-slate-800">
                {reserved.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-mono font-medium text-[#0F172A] dark:text-slate-100">
                        {item.username}
                      </span>
                      <span className="ml-2 text-[#64748B] dark:text-slate-400">{item.reason}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteReserved(item.id)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40"
                      aria-label={`Remove reserved username ${item.username}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {/* Local Registered Directory */}
            <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-[#E2E8F0] px-5 py-4 dark:border-slate-800">
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Local registered directory ({registered.length})
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  Entries stored here report as &ldquo;Already Taken&rdquo; during checks.
                </p>
                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={newRegName}
                    onChange={(e) => setNewRegName(e.target.value)}
                    placeholder="username"
                    aria-label="Username to register locally"
                    className="w-1/2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 font-mono text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={newRegNote}
                    onChange={(e) => setNewRegNote(e.target.value)}
                    placeholder="Note (optional)"
                    aria-label="Registration note"
                    className="w-1/2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddRegistered()}
                    className="shrink-0 rounded-lg bg-[#4F46E5] px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                  >
                    Add
                  </button>
                </div>
              </div>
              {registered.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
                  No local usernames registered yet.
                </p>
              ) : (
                <ul className="max-h-60 divide-y divide-[#E2E8F0] overflow-y-auto dark:divide-slate-800">
                  {registered.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 px-5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-medium text-[#0F172A] dark:text-slate-100">
                          {item.username}
                        </span>
                        {item.note && (
                          <span className="ml-2 text-[#64748B] dark:text-slate-400">
                            {item.note}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteRegistered(item.id)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-[#DC2626] dark:hover:bg-red-950/40"
                        aria-label={`Release username ${item.username}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {/* History & Privacy Tab */}
      {activeTab === 'history' && (
        <section className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white px-6 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          <div className="py-1">
            <ToggleRow
              id="history-save"
              label="Save validation history"
              description="Store validated emails and usernames in the local database for analytics and history review."
              checked={draft.history.saveHistory}
              onChange={(checked) =>
                setDraft((prev) => ({
                  ...prev,
                  history: { ...prev.history, saveHistory: checked },
                }))
              }
            />
          </div>

          <div className="flex flex-col gap-3 py-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-sm">
              <label
                htmlFor="history-retention"
                className="block text-sm font-medium text-[#0F172A] dark:text-slate-100"
              >
                Retention window (days)
              </label>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Records older than this window are removed when you run retention cleanup.
              </p>
              <input
                id="history-retention"
                type="number"
                min={1}
                max={3650}
                value={draft.history.retentionDays}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    history: {
                      ...prev.history,
                      retentionDays: Math.max(1, Number(e.target.value) || 1),
                    },
                  }))
                }
                className="mt-2 w-32 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 font-mono text-sm text-[#0F172A] focus:border-[#4F46E5] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleApplyRetention()}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply Retention Cleanup</span>
              </button>
              <button
                type="button"
                disabled={busyAction || (storage?.historyCount ?? 0) === 0}
                onClick={() => setClearHistoryOpen(true)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50 disabled:opacity-40 dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear All History</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Data Management Tab */}
      {activeTab === 'data' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-[#4F46E5] dark:text-indigo-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                SQLite storage summary
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <p className="text-xs text-[#64748B] dark:text-slate-400">History rows</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
                  {storage?.historyCount ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B] dark:text-slate-400">Provider domains</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
                  {storage?.providerDomainsCount ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B] dark:text-slate-400">Reserved names</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
                  {storage?.reservedUsernamesCount ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B] dark:text-slate-400">Local directory</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
                  {storage?.registeredUsernamesCount ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B] dark:text-slate-400">Bulk batches</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
                  {storage?.bulkJobsCount ?? '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#64748B] dark:text-slate-400">Database size</p>
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
                  {storage ? formatBytes(storage.databaseSizeBytes) : '—'}
                </p>
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-4 rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Export validation records
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Download your validation history as a spreadsheet-safe UTF-8 CSV file.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={api.getHistoryExportUrl('all')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export All History CSV</span>
              </a>
              <button
                type="button"
                onClick={() => setClearHistoryOpen(true)}
                disabled={(storage?.historyCount ?? 0) === 0}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-red-200 bg-white px-4 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50 disabled:opacity-40 dark:border-red-900/60 dark:bg-slate-800 dark:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Delete History</span>
              </button>
            </div>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={resetDialogOpen}
        title="Reset settings to defaults?"
        description="This restores General, Email Classification, Username Rules, and History preferences to their default values. Your provider domains and validation history will remain intact."
        confirmLabel="Reset Settings"
        destructive
        busy={busyAction}
        onConfirm={() => void handleReset()}
        onCancel={() => setResetDialogOpen(false)}
      />

      <ConfirmDialog
        open={clearHistoryOpen}
        title="Clear all validation history?"
        description="This permanently deletes all validation history entries from SQLite. This action cannot be undone."
        confirmLabel="Clear History"
        destructive
        busy={busyAction}
        onConfirm={() => void handleClearHistory()}
        onCancel={() => setClearHistoryOpen(false)}
      />
    </div>
  );
}

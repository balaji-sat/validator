import { useEffect, useState } from 'react';
import { ToastContainer } from './components/ToastContainer.tsx';
import { useTheme } from './hooks/useTheme.ts';
import { useToast } from './hooks/useToast.ts';
import { AppLayout, type PageId } from './layouts/AppLayout.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { BulkValidatorPage } from './pages/BulkValidatorPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { EmailValidatorPage } from './pages/EmailValidatorPage.tsx';
import { HistoryPage } from './pages/HistoryPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { UsernameValidatorPage } from './pages/UsernameValidatorPage.tsx';
import { api } from './services/api.ts';
import type { AppSettings } from './types/api.ts';

const FALLBACK_SETTINGS: AppSettings = {
  general: {
    theme: 'light',
    compactTables: false,
    dateFormat: 'relative',
  },
  email: {
    enableDisposableDetection: true,
    enableOrgClassification: true,
    enableCustomDomainClassification: true,
    enableSubaddressAliasDetection: true,
    enableIdnNormalization: true,
  },
  username: {
    minLength: 3,
    maxLength: 20,
    allowLetters: true,
    allowNumbers: true,
    allowUnderscore: true,
    allowPeriod: true,
    allowHyphen: false,
    allowWhitespace: false,
    disallowLeadingTrailingPeriods: true,
    disallowLeadingTrailingSpecial: false,
    disallowConsecutivePeriods: true,
    disallowConsecutiveSpecial: false,
    caseSensitiveUniqueness: false,
  },
  history: {
    saveHistory: true,
    retentionDays: 90,
  },
};

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const { toasts, showToast, dismissToast } = useToast();
  const { preference, setPreference } = useTheme(settings.general.theme);

  useEffect(() => {
    let mounted = true;
    api
      .getSettings()
      .then((loaded) => {
        if (mounted) {
          setSettings(loaded);
          setPreference(loaded.general.theme);
        }
      })
      .catch(() => {
        // Keep safe defaults if initial settings call is momentarily unavailable
      });
    return () => {
      mounted = false;
    };
  }, [setPreference]);

  const handleSettingsSaved = (next: AppSettings) => {
    setSettings(next);
    setPreference(next.general.theme);
  };

  const handleToggleTheme = () => {
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    const nextTheme: AppSettings['general']['theme'] = isCurrentlyDark ? 'light' : 'dark';
    const nextSettings: AppSettings = {
      ...settings,
      general: { ...settings.general, theme: nextTheme },
    };
    setSettings(nextSettings);
    setPreference(nextTheme);
    api.updateSettings(nextSettings).catch(() => {
      // Theme still applies immediately client-side even if persistence fails
    });
  };

  const resolvedIsDark =
    preference === 'dark' ||
    (preference === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <>
      <AppLayout
        activePage={activePage}
        onNavigate={setActivePage}
        themePreference={preference}
        onToggleTheme={handleToggleTheme}
      >
        {activePage === 'dashboard' && (
          <DashboardPage
            onNavigate={setActivePage}
            dateFormat={settings.general.dateFormat}
            isDark={resolvedIsDark}
            onError={(msg) => showToast(msg, 'error')}
          />
        )}

        {activePage === 'email' && (
          <EmailValidatorPage
            onSuccess={(msg) => showToast(msg, 'success')}
            onError={(msg) => showToast(msg, 'error')}
          />
        )}

        {activePage === 'username' && (
          <UsernameValidatorPage
            usernameRules={settings.username}
            onOpenSettings={() => setActivePage('settings')}
            onSuccess={(msg) => showToast(msg, 'success')}
            onError={(msg) => showToast(msg, 'error')}
          />
        )}

        {activePage === 'bulk' && (
          <BulkValidatorPage
            compactTables={settings.general.compactTables}
            onSuccess={(msg) => showToast(msg, 'success')}
            onError={(msg) => showToast(msg, 'error')}
          />
        )}

        {activePage === 'history' && (
          <HistoryPage
            compactTables={settings.general.compactTables}
            dateFormat={settings.general.dateFormat}
            onNavigate={setActivePage}
            onSuccess={(msg) => showToast(msg, 'success')}
            onError={(msg) => showToast(msg, 'error')}
          />
        )}

        {activePage === 'settings' && (
          <SettingsPage
            settings={settings}
            onSettingsSaved={handleSettingsSaved}
            onSuccess={(msg) => showToast(msg, 'success')}
            onError={(msg) => showToast(msg, 'error')}
          />
        )}

        {activePage === 'about' && <AboutPage />}
      </AppLayout>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

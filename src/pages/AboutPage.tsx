import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { ValidifyMark } from '../layouts/AppLayout.tsx';

const CATEGORIES = [
  {
    name: 'Personal Email',
    detail: 'Consumer providers such as Gmail, Outlook, Hotmail, Yahoo, iCloud, AOL, Zoho, and GMX.',
  },
  {
    name: 'Educational Email',
    detail: 'Academic domains including .edu, .edu.in, .ac.in, .edu.uk, .ac.uk, and major universities.',
  },
  {
    name: 'Business / Corporate Email',
    detail: 'Recognized company domains configured in the provider classification dataset.',
  },
  {
    name: 'Government Email',
    detail: 'Public sector domains such as .gov, .gov.in, .nic.in, .gov.uk, .gc.ca, and .europa.eu.',
  },
  {
    name: 'Organization / Non-profit Email',
    detail: 'Recognized non-profits and .org institutional domains (registration status is not verified).',
  },
  {
    name: 'Temporary / Disposable Email',
    detail: 'Maintained database of disposable inbox services, toggleable in Email Settings.',
  },
  {
    name: 'Privacy-focused Email',
    detail: 'Encrypted or privacy-oriented services such as Proton Mail, Tuta, Fastmail, Mailbox.org, and Posteo.',
  },
  {
    name: 'ISP Email',
    detail: 'Internet Service Provider mail domains including Comcast, Verizon, AT&T, BT, Orange, and BSNL.',
  },
  {
    name: 'Custom Domain Email',
    detail: 'Independent custom domains and role addresses not mapped to major consumer or ISP providers.',
  },
  {
    name: 'Email Forwarding / Alias',
    detail: 'Forwarding services (SimpleLogin, Addy.io, Duck, Firefox Relay) and "+" subaddressing aliases.',
  },
];

export function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex items-start gap-4">
        <ValidifyMark className="mt-0.5 h-10 w-10 shrink-0" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-slate-100">
            About VALIDIFY
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#64748B] dark:text-slate-400">
            VALIDIFY is a standards-aware email format validator, domain provider classifier,
            configurable username rule checker, and bulk CSV analysis platform designed for
            accuracy, transparency, and privacy.
          </p>
        </div>
      </div>

      {/* Verification Boundaries */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A] dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <h2>What VALIDIFY checks</h2>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-[#64748B] dark:text-slate-400">
            <li>Email syntax structure, RFC length limits, labels, dots, and separators.</li>
            <li>Internationalized domain names normalized to Punycode ASCII.</li>
            <li>Multi-label provider classification separate from syntax validity.</li>
            <li>Username formatting rules, reserved words, and local directory availability.</li>
            <li>Bulk CSV file integrity, UTF-8 encoding, duplicate detection, and safe CSV export.</li>
          </ul>
        </section>

        <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#D97706] dark:text-amber-400">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <h2>What VALIDIFY never does</h2>
          </div>
          <ul className="mt-3 space-y-2 text-sm text-[#64748B] dark:text-slate-400">
            <li>Never claims that an email mailbox exists or is deliverable.</li>
            <li>Never verifies mailbox ownership or sends OTP/test emails.</li>
            <li>Never requests external email logins or inbox authentication.</li>
            <li>Never claims global username availability across third-party platforms.</li>
            <li>Never rejects valid custom or international domains simply for being unfamiliar.</li>
          </ul>
        </section>
      </div>

      {/* 10 Email Classification Categories */}
      <section className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-[#E2E8F0] px-6 py-4 dark:border-slate-800">
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
            Ten email classification categories
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            An email may receive multiple labels when justified (for example, a Proton Mail address
            using a &ldquo;+&rdquo; alias). Classification never determines syntax validity.
          </p>
        </div>
        <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
          {CATEGORIES.map((cat, idx) => (
            <div
              key={cat.name}
              className="flex flex-col gap-1 px-6 py-3.5 sm:flex-row sm:items-baseline sm:gap-6"
            >
              <span className="w-56 shrink-0 text-sm font-medium text-[#0F172A] dark:text-slate-100">
                <span className="mr-2 font-mono text-xs tabular-nums text-slate-400">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                {cat.name}
              </span>
              <span className="text-sm text-[#64748B] dark:text-slate-400">{cat.detail}</span>
            </div>
          ))}
        </div>
      </section>

      {/* CSV Safety & Limits */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
          Batch processing &amp; export safeguards
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">CSV upload limit</p>
            <p className="mt-1 font-mono font-semibold tabular-nums text-[#0F172A] dark:text-slate-100">
              2 MB / 500 rows
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">Encoding checks</p>
            <p className="mt-1 font-medium text-[#0F172A] dark:text-slate-100">
              Strict UTF-8 &amp; binary rejection
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">CSV exports</p>
            <p className="mt-1 font-medium text-[#0F172A] dark:text-slate-100">
              Formula-injection protected
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

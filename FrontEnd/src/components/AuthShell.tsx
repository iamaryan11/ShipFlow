import { useId, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMarkIcon } from './AppIcons';

interface AuthShellProps {
  routeLabel: string;
  children: ReactNode;
  footer: ReactNode;
}

const RUNTIME_SPECS: ReadonlyArray<{ key: string; value: string }> = [
  { key: 'network', value: 'platform-net' },
  { key: 'builds', value: 'railpack | dockerfile' },
  { key: 'limits', value: '512 MiB / container' },
  { key: 'proxy', value: 'caddy :2019' },
  { key: 'auth', value: 'http-only jwt + redis blocklist' },
];

export function AuthShell({ routeLabel, children, footer }: AuthShellProps) {
  const patternId = useId();

  return (
    <main className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Desktop-only left rail */}
        <aside
          aria-label="shipFlow runtime context"
          className="hidden md:flex md:col-span-5 relative flex-col justify-between p-6 bg-[#101010] border-r border-[var(--border)] overflow-hidden"
        >
          {/* Static inline-SVG grid texture (zero CSS gradients, blurs, or shadows) */}
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-35"
          >
            <defs>
              <pattern
                id={patternId}
                width="24"
                height="24"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 24 0 L 0 0 0 24"
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="1"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#${patternId})`} />
          </svg>

          <div className="relative z-[1]">
            <div className="flex items-center gap-2">
              <BrandMarkIcon className="w-4 h-4 text-[var(--text)] shrink-0" />
              <span className="font-mono-data text-[13px] font-medium tracking-tight text-[var(--text)]">
                shipFlow
              </span>
              <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
                {routeLabel}
              </span>
            </div>

            <p className="mt-4 text-[13px] leading-[1.6] text-[var(--text-muted)]">
              Self-hosted container console for cloning Git repositories, running
              isolated builds, and routing HTTPS subdomains.
            </p>
          </div>

          <div className="relative z-[1] my-8 border-t border-b border-[var(--border)] bg-[#101010]">
            <dl className="divide-y divide-[var(--border)]">
              {RUNTIME_SPECS.map((spec) => (
                <div
                  key={spec.key}
                  className="flex items-baseline justify-between gap-4 py-2.5"
                >
                  <dt className="font-mono-data text-[11px] uppercase tracking-[0.06em] text-[var(--text-faint)] shrink-0">
                    {spec.key}
                  </dt>
                  <dd className="font-mono-data tabular-nums text-[12px] text-[var(--text)] text-right">
                    {spec.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative z-[1] flex items-center justify-between gap-3">
            <Link
              to="/"
              className="inline-flex items-center font-mono-data text-[12px] text-[var(--text-muted)] hover:text-[var(--text)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-[2px] transition-colors duration-120"
            >
              &lt;- /
            </Link>
            <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
              self-hosted
            </span>
          </div>
        </aside>

        {/* Right column (full width on mobile) */}
        <div className="md:col-span-7 flex flex-col justify-between p-6 sm:p-8 bg-[var(--panel)]">
          {/* Compact mobile header */}
          <div className="flex md:hidden items-center justify-between gap-3 pb-4 mb-5 border-b border-[var(--border)]">
            <div className="flex items-center gap-2 min-w-0">
              <BrandMarkIcon className="w-4 h-4 text-[var(--text)] shrink-0" />
              <span className="font-mono-data text-[13px] font-medium tracking-tight text-[var(--text)]">
                shipFlow
              </span>
              <span className="font-mono-data text-[11px] text-[var(--text-faint)] truncate">
                {routeLabel}
              </span>
            </div>
            <Link
              to="/"
              className="shrink-0 font-mono-data text-[12px] text-[var(--text-muted)] hover:text-[var(--text)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-[2px] transition-colors duration-120"
            >
              &lt;- /
            </Link>
          </div>

          <div className="w-full max-w-[380px] mx-auto my-auto">{children}</div>

          <div className="w-full max-w-[380px] mx-auto mt-6 pt-4 border-t border-[var(--border)]">
            {footer}
          </div>
        </div>
      </div>
    </main>
  );
}

import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BrandMarkIcon } from '../components/AppIcons';

interface LegalLayoutProps {
  title: string;
  pathLabel: string;
  summary: string;
  children: ReactNode;
}

function LegalLayout({ title, pathLabel, summary, children }: LegalLayoutProps) {
  useEffect(() => {
    document.title = `${title} — shipFlow`;
  }, [title]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col">
      <a href="#main-content" className="sf-skip-link">
        Skip to content
      </a>

      <header className="h-12 border-b border-[var(--border)]">
        <div className="max-w-[760px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-[var(--text)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-[4px]"
          >
            <BrandMarkIcon className="w-4 h-4 shrink-0" />
            <span className="font-mono-data text-[13px] font-medium tracking-tight">
              shipFlow
            </span>
            <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
              {pathLabel}
            </span>
          </Link>

          <Link to="/" className="sf-btn-ghost sf-btn-sm">
            Back to home
          </Link>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-10">
          <div className="mb-6 pb-5 border-b border-[var(--border)]">
            <h1 className="text-[24px] font-medium tracking-[-0.02em] text-[var(--text)]">
              {title}
            </h1>
            <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-muted)]">
              {summary}
            </p>
            <p className="mt-3 inline-flex items-center px-2 py-0.5 border border-[var(--border)] rounded-[4px] font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
              Placeholder notice — replace before public multi-tenant hosting
            </p>
          </div>

          <div className="space-y-6 text-[13px] leading-relaxed text-[var(--text-muted)]">
            {children}
          </div>
        </div>
      </main>

      <footer className="border-t border-[var(--border)]">
        <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-3 font-mono-data text-[11px] text-[var(--text-faint)]">
          <span>shipFlow self-hosted template</span>
          <nav aria-label="Legal" className="flex items-center gap-4">
            <Link to="/privacy" className="hover:text-[var(--text)]">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-[var(--text)]">
              Terms
            </Link>
            <Link to="/security" className="hover:text-[var(--text)]">
              Security
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy notice"
      pathLabel="/ privacy"
      summary="How this self-hosted shipFlow instance handles account data, cookies, and deployment configuration."
    >
      <section className="space-y-2">
        <h2 className="text-[14px] font-medium text-[var(--text)]">Data stored</h2>
        <p>
          Accounts store username, email address, and password hash in MongoDB. Project
          records store repository URLs, subdomain names, rootDirectory paths, container
          identifiers, and environment variables encrypted with aes-256-gcm.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[14px] font-medium text-[var(--text)]">Cookies and storage</h2>
        <p>
          Authentication uses an HTTP-only JWT session cookie checked against a Redis
          blocklist on sign-out. The frontend caches the signed-in user summary in
          localStorage and loads no third-party analytics, advertising, or tracking scripts.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[14px] font-medium text-[var(--text)]">Operator responsibility</h2>
        <p>
          If you operate shipFlow for other users, replace this placeholder with your
          organization&apos;s contact email, retention schedule, and applicable data rights
          process (deletion, export, and access requests).
        </p>
      </section>
    </LegalLayout>
  );
}

export function TermsPage() {
  return (
    <LegalLayout
      title="Terms of use"
      pathLabel="/ terms"
      summary="Baseline terms placeholder for self-hosted deployments of shipFlow."
    >
      <section className="space-y-2">
        <h2 className="text-[14px] font-medium text-[var(--text)]">Scope</h2>
        <p>
          shipFlow is intended to deploy repositories you own or are authorized to build
          and execute on infrastructure you control. Do not deploy unlawful payloads,
          unauthorized scanners, or workloads that abuse shared host resources.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[14px] font-medium text-[var(--text)]">Availability</h2>
        <p>
          The current build queue runs serially (concurrency: 1) and containers operate
          under a 512 MiB memory cap. No uptime SLA or backup guarantee is provided by
          this template.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-[14px] font-medium text-[var(--text)]">Customization</h2>
        <p>
          Before accepting external signups, replace this page with governing law,
          acceptable-use enforcement, liability limits, and account termination terms
          reviewed for your jurisdiction.
        </p>
      </section>
    </LegalLayout>
  );
}

export function SecurityPage() {
  return (
    <LegalLayout
      title="Security notes"
      pathLabel="/ security"
      summary="Operational security posture and hardening items observed in the current repository."
    >
      <section className="space-y-2">
        <h2 className="text-[14px] font-medium text-[var(--text)]">Implemented controls</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Container isolation on the private platform-net bridge network.</li>
          <li>512 MiB memory limit and no-new-privileges security option per container.</li>
          <li>rootDirectory normalization and repository-root boundary checks.</li>
          <li>Redis sliding-window rate limiting (60 requests per 3600s per IP).</li>
          <li>Redis JWT blocklist check on authenticated routes after logout.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-[14px] font-medium text-[var(--text)]">
          Required before production exposure
        </h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Move encryption, JWT, and database secrets strictly into environment config.</li>
          <li>Restrict Socket.io CORS origins to the deployed console origin.</li>
          <li>Configure public ACME TLS instead of internal PKI for untrusted browsers.</li>
          <li>Publish a security contact address for vulnerability disclosures.</li>
        </ul>
      </section>
    </LegalLayout>
  );
}

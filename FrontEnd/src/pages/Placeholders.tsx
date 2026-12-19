import { Link, useParams } from 'react-router-dom';

export function DashboardPlaceholder() {
  return (
    <section aria-labelledby="dashboard-heading" className="max-w-[960px]">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div>
          <h1
            id="dashboard-heading"
            className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text)]"
          >
            Projects
          </h1>
          <p className="mt-0.5 font-mono-data text-[11px] text-[var(--text-muted)]">
            /dashboard
          </p>
        </div>
        <Link to="/projects/new" className="sf-btn-primary">
          New project
        </Link>
      </header>

      <div className="mt-4 bg-[var(--panel)] border border-[var(--border)] rounded-[6px] p-4 space-y-2">
        <p className="font-mono-data text-[12px] text-[var(--text-muted)]">
          not wired yet — phase 3 project list and status filters.
        </p>
        <p className="text-[13px] text-[var(--text-muted)]">
          Auth session and app shell are active. Project cards, deployment
          status badges, and subdomain links will be added in Phase 3.
        </p>
      </div>
    </section>
  );
}

export function NewProjectPlaceholder() {
  return (
    <section aria-labelledby="new-project-heading" className="max-w-[960px]">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div>
          <h1
            id="new-project-heading"
            className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text)]"
          >
            New project
          </h1>
          <p className="mt-0.5 font-mono-data text-[11px] text-[var(--text-muted)]">
            new / repo / config / review
          </p>
        </div>
        <Link to="/dashboard" className="sf-btn-ghost">
          Back to dashboard
        </Link>
      </header>

      <div className="mt-4 bg-[var(--panel)] border border-[var(--border)] rounded-[6px] p-4 space-y-2">
        <p className="font-mono-data text-[12px] text-[var(--text-muted)]">
          not wired yet — phase 3 deployment form.
        </p>
        <p className="text-[13px] text-[var(--text-muted)]">
          Form fields for{' '}
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            name
          </span>
          ,{' '}
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            folderName
          </span>
          ,{' '}
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            repoUrl
          </span>
          ,{' '}
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            subdomain
          </span>
          ,{' '}
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            rootDirectory
          </span>
          , and{' '}
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            envVariables
          </span>{' '}
          will be implemented in Phase 3.
        </p>
      </div>
    </section>
  );
}

export function ProjectDetailPlaceholder() {
  const { id } = useParams<{ id: string }>();

  return (
    <section aria-labelledby="project-detail-heading" className="max-w-[960px]">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div className="min-w-0">
          <h1
            id="project-detail-heading"
            className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text)] truncate"
          >
            Project detail
          </h1>
          <p className="mt-0.5 font-mono-data text-[11px] text-[var(--text-muted)] truncate">
            /projects/{id ?? 'unknown'}
          </p>
        </div>
        <Link to="/dashboard" className="sf-btn-ghost">
          Back to dashboard
        </Link>
      </header>

      <div className="mt-4 bg-[var(--panel)] border border-[var(--border)] rounded-[6px] p-4 space-y-2">
        <p className="font-mono-data text-[12px] text-[var(--text-muted)]">
          not wired yet — phase 4 lifecycle controls and live build logs.
        </p>
        <p className="text-[13px] text-[var(--text-muted)]">
          Container actions (start, stop, restart, delete), environment variable
          management, and Socket.io streaming logs (
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            log:backlog
          </span>
          ,{' '}
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            log:line
          </span>
          ,{' '}
          <span className="font-mono-data text-[12px] text-[var(--text)]">
            build:status
          </span>
          ) will be implemented in Phase 4.
        </p>
      </div>
    </section>
  );
}

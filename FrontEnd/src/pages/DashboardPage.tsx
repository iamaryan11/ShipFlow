import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { Link } from 'react-router-dom';
import { getApiErrorMessage, listProjects } from '../api/client';
import {
  ExternalLinkIcon,
  GridIcon,
  PlusIcon,
  RefreshIcon,
  RepoIcon,
  SearchIcon,
} from '../components/AppIcons';
import { CopyButton } from '../components/CopyButton';
import { StatusBadge, StatusDot } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { readCachedProjects } from '../lib/projectCache';
import {
  formatAbsoluteTime,
  formatRelativeTime,
  formatRepoSlug,
  getLiveUrl,
  getStatusMeta,
  normalizeDeploymentStatus,
} from '../lib/statusMap';
import type { Project } from '../types/shipflow';

type FilterKey = 'all' | 'ready' | 'failed' | 'building' | 'stopped';
type ViewMode = 'grid' | 'list';

interface FilterChipConfig {
  key: FilterKey;
  label: string;
  hint: string;
}

const FILTER_CHIPS: FilterChipConfig[] = [
  { key: 'all', label: 'All', hint: 'All projects' },
  { key: 'ready', label: 'Ready', hint: 'Ready' },
  { key: 'failed', label: 'Failed', hint: 'Failed' },
  {
    key: 'building',
    label: 'Building',
    hint: 'Queued, Building, Deploying, Reverse Proxy in progress',
  },
  { key: 'stopped', label: 'Stopped', hint: 'Idle, Stopped' },
];

function getTimestampValue(project: Project): number {
  const raw = project.updatedAt || project.createdAt;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

function formatRootDisplay(rootDirectory: string | undefined): string {
  const value = (rootDirectory || '.').trim();
  if (!value || value === '.') return '/';
  return value.startsWith('/') ? value : `/${value}`;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [listEndpointMissing, setListEndpointMissing] = useState<boolean>(false);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [query, setQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  const fetchProjects = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const remote = await listProjects();
        const normalized = remote.map((project) => ({
          ...project,
          status: normalizeDeploymentStatus(project.status),
        }));
        setProjects(normalized);
        setListEndpointMissing(false);
      } catch (err) {
        if (isAxiosError(err) && err.response?.status === 404) {
          setListEndpointMissing(true);
          setProjects(readCachedProjects(user?._id));
        } else {
          const message = getApiErrorMessage(err);
          setListEndpointMissing(false);
          setError(
            `failed to load projects — ${message}. check that the backend is reachable and retry.`
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?._id]
  );

  useEffect(() => {
    void fetchProjects(false);
  }, [fetchProjects]);

  const sortedProjects = useMemo(() => {
    return [...projects].sort((a, b) => getTimestampValue(b) - getTimestampValue(a));
  }, [projects]);

  const counts = useMemo(() => {
    const next: Record<FilterKey, number> = {
      all: sortedProjects.length,
      ready: 0,
      failed: 0,
      building: 0,
      stopped: 0,
    };
    for (const project of sortedProjects) {
      const group = getStatusMeta(project.status).group;
      next[group] += 1;
    }
    return next;
  }, [sortedProjects]);

  const filteredProjects = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sortedProjects.filter((project) => {
      if (filter !== 'all') {
        const group = getStatusMeta(project.status).group;
        if (group !== filter) return false;
      }
      if (!needle) return true;
      return (
        project.name.toLowerCase().includes(needle) ||
        project.subdomain.toLowerCase().includes(needle) ||
        project.repoUrl.toLowerCase().includes(needle) ||
        project.status.toLowerCase().includes(needle) ||
        (project.rootDirectory || '.').toLowerCase().includes(needle)
      );
    });
  }, [sortedProjects, filter, query]);

  return (
    <section aria-labelledby="dashboard-heading" className="max-w-[1200px]">
      {/* Page header */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1
              id="dashboard-heading"
              className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text)]"
            >
              Projects
            </h1>
            {!loading && !error && (
              <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
                {sortedProjects.length}
              </span>
            )}
          </div>
          <p className="mt-0.5 font-mono-data text-[11px] text-[var(--text-muted)]">
            sorted by last deployment desc
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchProjects(true)}
            disabled={loading || refreshing}
            title="Refresh project list"
            aria-label="Refresh project list"
            className="sf-btn-ghost"
          >
            <RefreshIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{refreshing ? 'Loading…' : 'Refresh'}</span>
          </button>

          <Link to="/projects/new" className="sf-btn-primary">
            <PlusIcon className="w-3.5 h-3.5 shrink-0" />
            <span>New project</span>
          </Link>
        </div>
      </header>

      {/* Honest note when GET /project is not yet exposed by BackEnd/ */}
      {!loading && !error && listEndpointMissing && (
        <div
          role="status"
          className="mt-4 sf-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
        >
          <p className="font-mono-data text-[11px] text-[var(--text-muted)] leading-[1.5]">
            <span className="text-[var(--text)]">not wired yet — </span>
            backend does not expose{' '}
            <span className="text-[var(--text)]">GET /project</span> yet.
            {sortedProjects.length > 0
              ? ' showing projects deployed from this browser session (no env secrets cached).'
              : ' deploy a repository to track it here during this session.'}
          </p>
          <Link
            to="/projects/new"
            className="font-mono-data text-[11px] text-[var(--text)] underline underline-offset-4 hover:text-[var(--accent)] transition-colors duration-120 shrink-0"
          >
            connect repo
          </Link>
        </div>
      )}

      {/* Filter toolbar */}
      {!loading && !error && sortedProjects.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Filter projects by deployment status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTER_CHIPS.map((chip) => {
              const active = filter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={chip.hint}
                  onClick={() => setFilter(chip.key)}
                  className={['sf-chip', active ? 'sf-chip-active' : '']
                    .filter(Boolean)
                    .join(' ')}
                >
                  <span>{chip.label}</span>
                  <span className="text-[var(--text-faint)]">
                    {counts[chip.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-[220px]">
              <SearchIcon className="w-3.5 h-3.5 text-[var(--text-faint)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="filter projects..."
                aria-label="Filter projects"
                spellCheck={false}
                className="sf-input pl-8 font-mono-data text-[12px]"
              />
            </div>

            <div
              role="group"
              aria-label="View layout"
              className="inline-flex border border-[var(--border)] rounded-[6px] overflow-hidden shrink-0"
            >
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-pressed={viewMode === 'grid'}
                title="Grid view"
                aria-label="Grid view"
                className={[
                  'inline-flex items-center justify-center w-[32px] h-[30px] cursor-pointer transition-colors duration-120',
                  viewMode === 'grid'
                    ? 'bg-[var(--panel-hover)] text-[var(--text)]'
                    : 'bg-[var(--panel)] text-[var(--text-muted)] hover:text-[var(--text)]',
                ].join(' ')}
              >
                <GridIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                title="List view"
                aria-label="List view"
                className={[
                  'inline-flex items-center justify-center w-[32px] h-[30px] border-l border-[var(--border)] cursor-pointer transition-colors duration-120',
                  viewMode === 'list'
                    ? 'bg-[var(--panel-hover)] text-[var(--text)]'
                    : 'bg-[var(--panel)] text-[var(--text-muted)] hover:text-[var(--text)]',
                ].join(' ')}
              >
                <span
                  aria-hidden="true"
                  className="flex flex-col gap-[3px] w-3.5"
                >
                  <span className="h-[1.25px] w-full bg-current" />
                  <span className="h-[1.25px] w-full bg-current" />
                  <span className="h-[1.25px] w-full bg-current" />
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Loading state (static panel, no shimmer) */}
      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 sf-card px-4 py-8 text-center"
        >
          <p className="font-mono-data text-[12px] text-[var(--text-muted)]">
            loading…
          </p>
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div
          role="alert"
          className="mt-4 border-l-2 border-[var(--danger)] bg-[#1a0f0f] border border-y-[var(--border)] border-r-[var(--border)] rounded-r-[6px] p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="font-mono-data text-[12px] text-[var(--text)] break-words">
              {error}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchProjects(true)}
              className="sf-btn-ghost"
            >
              Retry
            </button>
            <Link to="/projects/new" className="sf-btn-primary">
              New project
            </Link>
          </div>
        </div>
      )}

      {/* Empty state (no projects at all) */}
      {!loading && !error && sortedProjects.length === 0 && (
        <div className="mt-4 sf-card px-4 py-10 flex flex-col items-center justify-center gap-3 text-center">
          <p className="font-mono-data text-[12px] text-[var(--text-muted)]">
            no projects deployed yet.
          </p>
          <Link to="/projects/new" className="sf-btn-primary">
            Connect a GitHub repo
          </Link>
        </div>
      )}

      {/* Empty filter result */}
      {!loading &&
        !error &&
        sortedProjects.length > 0 &&
        filteredProjects.length === 0 && (
          <div className="mt-4 sf-card px-4 py-8 flex flex-col items-center justify-center gap-3 text-center">
            <p className="font-mono-data text-[12px] text-[var(--text-muted)]">
              no projects match the current filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
              className="sf-btn-ghost"
            >
              Clear filter
            </button>
          </div>
        )}

      {/* Grid view (3 cols xl, 2 cols md, 1 col mobile) */}
      {!loading && !error && filteredProjects.length > 0 && viewMode === 'grid' && (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredProjects.map((project) => {
            const liveUrl = getLiveUrl(project.subdomain, project.liveUrl);
            const domainText = `${project.subdomain}.shipflow.in`;
            const repoSlug = formatRepoSlug(project.repoUrl);
            const timestamp = project.updatedAt || project.createdAt;
            const relative = formatRelativeTime(timestamp);
            const absolute = formatAbsoluteTime(timestamp);
            const rootDisplay = formatRootDisplay(project.rootDirectory);
            const isFailed = project.status === 'Failed';
            const isReady = project.status === 'Ready';

            return (
              <article
                key={project._id}
                className={[
                  'sf-card p-4 flex flex-col gap-3 min-w-0 hover:bg-[var(--panel-hover)] hover:border-[var(--border-strong)] transition-colors duration-120',
                  isFailed ? 'border-l-2 border-l-[var(--danger)]' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {/* Card top: name + status */}
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <RepoIcon className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <Link
                      to={`/projects/${encodeURIComponent(project._id)}`}
                      className="text-[14px] font-medium text-[var(--text)] truncate hover:underline underline-offset-4 focus-visible:outline-1 focus-visible:outline-[var(--accent)] rounded-[2px]"
                    >
                      {project.name}
                    </Link>
                  </div>
                  <StatusBadge status={project.status} />
                </div>

                {/* Live subdomain + inline copy */}
                <div className="flex items-center justify-between gap-2 min-w-0">
                  {isReady ? (
                    <a
                      href={liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Open ${liveUrl}`}
                      className="inline-flex items-center gap-1.5 font-mono-data text-[12px] text-[var(--text-muted)] hover:text-[var(--text)] truncate transition-colors duration-120 min-w-0"
                    >
                      <span className="truncate">{domainText}</span>
                      <ExternalLinkIcon className="w-3 h-3 shrink-0" />
                    </a>
                  ) : (
                    <span
                      title={liveUrl}
                      className="font-mono-data text-[12px] text-[var(--text-muted)] truncate"
                    >
                      {domainText}
                    </span>
                  )}

                  <CopyButton
                    value={liveUrl}
                    compact
                    ariaLabel={`Copy live URL for ${project.name}`}
                    title={`Copy ${liveUrl}`}
                  />
                </div>

                {/* Repo + status timeline line */}
                <div className="flex items-center gap-2 font-mono-data text-[11px] text-[var(--text-faint)] min-w-0">
                  <StatusDot status={project.status} />
                  <span className="text-[var(--text-muted)] truncate">
                    {project.status}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time
                    dateTime={timestamp}
                    title={absolute || undefined}
                    className="shrink-0"
                  >
                    {relative}
                  </time>
                </div>

                {/* Footer: repo slug + rootDirectory + Open link */}
                <div className="pt-2.5 mt-auto border-t border-[var(--border)] flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1.5 font-mono-data text-[11px] text-[var(--text-muted)] min-w-0">
                    <span title={project.repoUrl} className="truncate">
                      {repoSlug}
                    </span>
                    <span
                      title={`rootDirectory: ${project.rootDirectory || '.'}`}
                      className="px-1.5 py-0.5 border border-[var(--border)] rounded-[4px] text-[10px] text-[var(--text-faint)] shrink-0"
                    >
                      {rootDisplay}
                    </span>
                  </div>

                  <Link
                    to={`/projects/${encodeURIComponent(project._id)}`}
                    className="sf-btn-ghost sf-btn-sm shrink-0"
                  >
                    Open
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Dense List view (44px rows matching shipflow-ui) */}
      {!loading && !error && filteredProjects.length > 0 && viewMode === 'list' && (
        <div className="mt-4 sf-card overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-[var(--border)] font-mono-data text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">
                <th className="py-2 px-3 font-medium">Project</th>
                <th className="py-2 px-3 font-medium">Status</th>
                <th className="py-2 px-3 font-medium">Domain</th>
                <th className="py-2 px-3 font-medium hidden md:table-cell">Root</th>
                <th className="py-2 px-3 font-medium hidden lg:table-cell">Repo</th>
                <th className="py-2 px-3 font-medium text-right">Updated</th>
                <th className="py-2 px-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map((project) => {
                const liveUrl = getLiveUrl(project.subdomain, project.liveUrl);
                const domainText = `${project.subdomain}.shipflow.in`;
                const timestamp = project.updatedAt || project.createdAt;
                const relative = formatRelativeTime(timestamp);
                const absolute = formatAbsoluteTime(timestamp);
                const isFailed = project.status === 'Failed';
                const isReady = project.status === 'Ready';

                return (
                  <tr
                    key={project._id}
                    className={[
                      'h-[44px] border-b last:border-b-0 border-[var(--border)] hover:bg-[var(--panel-hover)] transition-colors duration-120',
                      isFailed ? 'border-l-2 border-l-[var(--danger)]' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <td className="px-3 max-w-[200px]">
                      <Link
                        to={`/projects/${encodeURIComponent(project._id)}`}
                        className="flex items-center gap-2 text-[13px] font-medium text-[var(--text)] hover:underline underline-offset-4 truncate"
                      >
                        <RepoIcon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                        <span className="truncate">{project.name}</span>
                      </Link>
                    </td>
                    <td className="px-3">
                      <StatusBadge status={project.status} />
                    </td>
                    <td className="px-3 max-w-[240px]">
                      <div className="flex items-center gap-2 min-w-0">
                        {isReady ? (
                          <a
                            href={liveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-mono-data text-[12px] text-[var(--text-muted)] hover:text-[var(--text)] truncate"
                          >
                            <span className="truncate">{domainText}</span>
                            <ExternalLinkIcon className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          <span className="font-mono-data text-[12px] text-[var(--text-muted)] truncate">
                            {domainText}
                          </span>
                        )}
                        <CopyButton
                          value={liveUrl}
                          compact
                          ariaLabel={`Copy live URL for ${project.name}`}
                        />
                      </div>
                    </td>
                    <td className="px-3 hidden md:table-cell font-mono-data text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      {formatRootDisplay(project.rootDirectory)}
                    </td>
                    <td className="px-3 hidden lg:table-cell font-mono-data text-[11px] text-[var(--text-faint)] max-w-[200px] truncate">
                      {formatRepoSlug(project.repoUrl)}
                    </td>
                    <td className="px-3 text-right font-mono-data text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      <time dateTime={timestamp} title={absolute || undefined}>
                        {relative}
                      </time>
                    </td>
                    <td className="px-3 text-right whitespace-nowrap">
                      <Link
                        to={`/projects/${encodeURIComponent(project._id)}`}
                        className="sf-btn-ghost sf-btn-sm"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

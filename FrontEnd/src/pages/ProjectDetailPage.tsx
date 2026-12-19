import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { isAxiosError } from 'axios';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  deleteProject,
  getApiErrorMessage,
  getProject,
  listDeployments,
  redeployProject,
  restartProject,
  startProject,
  stopProject,
  updateProject,
} from '../api/client';
import {
  ArrowLeftIcon,
  ExternalLinkIcon,
  PlayIcon,
  RefreshIcon,
  RepoIcon,
  StopIcon,
  TerminalIcon,
} from '../components/AppIcons';
import { CopyButton } from '../components/CopyButton';
import { DeleteProjectModal } from '../components/DeleteProjectModal';
import { EnvVarsManager } from '../components/EnvVarsManager';
import { LogTerminal } from '../components/LogTerminal';
import { StatusBadge, StatusDot } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useBuildLogs } from '../hooks/useBuildLogs';
import { formatDuration } from '../lib/logParser';
import {
  getCachedProjectById,
  removeCachedProject,
  updateCachedProject,
} from '../lib/projectCache';
import {
  formatAbsoluteTime,
  formatRelativeTime,
  formatRepoSlug,
  formatRootPreview,
  getLiveUrl,
  normalizeDeploymentStatus,
  sanitizeRootDirectory,
} from '../lib/statusMap';
import {
  DEPLOYMENT_STATUSES,
  type DeploymentRecord,
  type DeploymentStatus,
  type EnvVariable,
  type Project,
} from '../types/shipflow';

type DetailTab = 'overview' | 'environment' | 'logs' | 'settings';
type LifecycleAction = 'start' | 'stop' | 'restart' | 'redeploy';

const TABS: { key: DetailTab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'environment', label: 'Environment' },
  { key: 'logs', label: 'Logs' },
  { key: 'settings', label: 'Settings' },
];

const SUBDOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/;
const ACTIVE_BUILD_STATUSES = new Set<DeploymentStatus>([
  'Queued',
  'Building',
  'Deploying',
  'Reverse Proxy in progress',
]);

function parseTab(raw: string | null): DetailTab {
  if (raw === 'environment' || raw === 'logs' || raw === 'settings') {
    return raw;
  }
  return 'overview';
}

function buildFallbackDeployment(project: Project): DeploymentRecord {
  const created = project.createdAt;
  const updated = project.updatedAt;
  let durationMs: number | undefined;
  if (created && updated) {
    const start = Date.parse(created);
    const end = Date.parse(updated);
    if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
      durationMs = end - start;
    }
  }

  return {
    _id: 'latest',
    projectId: project._id,
    status: normalizeDeploymentStatus(project.status),
    liveUrl: getLiveUrl(project.subdomain, project.liveUrl),
    containerId: project.containerId,
    containerName: project.containerName || `shipflow-${project._id}`,
    internalPort: project.internalPort || '8000',
    trigger: 'manual deploy',
    durationMs,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

export function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = parseTab(searchParams.get('tab'));

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [projectEndpointMissing, setProjectEndpointMissing] =
    useState<boolean>(false);

  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [deploymentsEndpointMissing, setDeploymentsEndpointMissing] =
    useState<boolean>(false);

  // Lifecycle state
  const [pendingAction, setPendingAction] = useState<LifecycleAction | null>(
    null
  );
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Settings form state
  const [settingsName, setSettingsName] = useState('');
  const [settingsSubdomain, setSettingsSubdomain] = useState('');
  const [settingsRootDir, setSettingsRootDir] = useState('.');
  const [settingsStartCmd, setSettingsStartCmd] = useState('');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Delete modal state
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const syncSettingsFromProject = useCallback((next: Project) => {
    setSettingsName(next.name);
    setSettingsSubdomain(next.subdomain);
    setSettingsRootDir(next.rootDirectory || '.');
    setSettingsStartCmd(next.startCommand || '');
  }, []);

  const loadProjectData = useCallback(async () => {
    if (!id) {
      setLoadError('missing project id in route.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);

    try {
      const remote = await getProject(id);
      const normalized: Project = {
        ...remote,
        status: normalizeDeploymentStatus(remote.status),
        rootDirectory: remote.rootDirectory || '.',
        internalPort: remote.internalPort || '8000',
        startCommand: remote.startCommand || '',
        envVariables: Array.isArray(remote.envVariables)
          ? remote.envVariables
          : [],
      };
      setProject(normalized);
      syncSettingsFromProject(normalized);
      setProjectEndpointMissing(false);
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 404) {
        setProjectEndpointMissing(true);
        const cached = getCachedProjectById(user?._id, id);
        if (cached) {
          setProject(cached);
          syncSettingsFromProject(cached);
        } else {
          setProject(null);
          setLoadError(
            `not wired yet — GET /project/${id} is not exposed by the backend and no session metadata was cached for this project id.`
          );
        }
      } else {
        setLoadError(
          `failed to load project — ${getApiErrorMessage(err)}. check backend connectivity and retry.`
        );
      }
    }

    try {
      const remoteDeps = await listDeployments(id);
      setDeployments(
        remoteDeps.map((dep) => ({
          ...dep,
          status: normalizeDeploymentStatus(dep.status),
        }))
      );
      setDeploymentsEndpointMissing(false);
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 404) {
        setDeploymentsEndpointMissing(true);
        setDeployments([]);
      }
    } finally {
      setLoading(false);
    }
  }, [id, syncSettingsFromProject, user?._id]);

  useEffect(() => {
    void loadProjectData();
  }, [loadProjectData]);

  // Subscribe to Socket.io build events while on Logs tab or while actively building
  const currentStatus = normalizeDeploymentStatus(project?.status);
  const shouldStreamLogs =
    Boolean(id) &&
    (activeTab === 'logs' || ACTIVE_BUILD_STATUSES.has(currentStatus));

  const handleSocketStatus = useCallback(
    (payload: { status: DeploymentStatus; liveUrl?: string }) => {
      if (!id) return;
      setProject((prev) => {
        if (!prev) return prev;
        const next: Project = {
          ...prev,
          status: payload.status,
          liveUrl: payload.liveUrl ?? prev.liveUrl,
          updatedAt: new Date().toISOString(),
        };
        updateCachedProject(user?._id, id, {
          status: payload.status,
          liveUrl: payload.liveUrl,
        });
        return next;
      });
    },
    [id, user?._id]
  );

  const {
    logs,
    connectionState,
    serverMessage,
    truncatedCount,
    reconnect,
  } = useBuildLogs({
    projectId: id,
    enabled: shouldStreamLogs,
    onStatusUpdate: handleSocketStatus,
  });

  const displayDeployments = useMemo(() => {
    if (deployments.length > 0) return deployments;
    if (project) return [buildFallbackDeployment(project)];
    return [];
  }, [deployments, project]);

  function setTab(next: DetailTab) {
    const updated = new URLSearchParams(searchParams);
    if (next === 'overview') {
      updated.delete('tab');
    } else {
      updated.set('tab', next);
    }
    setSearchParams(updated, { replace: true });
  }

  async function handleLifecycle(action: LifecycleAction) {
    if (!project || pendingAction) return;
    setPendingAction(action);
    setActionNotice(null);
    setActionError(null);

    try {
      if (action === 'start') {
        const res = await startProject(project._id);
        const nextStatus = normalizeDeploymentStatus(res.status);
        const nextLiveUrl = res.liveUrl || project.liveUrl;
        setProject({
          ...project,
          status: nextStatus,
          liveUrl: nextLiveUrl,
          updatedAt: new Date().toISOString(),
        });
        updateCachedProject(user?._id, project._id, {
          status: nextStatus,
          liveUrl: nextLiveUrl,
        });
        setActionNotice(res.message || 'container started.');
      } else if (action === 'stop') {
        const res = await stopProject(project._id);
        const nextStatus = normalizeDeploymentStatus(res.status);
        setProject({
          ...project,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        });
        updateCachedProject(user?._id, project._id, { status: nextStatus });
        setActionNotice(res.message || 'container stopped.');
      } else if (action === 'restart') {
        const res = await restartProject(project._id);
        const nextStatus = normalizeDeploymentStatus(res.status);
        setProject({
          ...project,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        });
        updateCachedProject(user?._id, project._id, { status: nextStatus });
        setActionNotice(res.message || 'container restarted.');
      } else if (action === 'redeploy') {
        const res = await redeployProject(project._id);
        const nextStatus = normalizeDeploymentStatus(res.status);
        setProject({
          ...project,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        });
        updateCachedProject(user?._id, project._id, { status: nextStatus });
        setActionNotice(res.message || 'redeployment queued.');
        setTab('logs');
      }
    } catch (err) {
      if (action === 'redeploy' && isAxiosError(err) && err.response?.status === 404) {
        setActionError(
          `not wired yet — POST /project/${project._id}/redeploy is not exposed by the backend. Use Restart for the existing container, or deploy a new build from /projects/new.`
        );
      } else {
        setActionError(`${action} failed — ${getApiErrorMessage(err)}.`);
      }
    } finally {
      setPendingAction(null);
    }
  }

  async function handleSaveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!project || settingsSaving) return;

    const trimmedName = settingsName.trim();
    const trimmedSubdomain = settingsSubdomain.trim().toLowerCase();
    const sanitizedRoot = sanitizeRootDirectory(settingsRootDir);
    const trimmedStart = settingsStartCmd.trim();

    if (trimmedName.length < 3 || trimmedName.length > 50) {
      setSettingsError('project name must be between 3 and 50 characters.');
      return;
    }
    if (!SUBDOMAIN_REGEX.test(trimmedSubdomain)) {
      setSettingsError(
        'subdomain must use lowercase letters, numbers, or hyphens (no leading/trailing hyphen).'
      );
      return;
    }

    setSettingsSaving(true);
    setSettingsError(null);
    setSettingsNotice(null);

    const payload = {
      name: trimmedName,
      subdomain: trimmedSubdomain,
      rootDirectory: sanitizedRoot,
      startCommand: trimmedStart,
    };

    try {
      const updated = await updateProject(project._id, payload);
      const next: Project = {
        ...project,
        ...updated,
        ...payload,
        status: normalizeDeploymentStatus(updated.status ?? project.status),
      };
      setProject(next);
      syncSettingsFromProject(next);
      updateCachedProject(user?._id, project._id, payload);
      setSettingsNotice('settings saved to backend.');
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 404) {
        setSettingsError(
          `not wired yet — PATCH /project/${project._id} is not exposed by the backend yet. No remote settings were modified.`
        );
      } else {
        setSettingsError(`failed to save settings — ${getApiErrorMessage(err)}.`);
      }
    } finally {
      setSettingsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!project || deleting) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteProject(project._id);
      removeCachedProject(user?._id, project._id);
      setDeleteOpen(false);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setDeleteError(`delete failed — ${getApiErrorMessage(err)}.`);
    } finally {
      setDeleting(false);
    }
  }

  const handleEnvUpdated = useCallback(
    (nextEnv: EnvVariable[]) => {
      setProject((prev) =>
        prev ? { ...prev, envVariables: nextEnv } : prev
      );
    },
    []
  );

  if (loading) {
    return (
      <div className="max-w-[1200px] space-y-4">
        <div className="h-[56px] bg-[var(--panel)] border border-[var(--border)] rounded-[6px] px-4 flex items-center">
          <span className="font-mono-data text-[12px] text-[var(--text-muted)]">
            loading…
          </span>
        </div>
        <div className="h-[220px] bg-[var(--panel)] border border-[var(--border)] rounded-[6px] p-4">
          <span className="font-mono-data text-[12px] text-[var(--text-faint)]">
            loading project metadata…
          </span>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <section className="max-w-[960px] space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
          <div className="min-w-0">
            <h1 className="text-[16px] font-medium text-[var(--text)] truncate">
              Project unavailable
            </h1>
            <p className="mt-0.5 font-mono-data text-[11px] text-[var(--text-muted)] truncate">
              /projects/{id ?? 'unknown'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadProjectData()}
              className="sf-btn-ghost"
            >
              Retry
            </button>
            <Link to="/dashboard" className="sf-btn-primary">
              Dashboard
            </Link>
          </div>
        </header>

        <div className="bg-[var(--panel)] border border-[var(--border)] rounded-[6px] p-4 space-y-2">
          <p className="font-mono-data text-[12px] text-[var(--text)]">
            {loadError || 'project record could not be loaded.'}
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Open an existing project card from the dashboard or deploy a new
            repository from{' '}
            <Link
              to="/projects/new"
              className="font-mono-data text-[12px] text-[var(--text)] underline underline-offset-2"
            >
              /projects/new
            </Link>
            .
          </p>
        </div>
      </section>
    );
  }

  const liveUrl = getLiveUrl(project.subdomain, project.liveUrl);
  const rootPreview = formatRootPreview(project.rootDirectory || '.');
  const settingsRootPreview = formatRootPreview(settingsRootDir);
  const isLiveBuild = ACTIVE_BUILD_STATUSES.has(currentStatus);

  return (
    <div className="max-w-[1200px] space-y-5">
      {/* Top project header */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2">
              <Link
                to="/dashboard"
                title="Back to dashboard"
                className="inline-flex items-center gap-1 font-mono-data text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors duration-120"
              >
                <ArrowLeftIcon className="w-3 h-3" />
                <span>projects</span>
              </Link>
              <span className="text-[var(--text-faint)] font-mono-data text-[11px]">
                /
              </span>
              <span className="font-mono-data text-[11px] text-[var(--text-faint)] truncate">
                {project._id}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[18px] font-medium tracking-[-0.01em] text-[var(--text)]">
                {project.name}
              </h1>
              <StatusBadge status={currentStatus} />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <a
                href={liveUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-mono-data text-[var(--text-muted)] hover:text-[var(--text)] transition-colors duration-120"
              >
                <span>{liveUrl}</span>
                <ExternalLinkIcon className="w-3 h-3 shrink-0" />
              </a>
              <CopyButton
                value={liveUrl}
                label="Copy"
                ariaLabel="Copy live URL"
                title="Copy live HTTPS URL"
                compact
              />
            </div>
          </div>

          {/* Container Lifecycle Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleLifecycle('start')}
              disabled={pendingAction !== null}
              title="POST /project/:id/start"
              className="sf-btn-ghost"
            >
              <PlayIcon className="w-3.5 h-3.5" />
              <span>{pendingAction === 'start' ? 'Starting…' : 'Start'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLifecycle('stop')}
              disabled={pendingAction !== null}
              title="POST /project/:id/stop"
              className="sf-btn-ghost"
            >
              <StopIcon className="w-3.5 h-3.5" />
              <span>{pendingAction === 'stop' ? 'Stopping…' : 'Stop'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLifecycle('restart')}
              disabled={pendingAction !== null}
              title="POST /project/:id/restart"
              className="sf-btn-ghost"
            >
              <RefreshIcon className="w-3.5 h-3.5" />
              <span>
                {pendingAction === 'restart' ? 'Restarting…' : 'Restart'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleLifecycle('redeploy')}
              disabled={pendingAction !== null}
              title="POST /project/:id/redeploy"
              className="sf-btn-primary"
            >
              <RefreshIcon className="w-3.5 h-3.5" />
              <span>
                {pendingAction === 'redeploy' ? 'Queueing…' : 'Redeploy'}
              </span>
            </button>
          </div>
        </div>

        {/* Inline notices */}
        {projectEndpointMissing && (
          <div className="px-3 py-2 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text-muted)]">
            not wired yet —{' '}
            <span className="text-[var(--text)]">GET /project/{project._id}</span>{' '}
            is not exposed by the backend. Showing non-secret session metadata
            cached on deploy; lifecycle actions still call the live backend routes.
          </div>
        )}

        {actionNotice && (
          <div
            role="status"
            className="px-3 py-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text)]"
          >
            {actionNotice}
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="px-3 py-2 rounded-[6px] border border-[var(--danger)] bg-[#1a0f0f] font-mono-data text-[12px] text-[var(--text)]"
          >
            {actionError}
          </div>
        )}

        {/* Underline tab bar (1px --accent active underline, mono 12px uppercase) */}
        <nav
          aria-label="Project sections"
          className="flex items-center gap-6 border-b border-[var(--border)] overflow-x-auto"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setTab(tab.key)}
                className={[
                  'relative h-[38px] font-mono-data text-[12px] font-medium uppercase tracking-[0.06em] whitespace-nowrap cursor-pointer transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-[var(--accent)]',
                  isActive
                    ? 'text-[var(--text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)]',
                ].join(' ')}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[1px] bg-[var(--accent)]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* TAB 1: Overview / Deployments */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Project metadata grid */}
          <section
            aria-labelledby="project-meta-heading"
            className="bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-hidden"
          >
            <div className="px-4 py-2.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <h2
                id="project-meta-heading"
                className="font-mono-data text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]"
              >
                Project metadata
              </h2>
              <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
                network: platform-net
              </span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:gap-px bg-[var(--border)]">
              <div className="bg-[var(--panel)] p-3.5 min-w-0">
                <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Repository
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 min-w-0">
                  <RepoIcon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <a
                    href={project.repoUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={project.repoUrl}
                    className="font-mono-data text-[12px] text-[var(--text)] hover:underline underline-offset-2 truncate"
                  >
                    {formatRepoSlug(project.repoUrl)}
                  </a>
                </dd>
              </div>

              <div className="bg-[var(--panel)] p-3.5 min-w-0">
                <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Branch
                </dt>
                <dd className="mt-1 font-mono-data text-[12px] text-[var(--text)] truncate">
                  —{' '}
                  <span className="text-[11px] text-[var(--text-faint)]">
                    (default)
                  </span>
                </dd>
              </div>

              <div className="bg-[var(--panel)] p-3.5 min-w-0">
                <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Root directory
                </dt>
                <dd
                  className="mt-1 font-mono-data text-[12px] text-[var(--text)] truncate"
                  title={rootPreview}
                >
                  {project.rootDirectory || '.'}
                </dd>
                <div className="mt-0.5 font-mono-data text-[10px] text-[var(--text-faint)] truncate">
                  {rootPreview}
                </div>
              </div>

              <div className="bg-[var(--panel)] p-3.5 min-w-0">
                <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Caddy route
                </dt>
                <dd className="mt-1 flex items-center gap-1.5 min-w-0">
                  <span
                    className="font-mono-data text-[12px] text-[var(--text)] truncate"
                    title={liveUrl}
                  >
                    {project.subdomain}.shipflow.in
                  </span>
                  <CopyButton
                    value={liveUrl}
                    label="Copy"
                    ariaLabel="Copy Caddy route URL"
                    compact
                  />
                </dd>
              </div>

              <div className="bg-[var(--panel)] p-3.5 min-w-0">
                <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Container name
                </dt>
                <dd className="mt-1 font-mono-data text-[12px] text-[var(--text)] truncate">
                  {project.containerName || `shipflow-${project._id}`}
                </dd>
              </div>

              <div className="bg-[var(--panel)] p-3.5 min-w-0">
                <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Internal port
                </dt>
                <dd className="mt-1 font-mono-data text-[12px] text-[var(--text)]">
                  {project.internalPort || '8000'}
                </dd>
              </div>

              <div className="bg-[var(--panel)] p-3.5 min-w-0">
                <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Start command
                </dt>
                <dd className="mt-1 font-mono-data text-[12px] text-[var(--text)] truncate">
                  {project.startCommand || 'auto (railpack / dockerfile)'}
                </dd>
              </div>

              <div className="bg-[var(--panel)] p-3.5 min-w-0">
                <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  Last updated
                </dt>
                <dd
                  className="mt-1 font-mono-data text-[12px] text-[var(--text)]"
                  title={formatAbsoluteTime(project.updatedAt || project.createdAt)}
                >
                  {formatRelativeTime(project.updatedAt || project.createdAt)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Deployment history (Vercel-style 44px dense rows) */}
          <section aria-labelledby="deployments-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="deployments-heading"
                  className="text-[14px] font-medium text-[var(--text)]"
                >
                  Deployments
                </h2>
                <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                  Click any deployment row to inspect build phase blocks and
                  real-time logs.
                </p>
              </div>
              <Link
                to={`/projects/${encodeURIComponent(project._id)}/deployments/${encodeURIComponent(displayDeployments[0]?._id || 'latest')}`}
                className="sf-btn-ghost sf-btn-sm"
              >
                <TerminalIcon className="w-3.5 h-3.5" />
                <span>Open live logs</span>
              </Link>
            </div>

            {deploymentsEndpointMissing && (
              <div className="px-3 py-2 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text-muted)]">
                not wired yet —{' '}
                <span className="text-[var(--text)]">
                  GET /project/{project._id}/deployments
                </span>{' '}
                is not exposed by the backend yet. Showing the current project
                state as the active deployment entry without fabricated commit
                metadata.
              </div>
            )}

            <div className="bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-x-auto">
              <div className="min-w-[680px]">
                {/* Header */}
                <div className="grid grid-cols-[200px_90px_110px_1fr_80px_96px] items-center h-[32px] px-3 border-b border-[var(--border)] font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                  <span>Status</span>
                  <span>Commit</span>
                  <span>Branch</span>
                  <span>Trigger / Message</span>
                  <span className="text-right">Duration</span>
                  <span className="text-right">Time</span>
                </div>

                {displayDeployments.map((dep) => {
                  const status = normalizeDeploymentStatus(dep.status);
                  const isFailed = status === 'Failed';
                  const commitShort = dep.commitHash
                    ? dep.commitHash.slice(0, 7)
                    : '—';

                  return (
                    <Link
                      key={dep._id}
                      to={`/projects/${encodeURIComponent(project._id)}/deployments/${encodeURIComponent(dep._id)}`}
                      className={[
                        'grid grid-cols-[200px_90px_110px_1fr_80px_96px] items-center h-[44px] px-3 border-b last:border-b-0 border-[var(--border)] hover:bg-[var(--panel-hover)] transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-inset focus-visible:outline-[var(--accent)]',
                        isFailed
                          ? 'border-l-2 border-l-[var(--danger)]'
                          : 'border-l-2 border-l-transparent',
                      ].join(' ')}
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <StatusDot status={status} />
                        <span className="font-mono-data text-[11px] uppercase tracking-[0.04em] text-[var(--text)] truncate">
                          {status}
                        </span>
                      </div>

                      <span className="font-mono-data text-[12px] text-[var(--text-muted)]">
                        {commitShort}
                      </span>

                      <span className="font-mono-data text-[12px] text-[var(--text-muted)] truncate pr-2">
                        {dep.branch || '—'}
                      </span>

                      <span className="text-[13px] text-[var(--text)] truncate pr-3">
                        {dep.commitMessage || dep.trigger || 'deployment run'}
                      </span>

                      <span className="font-mono-data text-[12px] text-[var(--text-muted)] text-right tabular-nums">
                        {dep.durationMs !== undefined
                          ? formatDuration(dep.durationMs)
                          : '—'}
                      </span>

                      <span
                        className="font-mono-data text-[11px] text-[var(--text-muted)] text-right tabular-nums"
                        title={formatAbsoluteTime(dep.updatedAt || dep.createdAt)}
                      >
                        {formatRelativeTime(dep.updatedAt || dep.createdAt)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Exact 8-state status reference strip */}
            <div className="bg-[var(--panel)] border border-[var(--border)] rounded-[6px] p-3 flex flex-wrap items-center gap-2">
              <span className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)] mr-1">
                Lifecycle states:
              </span>
              {DEPLOYMENT_STATUSES.map((status) => (
                <StatusBadge key={status} status={status} />
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Environment */}
      {activeTab === 'environment' && (
        <EnvVarsManager
          projectId={project._id}
          initialEnvVars={project.envVariables || []}
          onEnvUpdated={handleEnvUpdated}
        />
      )}

      {/* TAB 3: Live Logs */}
      {activeTab === 'logs' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-medium text-[var(--text)]">
                Live build logs
              </h2>
              <p className="mt-0.5 font-mono-data text-[11px] text-[var(--text-muted)]">
                subscribe:build → {project._id} (events: log:backlog, log:line,
                build:status)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={reconnect}
                className="sf-btn-ghost sf-btn-sm"
              >
                Reconnect
              </button>
              <Link
                to={`/projects/${encodeURIComponent(project._id)}/deployments/latest`}
                className="sf-btn-ghost sf-btn-sm"
              >
                Phase view
              </Link>
            </div>
          </div>

          {!serverMessage && connectionState === 'connected' && logs.length === 0 && (
            <div className="px-3 py-2 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text-muted)]">
              connected to Socket.io server. Waiting for{' '}
              <span className="text-[var(--text)]">log:backlog</span> /{' '}
              <span className="text-[var(--text)]">log:line</span> events (note:
              BackEnd/src/index.js does not yet wire Redis pub/sub build log
              broadcasting).
            </div>
          )}

          {serverMessage && logs.length === 0 && (
            <div className="px-3 py-2 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text-muted)]">
              socket connected — server sent{' '}
              <span className="text-[var(--text)]">"{serverMessage}"</span>.{' '}
              {isLiveBuild
                ? 'waiting for build log stream…'
                : 'no log backlog emitted for this project (BackEnd/src/index.js only emits welcome status currently).'}
            </div>
          )}

          <LogTerminal
            logs={logs}
            title={`${project.name} · stdout/stderr`}
            connectionState={connectionState}
            isLive={isLiveBuild}
            truncatedCount={truncatedCount}
            maxHeight={460}
            emptyMessage={
              isLiveBuild
                ? 'waiting for build log lines from Redis / Socket.io…'
                : `project is currently "${currentStatus}". no historical log lines were returned by the socket server.`
            }
          />
        </section>
      )}

      {/* TAB 4: Settings / Danger Zone */}
      {activeTab === 'settings' && (
        <div className="space-y-6 max-w-[760px]">
          <section
            aria-labelledby="settings-form-heading"
            className="bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--border)]">
              <h2
                id="settings-form-heading"
                className="text-[14px] font-medium text-[var(--text)]"
              >
                Project settings
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Updates call{' '}
                <span className="font-mono-data text-[11px] text-[var(--text)]">
                  PATCH /project/{project._id}
                </span>
                .
              </p>
            </div>

            <form onSubmit={handleSaveSettings} className="p-4 space-y-4">
              <div>
                <label htmlFor="settings-name" className="sf-label">
                  Project name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  value={settingsName}
                  onChange={(event) => setSettingsName(event.target.value)}
                  disabled={settingsSaving}
                  className="sf-input"
                />
              </div>

              <div>
                <label htmlFor="settings-subdomain" className="sf-label">
                  Subdomain
                </label>
                <div className="flex items-center">
                  <input
                    id="settings-subdomain"
                    type="text"
                    value={settingsSubdomain}
                    onChange={(event) => setSettingsSubdomain(event.target.value)}
                    disabled={settingsSaving}
                    className="sf-input font-mono-data rounded-r-none"
                  />
                  <span className="h-[32px] px-2.5 inline-flex items-center bg-[#101010] border border-l-0 border-[var(--border)] rounded-r-[6px] font-mono-data text-[12px] text-[var(--text-muted)] shrink-0">
                    .shipflow.in
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="settings-root" className="sf-label">
                  Root directory
                </label>
                <input
                  id="settings-root"
                  type="text"
                  value={settingsRootDir}
                  onChange={(event) => setSettingsRootDir(event.target.value)}
                  disabled={settingsSaving}
                  placeholder="."
                  className="sf-input font-mono-data"
                />
                <p className="mt-1 font-mono-data text-[11px] text-[var(--text-muted)]">
                  monorepo? e.g. BackEnd —{' '}
                  <span className="text-[var(--text)]">{settingsRootPreview}</span>
                </p>
              </div>

              <div>
                <label htmlFor="settings-start" className="sf-label">
                  Start command (optional)
                </label>
                <input
                  id="settings-start"
                  type="text"
                  value={settingsStartCmd}
                  onChange={(event) => setSettingsStartCmd(event.target.value)}
                  disabled={settingsSaving}
                  placeholder="npm start"
                  className="sf-input font-mono-data"
                />
              </div>

              {settingsNotice && (
                <div
                  role="status"
                  className="px-3 py-2 rounded-[4px] border border-[var(--border-strong)] bg-[#101010] font-mono-data text-[12px] text-[var(--text)]"
                >
                  {settingsNotice}
                </div>
              )}

              {settingsError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-[4px] border border-[var(--danger)] bg-[#1a0f0f] font-mono-data text-[12px] text-[var(--text)]"
                >
                  {settingsError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    syncSettingsFromProject(project);
                    setSettingsError(null);
                    setSettingsNotice(null);
                  }}
                  disabled={settingsSaving}
                  className="sf-btn-ghost"
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={settingsSaving}
                  className="sf-btn-primary"
                >
                  {settingsSaving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </section>

          {/* Danger Zone */}
          <section
            aria-labelledby="danger-zone-heading"
            className="bg-[var(--panel)] border border-[var(--danger)] rounded-[6px] overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[var(--border)] bg-[#1a0f0f]">
              <h2
                id="danger-zone-heading"
                className="font-mono-data text-[11px] font-medium uppercase tracking-[0.08em]"
                style={{ color: 'var(--danger)' }}
              >
                Danger Zone
              </h2>
            </div>

            <div className="p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 max-w-[480px]">
                <p className="text-[13px] font-medium text-[var(--text)]">
                  Delete project
                </p>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Removes the Caddy route, force-deletes the Docker container
                  and volumes, and deletes the MongoDB record via{' '}
                  <span className="font-mono-data text-[11px] text-[var(--text)]">
                    DELETE /project/{project._id}
                  </span>
                  . Requires typing the exact project name.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteOpen(true);
                }}
                className="sf-btn-danger shrink-0"
              >
                Delete project
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Flat dark typed-confirmation modal */}
      <DeleteProjectModal
        open={deleteOpen}
        projectName={project.name}
        subdomain={project.subdomain}
        deleting={deleting}
        error={deleteError}
        onCancel={() => {
          if (!deleting) {
            setDeleteOpen(false);
            setDeleteError(null);
          }
        }}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

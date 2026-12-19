import { useCallback, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { Link, useParams } from 'react-router-dom';
import { getDeployment, getProject } from '../api/client';
import { ArrowLeftIcon, ExternalLinkIcon } from '../components/AppIcons';
import { CopyButton } from '../components/CopyButton';
import { LogTerminal } from '../components/LogTerminal';
import { PhaseBlocks } from '../components/PhaseBlocks';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useBuildLogs } from '../hooks/useBuildLogs';
import {
  derivePhaseStates,
  formatDuration,
  formatLogsAsPlainText,
} from '../lib/logParser';
import { getCachedProjectById, updateCachedProject } from '../lib/projectCache';
import {
  formatAbsoluteTime,
  formatRelativeTime,
  formatRootPreview,
  getLiveUrl,
  normalizeDeploymentStatus,
  toFolderSlug,
} from '../lib/statusMap';
import type { DeploymentRecord, DeploymentStatus, Project } from '../types/shipflow';

type LogViewMode = 'phases' | 'stream';

const ACTIVE_BUILD_STATUSES = new Set<DeploymentStatus>([
  'Queued',
  'Building',
  'Deploying',
  'Reverse Proxy in progress',
]);

const TERMINAL_STATUSES = new Set<DeploymentStatus>([
  'Ready',
  'Failed',
  'Stopped',
  'Idle',
]);

export function DeploymentDetailPage() {
  const { id, depId } = useParams<{ id: string; depId: string }>();
  const { user } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [deployment, setDeployment] = useState<DeploymentRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [historyEndpointMissing, setHistoryEndpointMissing] = useState(false);
  const [viewMode, setViewMode] = useState<LogViewMode>('phases');

  const loadContext = useCallback(async () => {
    if (!id || !depId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    let resolvedProject: Project | null = null;

    try {
      const remoteProject = await getProject(id);
      resolvedProject = {
        ...remoteProject,
        status: normalizeDeploymentStatus(remoteProject.status),
      };
      setProject(resolvedProject);
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 404) {
        resolvedProject = getCachedProjectById(user?._id, id);
        setProject(resolvedProject);
      }
    }

    try {
      const remoteDep = await getDeployment(id, depId);
      setDeployment({
        ...remoteDep,
        status: normalizeDeploymentStatus(remoteDep.status),
      });
      setHistoryEndpointMissing(false);
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 404) {
        setHistoryEndpointMissing(true);
        if (resolvedProject) {
          const createdMs = resolvedProject.createdAt
            ? Date.parse(resolvedProject.createdAt)
            : NaN;
          const updatedMs = resolvedProject.updatedAt
            ? Date.parse(resolvedProject.updatedAt)
            : NaN;
          const durationMs =
            !Number.isNaN(createdMs) && !Number.isNaN(updatedMs) && updatedMs > createdMs
              ? updatedMs - createdMs
              : undefined;

          setDeployment({
            _id: depId,
            projectId: resolvedProject._id,
            status: normalizeDeploymentStatus(resolvedProject.status),
            liveUrl: getLiveUrl(resolvedProject.subdomain, resolvedProject.liveUrl),
            containerId: resolvedProject.containerId,
            containerName:
              resolvedProject.containerName || `shipflow-${resolvedProject._id}`,
            internalPort: resolvedProject.internalPort || '8000',
            imageTag: `shipflow-${toFolderSlug(resolvedProject.name)}-${resolvedProject._id}:latest`,
            trigger: 'manual deploy',
            durationMs,
            createdAt: resolvedProject.createdAt,
            updatedAt: resolvedProject.updatedAt,
          });
        }
      }
    } finally {
      setLoading(false);
    }
  }, [depId, id, user?._id]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const handleStatusUpdate = useCallback(
    (payload: { status: DeploymentStatus; liveUrl?: string }) => {
      if (!id) return;
      setDeployment((prev) =>
        prev
          ? {
              ...prev,
              status: payload.status,
              liveUrl: payload.liveUrl ?? prev.liveUrl,
              updatedAt: new Date().toISOString(),
            }
          : prev
      );
      setProject((prev) =>
        prev
          ? {
              ...prev,
              status: payload.status,
              liveUrl: payload.liveUrl ?? prev.liveUrl,
              updatedAt: new Date().toISOString(),
            }
          : prev
      );
      updateCachedProject(user?._id, id, {
        status: payload.status,
        liveUrl: payload.liveUrl,
      });
    },
    [id, user?._id]
  );

  const {
    logs,
    connectionState,
    liveStatus,
    liveUrl: socketLiveUrl,
    serverMessage,
    truncatedCount,
    reconnect,
  } = useBuildLogs({
    projectId: id,
    enabled: Boolean(id),
    onStatusUpdate: handleStatusUpdate,
  });

  const effectiveStatus = normalizeDeploymentStatus(
    liveStatus ?? deployment?.status ?? project?.status
  );
  const isLiveBuild = ACTIVE_BUILD_STATUSES.has(effectiveStatus);
  const isFinished = TERMINAL_STATUSES.has(effectiveStatus);

  const phases = useMemo(
    () => derivePhaseStates(logs, effectiveStatus),
    [effectiveStatus, logs]
  );

  const fullPlainLogs = useMemo(() => formatLogsAsPlainText(logs), [logs]);

  if (loading) {
    return (
      <div className="max-w-[1280px] space-y-4">
        <div className="h-[72px] bg-[var(--panel)] border border-[var(--border)] rounded-[6px] px-4 flex items-center">
          <span className="font-mono-data text-[12px] text-[var(--text-muted)]">
            loading deployment…
          </span>
        </div>
      </div>
    );
  }

  const projectName = project?.name || id || 'project';
  const resolvedLiveUrl = project
    ? getLiveUrl(project.subdomain, socketLiveUrl ?? deployment?.liveUrl ?? project.liveUrl)
    : socketLiveUrl ?? deployment?.liveUrl ?? null;
  const containerName =
    deployment?.containerName ||
    project?.containerName ||
    (id ? `shipflow-${id}` : '—');
  const internalPort = deployment?.internalPort || project?.internalPort || '8000';
  const caddyRoute = project ? `${project.subdomain}.shipflow.in` : '—';
  const imageTag =
    deployment?.imageTag ||
    (project ? `shipflow-${toFolderSlug(project.name)}-${project._id}:latest` : '—');

  return (
    <div className="max-w-[1280px] space-y-5">
      {/* Header + Deployment metadata bar */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <Link
              to={id ? `/projects/${encodeURIComponent(id)}` : '/dashboard'}
              className="inline-flex items-center gap-1.5 font-mono-data text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] transition-colors duration-120"
            >
              <ArrowLeftIcon className="w-3 h-3" />
              <span>back to {projectName}</span>
            </Link>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[18px] font-medium tracking-[-0.01em] text-[var(--text)] font-mono-data">
                deployment/{depId}
              </h1>
              <StatusBadge status={effectiveStatus} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <CopyButton
              value={fullPlainLogs}
              label="Copy logs"
              ariaLabel="Copy all logs"
              title="Copy full deployment log buffer"
            />
            <button
              type="button"
              onClick={reconnect}
              className="sf-btn-ghost sf-btn-sm"
            >
              Reconnect
            </button>
          </div>
        </div>

        {/* Metadata bar */}
        <div className="bg-[var(--panel)] border border-[var(--border)] rounded-[6px] px-4 py-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-4 gap-y-3">
          <div className="min-w-0">
            <div className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
              Commit
            </div>
            <div className="mt-0.5 font-mono-data text-[12px] text-[var(--text)] truncate">
              {deployment?.commitHash ? deployment.commitHash.slice(0, 7) : '—'}
            </div>
          </div>

          <div className="min-w-0">
            <div className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
              Branch
            </div>
            <div className="mt-0.5 font-mono-data text-[12px] text-[var(--text)] truncate">
              {deployment?.branch || '—'}
            </div>
          </div>

          <div className="min-w-0">
            <div className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
              Trigger / Author
            </div>
            <div className="mt-0.5 font-mono-data text-[12px] text-[var(--text)] truncate">
              {deployment?.author || deployment?.trigger || 'manual deploy'}
            </div>
          </div>

          <div className="min-w-0">
            <div className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
              Duration
            </div>
            <div className="mt-0.5 font-mono-data text-[12px] text-[var(--text)] tabular-nums">
              {deployment?.durationMs !== undefined
                ? formatDuration(deployment.durationMs)
                : '—'}
            </div>
          </div>

          <div className="min-w-0">
            <div className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
              Started
            </div>
            <div
              className="mt-0.5 font-mono-data text-[12px] text-[var(--text)] tabular-nums"
              title={formatAbsoluteTime(deployment?.createdAt)}
            >
              {formatRelativeTime(deployment?.createdAt)}
            </div>
          </div>

          <div className="min-w-0">
            <div className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
              Updated
            </div>
            <div
              className="mt-0.5 font-mono-data text-[12px] text-[var(--text)] tabular-nums"
              title={formatAbsoluteTime(deployment?.updatedAt || deployment?.finishedAt)}
            >
              {formatRelativeTime(deployment?.updatedAt || deployment?.finishedAt)}
            </div>
          </div>
        </div>

        {deployment?.commitMessage && (
          <div className="px-3 py-2 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] text-[13px] text-[var(--text)]">
            {deployment.commitMessage}
          </div>
        )}
      </header>

      {/* Main layout: phase blocks + terminal left, 280px engineer's proof rail right */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_280px] gap-5 items-start">
        <div className="space-y-3 min-w-0">
          {/* View mode toggle + notices */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 bg-[var(--panel)] border border-[var(--border)] rounded-[6px] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('phases')}
                className={[
                  'h-[26px] px-2.5 rounded-[4px] font-mono-data text-[11px] uppercase tracking-[0.04em] cursor-pointer transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-[var(--accent)]',
                  viewMode === 'phases'
                    ? 'bg-[var(--panel-hover)] text-[var(--text)] border border-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent',
                ].join(' ')}
              >
                Phase blocks
              </button>
              <button
                type="button"
                onClick={() => setViewMode('stream')}
                className={[
                  'h-[26px] px-2.5 rounded-[4px] font-mono-data text-[11px] uppercase tracking-[0.04em] cursor-pointer transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-[var(--accent)]',
                  viewMode === 'stream'
                    ? 'bg-[var(--panel-hover)] text-[var(--text)] border border-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text)] border border-transparent',
                ].join(' ')}
              >
                Full terminal
              </button>
            </div>

            <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
              {logs.length.toLocaleString()} lines · ring buffer 5,000 max
            </span>
          </div>

          {historyEndpointMissing && (
            <div className="px-3 py-2 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text-muted)]">
              not wired yet —{' '}
              <span className="text-[var(--text)]">
                GET /project/{id}/deployments/{depId}
              </span>{' '}
              is not exposed by the backend yet. Metadata reflects the live/cached
              project record and Socket.io stream.
            </div>
          )}

          {/* Fallback / history notice when finished and no logs emitted */}
          {isFinished && logs.length === 0 && (
            <div className="px-3 py-2.5 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text-muted)] space-y-1">
              <div className="text-[var(--text)]">
                deployment status is "{effectiveStatus}" — history fallback view.
              </div>
              <div>
                No buffered log lines were emitted via{' '}
                <span className="text-[var(--text)]">log:backlog</span>
                {serverMessage ? ` (socket welcome: "${serverMessage}")` : ''}.
                Redis pub/sub log persistence is not yet wired in BackEnd/.
              </div>
            </div>
          )}

          {viewMode === 'phases' ? (
            <PhaseBlocks
              deploymentId={`${id ?? 'proj'}-${depId ?? 'dep'}`}
              phases={phases}
              connectionState={connectionState}
              isLiveBuild={isLiveBuild}
              emptyPhaseMessage={
                isLiveBuild
                  ? 'waiting for log lines in this phase…'
                  : 'no historical log lines captured for this phase.'
              }
            />
          ) : (
            <LogTerminal
              logs={logs}
              title={`deployment/${depId} · live stream`}
              connectionState={connectionState}
              isLive={isLiveBuild}
              truncatedCount={truncatedCount}
              maxHeight={520}
              emptyMessage={
                isLiveBuild
                  ? 'waiting for log:backlog or log:line events from Socket.io…'
                  : `deployment finished with status "${effectiveStatus}". no log history returned by the server.`
              }
            />
          )}
        </div>

        {/* Right rail (280px): engineer's proof metadata panel */}
        <aside
          aria-label="Runtime metadata"
          className="bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-hidden xl:sticky xl:top-4"
        >
          <div className="px-3.5 py-2.5 border-b border-[var(--border)]">
            <h2 className="font-mono-data text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Runtime proof
            </h2>
          </div>

          <dl className="divide-y divide-[var(--border)]">
            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Caddy route
              </dt>
              <dd className="mt-1 flex items-center justify-between gap-2 min-w-0">
                {resolvedLiveUrl ? (
                  <a
                    href={resolvedLiveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-mono-data text-[12px] text-[var(--text)] hover:underline underline-offset-2 truncate"
                  >
                    <span className="truncate">{caddyRoute}</span>
                    <ExternalLinkIcon className="w-3 h-3 shrink-0" />
                  </a>
                ) : (
                  <span className="font-mono-data text-[12px] text-[var(--text-muted)]">
                    —
                  </span>
                )}
                {resolvedLiveUrl && (
                  <CopyButton
                    value={resolvedLiveUrl}
                    label="Copy"
                    ariaLabel="Copy Caddy route URL"
                    compact
                  />
                )}
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Container name
              </dt>
              <dd className="mt-1 font-mono-data text-[12px] text-[var(--text)] break-all">
                {containerName}
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Container ID
              </dt>
              <dd className="mt-1 font-mono-data text-[12px] text-[var(--text-muted)] break-all">
                {deployment?.containerId || project?.containerId || '—'}
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Internal port
              </dt>
              <dd className="mt-1 font-mono-data text-[12px] text-[var(--text)]">
                {internalPort}
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Docker network
              </dt>
              <dd className="mt-1 font-mono-data text-[12px] text-[var(--text)]">
                platform-net
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Root directory
              </dt>
              <dd className="mt-1 font-mono-data text-[12px] text-[var(--text)]">
                {project?.rootDirectory || '.'}
              </dd>
              <dd className="mt-0.5 font-mono-data text-[10px] text-[var(--text-faint)]">
                {formatRootPreview(project?.rootDirectory || '.')}
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Image tag
              </dt>
              <dd className="mt-1 font-mono-data text-[11px] text-[var(--text-muted)] break-all">
                {imageTag}
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Image size
              </dt>
              <dd className="mt-1 font-mono-data text-[12px] text-[var(--text-muted)]">
                —
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Start command
              </dt>
              <dd className="mt-1 font-mono-data text-[12px] text-[var(--text-muted)] break-all">
                {project?.startCommand || 'auto (railpack / dockerfile)'}
              </dd>
            </div>

            <div className="px-3.5 py-2.5">
              <dt className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                Socket room
              </dt>
              <dd className="mt-1 font-mono-data text-[11px] text-[var(--text-muted)] break-all">
                subscribe:build · {id || '—'}
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}

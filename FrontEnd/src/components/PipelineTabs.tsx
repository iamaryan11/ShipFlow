import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';

type StageId = 'source' | 'build' | 'container' | 'proxy' | 'logs';

interface TraceLine {
  tag: 'API' | 'QUEUE' | 'RAILPACK' | 'DOCKER' | 'CADDY' | 'SOCKET';
  text: string;
}

interface PipelineStage {
  id: StageId;
  index: string;
  label: string;
  title: string;
  statusLabel: string;
  statusTone: 'neutral' | 'warn' | 'success';
  summary: string;
  details: ReadonlyArray<{ key: string; value: string }>;
  sourceRef: string;
  terminalHeader: string;
  traceNote: string;
  lines: ReadonlyArray<TraceLine>;
}

const TAG_COLORS: Record<TraceLine['tag'], string> = {
  API: '#a3a3a3',
  QUEUE: '#f59e0b',
  RAILPACK: '#14b8a6',
  DOCKER: '#60a5fa',
  CADDY: '#22c55e',
  SOCKET: '#8f8f8f',
};

const PIPELINE_STAGES: ReadonlyArray<PipelineStage> = [
  {
    id: 'source',
    index: '01',
    label: 'Source',
    title: 'Validate, clone, and enqueue',
    statusLabel: 'implemented',
    statusTone: 'success',
    summary:
      'Authenticated requests hit POST /build/clone-repo behind a Redis sliding-window rate limiter. The backend checks project fields, normalizes rootDirectory so it cannot escape the repo root, clones the repository into a temporary workspace, and pushes a job to BullMQ.',
    details: [
      { key: 'Endpoint', value: 'POST /build/clone-repo' },
      { key: 'Queue', value: 'shipflow-deployments (BullMQ / Redis)' },
      { key: 'Path guard', value: 'resolvedRepoRoot boundary check' },
      { key: 'Env storage', value: 'aes-256-gcm (encrypted in MongoDB)' },
    ],
    sourceRef: 'BackEnd/src/routes/cloneRepoRoute.js',
    terminalHeader: 'ingest / queue trace',
    traceNote: 'illustrative trace',
    lines: [
      { tag: 'API', text: 'POST /build/clone-repo  repoUrl=https://github.com/org/api' },
      { tag: 'API', text: 'rootDirectory normalized -> ./apps/api (inside repo root)' },
      { tag: 'API', text: 'envVariables encrypted with aes-256-gcm before save' },
      { tag: 'QUEUE', text: 'enqueued job on shipflow-deployments (status: Queued)' },
    ],
  },
  {
    id: 'build',
    index: '02',
    label: 'Build',
    title: 'Dockerfile or zero-config Railpack',
    statusLabel: 'implemented',
    statusTone: 'success',
    summary:
      'A dedicated worker (concurrency: 1) picks up jobs from Redis. If a Dockerfile exists inside rootDirectory it builds directly via dockerode; otherwise it generates a plan with railpack prepare and runs docker buildx with the Railpack BuildKit frontend.',
    details: [
      { key: 'Worker', value: 'concurrency: 1 · graceful SIGTERM' },
      { key: 'Custom path', value: 'dockerode buildImage(tar.pack)' },
      { key: 'Zero-config', value: 'railpack prepare + buildx' },
      { key: 'Build secrets', value: '--secret id=KEY,env=KEY + sha256 hash' },
    ],
    sourceRef: 'BackEnd/src/Services/railpackBuilder.js',
    terminalHeader: 'build worker trace',
    traceNote: 'illustrative trace',
    lines: [
      { tag: 'QUEUE', text: 'picked up deployment job (concurrency=1)' },
      { tag: 'RAILPACK', text: 'analyzing repository and generating build plan...' },
      { tag: 'RAILPACK', text: 'railpack prepare --plan-out .shipflow-build/railpack-plan.json' },
      { tag: 'DOCKER', text: 'buildx build --secret id=PORT,env=PORT --load -t shipflow-api:<id>' },
    ],
  },
  {
    id: 'container',
    index: '03',
    label: 'Container',
    title: 'Isolated Docker runtime on platform-net',
    statusLabel: 'implemented',
    statusTone: 'success',
    summary:
      'Before launching the new revision, any previous container with the same name is removed. The new container joins the private platform-net bridge network under its container name alias, with fixed memory and privilege constraints. Temporary build files are deleted in finally.',
    details: [
      { key: 'Network', value: 'platform-net (internal DNS alias)' },
      { key: 'Memory cap', value: '512 MiB (HostConfig.Memory)' },
      { key: 'SecurityOpt', value: 'no-new-privileges' },
      { key: 'Restart policy', value: 'unless-stopped' },
    ],
    sourceRef: 'BackEnd/src/Controllers/dockerodeController.js',
    terminalHeader: 'container runtime trace',
    traceNote: 'illustrative trace',
    lines: [
      { tag: 'DOCKER', text: 'removed previous container instance: shipflow-<projectId>' },
      { tag: 'DOCKER', text: 'createContainer memory=512MiB securityOpt=no-new-privileges' },
      { tag: 'DOCKER', text: 'attached to bridge network platform-net (alias=containerName)' },
      { tag: 'DOCKER', text: 'cleaned up temp build directory and .shipflow-build' },
    ],
  },
  {
    id: 'proxy',
    index: '04',
    label: 'Proxy',
    title: 'Dynamic HTTPS routing via Caddy admin API',
    statusLabel: 'implemented',
    statusTone: 'success',
    summary:
      'Once the container starts, shipFlow posts a reverse_proxy route to Caddy on :2019 at index 0 so the specific subdomain matches ahead of the *.shipflow.in wildcard 404 fallback. TLS certificates are issued via Caddy on-demand internal PKI.',
    details: [
      { key: 'Admin API', value: 'http://localhost:2019 (configurable)' },
      { key: 'Route order', value: 'inserted at routes/0 (before fallback)' },
      { key: 'Upstream', value: '<containerName>:<internalPort>' },
      { key: 'TLS issuer', value: 'internal PKI (on_demand: true)' },
    ],
    sourceRef: 'BackEnd/src/Services/caddyService.js',
    terminalHeader: 'caddy admin trace',
    traceNote: 'illustrative trace',
    lines: [
      { tag: 'CADDY', text: 'DELETE /id/api.shipflow.in (clear stale route if present)' },
      { tag: 'CADDY', text: 'POST /config/apps/http/servers/srv0/routes/0' },
      { tag: 'CADDY', text: 'route https://api.shipflow.in -> shipflow-<projectId>:8000' },
      { tag: 'CADDY', text: 'status updated -> Ready' },
    ],
  },
  {
    id: 'logs',
    index: '05',
    label: 'Logs',
    title: 'Socket.io terminal contract (bridge in progress)',
    statusLabel: 'client ready · worker bridge pending',
    statusTone: 'warn',
    summary:
      'The frontend ships a virtualized-ready terminal view and subscribes to subscribe:build, log:backlog, log:line, and build:status events. Socket.io is mounted on the API server; wiring the background build worker through Redis Pub/Sub into those rooms is not yet complete.',
    details: [
      { key: 'Room events', value: 'subscribe:build / unsubscribe:build' },
      { key: 'Log events', value: 'log:backlog · log:line · build:status' },
      { key: 'Frontend state', value: 'implemented in console UI' },
      { key: 'Backend bridge', value: 'worker -> Redis Pub/Sub pending' },
    ],
    sourceRef: 'BackEnd/src/index.js + FrontEnd/GEMINI.md',
    terminalHeader: 'socket.io contract preview',
    traceNote: 'contract shape only',
    lines: [
      { tag: 'SOCKET', text: "emit  'subscribe:build'    { projectId }" },
      { tag: 'SOCKET', text: "on    'log:backlog'        LogEntry[] (planned from Redis)" },
      { tag: 'SOCKET', text: "on    'log:line'           { projectId, line, stream, timestamp }" },
      { tag: 'SOCKET', text: "on    'build:status'       { projectId, status, liveUrl }" },
    ],
  },
];

const STATUS_DOT_COLOR: Record<PipelineStage['statusTone'], string> = {
  neutral: 'var(--text-muted)',
  warn: 'var(--warn)',
  success: 'var(--success)',
};

export function PipelineTabs() {
  const [activeIndex, setActiveIndex] = useState(0);
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });

  const measureIndicator = useCallback((index: number) => {
    const btn = tabRefs.current[index];
    if (!btn) return;
    setIndicator({
      left: btn.offsetLeft,
      width: btn.offsetWidth,
    });
  }, []);

  useLayoutEffect(() => {
    measureIndicator(activeIndex);
  }, [activeIndex, measureIndicator]);

  useEffect(() => {
    const handleResize = () => measureIndicator(activeIndex);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [activeIndex, measureIndicator]);

  const selectStage = useCallback((nextIndex: number, shouldFocus: boolean) => {
    setActiveIndex(nextIndex);
    const btn = tabRefs.current[nextIndex];
    if (btn) {
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (shouldFocus) btn.focus();
    }
  }, []);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = PIPELINE_STAGES.length;
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      selectStage((index + 1) % count, true);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      selectStage((index - 1 + count) % count, true);
    } else if (event.key === 'Home') {
      event.preventDefault();
      selectStage(0, true);
    } else if (event.key === 'End') {
      event.preventDefault();
      selectStage(count - 1, true);
    }
  };

  return (
    <div className="border border-[var(--border)] rounded-[6px] bg-[var(--panel)] overflow-hidden">
      <div
        ref={tablistRef}
        role="tablist"
        aria-label="Deployment pipeline stages"
        className="relative flex overflow-x-auto border-b border-[var(--border)] bg-[#0f0f0f]"
      >
        {PIPELINE_STAGES.map((stage, index) => {
          const isSelected = index === activeIndex;
          return (
            <button
              key={stage.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`pipeline-tab-${stage.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => selectStage(index, false)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={`sf-tab-btn relative flex-none inline-flex items-center gap-2 h-11 px-4 font-mono-data text-[11px] uppercase tracking-[0.08em] whitespace-nowrap cursor-pointer transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-2 ${
                isSelected
                  ? 'text-[var(--text)] bg-[var(--panel)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)]'
              }`}
            >
              <span
                className={
                  isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-faint)]'
                }
              >
                {stage.index}
              </span>
              <span>{stage.label}</span>
            </button>
          );
        })}

        <span
          aria-hidden="true"
          className="sf-tab-indicator"
          style={{
            width: `${indicator.width}px`,
            transform: `translateX(${indicator.left}px)`,
          }}
        />
      </div>

      {PIPELINE_STAGES.map((stage, index) => {
        const isSelected = index === activeIndex;
        return (
          <div
            key={stage.id}
            role="tabpanel"
            id={`pipeline-panel-${stage.id}`}
            aria-labelledby={`pipeline-tab-${stage.id}`}
            hidden={!isSelected}
            tabIndex={isSelected ? 0 : -1}
            className="focus-visible:outline-1 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="lg:col-span-6 p-5 border-b lg:border-b-0 lg:border-r border-[var(--border)] flex flex-col justify-between gap-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="font-mono-data text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      Stage {stage.index} / 05
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-[var(--border)] rounded-[4px] font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-[1px]"
                        style={{ backgroundColor: STATUS_DOT_COLOR[stage.statusTone] }}
                      />
                      {stage.statusLabel}
                    </span>
                  </div>

                  <h3 className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text)]">
                    {stage.title}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-[var(--text-muted)]">
                    {stage.summary}
                  </p>
                </div>

                <dl className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                  {stage.details.map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2"
                    >
                      <dt className="font-mono-data text-[11px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                        {item.key}
                      </dt>
                      <dd className="font-mono-data text-[12px] text-[var(--text)]">
                        {item.value}
                      </dd>
                    </div>
                  ))}
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 pt-2">
                    <dt className="font-mono-data text-[11px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                      Source
                    </dt>
                    <dd className="font-mono-data text-[11px] text-[var(--text-muted)]">
                      {stage.sourceRef}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="lg:col-span-6 bg-[#0d0d0d] flex flex-col">
                <div className="flex items-center justify-between gap-3 h-9 px-3 border-b border-[var(--border)] bg-[#111111]">
                  <span className="font-mono-data text-[11px] text-[var(--text-muted)]">
                    {stage.terminalHeader}
                  </span>
                  <span className="font-mono-data text-[10px] uppercase tracking-[0.06em] text-[var(--text-faint)]">
                    {stage.traceNote}
                  </span>
                </div>

                <div
                  className="flex-1 p-4 font-mono-data text-[12px] leading-[1.65] overflow-x-auto"
                  role="region"
                  aria-label={`${stage.label} trace output`}
                >
                  <ol className="space-y-1">
                    {stage.lines.map((line, lineIdx) => (
                      <li key={`${stage.id}-${lineIdx}`} className="flex items-start gap-3">
                        <span
                          aria-hidden="true"
                          className="w-4 shrink-0 text-right select-none text-[var(--text-faint)]"
                        >
                          {lineIdx + 1}
                        </span>
                        <span
                          className="shrink-0 w-[74px]"
                          style={{ color: TAG_COLORS[line.tag] }}
                        >
                          [{line.tag}]
                        </span>
                        <span className="text-[var(--text)] whitespace-pre">
                          {line.text}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="h-9 px-3 border-t border-[var(--border)] flex items-center justify-between font-mono-data text-[11px] text-[var(--text-faint)]">
                  <span>{stage.id === 'logs' ? 'bridge: pending' : 'mode: illustrative'}</span>
                  <span>static sample — not live telemetry</span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

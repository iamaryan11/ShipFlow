import type { BuildPhaseKey, DeploymentStatus, LogEntry } from '../types/shipflow';

export const LOG_RING_BUFFER_LIMIT = 5000;

export type LogSourceTag = 'RAILPACK' | 'DOCKER' | 'CADDY' | 'SYSTEM';

export interface IndexedLogEntry extends LogEntry {
  seq: number;
  phase: BuildPhaseKey;
  sourceTag: LogSourceTag;
  isError: boolean;
  timestampMs: number;
}

export interface PhaseDefinition {
  key: BuildPhaseKey;
  label: string;
  command: string;
}

export const BUILD_PHASES: PhaseDefinition[] = [
  { key: 'CLONE', label: 'CLONE', command: 'git clone' },
  { key: 'DETECT', label: 'DETECT', command: 'railpack detect' },
  { key: 'BUILD', label: 'BUILD', command: 'railpack build' },
  { key: 'DEPLOY', label: 'DEPLOY', command: 'docker run' },
  { key: 'PROXY', label: 'PROXY', command: 'caddy route' },
];

export type PhaseStatus = 'pending' | 'active' | 'complete' | 'failed';

export interface DerivedPhaseState {
  key: BuildPhaseKey;
  label: string;
  command: string;
  status: PhaseStatus;
  logs: IndexedLogEntry[];
  durationMs: number | null;
}

/**
 * Fixed 4-color source tag map (muted monochrome/slate tones so teal #14b8a6
 * remains strictly reserved for primary CTA, active indicator, focus ring, and
 * live dot).
 */
export const SOURCE_TAG_STYLES: Record<
  LogSourceTag,
  { label: string; color: string; bg: string; border: string }
> = {
  RAILPACK: {
    label: '[RAILPACK]',
    color: '#d4d4d8',
    bg: 'rgba(212, 212, 216, 0.08)',
    border: 'rgba(212, 212, 216, 0.22)',
  },
  DOCKER: {
    label: '[DOCKER]',
    color: '#94a3b8',
    bg: 'rgba(148, 163, 184, 0.10)',
    border: 'rgba(148, 163, 184, 0.24)',
  },
  CADDY: {
    label: '[CADDY]',
    color: '#b8b2a8',
    bg: 'rgba(184, 178, 168, 0.10)',
    border: 'rgba(184, 178, 168, 0.24)',
  },
  SYSTEM: {
    label: '[SYSTEM]',
    color: '#8f8f8f',
    bg: 'rgba(143, 143, 143, 0.08)',
    border: 'rgba(143, 143, 143, 0.20)',
  },
};

export function parseTimestampMs(timestamp: string | undefined): number {
  if (!timestamp) return 0;
  const parsed = Date.parse(timestamp);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function formatLogTime(timestamp: string | undefined): string {
  if (!timestamp) return '--:--:--';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  return date.toLocaleTimeString(undefined, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || Number.isNaN(ms) || ms < 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const totalSeconds = ms / 1000;
  if (totalSeconds < 60) {
    return `${totalSeconds.toFixed(totalSeconds < 10 ? 1 : 0)}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  if (minutes < 60) {
    return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const remMinutes = minutes % 60;
  return `${hours}h ${remMinutes}m`;
}

export function detectSourceTag(entry: LogEntry): LogSourceTag {
  const lower = entry.line.toLowerCase();
  if (lower.includes('[caddy]') || lower.includes('caddy') || lower.includes('reverse proxy')) {
    return 'CADDY';
  }
  if (
    lower.includes('[railpack]') ||
    lower.includes('railpack') ||
    lower.includes('buildkit') ||
    lower.includes('buildx')
  ) {
    return 'RAILPACK';
  }
  if (
    lower.includes('[docker]') ||
    lower.includes('docker') ||
    lower.includes('container') ||
    lower.includes('dockerfile') ||
    lower.includes('image ')
  ) {
    return 'DOCKER';
  }
  return 'SYSTEM';
}

export function detectErrorLine(entry: LogEntry): boolean {
  if (entry.stream === 'stderr') return true;
  const lower = entry.line.toLowerCase();
  return (
    lower.includes('error:') ||
    lower.includes('failed') ||
    lower.includes('crashed') ||
    lower.includes('exited with code') ||
    lower.includes('unable to decrypt') ||
    lower.includes('critical pipeline failure')
  );
}

/**
 * Classify a log line into one of the 5 Warp-style build phases based on actual
 * BackEnd log strings (gitRepoController, railpackBuilder, dockerodeController, caddyService).
 */
export function classifyLogPhase(line: string, fallback: BuildPhaseKey = 'BUILD'): BuildPhaseKey {
  const lower = line.toLowerCase();

  if (
    lower.includes('caddy') ||
    lower.includes('reverse proxy') ||
    lower.includes('proxy routing') ||
    lower.includes('live url:') ||
    lower.includes('https://')
  ) {
    return 'PROXY';
  }

  if (
    lower.includes('creating container') ||
    lower.includes('removed previous container') ||
    lower.includes('preparing container') ||
    lower.includes('container [') ||
    lower.includes('started internally') ||
    lower.includes('docker run')
  ) {
    return 'DEPLOY';
  }

  if (
    lower.includes('auto-detected') ||
    lower.includes('custom dockerfile detected') ||
    lower.includes('no dockerfile found') ||
    lower.includes('analyzing repository') ||
    lower.includes('detected providers') ||
    lower.includes('railpack detect')
  ) {
    return 'DETECT';
  }

  if (
    lower.includes('clone successful') ||
    lower.includes('git clone') ||
    lower.includes('cloning') ||
    lower.includes('assigned isolated build path')
  ) {
    return 'CLONE';
  }

  if (
    lower.includes('railpack') ||
    lower.includes('buildx') ||
    lower.includes('buildkit') ||
    lower.includes('building image') ||
    lower.includes('successfully built image') ||
    lower.includes('oci image') ||
    lower.includes('[build]')
  ) {
    return 'BUILD';
  }

  return fallback;
}

export function indexLogEntry(
  entry: LogEntry,
  seq: number,
  previousPhase: BuildPhaseKey = 'CLONE'
): IndexedLogEntry {
  const phase = classifyLogPhase(entry.line, previousPhase);
  return {
    ...entry,
    seq,
    phase,
    sourceTag: detectSourceTag(entry),
    isError: detectErrorLine(entry),
    timestampMs: parseTimestampMs(entry.timestamp),
  };
}

export function getLogFingerprint(entry: LogEntry): string {
  return `${entry.timestamp}|${entry.stream}|${entry.line}`;
}

/**
 * Derive monotonic, non-duplicated phase blocks from real logs + current status.
 * Never fabricates durations — only measures first→last timestamp within a phase.
 */
export function derivePhaseStates(
  logs: IndexedLogEntry[],
  deploymentStatus: DeploymentStatus
): DerivedPhaseState[] {
  const buckets: Record<BuildPhaseKey, IndexedLogEntry[]> = {
    CLONE: [],
    DETECT: [],
    BUILD: [],
    DEPLOY: [],
    PROXY: [],
  };

  for (const entry of logs) {
    buckets[entry.phase].push(entry);
  }

  const activePhaseByStatus: Record<DeploymentStatus, BuildPhaseKey | null> = {
    Idle: null,
    Queued: 'CLONE',
    Building: 'BUILD',
    Deploying: 'DEPLOY',
    'Reverse Proxy in progress': 'PROXY',
    Ready: null,
    Failed: null,
    Stopped: null,
  };

  const activeKey = activePhaseByStatus[deploymentStatus];
  const activeIndex = activeKey
    ? BUILD_PHASES.findIndex((phase) => phase.key === activeKey)
    : -1;

  // Determine last phase that had logs or an error
  let lastPopulatedIndex = -1;
  let lastErrorIndex = -1;
  BUILD_PHASES.forEach((phase, index) => {
    const items = buckets[phase.key];
    if (items.length > 0) {
      lastPopulatedIndex = index;
      if (items.some((item) => item.isError)) {
        lastErrorIndex = index;
      }
    }
  });

  const failedIndex =
    deploymentStatus === 'Failed'
      ? lastErrorIndex >= 0
        ? lastErrorIndex
        : lastPopulatedIndex >= 0
          ? lastPopulatedIndex
          : 2
      : -1;

  return BUILD_PHASES.map((phase, index) => {
    const phaseLogs = buckets[phase.key];
    let durationMs: number | null = null;
    if (phaseLogs.length >= 2) {
      const first = phaseLogs[0].timestampMs;
      const last = phaseLogs[phaseLogs.length - 1].timestampMs;
      if (first > 0 && last >= first) {
        durationMs = last - first;
      }
    }

    let status: PhaseStatus = 'pending';

    if (deploymentStatus === 'Ready') {
      status = 'complete';
    } else if (deploymentStatus === 'Failed') {
      if (index < failedIndex) status = 'complete';
      else if (index === failedIndex) status = 'failed';
      else status = 'pending';
    } else if (activeIndex >= 0) {
      if (index < activeIndex || (index < lastPopulatedIndex && phaseLogs.length > 0)) {
        status = 'complete';
      } else if (index === activeIndex) {
        status = 'active';
      } else if (phaseLogs.length > 0) {
        status = 'active';
      } else {
        status = 'pending';
      }
    } else if (deploymentStatus === 'Stopped' || deploymentStatus === 'Idle') {
      status = phaseLogs.length > 0 ? 'complete' : 'pending';
    }

    return {
      ...phase,
      status,
      logs: phaseLogs,
      durationMs,
    };
  });
}

export function formatLogsAsPlainText(logs: IndexedLogEntry[]): string {
  return logs
    .map((entry) => {
      const ts = formatLogTime(entry.timestamp);
      return `${ts} [${entry.sourceTag}] ${entry.line}`;
    })
    .join('\n');
}

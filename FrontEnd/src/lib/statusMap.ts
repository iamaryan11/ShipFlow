import type { DeploymentStatus } from '../types/shipflow';

export interface StatusMeta {
  label: string;
  color: string;
  bg: string;
  border: string;
  pulse: boolean;
  group: 'ready' | 'building' | 'failed' | 'stopped';
}

/**
 * Central 8-state status map matching BackEnd/src/models/project.js and
 * shipflow-ui tokens:
 * - success: #22c55e (Ready)
 * - building/queued: #f59e0b (Queued, Building, Deploying, Reverse Proxy in progress)
 * - failed: #ef4444 (Failed)
 * - idle/stopped: #8f8f8f (Idle, Stopped)
 *
 * Pulse is enabled ONLY while actively Building / Deploying / Reverse Proxy in progress.
 */
export const STATUS_MAP: Record<DeploymentStatus, StatusMeta> = {
  Idle: {
    label: 'Idle',
    color: 'var(--text-muted)',
    bg: 'rgba(143, 143, 143, 0.12)',
    border: 'rgba(143, 143, 143, 0.30)',
    pulse: false,
    group: 'stopped',
  },
  Queued: {
    label: 'Queued',
    color: 'var(--warn)',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.30)',
    pulse: false,
    group: 'building',
  },
  Building: {
    label: 'Building',
    color: 'var(--warn)',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.30)',
    pulse: true,
    group: 'building',
  },
  Deploying: {
    label: 'Deploying',
    color: 'var(--warn)',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.30)',
    pulse: true,
    group: 'building',
  },
  'Reverse Proxy in progress': {
    label: 'Reverse Proxy in progress',
    color: 'var(--warn)',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.30)',
    pulse: true,
    group: 'building',
  },
  Ready: {
    label: 'Ready',
    color: 'var(--success)',
    bg: 'rgba(34, 197, 94, 0.12)',
    border: 'rgba(34, 197, 94, 0.30)',
    pulse: false,
    group: 'ready',
  },
  Failed: {
    label: 'Failed',
    color: 'var(--danger)',
    bg: 'rgba(239, 68, 68, 0.12)',
    border: 'rgba(239, 68, 68, 0.30)',
    pulse: false,
    group: 'failed',
  },
  Stopped: {
    label: 'Stopped',
    color: 'var(--text-muted)',
    bg: 'rgba(143, 143, 143, 0.12)',
    border: 'rgba(143, 143, 143, 0.30)',
    pulse: false,
    group: 'stopped',
  },
};

/**
 * Normalize backend status strings safely to the exact 8-state DeploymentStatus.
 * Handles the minor 'Queue' typo present in BackEnd/src/Controllers/gitRepoController.js.
 */
export function normalizeDeploymentStatus(raw: string | undefined): DeploymentStatus {
  if (!raw) return 'Idle';
  if (raw === 'Queue') return 'Queued';
  if (raw in STATUS_MAP) {
    return raw as DeploymentStatus;
  }
  return 'Idle';
}

export function getStatusMeta(status: string | undefined): StatusMeta {
  return STATUS_MAP[normalizeDeploymentStatus(status)];
}

/**
 * Format an ISO timestamp as relative time ("2m ago", "3h ago", "4d ago").
 */
export function formatRelativeTime(isoDate: string | undefined): string {
  if (!isoDate) return '—';
  const date = new Date(isoDate);
  const time = date.getTime();
  if (Number.isNaN(time)) return '—';

  const diffSeconds = Math.floor((Date.now() - time) / 1000);
  if (diffSeconds < 5) return 'just now';
  if (diffSeconds < 60) return `${diffSeconds}s ago`;

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) return `${diffMonths}mo ago`;

  const diffYears = Math.floor(diffMonths / 12);
  return `${diffYears}y ago`;
}

export function formatAbsoluteTime(isoDate: string | undefined): string {
  if (!isoDate) return '';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Mirror BackEnd/src/Controllers/gitRepoController.js rootDirectory sanitization
 * so the UI displays a truthful live preview: "building from /<path>".
 */
export function sanitizeRootDirectory(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '.') return '.';

  const segments = trimmed
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment.length > 0 && segment !== '.');

  const safeSegments: string[] = [];
  for (const segment of segments) {
    if (segment === '..') {
      if (safeSegments.length > 0) safeSegments.pop();
    } else {
      safeSegments.push(segment);
    }
  }

  return safeSegments.length === 0 ? '.' : safeSegments.join('/');
}

export function formatRootPreview(raw: string): string {
  const normalized = sanitizeRootDirectory(raw);
  return normalized === '.' ? 'building from /' : `building from /${normalized}`;
}

/**
 * Extract compact "owner/repo" display text from a GitHub repository URL.
 */
export function formatRepoSlug(repoUrl: string): string {
  const cleaned = repoUrl.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  const match = cleaned.match(/github\.com[:/]([^/]+\/[^/]+)$/i);
  if (match) return match[1];
  return cleaned.replace(/^https?:\/\//i, '');
}

/**
 * Slugify project name to match BackEnd/src/configs/sharedVarsController.js getPaths().
 */
export function toFolderSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getLiveUrl(subdomain: string, explicitLiveUrl?: string): string {
  if (explicitLiveUrl && explicitLiveUrl.trim().length > 0) {
    return explicitLiveUrl.trim();
  }
  return `https://${subdomain.toLowerCase().trim()}.shipflow.in`;
}

import type { Project } from '../types/shipflow';
import { normalizeDeploymentStatus } from './statusMap';

const CACHE_KEY_PREFIX = 'shipflow.projects.session.';

/**
 * Non-secret project metadata cached after a real POST /build/clone-repo 202 response.
 * Env variable values are intentionally NEVER persisted to localStorage.
 */
function getStorageKey(userId: string): string {
  return `${CACHE_KEY_PREFIX}${userId}`;
}

function isValidCachedProject(value: unknown): value is Project {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Project>;
  return (
    typeof candidate._id === 'string' &&
    candidate._id.length > 0 &&
    typeof candidate.name === 'string' &&
    typeof candidate.repoUrl === 'string' &&
    typeof candidate.subdomain === 'string'
  );
}

export function readCachedProjects(userId: string | undefined): Project[] {
  if (!userId || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidCachedProject)
      .map((project) => ({
        ...project,
        status: normalizeDeploymentStatus(project.status),
        envVariables: [],
        rootDirectory: project.rootDirectory || '.',
        internalPort: project.internalPort || '8000',
        startCommand: project.startCommand || '',
      }));
  } catch {
    return [];
  }
}

export function saveCachedProject(
  userId: string | undefined,
  project: Project
): void {
  if (!userId || typeof window === 'undefined') return;
  try {
    const sanitized: Project = {
      ...project,
      status: normalizeDeploymentStatus(project.status),
      envVariables: [],
    };
    const existing = readCachedProjects(userId).filter(
      (item) => item._id !== sanitized._id
    );
    window.localStorage.setItem(
      getStorageKey(userId),
      JSON.stringify([sanitized, ...existing])
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

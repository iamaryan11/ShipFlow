import axios, { isAxiosError } from 'axios';
import type {
  ApiErrorResponse,
  AuthResponse,
  DeleteProjectResponse,
  DeploymentRecord,
  DeployProjectPayload,
  DeployProjectResponse,
  EnvVariable,
  LifecycleActionResponse,
  LoginPayload,
  Project,
  RedeployProjectResponse,
  RegisterPayload,
  StartProjectResponse,
  UpdateProjectPayload,
} from '../types/shipflow';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_BASE_URL;

/**
 * Shared Axios client.
 * `withCredentials: true` is required because BackEnd/src/middlewares/userMiddleware.js
 * reads the JWT from the `token` cookie.
 */
export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

/** Extract a readable message from backend `{ error }` or `{ message }` payloads. */
export function getApiErrorMessage(error: unknown): string {
  if (isAxiosError<ApiErrorResponse | string>(error)) {
    const data = error.response?.data;
    if (typeof data === 'string' && data.trim().length > 0) {
      return data;
    }
    if (data && typeof data === 'object') {
      if (data.error) return data.error;
      if (data.message) return data.message;
    }
    return error.message || 'Request failed';
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred';
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

/** GET / */
export async function checkHealth(): Promise<string> {
  const { data } = await apiClient.get<string>('/');
  return data;
}

// ---------------------------------------------------------------------------
// Auth & Onboarding (BackEnd/src/routes/onBoardUser.js & authRouter.js)
// ---------------------------------------------------------------------------

/** POST /user/onboard-user */
export async function registerUser(
  payload: RegisterPayload
): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>(
    '/user/onboard-user',
    payload
  );
  return data;
}

/** POST /user/login */
export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await apiClient.post<AuthResponse>('/user/login', payload);
  return data;
}

/** POST /user/logout */
export async function logoutUser(): Promise<string> {
  const { data } = await apiClient.post<string>('/user/logout');
  return data;
}

// ---------------------------------------------------------------------------
// Projects & Builds (BackEnd/src/routes/cloneRepoRoute.js)
// ---------------------------------------------------------------------------

/**
 * GET /project — list authenticated user's projects.
 * NOTE: BackEnd/src/routes/ currently does not expose a project listing route;
 * callers should handle HTTP 404 distinctly from transport/server errors.
 */
export async function listProjects(): Promise<Project[]> {
  const { data } = await apiClient.get<
    Project[] | { projects?: Project[]; data?: Project[] }
  >('/project');

  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    if (Array.isArray(data.projects)) return data.projects;
    if (Array.isArray(data.data)) return data.data;
  }
  return [];
}

/** POST /build/clone-repo */
export async function deployProject(
  payload: DeployProjectPayload
): Promise<DeployProjectResponse> {
  const { data } = await apiClient.post<DeployProjectResponse>(
    '/build/clone-repo',
    payload
  );
  return data;
}

// ---------------------------------------------------------------------------
// Container Lifecycle (BackEnd/src/routes/projectLifecycleRoute.js)
// ---------------------------------------------------------------------------

/** POST /project/:projectId/stop */
export async function stopProject(
  projectId: string
): Promise<LifecycleActionResponse> {
  const { data } = await apiClient.post<LifecycleActionResponse>(
    `/project/${encodeURIComponent(projectId)}/stop`
  );
  return data;
}

/** POST /project/:projectId/start */
export async function startProject(
  projectId: string
): Promise<StartProjectResponse> {
  const { data } = await apiClient.post<StartProjectResponse>(
    `/project/${encodeURIComponent(projectId)}/start`
  );
  return data;
}

/** POST /project/:projectId/restart */
export async function restartProject(
  projectId: string
): Promise<LifecycleActionResponse> {
  const { data } = await apiClient.post<LifecycleActionResponse>(
    `/project/${encodeURIComponent(projectId)}/restart`
  );
  return data;
}

/** DELETE /project/:projectId */
export async function deleteProject(
  projectId: string
): Promise<DeleteProjectResponse> {
  const { data } = await apiClient.delete<DeleteProjectResponse>(
    `/project/${encodeURIComponent(projectId)}`
  );
  return data;
}

/**
 * GET /project/:projectId — fetch a single project.
 * NOTE: BackEnd/src/routes/projectLifecycleRoute.js does not expose this route yet;
 * callers should handle HTTP 404 distinctly and fall back to session cache.
 */
export async function getProject(projectId: string): Promise<Project> {
  const { data } = await apiClient.get<Project | { project?: Project; data?: Project }>(
    `/project/${encodeURIComponent(projectId)}`
  );
  if (data && typeof data === 'object') {
    if ('project' in data && data.project) return data.project;
    if ('data' in data && data.data) return data.data;
  }
  return data as Project;
}

/**
 * PATCH /project/:projectId — update safe project settings.
 * NOTE: BackEnd/src/routes/projectLifecycleRoute.js does not expose this route yet.
 */
export async function updateProject(
  projectId: string,
  payload: UpdateProjectPayload
): Promise<Project> {
  const { data } = await apiClient.patch<Project | { project?: Project }>(
    `/project/${encodeURIComponent(projectId)}`,
    payload
  );
  if (data && typeof data === 'object' && 'project' in data && data.project) {
    return data.project;
  }
  return data as Project;
}

/**
 * PATCH /project/:projectId/env — replace project environment variables.
 * NOTE: BackEnd/src/routes/projectLifecycleRoute.js does not expose this route yet.
 */
export async function updateProjectEnv(
  projectId: string,
  envVariables: EnvVariable[]
): Promise<{ success: boolean; envVariables?: EnvVariable[]; message?: string }> {
  const { data } = await apiClient.patch<{
    success: boolean;
    envVariables?: EnvVariable[];
    message?: string;
  }>(`/project/${encodeURIComponent(projectId)}/env`, { envVariables });
  return data;
}

/**
 * POST /project/:projectId/redeploy — trigger a fresh build for an existing project.
 * NOTE: BackEnd/src/routes/projectLifecycleRoute.js does not expose this route yet.
 */
export async function redeployProject(
  projectId: string
): Promise<RedeployProjectResponse> {
  const { data } = await apiClient.post<RedeployProjectResponse>(
    `/project/${encodeURIComponent(projectId)}/redeploy`
  );
  return data;
}

/**
 * GET /project/:projectId/deployments — list project deployment history.
 * NOTE: BackEnd/src/routes/ currently has no deployment history model/route.
 */
export async function listDeployments(
  projectId: string
): Promise<DeploymentRecord[]> {
  const { data } = await apiClient.get<
    DeploymentRecord[] | { deployments?: DeploymentRecord[]; data?: DeploymentRecord[] }
  >(`/project/${encodeURIComponent(projectId)}/deployments`);

  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    if (Array.isArray(data.deployments)) return data.deployments;
    if (Array.isArray(data.data)) return data.data;
  }
  return [];
}

/**
 * GET /project/:projectId/deployments/:depId — fetch a single deployment record.
 * NOTE: BackEnd/src/routes/ currently has no deployment history model/route.
 */
export async function getDeployment(
  projectId: string,
  depId: string
): Promise<DeploymentRecord> {
  const { data } = await apiClient.get<
    DeploymentRecord | { deployment?: DeploymentRecord; data?: DeploymentRecord }
  >(
    `/project/${encodeURIComponent(projectId)}/deployments/${encodeURIComponent(depId)}`
  );
  if (data && typeof data === 'object') {
    if ('deployment' in data && data.deployment) return data.deployment;
    if ('data' in data && data.data) return data.data;
  }
  return data as DeploymentRecord;
}

import axios, { isAxiosError } from 'axios';
import type {
  ApiErrorResponse,
  AuthResponse,
  DeleteProjectResponse,
  DeployProjectPayload,
  DeployProjectResponse,
  LifecycleActionResponse,
  LoginPayload,
  RegisterPayload,
  StartProjectResponse,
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
// Builds / Deployments (BackEnd/src/routes/cloneRepoRoute.js)
// ---------------------------------------------------------------------------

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

/**
 * Exact 8-state deployment lifecycle status enum matching BackEnd/src/models/project.js
 * and FrontEnd/GEMINI.md.
 */
export const DEPLOYMENT_STATUSES = [
  'Idle',
  'Queued',
  'Building',
  'Deploying',
  'Reverse Proxy in progress',
  'Ready',
  'Failed',
  'Stopped',
] as const;

export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];

/** User roles from BackEnd/src/models/user.js */
export type UserPursuit = 'normalUser' | 'shipFlowAdmin';

/** Subscription tiers from BackEnd/src/models/user.js */
export type UserTier = 'PLAYGROUND' | 'FORGE' | 'TITAN';

/** Subscription statuses from BackEnd/src/models/user.js */
export type SubscriptionStatus = 'ACTIVE' | 'CANCELLED';

export interface Subscription {
  status: SubscriptionStatus;
  startedAt?: string;
  endsAt?: string;
}

/** Full User schema matching BackEnd/src/models/user.js (password excluded) */
export interface User {
  _id: string;
  userName: string;
  emailId: string;
  pursuit: UserPursuit;
  tier: UserTier;
  subscription: Subscription;
  createdAt?: string;
  updatedAt?: string;
}

/** Subset returned by POST /user/onboard-user and POST /user/login */
export type AuthUser = Pick<User, '_id' | 'userName' | 'emailId' | 'pursuit'>;

/** Environment variable entry matching projectSchema.envVariables */
export interface EnvVariable {
  key: string;
  value: string;
}

/** Project schema matching BackEnd/src/models/project.js */
export interface Project {
  _id: string;
  name: string;
  repoUrl: string;
  subdomain: string;
  port?: number;
  containerId?: string;
  containerName?: string;
  status: DeploymentStatus;
  envVariables: EnvVariable[];
  internalPort: string;
  liveUrl?: string;
  owner?: string;
  rootDirectory: string;
  startCommand: string;
  createdAt?: string;
  updatedAt?: string;
}

// ---------------------------------------------------------------------------
// Socket.io real-time build log contracts (FrontEnd/GEMINI.md)
// ---------------------------------------------------------------------------

export type LogStream = 'stdout' | 'stderr' | 'system';

export interface LogEntry {
  projectId?: string;
  line: string;
  stream: LogStream;
  timestamp: string;
}

export interface SubscribeBuildPayload {
  projectId: string;
}

export interface LogLinePayload {
  projectId: string;
  line: string;
  stream: LogStream;
  timestamp: string;
}

export interface BuildStatusPayload {
  projectId: string;
  status: DeploymentStatus;
  liveUrl?: string;
}

export interface ClientToServerEvents {
  'subscribe:build': (payload: SubscribeBuildPayload) => void;
  'unsubscribe:build': (payload: SubscribeBuildPayload) => void;
}

export interface ServerToClientEvents {
  /** Initial Redis-buffered log backlog sent after subscribing */
  'log:backlog': (logs: LogEntry[]) => void;
  /** Incremental build log line */
  'log:line': (payload: LogLinePayload) => void;
  /** Real-time deployment status and live URL update */
  'build:status': (payload: BuildStatusPayload) => void;
  /** Initial welcome event currently emitted by BackEnd/src/index.js */
  status: (message: string) => void;
}

// ---------------------------------------------------------------------------
// API request & response DTOs matching BackEnd/src/routes/ & Controllers/
// ---------------------------------------------------------------------------

export interface RegisterPayload {
  userName: string;
  emailId: string;
  password: string;
}

export interface LoginPayload {
  emailId: string;
  password: string;
}

export interface AuthResponse {
  user: AuthUser;
  message: string;
}

/**
 * Payload for POST /build/clone-repo
 * (sharedVarsController.js reads `folderName`, cloneRepo reads `name`, `repoUrl`,
 * `subdomain`, `rootDirectory`, and `envVariables`).
 */
export interface DeployProjectPayload {
  name: string;
  folderName?: string;
  repoUrl: string;
  subdomain: string;
  rootDirectory?: string;
  envVariables?: EnvVariable[];
}

/**
 * 202 response from BackEnd/src/Controllers/dockerHelper.js.
 */
export interface DeployProjectResponse {
  success: boolean;
  projectId: string;
  jobId: string | undefined;
  message: string;
  status: DeploymentStatus;
}

export interface LifecycleActionResponse {
  success: boolean;
  message: string;
  status: DeploymentStatus;
}

export interface StartProjectResponse extends LifecycleActionResponse {
  liveUrl: string;
}

export interface DeleteProjectResponse {
  success: boolean;
  message: string;
}

export interface ApiErrorResponse {
  error?: string;
  message?: string;
}

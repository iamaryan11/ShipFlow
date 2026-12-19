import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { isAxiosError } from 'axios';
import {
  apiClient,
  getApiErrorMessage,
  loginUser,
  logoutUser,
  registerUser,
} from '../api/client';
import type {
  AuthUser,
  LoginPayload,
  RegisterPayload,
} from '../types/shipflow';

const AUTH_STORAGE_KEY = 'shipflow.auth.user';

const AUTH_EXEMPT_PATHS = ['/user/login', '/user/onboard-user'];

const MIDDLEWARE_AUTH_ERROR_PATTERNS = [
  'error occured from the user middleware',
  'token is not present',
  'token is blocked',
  'invalid token',
  'jwt expired',
  'jwt malformed',
  'invalid signature',
  'user does not exist',
];

function isValidAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<AuthUser>;
  return (
    typeof candidate._id === 'string' &&
    candidate._id.length > 0 &&
    typeof candidate.userName === 'string' &&
    typeof candidate.emailId === 'string' &&
    (candidate.pursuit === 'normalUser' ||
      candidate.pursuit === 'shipFlowAdmin')
  );
}

function readStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isValidAuthUser(parsed)) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    try {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
    return null;
  }
}

function writeStoredUser(user: AuthUser | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function isAuthExemptRequest(url: string | undefined): boolean {
  if (!url) return false;
  return AUTH_EXEMPT_PATHS.some((path) => url.includes(path));
}

/**
 * BackEnd/src/middlewares/userMiddleware.js currently responds with HTTP 500
 * when the JWT cookie is missing, invalid, expired, or blocked in Redis.
 * Treat both standard 401 and those middleware auth failures as unauthorized.
 */
function isUnauthorizedResponse(error: unknown): boolean {
  if (!isAxiosError(error)) return false;
  if (isAuthExemptRequest(error.config?.url)) return false;

  const status = error.response?.status;
  if (status === 401) return true;

  if (status === 500) {
    const message = getApiErrorMessage(error).toLowerCase();
    return MIDDLEWARE_AUTH_ERROR_PATTERNS.some((pattern) =>
      message.includes(pattern)
    );
  }

  return false;
}

export interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isHydrating: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  signup: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  handleUnauthorized: (notice?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readStoredUser());
  const [isHydrating] = useState<boolean>(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const persistUser = useCallback((nextUser: AuthUser | null) => {
    setUser(nextUser);
    writeStoredUser(nextUser);
  }, []);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
  }, []);

  const handleUnauthorized = useCallback(
    (notice = 'session expired or unauthorized — sign in again.') => {
      persistUser(null);
      setAuthNotice(notice);
    },
    [persistUser]
  );

  const login = useCallback(
    async (payload: LoginPayload): Promise<AuthUser> => {
      const response = await loginUser(payload);
      persistUser(response.user);
      setAuthNotice(null);
      return response.user;
    },
    [persistUser]
  );

  const signup = useCallback(
    async (payload: RegisterPayload): Promise<AuthUser> => {
      const response = await registerUser(payload);
      persistUser(response.user);
      setAuthNotice(null);
      return response.user;
    },
    [persistUser]
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      await logoutUser();
    } catch {
      // Clear local session even if cookie is already expired or backend logout fails.
    } finally {
      persistUser(null);
      setAuthNotice(null);
    }
  }, [persistUser]);

  useEffect(() => {
    const interceptorId = apiClient.interceptors.response.use(
      (response) => response,
      (error: unknown) => {
        if (isUnauthorizedResponse(error)) {
          handleUnauthorized();
        }
        return Promise.reject(error);
      }
    );

    return () => {
      apiClient.interceptors.response.eject(interceptorId);
    };
  }, [handleUnauthorized]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key !== AUTH_STORAGE_KEY) return;
      setUser(readStoredUser());
    }

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isHydrating,
      authNotice,
      clearAuthNotice,
      login,
      signup,
      logout,
      handleUnauthorized,
    }),
    [
      user,
      isHydrating,
      authNotice,
      clearAuthNotice,
      login,
      signup,
      logout,
      handleUnauthorized,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

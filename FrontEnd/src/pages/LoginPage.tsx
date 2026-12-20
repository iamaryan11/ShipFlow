import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../api/client';
import { EyeIcon, EyeOffIcon } from '../components/AppIcons';
import { AuthShell } from '../components/AuthShell';
import { useAuth } from '../context/AuthContext';

interface LocationState {
  from?: string;
}

function getSafeRedirectTarget(state: unknown): string {
  const from = (state as LocationState | null)?.from;
  if (
    typeof from === 'string' &&
    from.startsWith('/') &&
    !from.startsWith('//') &&
    from !== '/login' &&
    from !== '/signup'
  ) {
    return from;
  }
  return '/dashboard';
}

export function LoginPage() {
  const { isAuthenticated, login, authNotice, clearAuthNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = getSafeRedirectTarget(location.state);

  const [emailId, setEmailId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    emailId?: string;
    password?: string;
  }>({});

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  function validateForm(): boolean {
    const nextErrors: { emailId?: string; password?: string } = {};
    const trimmedEmail = emailId.trim();

    if (!trimmedEmail) {
      nextErrors.emailId = 'Enter your email address.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.emailId = 'Enter an email address in the format you@domain.com.';
    }

    if (!password) {
      nextErrors.password = 'Enter your password.';
    }

    setFieldErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    clearAuthNotice();

    if (!validateForm()) return;

    setSubmitting(true);
    try {
      await login({ emailId: emailId.trim(), password });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const message = getApiErrorMessage(err);
      setError(`sign in failed — ${message}. check your email and password.`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthShell
      routeLabel="/ auth / login"
      footer={
        <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
          <span>No account yet?</span>
          <Link
            to="/signup"
            state={location.state}
            onClick={clearAuthNotice}
            className="font-mono-data text-[12px] text-[var(--text)] hover:underline underline-offset-4 focus-visible:outline-1 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-[2px] transition-colors duration-120"
          >
            create account
          </Link>
        </div>
      }
    >
      <section aria-labelledby="login-heading">
        <header className="mb-5">
          <h1
            id="login-heading"
            className="text-[18px] font-medium tracking-[-0.015em] text-[var(--text)]"
          >
            Sign in to console
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-muted)]">
            Access your deployments, env config, and build logs.
          </p>
        </header>

        {authNotice && !error && (
          <div
            role="status"
            className="mb-4 border-l-2 border-[var(--warn)] bg-[#19150c] border border-y-[var(--border)] border-r-[var(--border)] rounded-r-[6px] px-3 py-2 font-mono-data text-[11px] text-[var(--text)]"
          >
            {authNotice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-4 border-l-2 border-[var(--danger)] bg-[#1a0f0f] border border-y-[var(--border)] border-r-[var(--border)] rounded-r-[6px] px-3 py-2 font-mono-data text-[11px] leading-[1.5] text-[var(--text)] break-words"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div>
            <label htmlFor="login-email" className="sf-label">
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              enterKeyHint="next"
              spellCheck={false}
              required
              placeholder="dev@company.com"
              value={emailId}
              aria-invalid={fieldErrors.emailId ? 'true' : 'false'}
              aria-describedby={
                fieldErrors.emailId ? 'login-email-error' : undefined
              }
              onChange={(e) => {
                setEmailId(e.target.value);
                if (fieldErrors.emailId) {
                  setFieldErrors((prev) => ({ ...prev, emailId: undefined }));
                }
              }}
              className="sf-input"
            />
            {fieldErrors.emailId && (
              <p
                id="login-email-error"
                className="mt-1.5 font-mono-data text-[11px] text-[var(--danger)]"
              >
                {fieldErrors.emailId}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="login-password" className="sf-label">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                placeholder="Enter password"
                value={password}
                aria-invalid={fieldErrors.password ? 'true' : 'false'}
                aria-describedby={
                  fieldErrors.password ? 'login-password-error' : undefined
                }
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({
                      ...prev,
                      password: undefined,
                    }));
                  }
                }}
                className="sf-input pr-9"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-0 top-0 h-[32px] w-[32px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] focus-visible:-outline-offset-1 rounded-r-[6px] cursor-pointer transition-colors duration-120"
              >
                {showPassword ? (
                  <EyeOffIcon className="w-3.5 h-3.5" />
                ) : (
                  <EyeIcon className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
            {fieldErrors.password && (
              <p
                id="login-password-error"
                className="mt-1.5 font-mono-data text-[11px] text-[var(--danger)]"
              >
                {fieldErrors.password}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="sf-btn-primary w-full mt-2"
          >
            {submitting ? 'SIGNING IN...' : 'SIGN IN'}
          </button>
        </form>
      </section>
    </AuthShell>
  );
}

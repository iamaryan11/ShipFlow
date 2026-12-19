import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { deployProject, getApiErrorMessage } from '../api/client';
import {
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  TrashIcon,
} from '../components/AppIcons';
import { CopyButton } from '../components/CopyButton';
import { useAuth } from '../context/AuthContext';
import { saveCachedProject } from '../lib/projectCache';
import {
  formatRootPreview,
  getLiveUrl,
  normalizeDeploymentStatus,
  sanitizeRootDirectory,
  toFolderSlug,
} from '../lib/statusMap';
import type { EnvVariable } from '../types/shipflow';

type WizardStep = 1 | 2 | 3;

interface EnvRow {
  id: string;
  key: string;
  value: string;
  revealed: boolean;
}

interface FieldErrors {
  repoUrl?: string;
  name?: string;
  folderName?: string;
  subdomain?: string;
  rootDirectory?: string;
  envVariables?: string;
}

const SUBDOMAIN_REGEX = /^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/;
const GITHUB_REPO_REGEX =
  /^https?:\/\/(www\.)?github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?(\.git)?\/?$/i;

const RESERVED_SUBDOMAINS = new Set([
  'api',
  'admin',
  'caddy',
  'shipflow',
  'dashboard',
  'www',
  'localhost',
]);

let rowCounter = 1;
function createEmptyEnvRow(): EnvRow {
  rowCounter += 1;
  return {
    id: `env-${rowCounter}`,
    key: '',
    value: '',
    revealed: false,
  };
}

function suggestNameFromRepoUrl(url: string): string {
  const cleaned = url.trim().replace(/\.git$/i, '').replace(/\/+$/, '');
  const match = cleaned.match(/github\.com\/[A-Za-z0-9_.-]+\/([A-Za-z0-9_.-]+)$/i);
  if (!match) return '';
  return match[1].slice(0, 50);
}

const STEP_LABELS: { step: WizardStep; slug: string; title: string }[] = [
  { step: 1, slug: 'repo', title: 'Repository' },
  { step: 2, slug: 'config', title: 'Configuration' },
  { step: 3, slug: 'review', title: 'Review & Deploy' },
];

export function NewProjectPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<WizardStep>(1);

  // Step 1 fields
  const [repoUrl, setRepoUrl] = useState('');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderTouched, setFolderTouched] = useState(false);
  const [subdomain, setSubdomain] = useState('');
  const [subdomainTouched, setSubdomainTouched] = useState(false);

  // Step 2 fields
  const [rootDirectory, setRootDirectory] = useState('.');
  const [envRows, setEnvRows] = useState<EnvRow[]>([]);

  // Validation & submission
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const sanitizedRoot = useMemo(
    () => sanitizeRootDirectory(rootDirectory),
    [rootDirectory]
  );
  const rootPreview = useMemo(
    () => formatRootPreview(rootDirectory),
    [rootDirectory]
  );

  const effectiveFolderName = useMemo(() => {
    const source = folderTouched ? folderName : name;
    return toFolderSlug(source);
  }, [folderName, folderTouched, name]);

  const normalizedSubdomain = subdomain.trim().toLowerCase();
  const liveUrlPreview = normalizedSubdomain
    ? getLiveUrl(normalizedSubdomain)
    : 'https://<subdomain>.shipflow.in';

  const validEnvEntries = useMemo<EnvVariable[]>(() => {
    return envRows
      .filter((row) => row.key.trim().length > 0 && row.value.length > 0)
      .map((row) => ({ key: row.key.trim(), value: row.value }));
  }, [envRows]);

  function clearFieldError(field: keyof FieldErrors) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      return { ...prev, [field]: undefined };
    });
  }

  function handleRepoUrlChange(nextUrl: string) {
    setRepoUrl(nextUrl);
    clearFieldError('repoUrl');

    const suggested = suggestNameFromRepoUrl(nextUrl);
    if (suggested) {
      if (!nameTouched) {
        setName(suggested);
        clearFieldError('name');
        if (!folderTouched) {
          setFolderName(toFolderSlug(suggested));
        }
      }
      if (!subdomainTouched) {
        const slug = toFolderSlug(suggested).slice(0, 63);
        if (slug.length >= 3 || slug.length === 1) {
          setSubdomain(slug);
          clearFieldError('subdomain');
        }
      }
    }
  }

  function handleNameChange(nextName: string) {
    setNameTouched(true);
    setName(nextName);
    clearFieldError('name');
    if (!folderTouched) {
      setFolderName(toFolderSlug(nextName));
    }
  }

  function handleFolderChange(nextFolder: string) {
    setFolderTouched(true);
    setFolderName(nextFolder);
    clearFieldError('folderName');
  }

  function handleSubdomainChange(nextSub: string) {
    setSubdomainTouched(true);
    setSubdomain(nextSub.toLowerCase());
    clearFieldError('subdomain');
  }

  function addEnvRow() {
    setEnvRows((prev) => [...prev, createEmptyEnvRow()]);
    clearFieldError('envVariables');
  }

  function updateEnvRow(
    id: string,
    patch: Partial<Pick<EnvRow, 'key' | 'value' | 'revealed'>>
  ) {
    setEnvRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
    clearFieldError('envVariables');
  }

  function removeEnvRow(id: string) {
    setEnvRows((prev) => prev.filter((row) => row.id !== id));
    clearFieldError('envVariables');
  }

  function validateStep1(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedRepo = repoUrl.trim();
    const trimmedName = name.trim();
    const sub = normalizedSubdomain;

    if (!trimmedRepo) {
      errors.repoUrl = 'Enter a GitHub repository URL.';
    } else if (!GITHUB_REPO_REGEX.test(trimmedRepo)) {
      errors.repoUrl =
        'Use a valid GitHub repo URL (e.g. https://github.com/owner/repo).';
    }

    if (!trimmedName) {
      errors.name = 'Enter a project name.';
    } else if (trimmedName.length < 3) {
      errors.name = 'Project name must be at least 3 characters.';
    } else if (trimmedName.length > 50) {
      errors.name = 'Project name must be 50 characters or fewer.';
    }

    if (folderTouched && folderName.trim().length > 0) {
      if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(folderName.trim())) {
        errors.folderName = 'Use letters, numbers, or hyphens only.';
      }
    }

    if (!sub) {
      errors.subdomain = 'Enter a subdomain.';
    } else if (RESERVED_SUBDOMAINS.has(sub)) {
      errors.subdomain = `'${sub}' is reserved by shipFlow. choose another subdomain.`;
    } else if (!SUBDOMAIN_REGEX.test(sub)) {
      errors.subdomain =
        'Use lowercase letters, numbers, or hyphens (length 1 or 3–63, cannot start/end with hyphen).';
    }

    return errors;
  }

  function validateStep2(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedRoot = rootDirectory.trim();

    if (trimmedRoot.includes('..')) {
      errors.rootDirectory =
        'Path traversal ("..") is not allowed. Use a relative directory inside the repo.';
    }

    const seenKeys = new Set<string>();
    for (const row of envRows) {
      const k = row.key.trim();
      const v = row.value;
      if (!k && v === '') continue;

      if (!k) {
        errors.envVariables =
          'Every environment variable row with a value must have a key.';
        break;
      }
      if (v === '') {
        errors.envVariables = `Missing value for key '${k}'. Fill it in or remove the row.`;
        break;
      }
      if (seenKeys.has(k)) {
        errors.envVariables = `Duplicate environment variable key '${k}'.`;
        break;
      }
      seenKeys.add(k);
    }

    return errors;
  }

  function goToStep(target: WizardStep) {
    setSubmitError(null);
    if (target <= step) {
      setStep(target);
      return;
    }

    const errors1 = validateStep1();
    if (Object.keys(errors1).length > 0) {
      setFieldErrors(errors1);
      setStep(1);
      return;
    }

    if (target === 3) {
      const errors2 = validateStep2();
      if (Object.keys(errors2).length > 0) {
        setFieldErrors(errors2);
        setStep(2);
        return;
      }
    }

    setFieldErrors({});
    setStep(target);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);

    if (step === 1) {
      goToStep(2);
      return;
    }

    if (step === 2) {
      goToStep(3);
      return;
    }

    const errors1 = validateStep1();
    const errors2 = validateStep2();
    const allErrors = { ...errors1, ...errors2 };

    if (Object.keys(allErrors).length > 0) {
      setFieldErrors(allErrors);
      setStep(Object.keys(errors1).length > 0 ? 1 : 2);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        folderName: effectiveFolderName || undefined,
        repoUrl: repoUrl.trim(),
        subdomain: normalizedSubdomain,
        rootDirectory: sanitizedRoot,
        envVariables: validEnvEntries,
      };

      const response = await deployProject(payload);
      const nowIso = new Date().toISOString();

      // Cache non-secret metadata only (never persist env variable values).
      saveCachedProject(user?._id, {
        _id: response.projectId,
        name: payload.name,
        repoUrl: payload.repoUrl,
        subdomain: payload.subdomain,
        rootDirectory: sanitizedRoot,
        status: normalizeDeploymentStatus(response.status),
        envVariables: [],
        internalPort: '8000',
        startCommand: '',
        liveUrl: getLiveUrl(payload.subdomain),
        owner: user?._id,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      navigate(`/projects/${encodeURIComponent(response.projectId)}`, {
        replace: true,
      });
    } catch (err) {
      const message = getApiErrorMessage(err);
      setSubmitError(
        `deployment failed to queue — ${message}. check repo url, subdomain availability, and rootDirectory.`
      );
    } finally {
      setSubmitting(false);
    }
  }

  const progressWidth = step === 1 ? '33.333%' : step === 2 ? '66.666%' : '100%';

  return (
    <section aria-labelledby="new-project-heading" className="max-w-[780px]">
      {/* Page header + mono breadcrumb */}
      <header className="pb-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            id="new-project-heading"
            className="text-[16px] font-medium tracking-[-0.01em] text-[var(--text)]"
          >
            New project
          </h1>
          <nav
            aria-label="Deployment steps"
            className="mt-1 flex items-center gap-1.5 font-mono-data text-[11px]"
          >
            <span className="text-[var(--text-faint)]">new</span>
            {STEP_LABELS.map((item) => {
              const isCurrent = step === item.step;
              const isDone = step > item.step;
              return (
                <span key={item.slug} className="flex items-center gap-1.5">
                  <span className="text-[var(--text-faint)]">/</span>
                  <button
                    type="button"
                    onClick={() => goToStep(item.step)}
                    disabled={submitting}
                    className={[
                      'cursor-pointer transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-[var(--accent)] rounded-[2px]',
                      isCurrent
                        ? 'text-[var(--accent)] font-medium'
                        : isDone
                          ? 'text-[var(--text)] hover:text-[var(--accent)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text)]',
                    ].join(' ')}
                  >
                    {item.slug}
                  </button>
                </span>
              );
            })}
          </nav>
        </div>

        <Link to="/dashboard" className="sf-btn-ghost">
          Cancel
        </Link>
      </header>

      {/* 1px top progress line */}
      <div
        aria-hidden="true"
        className="w-full h-[1px] bg-[var(--border)] relative -mt-[1px]"
      >
        <div
          className="h-[1px] bg-[var(--accent)] transition-[width] duration-150 ease-out"
          style={{ width: progressWidth }}
        />
      </div>

      {submitError && (
        <div
          role="alert"
          className="mt-4 border-l-2 border-[var(--danger)] bg-[#1a0f0f] border border-y-[var(--border)] border-r-[var(--border)] rounded-r-[6px] px-3.5 py-2.5 font-mono-data text-[11px] leading-[1.5] text-[var(--text)] break-words"
        >
          {submitError}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
        {/* Step 1: Repository & Identity */}
        {step === 1 && (
          <div className="sf-card p-5 space-y-4">
            <div className="pb-3 border-b border-[var(--border)]">
              <h2 className="text-[14px] font-medium text-[var(--text)]">
                Repository
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Provide a public GitHub repository URL and assign a subdomain.
              </p>
            </div>

            <div>
              <label htmlFor="np-repo-url" className="sf-label">
                GitHub Repository URL
              </label>
              <input
                id="np-repo-url"
                name="repoUrl"
                type="url"
                spellCheck={false}
                autoComplete="off"
                placeholder="https://github.com/owner/repository"
                value={repoUrl}
                aria-invalid={fieldErrors.repoUrl ? 'true' : 'false'}
                aria-describedby={
                  fieldErrors.repoUrl ? 'np-repo-url-error' : 'np-repo-url-hint'
                }
                onChange={(e) => handleRepoUrlChange(e.target.value)}
                className="sf-input font-mono-data text-[12px]"
              />
              {fieldErrors.repoUrl ? (
                <p
                  id="np-repo-url-error"
                  className="mt-1.5 font-mono-data text-[11px] text-[var(--danger)]"
                >
                  {fieldErrors.repoUrl}
                </p>
              ) : (
                <p
                  id="np-repo-url-hint"
                  className="mt-1.5 font-mono-data text-[11px] text-[var(--text-faint)]"
                >
                  clones default branch via POST /build/clone-repo
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="np-name" className="sf-label">
                  Project Name
                </label>
                <input
                  id="np-name"
                  name="name"
                  type="text"
                  maxLength={50}
                  placeholder="my-service"
                  value={name}
                  aria-invalid={fieldErrors.name ? 'true' : 'false'}
                  aria-describedby={fieldErrors.name ? 'np-name-error' : undefined}
                  onChange={(e) => handleNameChange(e.target.value)}
                  className="sf-input"
                />
                {fieldErrors.name && (
                  <p
                    id="np-name-error"
                    className="mt-1.5 font-mono-data text-[11px] text-[var(--danger)]"
                  >
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="np-folder-name" className="sf-label">
                  Folder Name <span className="text-[var(--text-faint)]">(optional)</span>
                </label>
                <input
                  id="np-folder-name"
                  name="folderName"
                  type="text"
                  spellCheck={false}
                  placeholder={toFolderSlug(name) || 'auto-from-name'}
                  value={folderName}
                  aria-invalid={fieldErrors.folderName ? 'true' : 'false'}
                  aria-describedby={
                    fieldErrors.folderName
                      ? 'np-folder-name-error'
                      : 'np-folder-name-hint'
                  }
                  onChange={(e) => handleFolderChange(e.target.value)}
                  className="sf-input font-mono-data text-[12px]"
                />
                {fieldErrors.folderName ? (
                  <p
                    id="np-folder-name-error"
                    className="mt-1.5 font-mono-data text-[11px] text-[var(--danger)]"
                  >
                    {fieldErrors.folderName}
                  </p>
                ) : (
                  <p
                    id="np-folder-name-hint"
                    className="mt-1.5 font-mono-data text-[11px] text-[var(--text-faint)]"
                  >
                    sanitized: {effectiveFolderName || 'app'}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="np-subdomain" className="sf-label">
                Subdomain
              </label>
              <div className="flex items-stretch">
                <input
                  id="np-subdomain"
                  name="subdomain"
                  type="text"
                  spellCheck={false}
                  autoCapitalize="none"
                  placeholder="my-app"
                  value={subdomain}
                  aria-invalid={fieldErrors.subdomain ? 'true' : 'false'}
                  aria-describedby={
                    fieldErrors.subdomain
                      ? 'np-subdomain-error'
                      : 'np-subdomain-hint'
                  }
                  onChange={(e) => handleSubdomainChange(e.target.value)}
                  className="sf-input font-mono-data text-[12px] rounded-r-none"
                />
                <span className="inline-flex items-center px-3 bg-[var(--bg)] border border-l-0 border-[var(--border)] rounded-r-[6px] font-mono-data text-[12px] text-[var(--text-muted)] shrink-0">
                  .shipflow.in
                </span>
              </div>
              {fieldErrors.subdomain ? (
                <p
                  id="np-subdomain-error"
                  className="mt-1.5 font-mono-data text-[11px] text-[var(--danger)]"
                >
                  {fieldErrors.subdomain}
                </p>
              ) : (
                <p
                  id="np-subdomain-hint"
                  className="mt-1.5 font-mono-data text-[11px] text-[var(--text-faint)]"
                >
                  route: {liveUrlPreview}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Step 2: Config & Env Variables */}
        {step === 2 && (
          <div className="space-y-4">
            {/* Root directory + runtime detection note */}
            <div className="sf-card p-5 space-y-4">
              <div className="pb-3 border-b border-[var(--border)]">
                <h2 className="text-[14px] font-medium text-[var(--text)]">
                  Build &amp; Directory
                </h2>
                <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                  Configure the monorepo subdirectory for container builds.
                </p>
              </div>

              <div>
                <label htmlFor="np-root-dir" className="sf-label">
                  Root Directory
                </label>
                <input
                  id="np-root-dir"
                  name="rootDirectory"
                  type="text"
                  spellCheck={false}
                  placeholder="monorepo? e.g. BackEnd"
                  value={rootDirectory}
                  aria-invalid={fieldErrors.rootDirectory ? 'true' : 'false'}
                  aria-describedby={
                    fieldErrors.rootDirectory
                      ? 'np-root-dir-error'
                      : 'np-root-dir-preview'
                  }
                  onChange={(e) => {
                    setRootDirectory(e.target.value);
                    clearFieldError('rootDirectory');
                  }}
                  className="sf-input font-mono-data text-[12px]"
                />
                {fieldErrors.rootDirectory ? (
                  <p
                    id="np-root-dir-error"
                    className="mt-1.5 font-mono-data text-[11px] text-[var(--danger)]"
                  >
                    {fieldErrors.rootDirectory}
                  </p>
                ) : (
                  <p
                    id="np-root-dir-preview"
                    className="mt-1.5 font-mono-data text-[11px] text-[var(--text-muted)]"
                  >
                    {rootPreview}
                  </p>
                )}
              </div>

              {/* Truthful backend capability readout */}
              <div className="border border-[var(--border)] rounded-[6px] bg-[var(--bg)] divide-y divide-[var(--border)]">
                <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-data">
                  <span className="text-[var(--text-muted)]">branch</span>
                  <span className="text-[var(--text-faint)]">
                    default branch (custom branch selection not wired yet in backend)
                  </span>
                </div>
                <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-data">
                  <span className="text-[var(--text-muted)]">builder</span>
                  <span className="text-[var(--text)]">
                    auto-detect (Dockerfile or zero-config Railpack)
                  </span>
                </div>
                <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-data">
                  <span className="text-[var(--text-muted)]">internalPort</span>
                  <span className="text-[var(--text-faint)]">
                    8000 (schema default · override not wired yet in clone-repo)
                  </span>
                </div>
              </div>
            </div>

            {/* Inline Environment Variables table */}
            <div className="sf-card p-5 space-y-3">
              <div className="pb-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-medium text-[var(--text)]">
                    Environment Variables
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                    Optional. Encrypted server-side before storage; injected for both build and runtime.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addEnvRow}
                  className="sf-btn-ghost sf-btn-sm"
                >
                  <PlusIcon className="w-3 h-3 shrink-0" />
                  <span>Add var</span>
                </button>
              </div>

              {fieldErrors.envVariables && (
                <p
                  role="alert"
                  className="font-mono-data text-[11px] text-[var(--danger)]"
                >
                  {fieldErrors.envVariables}
                </p>
              )}

              {envRows.length === 0 ? (
                <div className="py-4 border border-dashed border-[var(--border)] rounded-[6px] text-center">
                  <p className="font-mono-data text-[11px] text-[var(--text-faint)]">
                    no initial env variables — click &quot;Add var&quot; or skip to review.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="hidden sm:grid sm:grid-cols-[1fr_1.4fr_auto] gap-2 px-0.5 font-mono-data text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]">
                    <span>Key</span>
                    <span>Value</span>
                    <span className="w-[68px] text-right">Actions</span>
                  </div>

                  {envRows.map((row) => (
                    <div
                      key={row.id}
                      className="grid grid-cols-1 sm:grid-cols-[1fr_1.4fr_auto] gap-2 items-center"
                    >
                      <input
                        type="text"
                        spellCheck={false}
                        autoComplete="off"
                        placeholder="API_KEY"
                        aria-label="Environment variable key"
                        value={row.key}
                        onChange={(e) =>
                          updateEnvRow(row.id, { key: e.target.value })
                        }
                        className="sf-input font-mono-data text-[12px]"
                      />

                      <input
                        type={row.revealed ? 'text' : 'password'}
                        spellCheck={false}
                        autoComplete="new-password"
                        placeholder="••••••••"
                        aria-label={`Environment variable value for ${row.key || 'row'}`}
                        value={row.value}
                        onChange={(e) =>
                          updateEnvRow(row.id, { value: e.target.value })
                        }
                        className="sf-input font-mono-data text-[12px]"
                      />

                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateEnvRow(row.id, { revealed: !row.revealed })
                          }
                          aria-label={
                            row.revealed ? 'Mask value' : 'Reveal value'
                          }
                          title={row.revealed ? 'Mask value' : 'Reveal value'}
                          className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-[6px] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] cursor-pointer transition-colors duration-120"
                        >
                          {row.revealed ? (
                            <EyeOffIcon className="w-3.5 h-3.5" />
                          ) : (
                            <EyeIcon className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => removeEnvRow(row.id)}
                          aria-label={`Remove ${row.key || 'variable row'}`}
                          title="Remove variable"
                          className="inline-flex items-center justify-center w-[32px] h-[32px] rounded-[6px] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)] focus-visible:outline-1 focus-visible:outline-[var(--danger)] cursor-pointer transition-colors duration-120"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Review & Deploy */}
        {step === 3 && (
          <div className="sf-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--border)]">
              <h2 className="text-[14px] font-medium text-[var(--text)]">
                Review deployment
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Submitting queues a background Railpack or Dockerfile build via{' '}
                <span className="font-mono-data text-[11px] text-[var(--text)]">
                  POST /build/clone-repo
                </span>
                .
              </p>
            </div>

            <dl className="divide-y divide-[var(--border)] font-mono-data text-[12px]">
              <div className="px-5 py-2.5 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-3 items-center">
                <dt className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Name
                </dt>
                <dd className="text-[var(--text)] break-words">{name.trim()}</dd>
              </div>

              <div className="px-5 py-2.5 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-3 items-center">
                <dt className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Folder Name
                </dt>
                <dd className="text-[var(--text)]">
                  {effectiveFolderName || 'app'}
                </dd>
              </div>

              <div className="px-5 py-2.5 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-3 items-center">
                <dt className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Repository
                </dt>
                <dd className="text-[var(--text)] break-all">{repoUrl.trim()}</dd>
              </div>

              <div className="px-5 py-2.5 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-3 items-center">
                <dt className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Live URL
                </dt>
                <dd className="flex items-center justify-between gap-2 min-w-0">
                  <span className="text-[var(--text)] truncate">
                    {liveUrlPreview}
                  </span>
                  <CopyButton
                    value={liveUrlPreview}
                    compact
                    ariaLabel="Copy target live URL"
                  />
                </dd>
              </div>

              <div className="px-5 py-2.5 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-3 items-center">
                <dt className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Root Directory
                </dt>
                <dd className="text-[var(--text)]">
                  {sanitizedRoot}{' '}
                  <span className="text-[var(--text-faint)]">
                    ({rootPreview})
                  </span>
                </dd>
              </div>

              <div className="px-5 py-2.5 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-3 items-center">
                <dt className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
                  Branch / Builder
                </dt>
                <dd className="text-[var(--text-muted)]">
                  default branch · auto (Dockerfile / Railpack)
                </dd>
              </div>

              <div className="px-5 py-2.5 grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-1 sm:gap-3 items-start">
                <dt className="text-[11px] uppercase tracking-[0.06em] text-[var(--text-muted)] pt-0.5">
                  Env Variables
                </dt>
                <dd className="text-[var(--text)]">
                  {validEnvEntries.length === 0 ? (
                    <span className="text-[var(--text-faint)]">none</span>
                  ) : (
                    <div className="space-y-1">
                      {validEnvEntries.map((entry) => (
                        <div
                          key={entry.key}
                          className="flex items-center gap-2 text-[11px]"
                        >
                          <span className="text-[var(--text)]">{entry.key}</span>
                          <span className="text-[var(--text-faint)]">=</span>
                          <span className="text-[var(--text-muted)]">
                            ••••••••
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {/* Footer step navigation */}
        <footer className="flex items-center justify-between gap-3 pt-1">
          <div>
            {step > 1 ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => goToStep((step - 1) as WizardStep)}
                className="sf-btn-ghost"
              >
                Back
              </button>
            ) : (
              <Link to="/dashboard" className="sf-btn-ghost">
                Back to dashboard
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 3 ? (
              <button type="submit" className="sf-btn-primary">
                {step === 1 ? 'Continue' : 'Review'}
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="sf-btn-primary"
              >
                {submitting ? 'Deploying…' : 'Deploy'}
              </button>
            )}
          </div>
        </footer>
      </form>
    </section>
  );
}

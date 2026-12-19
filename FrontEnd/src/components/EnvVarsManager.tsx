import { useMemo, useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { getApiErrorMessage, updateProjectEnv } from '../api/client';
import type { EnvVariable } from '../types/shipflow';
import {
  CheckIcon,
  CloseIcon,
  EditIcon,
  EyeIcon,
  EyeOffIcon,
  PlusIcon,
  TrashIcon,
} from './AppIcons';
import { CopyButton } from './CopyButton';

interface EnvRowState {
  id: string;
  key: string;
  value: string;
  /** False if backend returned an encrypted/redacted placeholder with no plaintext */
  revealable: boolean;
  revealed: boolean;
}

interface EnvVarsManagerProps {
  projectId: string;
  initialEnvVars: EnvVariable[];
  onEnvUpdated?: (next: EnvVariable[]) => void;
}

let envIdCounter = 1;
function nextRowId(): string {
  envIdCounter += 1;
  return `env-row-${envIdCounter}`;
}

function isLikelyEncrypted(value: string): boolean {
  // BackEnd/src/helpers/encryp-decrpy.js encrypts values as hex/base64 strings (iv:ciphertext)
  return value.includes(':') && value.length > 32 && /^[0-9a-fA-F:]+$/.test(value);
}

function toRowStates(entries: EnvVariable[]): EnvRowState[] {
  return entries.map((entry) => {
    const masked =
      !entry.value ||
      entry.value === '••••••••' ||
      entry.value === '********' ||
      isLikelyEncrypted(entry.value);
    return {
      id: nextRowId(),
      key: entry.key,
      value: masked ? '' : entry.value,
      revealable: !masked,
      revealed: false,
    };
  });
}

function isRuntimeOnlyKey(key: string): boolean {
  const upper = key.trim().toUpperCase();
  return upper === 'PORT' || upper === 'BE_PORT' || upper === 'HOST';
}

/**
 * Environment Variables Manager:
 * - Flat table, masked by default (`••••••••`), inline reveal/hide toggle.
 * - Inline add row at bottom (no modal).
 * - Inline edit / delete per row.
 * - Build-time vs Runtime divider (backend injects decrypted env vars into both Railpack and Docker).
 * - Inline Copy → Copied ✓.
 * - Wired to PATCH /project/:id/env; truthfully surfaces 404 when backend route is missing.
 */
export function EnvVarsManager({
  projectId,
  initialEnvVars,
  onEnvUpdated,
}: EnvVarsManagerProps) {
  const [rows, setRows] = useState<EnvRowState[]>(() => toRowStates(initialEnvVars));
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newRevealed, setNewRevealed] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editKey, setEditKey] = useState('');
  const [editValue, setEditValue] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [endpointMissing, setEndpointMissing] = useState(false);

  const buildTimeRows = useMemo(
    () => rows.filter((row) => !isRuntimeOnlyKey(row.key)),
    [rows]
  );
  const runtimeRows = useMemo(
    () => rows.filter((row) => isRuntimeOnlyKey(row.key)),
    [rows]
  );

  async function persistEnv(nextRows: EnvRowState[], actionLabel: string) {
    setSaving(true);
    setError(null);
    setStatusNotice(null);

    const payload: EnvVariable[] = nextRows.map((row) => ({
      key: row.key.trim(),
      value: row.value,
    }));

    try {
      const response = await updateProjectEnv(projectId, payload);
      const committedRows = response.envVariables
        ? toRowStates(response.envVariables)
        : nextRows;
      setRows(committedRows);
      setEndpointMissing(false);
      setStatusNotice(`${actionLabel} — saved to backend.`);
      onEnvUpdated?.(payload);
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 404) {
        setEndpointMissing(true);
        setRows(nextRows);
        setStatusNotice(
          `${actionLabel} in session view only — PATCH /project/${projectId}/env is not exposed by the backend yet. Values are not persisted to localStorage.`
        );
      } else {
        setError(`failed to update env vars — ${getApiErrorMessage(err)}.`);
      }
    } finally {
      setSaving(false);
    }
  }

  function handleToggleReveal(id: string) {
    setRows((prev) =>
      prev.map((row) =>
        row.id === id && row.revealable
          ? { ...row, revealed: !row.revealed }
          : row
      )
    );
  }

  function handleStartEdit(row: EnvRowState) {
    setEditingId(row.id);
    setEditKey(row.key);
    setEditValue(row.value);
    setError(null);
    setStatusNotice(null);
  }

  function handleCancelEdit() {
    setEditingId(null);
    setEditKey('');
    setEditValue('');
  }

  async function handleSaveEdit(id: string) {
    const trimmedKey = editKey.trim();
    if (!trimmedKey) {
      setError('env var key is required.');
      return;
    }
    if (rows.some((r) => r.id !== id && r.key.trim() === trimmedKey)) {
      setError(`duplicate key "${trimmedKey}" already exists.`);
      return;
    }

    const target = rows.find((r) => r.id === id);
    if (!target) return;

    const updatedValue = editValue !== '' ? editValue : target.value;
    if (!updatedValue) {
      setError(`provide a value for "${trimmedKey}".`);
      return;
    }

    const nextRows = rows.map((row) =>
      row.id === id
        ? {
            ...row,
            key: trimmedKey,
            value: updatedValue,
            revealable: true,
            revealed: false,
          }
        : row
    );

    setEditingId(null);
    await persistEnv(nextRows, `updated ${trimmedKey}`);
  }

  async function handleDelete(row: EnvRowState) {
    const nextRows = rows.filter((item) => item.id !== row.id);
    if (editingId === row.id) handleCancelEdit();
    await persistEnv(nextRows, `deleted ${row.key}`);
  }

  async function handleAddRow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedKey = newKey.trim();
    if (!trimmedKey) {
      setError('enter an env variable key.');
      return;
    }
    if (newValue === '') {
      setError(`enter a value for "${trimmedKey}".`);
      return;
    }
    if (rows.some((row) => row.key.trim() === trimmedKey)) {
      setError(`key "${trimmedKey}" already exists — edit it inline instead.`);
      return;
    }

    const created: EnvRowState = {
      id: nextRowId(),
      key: trimmedKey,
      value: newValue,
      revealable: true,
      revealed: false,
    };

    const nextRows = [...rows, created];
    setNewKey('');
    setNewValue('');
    setNewRevealed(false);
    await persistEnv(nextRows, `added ${trimmedKey}`);
  }

  function renderRow(row: EnvRowState) {
    const isEditing = editingId === row.id;

    if (isEditing) {
      return (
        <tr
          key={row.id}
          className="h-[44px] border-b border-[var(--border)] bg-[var(--panel-hover)]"
        >
          <td className="px-3 py-1.5 align-middle w-[30%]">
            <input
              type="text"
              value={editKey}
              onChange={(event) => setEditKey(event.target.value)}
              disabled={saving}
              aria-label="Edit environment variable key"
              placeholder="KEY_NAME"
              className="sf-input h-[28px] font-mono-data text-[12px]"
            />
          </td>
          <td className="px-3 py-1.5 align-middle">
            <input
              type="text"
              value={editValue}
              onChange={(event) => setEditValue(event.target.value)}
              disabled={saving}
              aria-label="Edit environment variable value"
              placeholder={row.revealable ? 'value' : 'enter new value to overwrite'}
              className="sf-input h-[28px] font-mono-data text-[12px]"
            />
          </td>
          <td className="px-3 py-1.5 align-middle text-right whitespace-nowrap">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleSaveEdit(row.id)}
                disabled={saving}
                title="Save changes"
                aria-label={`Save ${row.key}`}
                className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--panel)] cursor-pointer disabled:opacity-50 focus-visible:outline-1 focus-visible:outline-[var(--accent)]"
              >
                <CheckIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={saving}
                title="Cancel editing"
                aria-label="Cancel editing"
                className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer disabled:opacity-50 focus-visible:outline-1 focus-visible:outline-[var(--accent)]"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </td>
        </tr>
      );
    }

    const displayValue = row.revealable
      ? row.revealed
        ? row.value
        : '••••••••'
      : '••••••••';

    return (
      <tr
        key={row.id}
        className="h-[44px] border-b border-[var(--border)] hover:bg-[var(--panel-hover)] transition-colors duration-120"
      >
        <td className="px-3 py-2 font-mono-data text-[12px] text-[var(--text)] align-middle truncate max-w-[240px]">
          {row.key}
        </td>
        <td className="px-3 py-2 font-mono-data text-[12px] text-[var(--text-muted)] align-middle">
          <span className="break-all">
            {displayValue}
          </span>
          {!row.revealable && (
            <span className="ml-2 text-[11px] text-[var(--text-faint)]">
              (encrypted / write-only)
            </span>
          )}
        </td>
        <td className="px-3 py-2 align-middle text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleToggleReveal(row.id)}
              disabled={!row.revealable}
              title={
                !row.revealable
                  ? 'Encrypted on backend — plaintext unavailable'
                  : row.revealed
                    ? `Hide ${row.key}`
                    : `Reveal ${row.key}`
              }
              aria-label={row.revealed ? `Hide ${row.key}` : `Reveal ${row.key}`}
              className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-1 focus-visible:outline-[var(--accent)]"
            >
              {row.revealed ? (
                <EyeOffIcon className="w-3.5 h-3.5" />
              ) : (
                <EyeIcon className="w-3.5 h-3.5" />
              )}
            </button>

            <CopyButton
              value={row.revealable ? row.value : `${row.key}=`}
              label="Copy"
              ariaLabel={`Copy ${row.key} value`}
              title={
                row.revealable
                  ? `Copy value of ${row.key}`
                  : `Plaintext unavailable; copies "${row.key}="`
              }
              compact
            />

            <button
              type="button"
              onClick={() => handleStartEdit(row)}
              disabled={saving}
              title={`Edit ${row.key}`}
              aria-label={`Edit ${row.key}`}
              className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel)] cursor-pointer disabled:opacity-50 focus-visible:outline-1 focus-visible:outline-[var(--accent)]"
            >
              <EditIcon className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void handleDelete(row)}
              disabled={saving}
              title={`Delete ${row.key}`}
              aria-label={`Delete ${row.key}`}
              className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:border-[var(--danger)] hover:bg-[#1a0f0f] cursor-pointer disabled:opacity-50 focus-visible:outline-1 focus-visible:outline-[var(--danger)]"
            >
              <TrashIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-medium text-[var(--text)]">
            Environment variables
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">
            Values are AES-encrypted at rest and injected into both Railpack
            build-time and Docker runtime environments.
          </p>
        </div>
        <span className="font-mono-data text-[11px] text-[var(--text-faint)]">
          {rows.length} {rows.length === 1 ? 'variable' : 'variables'}
        </span>
      </div>

      {endpointMissing && (
        <div className="px-3 py-2 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text-muted)]">
          not wired yet — backend does not expose{' '}
          <span className="text-[var(--text)]">PATCH /project/:id/env</span> or a
          decrypted env GET route. Edits stay in memory only and secrets are
          never written to localStorage.
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="px-3 py-2 rounded-[6px] border border-[var(--border-strong)] bg-[var(--panel)] font-mono-data text-[12px] text-[var(--text)]"
        >
          {statusNotice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="px-3 py-2 rounded-[6px] border border-[var(--danger)] bg-[#1a0f0f] font-mono-data text-[12px] text-[var(--text)]"
        >
          {error}
        </div>
      )}

      <div className="bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-x-auto">
        <table className="w-full border-collapse min-w-[560px]">
          <thead>
            <tr className="h-[34px] border-b border-[var(--border)] text-left">
              <th className="px-3 font-mono-data text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)] w-[30%]">
                Key
              </th>
              <th className="px-3 font-mono-data text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Value
              </th>
              <th className="px-3 font-mono-data text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)] text-right w-[180px]">
                Actions
              </th>
            </tr>
          </thead>

          <tbody>
            {/* Build-time & Runtime group */}
            <tr className="h-[28px] border-b border-[var(--border)] bg-[#101010]">
              <td
                colSpan={3}
                className="px-3 font-mono-data text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]"
              >
                Build-time &amp; Runtime
              </td>
            </tr>
            {buildTimeRows.length === 0 ? (
              <tr className="h-[44px] border-b border-[var(--border)]">
                <td
                  colSpan={3}
                  className="px-3 font-mono-data text-[12px] text-[var(--text-faint)]"
                >
                  no custom environment variables loaded.
                </td>
              </tr>
            ) : (
              buildTimeRows.map(renderRow)
            )}

            {/* Runtime port overrides group */}
            <tr className="h-[28px] border-b border-[var(--border)] bg-[#101010]">
              <td
                colSpan={3}
                className="px-3 font-mono-data text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)]"
              >
                Runtime (port bindings)
              </td>
            </tr>
            {runtimeRows.length === 0 ? (
              <tr className="h-[40px] border-b border-[var(--border)]">
                <td
                  colSpan={3}
                  className="px-3 font-mono-data text-[12px] text-[var(--text-faint)]"
                >
                  defaults active — backend injects PORT=8000 and BE_PORT=8000 if unset.
                </td>
              </tr>
            ) : (
              runtimeRows.map(renderRow)
            )}
          </tbody>
        </table>

        {/* Inline add row (no modal) */}
        <form
          onSubmit={handleAddRow}
          className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-3 bg-[#101010] border-t border-[var(--border)]"
        >
          <input
            type="text"
            value={newKey}
            onChange={(event) => setNewKey(event.target.value)}
            disabled={saving}
            placeholder="NEW_KEY"
            aria-label="New environment variable key"
            autoComplete="off"
            spellCheck={false}
            className="sf-input font-mono-data text-[12px] sm:w-[220px] shrink-0"
          />

          <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
            <input
              type={newRevealed ? 'text' : 'password'}
              value={newValue}
              onChange={(event) => setNewValue(event.target.value)}
              disabled={saving}
              placeholder="value"
              aria-label="New environment variable value"
              autoComplete="new-password"
              className="sf-input font-mono-data text-[12px] flex-1"
            />
            <button
              type="button"
              onClick={() => setNewRevealed((prev) => !prev)}
              title={newRevealed ? 'Hide new value' : 'Reveal new value'}
              aria-label={newRevealed ? 'Hide new value' : 'Reveal new value'}
              className="inline-flex items-center justify-center w-8 h-8 rounded-[6px] border border-[var(--border)] bg-[var(--panel)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] cursor-pointer shrink-0 focus-visible:outline-1 focus-visible:outline-[var(--accent)]"
            >
              {newRevealed ? (
                <EyeOffIcon className="w-3.5 h-3.5" />
              ) : (
                <EyeIcon className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="sf-btn-primary shrink-0"
          >
            <PlusIcon className="w-3.5 h-3.5" />
            <span>Add</span>
          </button>
        </form>
      </div>
    </div>
  );
}

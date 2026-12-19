import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CloseIcon } from './AppIcons';

interface DeleteProjectModalProps {
  open: boolean;
  projectName: string;
  subdomain: string;
  deleting: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

/**
 * Flat dark destructive confirmation modal (no backdrop-blur, no drop shadows).
 * Requires exact typed project name confirmation before invoking DELETE /project/:id.
 */
export function DeleteProjectModal({
  open,
  projectName,
  subdomain,
  deleting,
  error,
  onCancel,
  onConfirm,
}: DeleteProjectModalProps) {
  const [confirmText, setConfirmText] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setConfirmText('');
      return;
    }
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !deleting) {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleting, onCancel, open]);

  if (!open) return null;

  const isExactMatch = confirmText === projectName;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isExactMatch || deleting) return;
    void onConfirm();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
      onClick={() => {
        if (!deleting) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-project-title"
        aria-describedby="delete-project-desc"
        className="w-full max-w-[440px] bg-[var(--panel)] border border-[var(--border-strong)] rounded-[6px] overflow-hidden"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--border)]">
          <h2
            id="delete-project-title"
            className="text-[14px] font-medium text-[var(--text)]"
          >
            Delete project
          </h2>
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            aria-label="Close delete dialog"
            title="Close"
            className="inline-flex items-center justify-center w-7 h-7 rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] cursor-pointer disabled:opacity-50 focus-visible:outline-1 focus-visible:outline-[var(--accent)]"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div id="delete-project-desc" className="space-y-2 text-[13px] text-[var(--text-muted)]">
            <p>
              This permanently removes the container, Caddy reverse-proxy route
              for{' '}
              <span className="font-mono-data text-[12px] text-[var(--text)]">
                {subdomain}.shipflow.in
              </span>
              , and MongoDB project record. This action cannot be undone.
            </p>
          </div>

          <div>
            <label htmlFor="delete-confirm-input" className="sf-label">
              Type{' '}
              <span className="text-[var(--text)] normal-case tracking-normal">
                {projectName}
              </span>{' '}
              to confirm
            </label>
            <input
              ref={inputRef}
              id="delete-confirm-input"
              type="text"
              value={confirmText}
              onChange={(event) => setConfirmText(event.target.value)}
              disabled={deleting}
              autoComplete="off"
              spellCheck={false}
              placeholder={projectName}
              className="sf-input font-mono-data"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="px-3 py-2 rounded-[4px] border border-[var(--danger)] bg-[#1a0f0f] font-mono-data text-[12px] text-[var(--text)]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={deleting}
              className="sf-btn-ghost"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isExactMatch || deleting}
              className="sf-btn-danger"
            >
              {deleting ? 'Deleting…' : 'Delete project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

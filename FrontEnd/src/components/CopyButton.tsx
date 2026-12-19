import { useEffect, useRef, useState } from 'react';
import { CopyIcon } from './AppIcons';

interface CopyButtonProps {
  value: string;
  label?: string;
  ariaLabel?: string;
  title?: string;
  compact?: boolean;
  className?: string;
}

async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Inline copy button: switches `Copy` → `Copied ✓` for 1.5s without toasts.
 */
export function CopyButton({
  value,
  label = 'Copy',
  ariaLabel,
  title,
  compact = false,
  className = '',
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleCopy() {
    const ok = await copyText(value);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1500);
  }

  const resolvedTitle = copied ? 'Copied' : title || `Copy ${label}`;

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={ariaLabel || resolvedTitle}
      title={resolvedTitle}
      className={[
        'inline-flex items-center justify-center gap-1 rounded-[4px] border border-[var(--border)] bg-transparent font-mono-data text-[11px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] hover:border-[var(--border-strong)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] cursor-pointer transition-colors duration-120 shrink-0',
        compact ? 'h-[24px] px-1.5' : 'h-[28px] px-2',
        copied ? 'text-[var(--text)] border-[var(--border-strong)]' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {copied ? (
        <span>Copied ✓</span>
      ) : (
        <>
          <CopyIcon className="w-3 h-3 shrink-0" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

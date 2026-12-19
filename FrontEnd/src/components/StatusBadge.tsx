import type { DeploymentStatus } from '../types/shipflow';
import { getStatusMeta } from '../lib/statusMap';

interface StatusDotProps {
  status: DeploymentStatus | string;
  className?: string;
}

export function StatusDot({ status, className = '' }: StatusDotProps) {
  const meta = getStatusMeta(status);

  return (
    <span
      aria-hidden="true"
      className={[
        'inline-block w-2 h-2 rounded-full shrink-0',
        meta.pulse ? 'sf-status-pulse' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ backgroundColor: meta.color }}
    />
  );
}

interface StatusBadgeProps {
  status: DeploymentStatus | string;
  className?: string;
}

/**
 * Reusable status badge per shipflow-ui spec:
 * [● Building] — mono 11px uppercase, 12% tinted bg, 1px 30% border.
 * Never a solid filled pill.
 */
export function StatusBadge({ status, className = '' }: StatusBadgeProps) {
  const meta = getStatusMeta(status);

  return (
    <span
      title={meta.label}
      className={[
        'inline-flex items-center gap-1.5 h-[22px] px-2 rounded-[4px] border font-mono-data text-[11px] font-medium uppercase tracking-[0.04em] whitespace-nowrap shrink-0',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        color: meta.color,
        backgroundColor: meta.bg,
        borderColor: meta.border,
      }}
    >
      <StatusDot status={status} />
      <span>{meta.label}</span>
    </span>
  );
}

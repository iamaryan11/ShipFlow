import { useEffect, useState } from 'react';
import {
  formatDuration,
  type DerivedPhaseState,
  type PhaseStatus,
} from '../lib/logParser';
import type { BuildPhaseKey, SocketConnectionState } from '../types/shipflow';
import { CheckIcon, ChevronDownIcon, ChevronRightIcon } from './AppIcons';
import { LogTerminal } from './LogTerminal';

interface PhaseBlocksProps {
  deploymentId: string;
  phases: DerivedPhaseState[];
  connectionState: SocketConnectionState;
  isLiveBuild: boolean;
  emptyPhaseMessage?: string;
}

const STORAGE_PREFIX = 'shipflow.ui.phase-expand.';

function readSavedPhaseState(deploymentId: string): Partial<Record<BuildPhaseKey, boolean>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(`${STORAGE_PREFIX}${deploymentId}`);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Partial<Record<BuildPhaseKey, boolean>>;
  } catch {
    return {};
  }
}

function savePhaseState(
  deploymentId: string,
  state: Partial<Record<BuildPhaseKey, boolean>>
): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(
      `${STORAGE_PREFIX}${deploymentId}`,
      JSON.stringify(state)
    );
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function PhaseStatusIndicator({ status }: { status: PhaseStatus }) {
  if (status === 'complete') {
    return (
      <span
        className="inline-flex items-center gap-1 font-mono-data text-[11px]"
        style={{ color: 'var(--success)' }}
      >
        <CheckIcon className="w-3 h-3 shrink-0" />
        <span>done</span>
      </span>
    );
  }
  if (status === 'active') {
    return (
      <span
        className="inline-flex items-center gap-1.5 font-mono-data text-[11px]"
        style={{ color: 'var(--accent)' }}
      >
        <span
          aria-hidden="true"
          className="inline-block w-1.5 h-1.5 rounded-full sf-status-pulse"
          style={{ backgroundColor: 'var(--accent)' }}
        />
        <span>live</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span
        className="inline-flex items-center gap-1.5 font-mono-data text-[11px]"
        style={{ color: 'var(--danger)' }}
      >
        <span
          aria-hidden="true"
          className="inline-block w-1.5 h-1.5 rounded-full"
          style={{ backgroundColor: 'var(--danger)' }}
        />
        <span>failed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-mono-data text-[11px] text-[var(--text-faint)]">
      <span
        aria-hidden="true"
        className="inline-block w-1.5 h-1.5 rounded-full border border-[var(--text-faint)]"
      />
      <span>pending</span>
    </span>
  );
}

/**
 * Warp-style collapsible build phase stack:
 * - Collapsed by default except the active (or failed) phase block.
 * - Remembers expanded/collapsed state per deployment in sessionStorage.
 * - Left 2px --accent bar on the active block only.
 */
export function PhaseBlocks({
  deploymentId,
  phases,
  connectionState,
  isLiveBuild,
  emptyPhaseMessage = 'no log lines captured for this phase.',
}: PhaseBlocksProps) {
  const [expanded, setExpanded] = useState<Partial<Record<BuildPhaseKey, boolean>>>(() => {
    const saved = readSavedPhaseState(deploymentId);
    if (Object.keys(saved).length > 0) return saved;
    const active = phases.find((p) => p.status === 'active');
    const failed = phases.find((p) => p.status === 'failed');
    const target = active || failed;
    return target ? { [target.key]: true } : {};
  });

  // Reset stored map when switching deploymentId
  useEffect(() => {
    const saved = readSavedPhaseState(deploymentId);
    if (Object.keys(saved).length > 0) {
      setExpanded(saved);
      return;
    }
    const active = phases.find((p) => p.status === 'active');
    const failed = phases.find((p) => p.status === 'failed');
    const target = active || failed;
    setExpanded(target ? { [target.key]: true } : {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deploymentId]);

  function togglePhase(key: BuildPhaseKey) {
    setExpanded((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      savePhaseState(deploymentId, next);
      return next;
    });
  }

  return (
    <div className="space-y-2" role="region" aria-label="Build phases">
      {phases.map((phase) => {
        const isActive = phase.status === 'active';
        const isFailed = phase.status === 'failed';
        const isOpen = Boolean(expanded[phase.key]);
        const borderLeftClass = isActive
          ? 'border-l-2 border-l-[var(--accent)]'
          : isFailed
            ? 'border-l-2 border-l-[var(--danger)]'
            : '';

        return (
          <section
            key={phase.key}
            className={[
              'bg-[var(--panel)] border border-[var(--border)] rounded-[6px] overflow-hidden',
              borderLeftClass,
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <button
              type="button"
              onClick={() => togglePhase(phase.key)}
              aria-expanded={isOpen}
              className="w-full h-[42px] px-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--panel-hover)] cursor-pointer transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-inset focus-visible:outline-[var(--accent)]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {isOpen ? (
                  <ChevronDownIcon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                ) : (
                  <ChevronRightIcon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                )}
                <span className="font-mono-data text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text)] shrink-0">
                  [{phase.label}]
                </span>
                <span className="font-mono-data text-[12px] text-[var(--text-muted)] truncate">
                  {phase.command}
                </span>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <span className="hidden sm:inline font-mono-data text-[11px] text-[var(--text-faint)] tabular-nums">
                  {phase.logs.length > 0 ? `${phase.logs.length} lines` : '0 lines'}
                </span>
                <span className="font-mono-data text-[11px] text-[var(--text-muted)] tabular-nums w-[52px] text-right">
                  {phase.durationMs !== null ? formatDuration(phase.durationMs) : '—'}
                </span>
                <div className="w-[62px] flex justify-end">
                  <PhaseStatusIndicator status={phase.status} />
                </div>
              </div>
            </button>

            {isOpen && (
              <LogTerminal
                logs={phase.logs}
                title={`${phase.label} · ${phase.command}`}
                connectionState={connectionState}
                isLive={isLiveBuild && isActive}
                emptyMessage={emptyPhaseMessage}
                maxHeight={360}
                embedded
              />
            )}
          </section>
        );
      })}
    </div>
  );
}

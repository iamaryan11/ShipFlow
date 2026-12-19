import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type UIEvent,
} from 'react';
import {
  formatLogsAsPlainText,
  formatLogTime,
  SOURCE_TAG_STYLES,
  type IndexedLogEntry,
} from '../lib/logParser';
import type { SocketConnectionState } from '../types/shipflow';
import { ArrowDownIcon } from './AppIcons';
import { CopyButton } from './CopyButton';

const ROW_HEIGHT = 22;
const OVERSCAN = 14;
const BOTTOM_THRESHOLD_PX = 28;

interface LogTerminalProps {
  logs: IndexedLogEntry[];
  title?: string;
  connectionState?: SocketConnectionState;
  isLive?: boolean;
  emptyMessage?: string;
  truncatedCount?: number;
  maxHeight?: number;
  embedded?: boolean;
  className?: string;
}

/**
 * Sentry-grade virtualized developer log terminal:
 * - Fixed-height windowing so 5,000+ lines scroll smoothly without locking the main thread.
 * - Right-aligned non-selectable line numbers in --text-faint.
 * - Fixed 4-color source tags ([RAILPACK], [DOCKER], [CADDY], [SYSTEM]).
 * - Error lines: 2px --danger left border + #1a0f0f tint (never red-on-red).
 * - Auto-scroll pins to bottom and pauses immediately when the user scrolls up,
 *   showing a flat floating "↓ Jump to live" pill.
 * - Inline Copy → Copied ✓ (no toasts).
 */
export function LogTerminal({
  logs,
  title = 'build logs',
  connectionState = 'idle',
  isLive = false,
  emptyMessage = 'no log lines received yet.',
  truncatedCount = 0,
  maxHeight = 420,
  embedded = false,
  className = '',
}: LogTerminalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState<number>(0);
  const [viewportHeight, setViewportHeight] = useState<number>(maxHeight);
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [isAtBottom, setIsAtBottom] = useState<boolean>(true);
  const programScrollRef = useRef<boolean>(false);

  const plainText = useMemo(() => formatLogsAsPlainText(logs), [logs]);

  // Measure actual scroll container height for accurate virtualization window
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateHeight = () => {
      const nextHeight = el.clientHeight;
      if (nextHeight > 0) setViewportHeight(nextHeight);
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateHeight);
    return () => window.removeEventListener('resize', updateHeight);
  }, []);

  const totalHeight = logs.length * ROW_HEIGHT;

  // Pin scroll to bottom when autoScroll is enabled and new lines arrive
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !autoScroll || logs.length === 0) return;

    const targetTop = Math.max(0, totalHeight - el.clientHeight);
    programScrollRef.current = true;
    el.scrollTop = targetTop;
    setScrollTop(targetTop);
    setIsAtBottom(true);
    // Reset flag after current frame so scroll event doesn't trip pause
    const id = window.requestAnimationFrame(() => {
      programScrollRef.current = false;
    });
    return () => window.cancelAnimationFrame(id);
  }, [autoScroll, logs.length, totalHeight]);

  const handleScroll = useCallback((event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    const nextTop = el.scrollTop;
    setScrollTop(nextTop);

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom <= BOTTOM_THRESHOLD_PX;
    setIsAtBottom(nearBottom);

    if (programScrollRef.current) return;

    if (!nearBottom) {
      setAutoScroll((prev) => (prev ? false : prev));
    }
  }, []);

  const handleJumpToLive = useCallback(() => {
    const el = containerRef.current;
    setAutoScroll(true);
    setIsAtBottom(true);
    if (!el) return;
    const targetTop = Math.max(0, el.scrollHeight - el.clientHeight);
    programScrollRef.current = true;
    el.scrollTop = targetTop;
    setScrollTop(targetTop);
    window.requestAnimationFrame(() => {
      programScrollRef.current = false;
    });
  }, []);

  const handleToggleAutoScroll = useCallback(() => {
    setAutoScroll((prev) => {
      const next = !prev;
      if (next && containerRef.current) {
        const el = containerRef.current;
        const targetTop = Math.max(0, el.scrollHeight - el.clientHeight);
        programScrollRef.current = true;
        el.scrollTop = targetTop;
        setScrollTop(targetTop);
        setIsAtBottom(true);
        window.requestAnimationFrame(() => {
          programScrollRef.current = false;
        });
      }
      return next;
    });
  }, []);

  // Calculate visible slice
  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const visibleCount = Math.ceil(viewportHeight / ROW_HEIGHT) + OVERSCAN * 2;
  const endIndex = Math.min(logs.length, startIndex + visibleCount);
  const visibleLogs = logs.slice(startIndex, endIndex);
  const lineNumberWidthCh = Math.max(3, String(logs[logs.length - 1]?.seq ?? logs.length).length);

  const showLiveDot = isLive && connectionState === 'connected';
  const connectionLabel =
    connectionState === 'connected'
      ? showLiveDot
        ? 'follow live'
        : 'connected'
      : connectionState === 'connecting'
        ? 'connecting'
        : connectionState === 'reconnecting'
          ? 'reconnecting'
          : connectionState === 'disconnected'
            ? 'offline'
            : 'idle';

  return (
    <div
      className={[
        'bg-[#0d0d0d] flex flex-col min-w-0',
        embedded
          ? 'border-t border-[var(--border)]'
          : 'border border-[var(--border)] rounded-[6px] overflow-hidden',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[var(--panel)] border-b border-[var(--border)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-mono-data text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text)] truncate">
            {title}
          </span>
          <span className="font-mono-data text-[11px] text-[var(--text-faint)] tabular-nums shrink-0">
            {logs.length.toLocaleString()} {logs.length === 1 ? 'line' : 'lines'}
          </span>
          {truncatedCount > 0 && (
            <span
              className="font-mono-data text-[11px] text-[var(--text-muted)] shrink-0"
              title="Older lines evicted from the 5,000-line client ring buffer"
            >
              (ring buffer: -{truncatedCount.toLocaleString()})
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            title={`Socket status: ${connectionLabel}`}
            className={[
              'inline-flex items-center gap-1.5 h-[24px] px-2 rounded-[4px] border font-mono-data text-[11px] uppercase tracking-[0.04em]',
              showLiveDot
                ? 'border-[var(--accent)] text-[var(--text)]'
                : 'border-[var(--border)] text-[var(--text-muted)]',
            ].join(' ')}
          >
            <span
              aria-hidden="true"
              className={[
                'inline-block w-1.5 h-1.5 rounded-full shrink-0',
                showLiveDot ? 'sf-status-pulse' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                backgroundColor: showLiveDot
                  ? 'var(--accent)'
                  : connectionState === 'connecting' ||
                      connectionState === 'reconnecting'
                    ? 'var(--warn)'
                    : 'var(--text-faint)',
              }}
            />
            <span>{connectionLabel}</span>
          </span>

          <button
            type="button"
            onClick={handleToggleAutoScroll}
            aria-pressed={autoScroll}
            title={
              autoScroll
                ? 'Auto-scroll pinned to bottom (click to pause)'
                : 'Auto-scroll paused (click to resume)'
            }
            className={[
              'h-[24px] px-2 rounded-[4px] border font-mono-data text-[11px] uppercase tracking-[0.04em] cursor-pointer transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-[var(--accent)]',
              autoScroll
                ? 'border-[var(--border-strong)] bg-[var(--panel-hover)] text-[var(--text)]'
                : 'border-[var(--border)] bg-transparent text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)]',
            ].join(' ')}
          >
            auto-scroll {autoScroll ? 'on' : 'off'}
          </button>

          <CopyButton
            value={plainText}
            label="Copy"
            ariaLabel="Copy visible logs"
            title="Copy visible log buffer"
            compact
          />
        </div>
      </div>

      {/* Scrollable virtualized viewport */}
      <div className="relative min-w-0">
        {logs.length === 0 ? (
          <div className="px-4 py-8 font-mono-data text-[12px] text-[var(--text-muted)]">
            {emptyMessage}
          </div>
        ) : (
          <div
            ref={containerRef}
            onScroll={handleScroll}
            role="log"
            aria-label={title}
            aria-live={isLive ? 'polite' : 'off'}
            tabIndex={0}
            className="overflow-auto focus-visible:outline-1 focus-visible:outline-inset focus-visible:outline-[var(--accent)]"
            style={{ maxHeight: `${maxHeight}px`, minHeight: `${Math.min(maxHeight, 120)}px` }}
          >
            <div
              className="relative min-w-full w-max"
              style={{ height: `${totalHeight}px` }}
            >
              {visibleLogs.map((entry, idx) => {
                const rowIndex = startIndex + idx;
                const tag = SOURCE_TAG_STYLES[entry.sourceTag];
                const top = rowIndex * ROW_HEIGHT;

                return (
                  <div
                    key={`${entry.seq}-${rowIndex}`}
                    className={[
                      'absolute left-0 right-0 flex items-center gap-2.5 pr-4 font-mono-data text-[13px] leading-[1.5] whitespace-pre',
                      entry.isError
                        ? 'bg-[#1a0f0f] border-l-2 border-l-[var(--danger)] pl-2.5'
                        : 'border-l-2 border-l-transparent pl-2.5 hover:bg-[#141414]',
                    ].join(' ')}
                    style={{
                      top: `${top}px`,
                      height: `${ROW_HEIGHT}px`,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className="select-none text-right text-[11px] text-[var(--text-faint)] tabular-nums shrink-0"
                      style={{ width: `${lineNumberWidthCh}ch` }}
                    >
                      {entry.seq}
                    </span>

                    <span className="text-[11px] text-[var(--text-faint)] tabular-nums shrink-0">
                      {formatLogTime(entry.timestamp)}
                    </span>

                    <span
                      className="inline-flex items-center px-1 rounded-[3px] border text-[10px] leading-[16px] tracking-[0.03em] shrink-0"
                      style={{
                        color: tag.color,
                        backgroundColor: tag.bg,
                        borderColor: tag.border,
                      }}
                    >
                      {tag.label}
                    </span>

                    <span className="text-[var(--text)]">{entry.line}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Flat floating jump-to-live button when user scrolled up */}
        {logs.length > 0 && !isAtBottom && (
          <button
            type="button"
            onClick={handleJumpToLive}
            title="Jump to latest log line and resume auto-scroll"
            className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 h-[28px] px-2.5 rounded-[4px] bg-[var(--panel)] border border-[var(--accent)] font-mono-data text-[11px] text-[var(--text)] hover:bg-[var(--panel-hover)] cursor-pointer transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-[var(--accent)]"
          >
            <ArrowDownIcon className="w-3 h-3 shrink-0" />
            <span>Jump to live</span>
          </button>
        )}
      </div>
    </div>
  );
}

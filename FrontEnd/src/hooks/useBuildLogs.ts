import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_URL } from '../api/client';
import {
  getLogFingerprint,
  indexLogEntry,
  LOG_RING_BUFFER_LIMIT,
  parseTimestampMs,
  type IndexedLogEntry,
} from '../lib/logParser';
import { normalizeDeploymentStatus } from '../lib/statusMap';
import type {
  BuildPhaseKey,
  BuildStatusPayload,
  ClientToServerEvents,
  DeploymentStatus,
  LogEntry,
  LogLinePayload,
  ServerToClientEvents,
  SocketConnectionState,
} from '../types/shipflow';

export interface UseBuildLogsOptions {
  projectId: string | undefined;
  enabled?: boolean;
  onStatusUpdate?: (payload: { status: DeploymentStatus; liveUrl?: string }) => void;
}

export interface UseBuildLogsResult {
  logs: IndexedLogEntry[];
  connectionState: SocketConnectionState;
  liveStatus: DeploymentStatus | null;
  liveUrl: string | undefined;
  serverMessage: string | null;
  lastEventAt: string | null;
  truncatedCount: number;
  clearLogs: () => void;
  reconnect: () => void;
}

/**
 * Typed Socket.io hook honoring FrontEnd/GEMINI.md contract:
 * - Emits `subscribe:build` `{ projectId }` on mount/reconnect
 * - Emits `unsubscribe:build` `{ projectId }` on unmount
 * - Listens to `log:backlog`, `log:line`, `build:status`, and `status`
 * - Uses a bounded 5,000-line ring buffer + requestAnimationFrame batching
 *   so fast build streams never lock the main thread.
 */
export function useBuildLogs({
  projectId,
  enabled = true,
  onStatusUpdate,
}: UseBuildLogsOptions): UseBuildLogsResult {
  const [logs, setLogs] = useState<IndexedLogEntry[]>([]);
  const [connectionState, setConnectionState] =
    useState<SocketConnectionState>('idle');
  const [liveStatus, setLiveStatus] = useState<DeploymentStatus | null>(null);
  const [liveUrl, setLiveUrl] = useState<string | undefined>(undefined);
  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [lastEventAt, setLastEventAt] = useState<string | null>(null);
  const [truncatedCount, setTruncatedCount] = useState<number>(0);

  const socketRef = useRef<Socket<
    ServerToClientEvents,
    ClientToServerEvents
  > | null>(null);
  const seqRef = useRef<number>(1);
  const lastPhaseRef = useRef<BuildPhaseKey>('CLONE');
  const seenFingerprintsRef = useRef<Set<string>>(new Set());
  const pendingLinesRef = useRef<LogLinePayload[]>([]);
  const rafRef = useRef<number | null>(null);
  const onStatusUpdateRef = useRef(onStatusUpdate);
  const truncatedRef = useRef<number>(0);

  useEffect(() => {
    onStatusUpdateRef.current = onStatusUpdate;
  }, [onStatusUpdate]);

  const flushPendingLines = useCallback(() => {
    rafRef.current = null;
    const batch = pendingLinesRef.current;
    if (batch.length === 0) return;
    pendingLinesRef.current = [];

    const incoming: IndexedLogEntry[] = [];
    for (const item of batch) {
      const fp = getLogFingerprint(item);
      if (seenFingerprintsRef.current.has(fp)) continue;
      seenFingerprintsRef.current.add(fp);

      const indexed = indexLogEntry(item, seqRef.current++, lastPhaseRef.current);
      lastPhaseRef.current = indexed.phase;
      incoming.push(indexed);
    }

    if (incoming.length === 0) return;

    const latestTs = incoming[incoming.length - 1].timestamp;
    if (latestTs) setLastEventAt(latestTs);

    setLogs((prev) => {
      const combined = prev.concat(incoming);
      if (combined.length > LOG_RING_BUFFER_LIMIT) {
        const dropCount = combined.length - LOG_RING_BUFFER_LIMIT;
        truncatedRef.current += dropCount;
        setTruncatedCount(truncatedRef.current);
        return combined.slice(dropCount);
      }
      return combined;
    });
  }, []);

  const scheduleFlush = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(flushPendingLines);
  }, [flushPendingLines]);

  const clearLogs = useCallback(() => {
    pendingLinesRef.current = [];
    seenFingerprintsRef.current.clear();
    seqRef.current = 1;
    lastPhaseRef.current = 'CLONE';
    truncatedRef.current = 0;
    setTruncatedCount(0);
    setLogs([]);
  }, []);

  const reconnect = useCallback(() => {
    const socket = socketRef.current;
    if (!socket) return;
    setConnectionState('reconnecting');
    if (socket.connected) {
      if (projectId) {
        socket.emit('subscribe:build', { projectId });
      }
      setConnectionState('connected');
    } else {
      socket.connect();
    }
  }, [projectId]);

  useEffect(() => {
    if (!enabled || !projectId) {
      setConnectionState('idle');
      return;
    }

    // Reset state cleanly when switching projects
    pendingLinesRef.current = [];
    seenFingerprintsRef.current.clear();
    seqRef.current = 1;
    lastPhaseRef.current = 'CLONE';
    truncatedRef.current = 0;
    setTruncatedCount(0);
    setLogs([]);
    setLiveStatus(null);
    setLiveUrl(undefined);
    setServerMessage(null);
    setLastEventAt(null);
    setConnectionState('connecting');

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(
      SOCKET_URL,
      {
        withCredentials: true,
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 8,
        reconnectionDelay: 1000,
      }
    );

    socketRef.current = socket;

    const subscribe = () => {
      socket.emit('subscribe:build', { projectId });
    };

    const handleConnect = () => {
      setConnectionState('connected');
      subscribe();
    };

    const handleDisconnect = () => {
      setConnectionState('disconnected');
    };

    const handleConnectError = () => {
      setConnectionState('disconnected');
    };

    const handleReconnectAttempt = () => {
      setConnectionState('reconnecting');
    };

    const handleServerStatus = (message: string) => {
      if (typeof message === 'string') {
        setServerMessage(message);
      }
    };

    const handleBacklog = (entries: LogEntry[]) => {
      if (!Array.isArray(entries) || entries.length === 0) return;

      // Sort backlog monotonically by timestamp while preserving relative order on ties
      const ordered = entries
        .map((entry, idx) => ({ entry, idx, ms: parseTimestampMs(entry.timestamp) }))
        .sort((a, b) => (a.ms !== b.ms ? a.ms - b.ms : a.idx - b.idx))
        .map((item) => item.entry);

      seenFingerprintsRef.current.clear();
      seqRef.current = 1;
      lastPhaseRef.current = 'CLONE';

      const indexedAll: IndexedLogEntry[] = [];
      for (const entry of ordered) {
        if (!entry || typeof entry.line !== 'string') continue;
        const normalizedEntry: LogEntry = {
          projectId: entry.projectId ?? projectId,
          line: entry.line,
          stream: entry.stream || 'stdout',
          timestamp: entry.timestamp || new Date().toISOString(),
        };
        const fp = getLogFingerprint(normalizedEntry);
        if (seenFingerprintsRef.current.has(fp)) continue;
        seenFingerprintsRef.current.add(fp);

        const indexed = indexLogEntry(
          normalizedEntry,
          seqRef.current++,
          lastPhaseRef.current
        );
        lastPhaseRef.current = indexed.phase;
        indexedAll.push(indexed);
      }

      if (indexedAll.length > LOG_RING_BUFFER_LIMIT) {
        const dropCount = indexedAll.length - LOG_RING_BUFFER_LIMIT;
        truncatedRef.current = dropCount;
        setTruncatedCount(dropCount);
        setLogs(indexedAll.slice(dropCount));
      } else {
        truncatedRef.current = 0;
        setTruncatedCount(0);
        setLogs(indexedAll);
      }

      const last = indexedAll[indexedAll.length - 1];
      if (last?.timestamp) {
        setLastEventAt(last.timestamp);
      }
    };

    const handleLogLine = (payload: LogLinePayload) => {
      if (!payload || typeof payload.line !== 'string') return;
      if (payload.projectId && payload.projectId !== projectId) return;

      pendingLinesRef.current.push({
        projectId: payload.projectId || projectId,
        line: payload.line,
        stream: payload.stream || 'stdout',
        timestamp: payload.timestamp || new Date().toISOString(),
      });
      scheduleFlush();
    };

    const handleBuildStatus = (payload: BuildStatusPayload) => {
      if (!payload) return;
      if (payload.projectId && payload.projectId !== projectId) return;

      const normalized = normalizeDeploymentStatus(payload.status);
      setLiveStatus(normalized);
      if (payload.liveUrl) {
        setLiveUrl(payload.liveUrl);
      }
      setLastEventAt(new Date().toISOString());
      onStatusUpdateRef.current?.({
        status: normalized,
        liveUrl: payload.liveUrl,
      });
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('connect_error', handleConnectError);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.on('status', handleServerStatus);
    socket.on('log:backlog', handleBacklog);
    socket.on('log:line', handleLogLine);
    socket.on('build:status', handleBuildStatus);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      pendingLinesRef.current = [];
      if (socket.connected) {
        socket.emit('unsubscribe:build', { projectId });
      }
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off('status', handleServerStatus);
      socket.off('log:backlog', handleBacklog);
      socket.off('log:line', handleLogLine);
      socket.off('build:status', handleBuildStatus);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [enabled, projectId, scheduleFlush]);

  return {
    logs,
    connectionState,
    liveStatus,
    liveUrl,
    serverMessage,
    lastEventAt,
    truncatedCount,
    clearLogs,
    reconnect,
  };
}

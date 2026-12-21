import type { CharacterData } from '../shared/gameData';
import {
  HTTP_FALLBACK_FAILURE_THRESHOLD,
  WS_CONNECT_TIMEOUT_MS,
  computeHeartbeatTimeoutMs,
  computeReconnectDelayMs,
  diagnoseConnectionIssue,
  measurePingSummary,
  shouldSwitchToHttpFallback,
  type ConnectionDiagnosisResult,
  type ConnectionStability,
  type PingSummary,
  type TransportMode,
} from '../shared/reconnectPolicy';

export interface RealtimeJoinParams {
  playerId: string;
  character: CharacterData;
  getAuthToken: () => string | null;
  getJoinPrefs: () => { chaseMode: 'follow' | 'stand'; autoTargetNext: boolean };
  getCurrentCharacter?: () => CharacterData;
}

export interface RealtimeMetrics {
  mode: TransportMode;
  connected: boolean;
  pingMs: number;
  jitterMs: number;
  packetLossPct: number;
  missedHeartbeats: number;
  msgsInPerSec: number;
  kbInPerSec: number;
  msgsOutPerSec: number;
  kbOutPerSec: number;
  totalBytesIn: number;
  totalBytesOut: number;
  wsHandshakeMs: number;
  wsRttMs: number;
  httpRttMs: number;
  serverTickAvgMs: number;
  eventLoopLagMs: number;
  stability: ConnectionStability;
  diagnosisLabel: string;
  reconnectCount: number;
  consecutiveWsFailures: number;
  forcedHttpFallback: boolean;
  fallbackReason: string | null;
  lastError: string | null;
}

export interface ConnectionCheckResult {
  name: string;
  ok: boolean;
  detail: string;
  latencyMs?: number;
}

export interface ConnectionTestReport {
  ranAt: number;
  online: boolean;
  networkType: string;
  effectiveType: string;
  downlinkMbps: number | null;
  activeMode: TransportMode;
  httpRttMs: number;
  wsHandshakeMs: number;
  wsRttMs: number;
  wsPingSummary: PingSummary;
  packetLossPct: number;
  missedHeartbeats: number;
  msgsInPerSec: number;
  msgsOutPerSec: number;
  kbInPerSec: number;
  kbOutPerSec: number;
  serverTickAvgMs: number;
  eventLoopLagMs: number;
  serverMemoryRssMb: number | null;
  serverRuntime: string;
  clientFps: number | null;
  diagnosis: ConnectionDiagnosisResult;
  pingSummary: PingSummary;
  checks: ConnectionCheckResult[];
  recommendation: string;
}

function defaultMetrics(): RealtimeMetrics {
  return {
    mode: 'disconnected',
    connected: false,
    pingMs: 0,
    jitterMs: 0,
    packetLossPct: 0,
    missedHeartbeats: 0,
    msgsInPerSec: 0,
    kbInPerSec: 0,
    msgsOutPerSec: 0,
    kbOutPerSec: 0,
    totalBytesIn: 0,
    totalBytesOut: 0,
    wsHandshakeMs: 0,
    wsRttMs: 0,
    httpRttMs: 0,
    serverTickAvgMs: 0,
    eventLoopLagMs: 0,
    stability: 'offline',
    diagnosisLabel: 'Disconnected',
    reconnectCount: 0,
    consecutiveWsFailures: 0,
    forcedHttpFallback: false,
    fallbackReason: null,
    lastError: null,
  };
}

function metricsSignature(m: RealtimeMetrics): string {
  return [
    m.mode,
    m.connected ? 1 : 0,
    m.pingMs,
    m.jitterMs,
    m.packetLossPct,
    m.missedHeartbeats,
    m.msgsInPerSec,
    m.kbInPerSec,
    m.msgsOutPerSec,
    m.kbOutPerSec,
    m.wsHandshakeMs,
    m.wsRttMs,
    m.httpRttMs,
    Math.round(m.serverTickAvgMs * 10),
    Math.round(m.eventLoopLagMs * 10),
    m.stability,
    m.diagnosisLabel,
    m.reconnectCount,
    m.consecutiveWsFailures,
    m.forcedHttpFallback ? 1 : 0,
    m.fallbackReason || '',
    m.lastError || '',
  ].join('|');
}

export class RealtimeGameClient {
  private ws: WebSocket | null = null;
  private probeWs: WebSocket | null = null;
  private joinParams: RealtimeJoinParams | null = null;
  private stopped = true;
  private metrics: RealtimeMetrics = defaultMetrics();
  private lastEmittedSig = '';
  private listeners = new Set<(m: RealtimeMetrics) => void>();
  private messageHandler: ((msg: Record<string, any>) => void) | null = null;
  private connectionChangeHandler: ((connected: boolean, mode: TransportMode) => void) | null = null;

  private wsConnectTimer: number | null = null;
  private wsPingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private httpPollTimer: number | null = null;
  private statsTimer: number | null = null;
  private lastWsUpgradeProbeAt = 0;

  private httpPlayerId = '';
  private httpToken = '';
  private httpActionQueue: Record<string, unknown>[] = [];
  private httpInFlight = false;
  private lastOutboxActionAt = 0;

  private windowMsgCount = 0;
  private windowByteCount = 0;
  private windowOutMsgCount = 0;
  private windowOutByteCount = 0;
  private recentPings: number[] = [];
  private pingLossWindow: (number | null)[] = [];
  private pendingPingAt: number | null = null;
  private lastPongAt = 0;
  private onlineListenersAttached = false;

  private readonly handleBrowserOnline = () => {
    if (this.stopped || !this.joinParams) return;
    if (this.metrics.mode === 'reconnecting' || this.metrics.mode === 'disconnected') {
      this.metrics.consecutiveWsFailures = 0;
      this.metrics.lastError = null;
      this.clearTimers();
      this.openWebSocketAttempt();
    }
  };

  private readonly handleBrowserOffline = () => {
    if (this.stopped) return;
    this.metrics.stability = 'offline';
    this.metrics.diagnosisLabel = 'Offline';
    this.metrics.lastError = 'Browser reports offline';
    this.emitMetrics(true);
  };

  public getMetrics(): RealtimeMetrics {
    return { ...this.metrics };
  }

  public getLatencySnapshot(): { pingMs: number; jitterMs: number; mode: TransportMode } {
    return {
      pingMs: this.metrics.pingMs,
      jitterMs: this.metrics.jitterMs,
      mode: this.metrics.mode,
    };
  }

  public subscribeMetrics(cb: (m: RealtimeMetrics) => void): () => void {
    this.listeners.add(cb);
    cb(this.getMetrics());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private refreshLiveStability() {
    if (!this.metrics.connected) {
      this.metrics.stability = this.metrics.mode === 'reconnecting' ? 'unstable' : 'offline';
      this.metrics.diagnosisLabel =
        this.metrics.mode === 'reconnecting' ? 'Reconnecting' : 'Disconnected';
      return;
    }
    const diag = diagnoseConnectionIssue({
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      httpOk: this.metrics.mode === 'http_fallback' || this.metrics.httpRttMs > 0 || true,
      httpAvgMs: this.metrics.httpRttMs || this.metrics.pingMs,
      wsOk: this.metrics.mode === 'ws',
      wsRttMs: this.metrics.wsRttMs || (this.metrics.mode === 'ws' ? this.metrics.pingMs : 0),
      wsHandshakeMs: this.metrics.wsHandshakeMs,
      jitterMs: this.metrics.jitterMs,
      packetLossPct: this.metrics.packetLossPct,
      missedHeartbeats: this.metrics.missedHeartbeats,
      serverTickAvgMs: this.metrics.serverTickAvgMs,
      eventLoopLagMs: this.metrics.eventLoopLagMs,
    });
    this.metrics.stability = diag.stability;
    this.metrics.diagnosisLabel = diag.label;
  }

  private emitMetrics(force = false) {
    if (this.listeners.size === 0) return;
    this.refreshLiveStability();
    const sig = metricsSignature(this.metrics);
    if (!force && sig === this.lastEmittedSig) return;
    this.lastEmittedSig = sig;
    const snap = this.getMetrics();
    for (const cb of this.listeners) cb(snap);
  }

  private setMode(mode: TransportMode, connected: boolean) {
    const prevConnected = this.metrics.connected;
    const prevMode = this.metrics.mode;
    this.metrics.mode = mode;
    this.metrics.connected = connected;
    if (prevConnected !== connected || prevMode !== mode) {
      this.connectionChangeHandler?.(connected, mode);
    }
    this.emitMetrics(prevConnected !== connected || prevMode !== mode);
  }

  private closeProbeSocket() {
    if (!this.probeWs) return;
    try {
      this.probeWs.onopen = null;
      this.probeWs.onmessage = null;
      this.probeWs.onerror = null;
      this.probeWs.onclose = null;
      this.probeWs.close();
    } catch {
      // ignore close errors
    }
    this.probeWs = null;
  }

  private clearTimers() {
    if (this.wsConnectTimer !== null) {
      window.clearTimeout(this.wsConnectTimer);
      this.wsConnectTimer = null;
    }
    if (this.wsPingTimer !== null) {
      window.clearInterval(this.wsPingTimer);
      this.wsPingTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.httpPollTimer !== null) {
      window.clearTimeout(this.httpPollTimer);
      this.httpPollTimer = null;
    }
    this.closeProbeSocket();
  }

  private startStatsTicker() {
    if (this.statsTimer !== null) return;
    this.statsTimer = window.setInterval(() => {
      this.metrics.msgsInPerSec = this.windowMsgCount;
      this.metrics.kbInPerSec = Math.round((this.windowByteCount / 1024) * 10) / 10;
      this.metrics.msgsOutPerSec = this.windowOutMsgCount;
      this.metrics.kbOutPerSec = Math.round((this.windowOutByteCount / 1024) * 10) / 10;
      this.windowMsgCount = 0;
      this.windowByteCount = 0;
      this.windowOutMsgCount = 0;
      this.windowOutByteCount = 0;
      this.emitMetrics(false);
    }, 1000);
  }

  private recordOutboundBytes(byteLength: number) {
    this.windowOutMsgCount += 1;
    this.windowOutByteCount += byteLength;
    this.metrics.totalBytesOut += byteLength;
  }

  private pushPingOutcome(rtt: number | null) {
    this.pingLossWindow.push(rtt);
    if (this.pingLossWindow.length > 12) this.pingLossWindow.shift();
    if (rtt !== null) {
      this.recentPings.push(rtt);
      if (this.recentPings.length > 8) this.recentPings.shift();
    }
    const summary = measurePingSummary(this.recentPings);
    const lossSummary = measurePingSummary(this.pingLossWindow);
    if (summary.received > 0) {
      this.metrics.pingMs = Math.round(summary.avgMs);
      this.metrics.jitterMs = Math.round(summary.jitterMs);
    }
    this.metrics.packetLossPct = lossSummary.packetLossPct;
  }

  public connect(
    params: RealtimeJoinParams,
    onMessage: (msg: Record<string, any>) => void,
    onConnectionChange?: (connected: boolean, mode: TransportMode) => void
  ) {
    this.disconnect();
    this.stopped = false;
    this.joinParams = params;
    this.messageHandler = onMessage;
    this.connectionChangeHandler = onConnectionChange ?? null;
    this.metrics = {
      ...defaultMetrics(),
      forcedHttpFallback: this.metrics.forcedHttpFallback,
      mode: 'reconnecting',
    };
    this.lastEmittedSig = '';
    this.recentPings = [];
    this.pingLossWindow = [];
    this.pendingPingAt = null;
    if (typeof window !== 'undefined' && !this.onlineListenersAttached) {
      window.addEventListener('online', this.handleBrowserOnline);
      window.addEventListener('offline', this.handleBrowserOffline);
      this.onlineListenersAttached = true;
    }
    this.startStatsTicker();
    if (this.metrics.forcedHttpFallback) {
      void this.startHttpFallback('Manual Wi-Fi HTTP fallback enabled');
    } else {
      this.openWebSocketAttempt();
    }
  }

  public disconnect() {
    this.stopped = true;
    this.clearTimers();
    if (typeof window !== 'undefined' && this.onlineListenersAttached) {
      window.removeEventListener('online', this.handleBrowserOnline);
      window.removeEventListener('offline', this.handleBrowserOffline);
      this.onlineListenersAttached = false;
    }
    if (this.statsTimer !== null) {
      window.clearInterval(this.statsTimer);
      this.statsTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // ignore close errors
      }
      this.ws = null;
    }
    this.pendingPingAt = null;
    if (this.httpPlayerId && this.httpToken) {
      const pid = this.httpPlayerId;
      const tok = this.httpToken;
      this.httpPlayerId = '';
      this.httpToken = '';
      try {
        void fetch('/api/rt/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ playerId: pid, httpToken: tok }),
          keepalive: true,
        });
      } catch {
        // ignore cleanup fetch errors
      }
    }
    this.httpActionQueue = [];
    this.httpInFlight = false;
    this.setMode('disconnected', false);
  }

  public setForceHttpFallback(enabled: boolean) {
    this.metrics.forcedHttpFallback = enabled;
    if (!this.joinParams || this.stopped) {
      this.emitMetrics(true);
      return;
    }
    if (enabled) {
      if (this.ws) {
        try {
          this.ws.onclose = null;
          this.ws.close();
        } catch {
          // ignore
        }
        this.ws = null;
      }
      this.clearTimers();
      void this.startHttpFallback('Switched to HTTP Wi-Fi Fallback');
    } else {
      this.metrics.consecutiveWsFailures = 0;
      this.metrics.fallbackReason = null;
      this.clearTimers();
      void this.leaveHttpSession();
      this.openWebSocketAttempt();
    }
  }

  private async leaveHttpSession() {
    if (!this.httpPlayerId || !this.httpToken) return;
    const pid = this.httpPlayerId;
    const tok = this.httpToken;
    this.httpPlayerId = '';
    this.httpToken = '';
    try {
      await fetch('/api/rt/leave', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: pid, httpToken: tok }),
      });
    } catch {
      // ignore
    }
  }

  public isConnected(): boolean {
    if (this.metrics.mode === 'ws') {
      return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
    }
    if (this.metrics.mode === 'http_fallback') {
      return Boolean(this.httpPlayerId && this.httpToken);
    }
    return false;
  }

  public send(payload: Record<string, unknown>): boolean {
    if (this.stopped) return false;
    if (this.metrics.mode === 'ws' && this.ws && this.ws.readyState === WebSocket.OPEN) {
      // Avoid queuing stale manual movement frames when the TCP buffer is congested;
      // combat, loot, trade, and save commands are never dropped.
      if (payload.type === 'move' && payload.moving === true && this.ws.bufferedAmount > 64 * 1024) {
        return false;
      }
      const encoded = JSON.stringify(payload);
      this.ws.send(encoded);
      this.recordOutboundBytes(encoded.length);
      return true;
    }
    if (this.metrics.mode === 'http_fallback' && this.httpPlayerId && this.httpToken) {
      if (payload.type === 'move' && this.httpActionQueue.length > 0) {
        const last = this.httpActionQueue[this.httpActionQueue.length - 1];
        if (last && last.type === 'move') {
          this.httpActionQueue[this.httpActionQueue.length - 1] = payload;
          this.lastOutboxActionAt = Date.now();
          return true;
        }
      }
      if (this.httpActionQueue.length < 24) {
        this.httpActionQueue.push(payload);
      }
      this.lastOutboxActionAt = Date.now();
      return true;
    }
    return false;
  }

  private recordInboundPayload(raw: string, parsed: Record<string, any>) {
    const bytes = raw.length;
    this.windowMsgCount += 1;
    this.windowByteCount += bytes;
    this.metrics.totalBytesIn += bytes;
    if (parsed.type === 'pong' && typeof parsed.clientTime === 'number') {
      const rtt = Math.max(1, Math.round(performance.now() - parsed.clientTime));
      this.lastPongAt = Date.now();
      this.pendingPingAt = null;
      this.metrics.missedHeartbeats = 0;
      this.metrics.wsRttMs = rtt;
      if (typeof parsed.serverTickAvgMs === 'number' && Number.isFinite(parsed.serverTickAvgMs)) {
        this.metrics.serverTickAvgMs = parsed.serverTickAvgMs;
      }
      if (typeof parsed.eventLoopLagMs === 'number' && Number.isFinite(parsed.eventLoopLagMs)) {
        this.metrics.eventLoopLagMs = parsed.eventLoopLagMs;
      }
      this.pushPingOutcome(rtt);
    }
    this.messageHandler?.(parsed);
  }

  private openWebSocketAttempt() {
    if (this.stopped || !this.joinParams) return;
    this.clearTimers();
    this.setMode('reconnecting', false);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;
    let opened = false;
    let settled = false;
    const handshakeStart = performance.now();

    const failAttempt = (reason: string) => {
      if (settled || this.stopped) return;
      settled = true;
      this.pendingPingAt = null;
      if (this.wsConnectTimer !== null) {
        window.clearTimeout(this.wsConnectTimer);
        this.wsConnectTimer = null;
      }
      if (this.wsPingTimer !== null) {
        window.clearInterval(this.wsPingTimer);
        this.wsPingTimer = null;
      }
      if (this.ws) {
        try {
          this.ws.onopen = null;
          this.ws.onmessage = null;
          this.ws.onclose = null;
          this.ws.onerror = null;
          this.ws.close();
        } catch {
          // ignore
        }
        this.ws = null;
      }

      this.metrics.consecutiveWsFailures += 1;
      this.metrics.reconnectCount += 1;
      this.metrics.lastError = reason;

      if (
        this.metrics.forcedHttpFallback ||
        shouldSwitchToHttpFallback(this.metrics.consecutiveWsFailures, HTTP_FALLBACK_FAILURE_THRESHOLD)
      ) {
        void this.startHttpFallback(reason);
        return;
      }

      this.setMode('reconnecting', false);
      const delay = computeReconnectDelayMs(this.metrics.consecutiveWsFailures - 1);
      this.reconnectTimer = window.setTimeout(() => {
        this.openWebSocketAttempt();
      }, delay);
    };

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      this.wsConnectTimer = window.setTimeout(() => {
        if (!opened) {
          failAttempt('WebSocket handshake timed out (Wi-Fi / firewall block)');
        }
      }, WS_CONNECT_TIMEOUT_MS);

      ws.onopen = () => {
        if (this.stopped || settled) {
          ws.close();
          return;
        }
        opened = true;
        this.metrics.wsHandshakeMs = Math.max(1, Math.round(performance.now() - handshakeStart));
        if (this.wsConnectTimer !== null) {
          window.clearTimeout(this.wsConnectTimer);
          this.wsConnectTimer = null;
        }
        this.metrics.consecutiveWsFailures = 0;
        this.metrics.missedHeartbeats = 0;
        this.metrics.fallbackReason = null;
        this.metrics.lastError = null;
        this.lastPongAt = Date.now();
        this.setMode('ws', true);

        const params = this.joinParams!;
        const liveChar = params.getCurrentCharacter ? params.getCurrentCharacter() : params.character;
        const prefs = params.getJoinPrefs();
        const joinRaw = JSON.stringify({
          type: 'join',
          playerId: params.playerId,
          character: liveChar,
          authToken: params.getAuthToken() || undefined,
          chaseMode: prefs.chaseMode,
          autoTargetNext: prefs.autoTargetNext,
        });
        ws.send(joinRaw);
        this.recordOutboundBytes(joinRaw.length);

        const pingNow = performance.now();
        const pingRaw = JSON.stringify({ type: 'ping', clientTime: pingNow });
        this.pendingPingAt = Date.now();
        ws.send(pingRaw);
        this.recordOutboundBytes(pingRaw.length);

        this.wsPingTimer = window.setInterval(() => {
          if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
          const now = Date.now();
          if (this.pendingPingAt !== null && now - this.pendingPingAt > 4200) {
            this.metrics.missedHeartbeats += 1;
            this.pushPingOutcome(null);
            this.pendingPingAt = null;
          }
          const stallTimeoutMs = computeHeartbeatTimeoutMs(this.metrics.pingMs, this.metrics.jitterMs);
          if (now - this.lastPongAt > stallTimeoutMs) {
            failAttempt('WebSocket stalled without heartbeat');
            return;
          }
          const nextPing = JSON.stringify({ type: 'ping', clientTime: performance.now() });
          this.pendingPingAt = now;
          this.ws.send(nextPing);
          this.recordOutboundBytes(nextPing.length);
        }, 5000);
      };

      ws.onmessage = (ev) => {
        const raw = String(ev.data || '');
        if (!raw) return;
        let parsed: Record<string, any>;
        try {
          parsed = JSON.parse(raw);
        } catch {
          return;
        }
        if (parsed.type === 'kicked') {
          this.stopped = true;
        }
        this.recordInboundPayload(raw, parsed);
      };

      ws.onerror = () => {
        if (!opened) {
          failAttempt('WebSocket connection blocked or dropped');
        }
      };

      ws.onclose = () => {
        if (this.stopped) return;
        failAttempt('WebSocket disconnected');
      };
    } catch (err) {
      failAttempt(err instanceof Error ? err.message : 'WebSocket unavailable');
    }
  }

  private async startHttpFallback(reason: string) {
    if (this.stopped || !this.joinParams) return;
    this.clearTimers();
    this.metrics.fallbackReason = reason;
    this.setMode('reconnecting', false);

    const params = this.joinParams;
    const liveChar = params.getCurrentCharacter ? params.getCurrentCharacter() : params.character;
    const prefs = params.getJoinPrefs();

    try {
      const bodyStr = JSON.stringify({
        playerId: params.playerId,
        character: liveChar,
        authToken: params.getAuthToken() || undefined,
        chaseMode: prefs.chaseMode,
        autoTargetNext: prefs.autoTargetNext,
      });
      const t0 = performance.now();
      const res = await fetch('/api/rt/join', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(params.getAuthToken() ? { Authorization: `Bearer ${params.getAuthToken()}` } : {}),
        },
        body: bodyStr,
      });
      this.recordOutboundBytes(bodyStr.length);
      const rtt = Math.max(1, Math.round(performance.now() - t0));
      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errData?.error || `HTTP fallback failed (${res.status})`);
      }
      const rawText = await res.text();
      const data = JSON.parse(rawText) as {
        playerId: string;
        httpToken: string;
        messages?: Record<string, any>[];
      };
      this.httpPlayerId = data.playerId;
      this.httpToken = data.httpToken;
      this.lastWsUpgradeProbeAt = Date.now();
      this.metrics.httpRttMs = rtt;
      this.pushPingOutcome(rtt);
      this.metrics.lastError = null;
      this.setMode('http_fallback', true);

      if (Array.isArray(data.messages)) {
        for (const m of data.messages) {
          this.recordInboundPayload(JSON.stringify(m), m);
        }
      }
      this.scheduleNextHttpPoll(280);
    } catch (err) {
      this.metrics.lastError = err instanceof Error ? err.message : 'HTTP fallback error';
      this.metrics.reconnectCount += 1;
      const delay = computeReconnectDelayMs(this.metrics.reconnectCount);
      this.reconnectTimer = window.setTimeout(() => {
        if (this.stopped) return;
        if (!this.metrics.forcedHttpFallback && this.metrics.reconnectCount % 2 === 1) {
          this.metrics.consecutiveWsFailures = 0;
          this.openWebSocketAttempt();
        } else {
          void this.startHttpFallback(this.metrics.lastError || 'Retrying HTTP fallback');
        }
      }, delay);
    }
  }

  private scheduleNextHttpPoll(delayMs: number) {
    if (this.stopped || this.metrics.mode !== 'http_fallback') return;
    if (this.httpPollTimer !== null) {
      window.clearTimeout(this.httpPollTimer);
    }
    this.httpPollTimer = window.setTimeout(() => {
      void this.executeHttpPoll();
    }, delayMs);
  }

  private async executeHttpPoll() {
    if (this.stopped || this.metrics.mode !== 'http_fallback' || !this.httpPlayerId || !this.httpToken) {
      return;
    }
    if (this.httpInFlight) {
      this.scheduleNextHttpPoll(120);
      return;
    }

    // Periodically try upgrading back to WebSocket if not manually locked to HTTP
    if (!this.metrics.forcedHttpFallback && Date.now() - this.lastWsUpgradeProbeAt > 45_000) {
      this.lastWsUpgradeProbeAt = Date.now();
      this.probeWebSocketUpgrade();
    }

    this.httpInFlight = true;
    const actions = this.httpActionQueue.splice(0, 24);
    const bodyStr = JSON.stringify({
      playerId: this.httpPlayerId,
      httpToken: this.httpToken,
      actions,
    });
    const t0 = performance.now();
    try {
      const res = await fetch('/api/rt/poll', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: bodyStr,
      });
      this.recordOutboundBytes(bodyStr.length);
      if (res.status === 401) {
        this.httpInFlight = false;
        void this.startHttpFallback('Refreshing HTTP session');
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP poll ${res.status}`);
      }
      const rtt = Math.max(1, Math.round(performance.now() - t0));
      this.metrics.httpRttMs = rtt;
      this.pushPingOutcome(rtt);

      const rawText = await res.text();
      this.windowByteCount += rawText.length;
      this.metrics.totalBytesIn += rawText.length;

      const parsed = JSON.parse(rawText) as { messages?: Record<string, any>[] };
      if (Array.isArray(parsed.messages)) {
        for (const m of parsed.messages) {
          this.windowMsgCount += 1;
          if (m.type === 'kicked') this.stopped = true;
          this.messageHandler?.(m);
        }
      }
      this.emitMetrics(false);
      const recentlyActive = Date.now() - this.lastOutboxActionAt < 2000;
      this.scheduleNextHttpPoll(recentlyActive ? 220 : 480);
    } catch (err) {
      this.metrics.lastError = err instanceof Error ? err.message : 'Poll timeout';
      this.pushPingOutcome(null);
      this.httpActionQueue.unshift(...actions.slice(0, 12));
      this.emitMetrics(true);
      this.scheduleNextHttpPoll(1200);
    } finally {
      this.httpInFlight = false;
    }
  }

  private probeWebSocketUpgrade() {
    this.closeProbeSocket();
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const testWs = new WebSocket(`${proto}//${window.location.host}/ws`);
      this.probeWs = testWs;
      const timer = window.setTimeout(() => {
        if (this.probeWs === testWs) this.closeProbeSocket();
      }, 2200);
      testWs.onopen = () => {
        if (this.stopped || this.probeWs !== testWs) {
          window.clearTimeout(timer);
          this.closeProbeSocket();
          return;
        }
        testWs.send(JSON.stringify({ type: 'ping', clientTime: performance.now() }));
      };
      testWs.onmessage = (ev) => {
        try {
          const d = JSON.parse(String(ev.data || '{}'));
          if (d.type === 'pong') {
            window.clearTimeout(timer);
            if (this.probeWs === testWs) this.closeProbeSocket();
            if (!this.stopped && !this.metrics.forcedHttpFallback && this.metrics.mode === 'http_fallback') {
              void this.leaveHttpSession();
              this.metrics.consecutiveWsFailures = 0;
              this.openWebSocketAttempt();
            }
          }
        } catch {
          // ignore
        }
      };
      testWs.onerror = () => {
        window.clearTimeout(timer);
        if (this.probeWs === testWs) this.closeProbeSocket();
      };
      testWs.onclose = () => {
        window.clearTimeout(timer);
        if (this.probeWs === testWs) this.probeWs = null;
      };
    } catch {
      this.closeProbeSocket();
    }
  }

  public async runConnectionTest(options?: { clientFps?: number | null }): Promise<ConnectionTestReport> {
    const navConn = (navigator as unknown as {
      connection?: { type?: string; effectiveType?: string; downlink?: number };
    }).connection;
    const checks: ConnectionCheckResult[] = [];
    const httpRtts: (number | null)[] = [];
    let serverTickAvgMs = this.metrics.serverTickAvgMs;
    let eventLoopLagMs = this.metrics.eventLoopLagMs;
    let serverMemoryRssMb: number | null = null;
    let serverRuntime = 'unknown';

    // 1. 3x HTTP /api/health RTT probe (no-store, uncompressed)
    let healthOk = false;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      try {
        const res = await fetch(`/api/health?t=${Date.now()}_${i}`, { cache: 'no-store' });
        const dt = Math.round(performance.now() - t0);
        if (res.ok) {
          httpRtts.push(dt);
          healthOk = true;
          try {
            const payload = (await res.json()) as {
              avgServerTickMs?: number;
              eventLoopLagMs?: number;
              memoryRssMb?: number;
              runtime?: string;
            };
            if (typeof payload.avgServerTickMs === 'number') serverTickAvgMs = payload.avgServerTickMs;
            if (typeof payload.eventLoopLagMs === 'number') eventLoopLagMs = payload.eventLoopLagMs;
            if (typeof payload.memoryRssMb === 'number') serverMemoryRssMb = payload.memoryRssMb;
            if (typeof payload.runtime === 'string') serverRuntime = payload.runtime;
          } catch {
            // ignore json parse issue on probe
          }
        } else {
          httpRtts.push(null);
        }
      } catch {
        httpRtts.push(null);
      }
    }
    const pingSummary = measurePingSummary(httpRtts);
    if (pingSummary.received > 0) {
      this.metrics.httpRttMs = Math.round(pingSummary.avgMs);
    }
    checks.push({
      name: 'HTTPS Game API (/api/health)',
      ok: healthOk,
      latencyMs: pingSummary.received > 0 ? Math.round(pingSummary.avgMs) : undefined,
      detail: healthOk
        ? `${pingSummary.received}/3 OK · avg ${pingSummary.avgMs} ms · jitter ${pingSummary.jitterMs} ms`
        : 'Server unreachable over HTTPS',
    });

    // 2. WebSocket handshake (measured separately) + 3x steady-state ping/pong RTT
    const wsProbe = await new Promise<{
      ok: boolean;
      handshakeMs: number;
      summary: PingSummary;
      detail: string;
    }>((resolve) => {
      const handshakeStart = performance.now();
      let handshakeMs = 0;
      const samples: (number | null)[] = [];
      let done = false;
      let pingIndex = 0;
      let pingTimer: number | null = null;
      let ws: WebSocket | null = null;

      const finish = (ok: boolean, detail: string) => {
        if (done) return;
        done = true;
        window.clearTimeout(overallTimeout);
        if (pingTimer !== null) window.clearTimeout(pingTimer);
        if (ws) {
          try {
            ws.onopen = null;
            ws.onmessage = null;
            ws.onerror = null;
            ws.onclose = null;
            ws.close();
          } catch {
            // ignore
          }
        }
        resolve({
          ok,
          handshakeMs,
          summary: measurePingSummary(samples),
          detail,
        });
      };

      const overallTimeout = window.setTimeout(() => {
        if (samples.some((s) => typeof s === 'number')) {
          while (samples.length < 3) samples.push(null);
          const s = measurePingSummary(samples);
          finish(
            true,
            `Handshake ${handshakeMs} ms · steady RTT ${s.avgMs} ms (${s.received}/3 pongs)`
          );
        } else {
          finish(false, 'Blocked or timed out on this Wi-Fi/router — HTTP fallback recommended');
        }
      }, Math.max(WS_CONNECT_TIMEOUT_MS + 1800, 5000));

      const sendNextPing = () => {
        if (done || !ws || ws.readyState !== WebSocket.OPEN) return;
        pingIndex += 1;
        ws.send(JSON.stringify({ type: 'ping', clientTime: performance.now(), probeIdx: pingIndex }));
      };

      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        ws.onopen = () => {
          handshakeMs = Math.max(1, Math.round(performance.now() - handshakeStart));
          sendNextPing();
        };
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data || '{}'));
            if (msg.type === 'pong' && typeof msg.clientTime === 'number') {
              const rtt = Math.max(1, Math.round(performance.now() - msg.clientTime));
              samples.push(rtt);
              if (typeof msg.serverTickAvgMs === 'number') serverTickAvgMs = msg.serverTickAvgMs;
              if (typeof msg.eventLoopLagMs === 'number') eventLoopLagMs = msg.eventLoopLagMs;
              if (samples.length < 3) {
                pingTimer = window.setTimeout(sendNextPing, 120);
              } else {
                const s = measurePingSummary(samples);
                finish(
                  true,
                  `Handshake ${handshakeMs} ms · steady RTT ${s.avgMs} ms · jitter ${s.jitterMs} ms (${s.received}/3)`
                );
              }
            }
          } catch {
            // wait for pong
          }
        };
        ws.onerror = () => {
          finish(false, 'Handshake rejected — HTTP Wi-Fi fallback will handle play');
        };
        ws.onclose = () => {
          if (!done) {
            if (samples.some((s) => typeof s === 'number')) {
              const s = measurePingSummary(samples);
              finish(true, `Handshake ${handshakeMs} ms · steady RTT ${s.avgMs} ms (${s.received}/3)`);
            } else {
              finish(false, 'WebSocket closed before responding');
            }
          }
        };
      } catch {
        finish(false, 'WebSocket unavailable in browser context');
      }
    });

    if (wsProbe.ok && wsProbe.summary.received > 0) {
      this.metrics.wsHandshakeMs = wsProbe.handshakeMs;
      this.metrics.wsRttMs = Math.round(wsProbe.summary.avgMs);
    }
    checks.push({
      name: 'WebSocket Handshake (/ws connect)',
      ok: wsProbe.ok,
      latencyMs: wsProbe.ok ? wsProbe.handshakeMs : undefined,
      detail: wsProbe.ok
        ? `TCP + TLS + Upgrade completed in ${wsProbe.handshakeMs} ms`
        : wsProbe.detail,
    });
    checks.push({
      name: 'WebSocket Steady-State RTT (3× ping/pong)',
      ok: wsProbe.ok && wsProbe.summary.received > 0,
      latencyMs: wsProbe.summary.received > 0 ? Math.round(wsProbe.summary.avgMs) : undefined,
      detail: wsProbe.detail,
    });

    // 3. HTTP Polling Transport endpoint reachability check (non-mutating probe)
    const httpCheck = await (async (): Promise<ConnectionCheckResult> => {
      const t0 = performance.now();
      try {
        const res = await fetch(`/api/rt/status?t=${Date.now()}`, {
          method: 'GET',
          cache: 'no-store',
        });
        const dt = Math.max(1, Math.round(performance.now() - t0));
        if (res.ok) {
          return {
            name: 'HTTP Wi-Fi Fallback (/api/rt/*)',
            ok: true,
            latencyMs: dt,
            detail: `Reachable in ${dt} ms (ready if Wi-Fi blocks WebSockets)`,
          };
        }
        return {
          name: 'HTTP Wi-Fi Fallback (/api/rt/*)',
          ok: false,
          detail: `HTTP status ${res.status}`,
        };
      } catch {
        return {
          name: 'HTTP Wi-Fi Fallback (/api/rt/*)',
          ok: false,
          detail: 'Unable to reach /api/rt/status',
        };
      }
    })();
    checks.push(httpCheck);

    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const effectiveRtt = wsProbe.summary.received > 0 ? wsProbe.summary.avgMs : pingSummary.avgMs;
    const effectiveJitter = Math.max(pingSummary.jitterMs, wsProbe.summary.jitterMs);
    const combinedLoss = Math.max(
      pingSummary.packetLossPct,
      wsProbe.summary.packetLossPct,
      this.metrics.packetLossPct
    );
    const clientFps = typeof options?.clientFps === 'number' && options.clientFps > 0 ? Math.round(options.clientFps) : null;

    const diagnosis = diagnoseConnectionIssue({
      online,
      httpOk: healthOk,
      httpAvgMs: pingSummary.avgMs,
      wsOk: wsProbe.ok && wsProbe.summary.received > 0,
      wsRttMs: wsProbe.summary.avgMs,
      wsHandshakeMs: wsProbe.handshakeMs,
      jitterMs: effectiveJitter,
      packetLossPct: combinedLoss,
      missedHeartbeats: this.metrics.missedHeartbeats,
      serverTickAvgMs,
      eventLoopLagMs,
      clientFps,
    });

    let recommendation = diagnosis.explanation;
    if (diagnosis.source === 'network' && diagnosis.stability !== 'offline') {
      recommendation = `${diagnosis.explanation} Try closer Wi-Fi / 4G-5G and keep HTTP Fallback off unless WebSockets drop.`;
    } else if (diagnosis.source === 'client') {
      recommendation = `${diagnosis.explanation} Lower graphics preset manually if needed.`;
    } else if (diagnosis.source === 'websocket' && httpCheck.ok && !wsProbe.ok) {
      recommendation = 'Your Wi-Fi or proxy appears to block WebSockets. Switch to HTTP Wi-Fi Fallback for stable play.';
    }

    return {
      ranAt: Date.now(),
      online,
      networkType: navConn?.type || 'unknown',
      effectiveType: navConn?.effectiveType || 'unknown',
      downlinkMbps: typeof navConn?.downlink === 'number' ? navConn.downlink : null,
      activeMode: this.metrics.mode,
      httpRttMs: Math.round(pingSummary.avgMs),
      wsHandshakeMs: wsProbe.handshakeMs,
      wsRttMs: Math.round(effectiveRtt),
      wsPingSummary: wsProbe.summary,
      packetLossPct: combinedLoss,
      missedHeartbeats: this.metrics.missedHeartbeats,
      msgsInPerSec: this.metrics.msgsInPerSec,
      msgsOutPerSec: this.metrics.msgsOutPerSec,
      kbInPerSec: this.metrics.kbInPerSec,
      kbOutPerSec: this.metrics.kbOutPerSec,
      serverTickAvgMs,
      eventLoopLagMs,
      serverMemoryRssMb,
      serverRuntime,
      clientFps,
      diagnosis,
      pingSummary,
      checks,
      recommendation,
    };
  }
}


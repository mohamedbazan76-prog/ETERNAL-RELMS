import type { CharacterData } from '../shared/gameData';
import {
  HTTP_FALLBACK_FAILURE_THRESHOLD,
  WS_CONNECT_TIMEOUT_MS,
  computeReconnectDelayMs,
  measurePingSummary,
  shouldSwitchToHttpFallback,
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
  msgsInPerSec: number;
  kbInPerSec: number;
  totalBytesIn: number;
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
  effectiveType: string;
  downlinkMbps: number | null;
  activeMode: TransportMode;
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
    msgsInPerSec: 0,
    kbInPerSec: 0,
    totalBytesIn: 0,
    reconnectCount: 0,
    consecutiveWsFailures: 0,
    forcedHttpFallback: false,
    fallbackReason: null,
    lastError: null,
  };
}

export class RealtimeGameClient {
  private ws: WebSocket | null = null;
  private joinParams: RealtimeJoinParams | null = null;
  private stopped = true;
  private metrics: RealtimeMetrics = defaultMetrics();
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
  private recentPings: number[] = [];
  private lastPongAt = 0;

  public getMetrics(): RealtimeMetrics {
    return { ...this.metrics };
  }

  public subscribeMetrics(cb: (m: RealtimeMetrics) => void): () => void {
    this.listeners.add(cb);
    cb(this.getMetrics());
    return () => {
      this.listeners.delete(cb);
    };
  }

  private emitMetrics() {
    if (this.listeners.size === 0) return;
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
    this.emitMetrics();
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
  }

  private startStatsTicker() {
    if (this.statsTimer !== null) return;
    this.statsTimer = window.setInterval(() => {
      this.metrics.msgsInPerSec = this.windowMsgCount;
      this.metrics.kbInPerSec = Math.round((this.windowByteCount / 1024) * 10) / 10;
      this.windowMsgCount = 0;
      this.windowByteCount = 0;
      this.emitMetrics();
    }, 1000);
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
    this.recentPings = [];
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
      this.emitMetrics();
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
      this.ws.send(JSON.stringify(payload));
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
      this.recentPings.push(rtt);
      if (this.recentPings.length > 8) this.recentPings.shift();
      const summary = measurePingSummary(this.recentPings);
      this.metrics.pingMs = Math.round(summary.avgMs);
      this.metrics.jitterMs = Math.round(summary.jitterMs);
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

    const failAttempt = (reason: string) => {
      if (settled || this.stopped) return;
      settled = true;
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
        if (this.wsConnectTimer !== null) {
          window.clearTimeout(this.wsConnectTimer);
          this.wsConnectTimer = null;
        }
        this.metrics.consecutiveWsFailures = 0;
        this.metrics.fallbackReason = null;
        this.metrics.lastError = null;
        this.lastPongAt = Date.now();
        this.setMode('ws', true);

        const params = this.joinParams!;
        const liveChar = params.getCurrentCharacter ? params.getCurrentCharacter() : params.character;
        const prefs = params.getJoinPrefs();
        ws.send(
          JSON.stringify({
            type: 'join',
            playerId: params.playerId,
            character: liveChar,
            authToken: params.getAuthToken() || undefined,
            chaseMode: prefs.chaseMode,
            autoTargetNext: prefs.autoTargetNext,
          })
        );
        ws.send(JSON.stringify({ type: 'ping', clientTime: performance.now() }));

        this.wsPingTimer = window.setInterval(() => {
          if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
          if (Date.now() - this.lastPongAt > 16000) {
            failAttempt('WebSocket stalled without heartbeat');
            return;
          }
          this.ws.send(JSON.stringify({ type: 'ping', clientTime: performance.now() }));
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
      const t0 = performance.now();
      const res = await fetch('/api/rt/join', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(params.getAuthToken() ? { Authorization: `Bearer ${params.getAuthToken()}` } : {}),
        },
        body: JSON.stringify({
          playerId: params.playerId,
          character: liveChar,
          authToken: params.getAuthToken() || undefined,
          chaseMode: prefs.chaseMode,
          autoTargetNext: prefs.autoTargetNext,
        }),
      });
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
      this.recentPings.push(rtt);
      if (this.recentPings.length > 8) this.recentPings.shift();
      this.metrics.pingMs = rtt;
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
    if (
      !this.metrics.forcedHttpFallback &&
      Date.now() - this.lastWsUpgradeProbeAt > 45_000
    ) {
      this.lastWsUpgradeProbeAt = Date.now();
      this.probeWebSocketUpgrade();
    }

    this.httpInFlight = true;
    const actions = this.httpActionQueue.splice(0, 24);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/rt/poll', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: this.httpPlayerId,
          httpToken: this.httpToken,
          actions,
        }),
      });
      if (res.status === 401) {
        this.httpInFlight = false;
        void this.startHttpFallback('Refreshing HTTP session');
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP poll ${res.status}`);
      }
      const rtt = Math.max(1, Math.round(performance.now() - t0));
      this.recentPings.push(rtt);
      if (this.recentPings.length > 8) this.recentPings.shift();
      const summary = measurePingSummary(this.recentPings);
      this.metrics.pingMs = Math.round(summary.avgMs);
      this.metrics.jitterMs = Math.round(summary.jitterMs);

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
      this.emitMetrics();
      const recentlyActive = Date.now() - this.lastOutboxActionAt < 2000;
      this.scheduleNextHttpPoll(recentlyActive ? 220 : 480);
    } catch (err) {
      this.metrics.lastError = err instanceof Error ? err.message : 'Poll timeout';
      this.httpActionQueue.unshift(...actions.slice(0, 12));
      this.emitMetrics();
      this.scheduleNextHttpPoll(1200);
    } finally {
      this.httpInFlight = false;
    }
  }

  private probeWebSocketUpgrade() {
    try {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const testWs = new WebSocket(`${proto}//${window.location.host}/ws`);
      const timer = window.setTimeout(() => {
        try {
          testWs.close();
        } catch {
          // ignore
        }
      }, 2200);
      testWs.onopen = () => {
        testWs.send(JSON.stringify({ type: 'ping', clientTime: performance.now() }));
      };
      testWs.onmessage = (ev) => {
        try {
          const d = JSON.parse(String(ev.data || '{}'));
          if (d.type === 'pong') {
            window.clearTimeout(timer);
            testWs.close();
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
      };
    } catch {
      // ignore probe errors
    }
  }

  public async runConnectionTest(): Promise<ConnectionTestReport> {
    const navConn = (navigator as unknown as {
      connection?: { effectiveType?: string; downlink?: number };
    }).connection;
    const checks: ConnectionCheckResult[] = [];
    const rtts: (number | null)[] = [];

    // 1. 3x HTTP /api/health RTT probe
    let healthOk = false;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      try {
        const res = await fetch(`/api/health?t=${Date.now()}_${i}`, { cache: 'no-store' });
        const dt = Math.round(performance.now() - t0);
        if (res.ok) {
          rtts.push(dt);
          healthOk = true;
        } else {
          rtts.push(null);
        }
      } catch {
        rtts.push(null);
      }
    }
    const pingSummary = measurePingSummary(rtts);
    checks.push({
      name: 'HTTPS Game API (/api/health)',
      ok: healthOk,
      latencyMs: pingSummary.received > 0 ? Math.round(pingSummary.avgMs) : undefined,
      detail: healthOk
        ? `${pingSummary.received}/3 OK · avg ${pingSummary.avgMs} ms · jitter ${pingSummary.jitterMs} ms`
        : 'Server unreachable over HTTPS',
    });

    // 2. WebSocket handshake + pong latency check
    const wsCheck = await new Promise<ConnectionCheckResult>((resolve) => {
      const t0 = performance.now();
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
        const timeout = window.setTimeout(() => {
          try {
            ws.close();
          } catch {
            // ignore
          }
          resolve({
            name: 'WebSocket Realtime (/ws)',
            ok: false,
            detail: 'Blocked or timed out on this Wi-Fi/router — HTTP fallback recommended',
          });
        }, WS_CONNECT_TIMEOUT_MS);
        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'ping', clientTime: performance.now() }));
        };
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data || '{}'));
            if (msg.type === 'pong') {
              const dt = Math.max(1, Math.round(performance.now() - t0));
              window.clearTimeout(timeout);
              ws.close();
              resolve({
                name: 'WebSocket Realtime (/ws)',
                ok: true,
                latencyMs: dt,
                detail: `Connected & compressed pong in ${dt} ms`,
              });
            }
          } catch {
            // wait for pong
          }
        };
        ws.onerror = () => {
          window.clearTimeout(timeout);
          resolve({
            name: 'WebSocket Realtime (/ws)',
            ok: false,
            detail: 'Handshake rejected — HTTP Wi-Fi fallback will handle play',
          });
        };
      } catch {
        resolve({
          name: 'WebSocket Realtime (/ws)',
          ok: false,
          detail: 'WebSocket unavailable in browser context',
        });
      }
    });
    checks.push(wsCheck);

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

    let recommendation = 'Connection looks healthy on compressed WebSocket transport.';
    if (!healthOk && !wsCheck.ok) {
      recommendation = 'No reachable server connection. Check Wi-Fi / mobile signal and retry.';
    } else if (!wsCheck.ok && httpCheck.ok) {
      recommendation =
        'Your Wi-Fi or proxy appears to block WebSockets. Switch to HTTP Wi-Fi Fallback for stable play.';
    } else if (pingSummary.grade === 'poor' || pingSummary.grade === 'fair') {
      recommendation =
        'High latency or jitter detected. Enable Low Graphics & Data-Saver mode and 30 FPS cap.';
    }

    return {
      ranAt: Date.now(),
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      effectiveType: navConn?.effectiveType || 'unknown',
      downlinkMbps: typeof navConn?.downlink === 'number' ? navConn.downlink : null,
      activeMode: this.metrics.mode,
      pingSummary,
      checks,
      recommendation,
    };
  }
}

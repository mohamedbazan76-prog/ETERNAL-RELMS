export type TransportMode = 'ws' | 'http_fallback' | 'reconnecting' | 'disconnected';

export const RECONNECT_BASE_DELAY_MS = 800;
export const RECONNECT_MAX_DELAY_MS = 6000;
export const WS_CONNECT_TIMEOUT_MS = 3200;
export const HTTP_FALLBACK_FAILURE_THRESHOLD = 2;

export function computeReconnectDelayMs(attempt: number, jitterRatio = 0.2): number {
  const safeAttempt = Math.max(0, Math.min(8, Math.floor(attempt)));
  const exp = Math.min(RECONNECT_MAX_DELAY_MS, RECONNECT_BASE_DELAY_MS * Math.pow(2, safeAttempt));
  const clampedJitter = Math.max(-0.5, Math.min(0.5, jitterRatio));
  return Math.max(400, Math.round(exp * (1 + clampedJitter * 0.25)));
}

export function shouldSwitchToHttpFallback(
  consecutiveWsFailures: number,
  threshold = HTTP_FALLBACK_FAILURE_THRESHOLD
): boolean {
  return consecutiveWsFailures >= threshold;
}

export interface PingSummary {
  sent: number;
  received: number;
  packetLossPct: number;
  minMs: number;
  avgMs: number;
  maxMs: number;
  jitterMs: number;
  grade: 'excellent' | 'good' | 'fair' | 'poor';
}

export function measurePingSummary(samples: (number | null)[]): PingSummary {
  const valid = samples.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0);
  const sent = samples.length;
  const received = valid.length;
  const packetLossPct = sent > 0 ? Math.round(((sent - received) / sent) * 100) : 0;

  if (valid.length === 0) {
    return {
      sent,
      received: 0,
      packetLossPct,
      minMs: 0,
      avgMs: 0,
      maxMs: 0,
      jitterMs: 0,
      grade: 'poor',
    };
  }

  let sum = 0;
  let minMs = valid[0];
  let maxMs = valid[0];
  for (let i = 0; i < valid.length; i++) {
    const v = valid[i];
    sum += v;
    if (v < minMs) minMs = v;
    if (v > maxMs) maxMs = v;
  }
  const avgMs = Math.round((sum / valid.length) * 10) / 10;

  let jitterSum = 0;
  for (let i = 1; i < valid.length; i++) {
    jitterSum += Math.abs(valid[i] - valid[i - 1]);
  }
  const jitterMs = valid.length > 1 ? Math.round((jitterSum / (valid.length - 1)) * 10) / 10 : 0;

  let grade: PingSummary['grade'] = 'excellent';
  if (packetLossPct >= 34 || avgMs >= 260) grade = 'poor';
  else if (packetLossPct > 0 || avgMs >= 140 || jitterMs >= 45) grade = 'fair';
  else if (avgMs >= 75 || jitterMs >= 20) grade = 'good';

  return {
    sent,
    received,
    packetLossPct,
    minMs: Math.round(minMs * 10) / 10,
    avgMs,
    maxMs: Math.round(maxMs * 10) / 10,
    jitterMs,
    grade,
  };
}

export type ConnectionDiagnosisSource = 'healthy' | 'client' | 'network' | 'websocket' | 'server';
export type ConnectionStability = 'stable' | 'fluctuating' | 'unstable' | 'offline';

export interface ConnectionDiagnosisResult {
  source: ConnectionDiagnosisSource;
  stability: ConnectionStability;
  label: string;
  explanation: string;
}

/**
 * Adaptive snapshot interpolation delay for remote players/monsters.
 * Keeps crisp 115ms on low-jitter connections and expands smoothly up to 260ms
 * when real jitter spikes (e.g., 170-208ms on mobile/Wi-Fi) to eliminate stuttering.
 */
export function computeAdaptiveInterpDelayMs(pingMs: number, jitterMs: number): number {
  const safeJitter = Number.isFinite(jitterMs) && jitterMs > 0 ? jitterMs : 0;
  const safePing = Number.isFinite(pingMs) && pingMs > 0 ? pingMs : 0;
  const target = 110 + safeJitter * 0.65 + (safePing > 180 ? (safePing - 180) * 0.15 : 0);
  return Math.max(115, Math.min(260, Math.round(target)));
}

/**
 * Tight 100-150ms remote entity interpolation delay for crisp multiplayer tracking
 * across 10-15Hz server ticks while still absorbing typical network jitter.
 */
export function computeRemoteInterpDelayMs(pingMs: number, jitterMs: number): number {
  const safeJitter = Number.isFinite(jitterMs) && jitterMs > 0 ? jitterMs : 0;
  const safePing = Number.isFinite(pingMs) && pingMs > 0 ? pingMs : 0;
  const target = 108 + safeJitter * 0.35 + (safePing > 90 ? (safePing - 90) * 0.1 : 0);
  return Math.max(105, Math.min(150, Math.round(target)));
}

/**
 * Adaptive mid-move prediction deadband so high-latency players never rubber-band
 * backwards against in-flight server snapshots while server stays 100% authoritative.
 */
export function computePredictionDeadbandMeters(
  maxSpeed: number,
  pingMs: number,
  jitterMs: number
): number {
  const safeSpeed = Number.isFinite(maxSpeed) && maxSpeed > 0 ? maxSpeed : 7.8;
  const rttSec = Math.max(0, Math.min(0.6, (Number.isFinite(pingMs) ? pingMs : 0) / 1000));
  const jitterSec = Math.max(0, Math.min(0.25, (Number.isFinite(jitterMs) ? jitterMs : 0) / 1000));
  const dynamicLead = safeSpeed * (rttSec * 0.65 + jitterSec * 0.5 + 0.08);
  return Math.max(1.35, Math.min(4.5, dynamicLead));
}

/**
 * Scales WebSocket stall timeout gently on high-latency / high-jitter connections
 * so temporary mobile spikes don't trigger unnecessary reconnect storms.
 */
export function computeHeartbeatTimeoutMs(pingMs: number, jitterMs: number): number {
  const safePing = Number.isFinite(pingMs) && pingMs > 0 ? pingMs : 0;
  const safeJitter = Number.isFinite(jitterMs) && jitterMs > 0 ? jitterMs : 0;
  return Math.max(16_000, Math.min(28_000, Math.round(14_000 + safePing * 4 + safeJitter * 6)));
}

/**
 * Determines the most likely cause of lag strictly from real measured metrics.
 * Never fabricates values or hides poor network/server conditions.
 */
export function diagnoseConnectionIssue(input: {
  online: boolean;
  httpOk: boolean;
  httpAvgMs: number;
  wsOk: boolean;
  wsRttMs: number;
  wsHandshakeMs?: number;
  jitterMs: number;
  packetLossPct: number;
  missedHeartbeats: number;
  serverTickAvgMs?: number;
  eventLoopLagMs?: number;
  clientFps?: number | null;
}): ConnectionDiagnosisResult {
  if (!input.online || (!input.httpOk && !input.wsOk)) {
    return {
      source: 'network',
      stability: 'offline',
      label: 'Offline / Unreachable',
      explanation: 'No reachable server response over HTTPS or WebSocket. Check Wi-Fi or mobile signal.',
    };
  }

  const serverTick = input.serverTickAvgMs ?? 0;
  const loopLag = input.eventLoopLagMs ?? 0;
  const fps = typeof input.clientFps === 'number' && input.clientFps > 0 ? input.clientFps : null;

  if (serverTick >= 45 || loopLag >= 60) {
    return {
      source: 'server',
      stability: 'unstable',
      label: 'Server-side Load',
      explanation: `Server tick (${serverTick.toFixed(1)} ms) or event loop delay (${loopLag.toFixed(1)} ms) is elevated.`,
    };
  }

  if (!input.wsOk && input.httpOk) {
    return {
      source: 'websocket',
      stability: 'unstable',
      label: 'WebSocket-side Block',
      explanation: 'HTTPS works, but WebSocket upgrades are blocked or dropping. HTTP Fallback handles gameplay safely.',
    };
  }

  if (input.wsOk && input.httpOk && input.wsRttMs > 0 && input.httpAvgMs > 0 && input.wsRttMs > Math.max(260, input.httpAvgMs * 1.85)) {
    return {
      source: 'websocket',
      stability: 'fluctuating',
      label: 'WebSocket-side Overhead',
      explanation: `Steady-state WS RTT (${Math.round(input.wsRttMs)} ms) is much higher than HTTPS API (${Math.round(input.httpAvgMs)} ms).`,
    };
  }

  if (fps !== null && fps < 24 && input.httpAvgMs < 180 && input.jitterMs < 55) {
    return {
      source: 'client',
      stability: 'fluctuating',
      label: 'Client-side Frame Rate',
      explanation: `Network latency is reasonable, but device FPS is low (${Math.round(fps)} FPS), which adds input delay.`,
    };
  }

  const highLoss = input.packetLossPct >= 15 || input.missedHeartbeats >= 2;
  const highLatency = Math.max(input.httpAvgMs, input.wsRttMs) >= 240;
  const highJitter = input.jitterMs >= 65;

  if (highLoss) {
    return {
      source: 'network',
      stability: 'unstable',
      label: 'Network-side Loss',
      explanation: `Packet loss (${input.packetLossPct}%) or missed heartbeats (${input.missedHeartbeats}) detected between your device and the server.`,
    };
  }

  if (highLatency || highJitter) {
    const fpsNote = fps !== null && fps < 35 ? ` Device FPS (${Math.round(fps)}) is also modest.` : '';
    return {
      source: 'network',
      stability: highJitter || Math.max(input.httpAvgMs, input.wsRttMs) >= 320 ? 'unstable' : 'fluctuating',
      label: 'Network-side Latency',
      explanation: `High RTT/jitter (API ${Math.round(input.httpAvgMs)} ms, WS ${Math.round(input.wsRttMs)} ms, ±${Math.round(input.jitterMs)} ms) indicates Wi-Fi/mobile jitter or long geographic distance to the server region.${fpsNote}`,
    };
  }

  if (fps !== null && fps < 26) {
    return {
      source: 'client',
      stability: 'fluctuating',
      label: 'Client-side Frame Rate',
      explanation: `Connection is healthy, but client rendering is at ${Math.round(fps)} FPS.`,
    };
  }

  return {
    source: 'healthy',
    stability: input.jitterMs >= 30 || Math.max(input.httpAvgMs, input.wsRttMs) >= 130 ? 'fluctuating' : 'stable',
    label: 'Healthy Connection',
    explanation: 'HTTPS, WebSocket, and server tick times are operating within smooth multiplayer ranges.',
  };
}


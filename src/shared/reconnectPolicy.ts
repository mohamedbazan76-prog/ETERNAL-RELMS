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

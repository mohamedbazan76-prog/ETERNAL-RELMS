import React, { useEffect, useRef, useState } from 'react';
import { Activity, CheckCircle2, RefreshCw, ShieldAlert, Wifi, WifiOff, X, Zap } from 'lucide-react';
import type { GraphicsQuality } from '../shared/gameData';
import type { ConnectionTestReport, RealtimeMetrics } from '../services/realtimeClient';

interface ConnectionTestModalProps {
  open: boolean;
  onClose: () => void;
  metrics: RealtimeMetrics;
  onRunTest: () => Promise<ConnectionTestReport>;
  onToggleHttpFallback: (enabled: boolean) => void;
  graphicsQuality: GraphicsQuality;
  onEnableLowGraphics: () => void;
  fpsEstimate?: number | null;
}

export const ConnectionTestModal: React.FC<ConnectionTestModalProps> = ({
  open,
  onClose,
  metrics,
  onRunTest,
  onToggleHttpFallback,
  graphicsQuality,
  onEnableLowGraphics,
  fpsEstimate,
}) => {
  const [testing, setTesting] = useState(false);
  const [report, setReport] = useState<ConnectionTestReport | null>(null);
  const onRunTestRef = useRef(onRunTest);
  onRunTestRef.current = onRunTest;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setTesting(true);
    void onRunTestRef
      .current()
      .then((res) => {
        if (!cancelled) setReport(res);
      })
      .finally(() => {
        if (!cancelled) setTesting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open) return null;

  const modeLabel =
    metrics.mode === 'ws'
      ? 'WebSocket (Low-Overhead)'
      : metrics.mode === 'http_fallback'
      ? 'HTTP Wi-Fi Fallback'
      : metrics.mode === 'reconnecting'
      ? 'Reconnecting...'
      : 'Standby';

  const modeColor =
    metrics.mode === 'ws'
      ? 'text-emerald-300 border-emerald-500/40 bg-emerald-950/50'
      : metrics.mode === 'http_fallback'
      ? 'text-amber-300 border-amber-500/40 bg-amber-950/50'
      : metrics.mode === 'reconnecting'
      ? 'text-sky-300 border-sky-500/40 bg-sky-950/50'
      : 'text-slate-300 border-slate-700 bg-slate-900/70';

  const diagSource = report?.diagnosis.source;
  const diagColor =
    diagSource === 'healthy'
      ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-200'
      : diagSource === 'server'
      ? 'border-rose-500/45 bg-rose-950/40 text-rose-200'
      : diagSource === 'websocket' || diagSource === 'client'
      ? 'border-amber-500/45 bg-amber-950/40 text-amber-200'
      : 'border-sky-500/45 bg-sky-950/35 text-sky-200';

  const displayPing = report?.wsRttMs || metrics.wsRttMs || metrics.pingMs || report?.httpRttMs || 0;
  const displayJitter = metrics.jitterMs || report?.wsPingSummary.jitterMs || report?.pingSummary.jitterMs || 0;
  const displayLoss = report?.packetLossPct ?? metrics.packetLossPct ?? 0;
  const displayFps = report?.clientFps ?? (typeof fpsEstimate === 'number' ? Math.round(fpsEstimate) : null);

  const handleRun = async () => {
    setTesting(true);
    try {
      const next = await onRunTest();
      setReport(next);
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      data-testid="connection-test-modal"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Connection and Performance Test"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#c5a059]/45 bg-[#0c111b] text-[#f0ece2] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3 bg-[#101725]">
          <div className="flex items-center gap-2">
            <Wifi className="h-4 w-4 text-[#f6d365]" />
            <h2 className="font-display text-sm sm:text-base font-bold text-[#f6d365]">
              Connection &amp; Wi-Fi Diagnostics
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-connection-test-btn"
            onClick={onClose}
            aria-label="Close Connection Test"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:border-[#c5a059] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[82vh] overflow-y-auto p-4 space-y-3.5 text-xs">
          {/* Live Status Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className={`col-span-2 rounded-xl border px-3 py-2 ${modeColor}`}>
              <div className="text-[10px] uppercase tracking-wider opacity-80">Active Transport</div>
              <div className="font-semibold text-xs sm:text-sm truncate">{modeLabel}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#121927] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">WS RTT / Jitter</div>
              <div className="font-mono-num text-sm font-bold text-[#f6d365]">
                {displayPing > 0 ? `${displayPing} ms` : '--'}
                <span className="ml-1 text-[10px] font-normal text-slate-400">±{displayJitter}</span>
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#121927] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Loss / FPS</div>
              <div className="font-mono-num text-sm font-bold text-sky-300">
                {displayLoss}%
                {displayFps !== null && (
                  <span className="ml-1 text-[10px] font-normal text-emerald-300">
                    · {displayFps} FPS
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Separated Latency & Traffic Breakdown */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-lg border border-slate-800 bg-[#101622] px-2.5 py-1.5">
              <div className="text-[9.5px] uppercase text-slate-400">HTTPS API RTT</div>
              <div className="font-mono-num font-semibold text-slate-200">
                {report ? `${report.httpRttMs} ms` : metrics.httpRttMs > 0 ? `${metrics.httpRttMs} ms` : '--'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#101622] px-2.5 py-1.5">
              <div className="text-[9.5px] uppercase text-slate-400">WS Handshake</div>
              <div className="font-mono-num font-semibold text-slate-200">
                {report?.wsHandshakeMs || metrics.wsHandshakeMs
                  ? `${report?.wsHandshakeMs || metrics.wsHandshakeMs} ms`
                  : '--'}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#101622] px-2.5 py-1.5">
              <div className="text-[9.5px] uppercase text-slate-400">Traffic In / Out</div>
              <div className="font-mono-num font-semibold text-sky-300 whitespace-nowrap text-[10.5px]">
                {metrics.kbInPerSec.toFixed(1)}/{metrics.kbOutPerSec.toFixed(1)} KB/s
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#101622] px-2.5 py-1.5">
              <div className="text-[9.5px] uppercase text-slate-400">Server Tick / Lag</div>
              <div className="font-mono-num font-semibold text-emerald-300 whitespace-nowrap text-[10.5px]">
                {(report?.serverTickAvgMs ?? metrics.serverTickAvgMs).toFixed(1)}/{' '}
                {(report?.eventLoopLagMs ?? metrics.eventLoopLagMs).toFixed(1)} ms
              </div>
            </div>
          </div>

          {metrics.fallbackReason && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-[11px] text-amber-200">
              Fallback notice: {metrics.fallbackReason}
            </div>
          )}

          {/* Root-Cause Diagnosis */}
          {report && (
            <div
              data-testid="connection-diagnosis-banner"
              className={`rounded-xl border px-3 py-2 text-[11px] ${diagColor}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
                <span>Diagnosis: {report.diagnosis.label}</span>
                <span className="uppercase text-[10px] tracking-wider opacity-85">
                  Stability: {report.diagnosis.stability}
                </span>
              </div>
              <p className="mt-1 opacity-90">{report.recommendation}</p>
            </div>
          )}

          {/* Diagnostic Checks */}
          <div className="rounded-xl border border-slate-800 bg-[#111723] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[#c5a059]" />
                Server &amp; Wi-Fi Checks
              </span>
              <button
                type="button"
                data-testid="run-connection-test-btn"
                disabled={testing}
                onClick={() => void handleRun()}
                className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#c5a059]/60 bg-[#1a2232] px-3 text-xs font-semibold text-[#f6d365] hover:bg-[#232d42] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${testing ? 'animate-spin' : ''}`} />
                <span>{testing ? 'Testing...' : 'Run Test'}</span>
              </button>
            </div>

            {report ? (
              <div className="space-y-1.5">
                {report.checks.map((c) => (
                  <div
                    key={c.name}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0d121c] px-2.5 py-2"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      {c.ok ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="font-medium text-slate-200">{c.name}</div>
                        <div className="text-[11px] text-slate-400">{c.detail}</div>
                      </div>
                    </div>
                    {typeof c.latencyMs === 'number' && (
                      <span className="shrink-0 font-mono-num text-[11px] font-semibold text-emerald-300">
                        {c.latencyMs}ms
                      </span>
                    )}
                  </div>
                ))}

                <div className="rounded-lg border border-slate-800 bg-[#0a0f17] px-2.5 py-2 text-[10.5px] text-slate-400 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span>
                    Network:{' '}
                    <strong className="text-slate-200">
                      {report.networkType !== 'unknown' ? report.networkType : report.effectiveType}
                    </strong>
                    {report.downlinkMbps ? ` (~${report.downlinkMbps} Mbps)` : ''}
                  </span>
                  <span>
                    Rates:{' '}
                    <strong className="text-slate-200">
                      {metrics.msgsInPerSec}/{metrics.msgsOutPerSec} msg/s
                    </strong>
                  </span>
                  <span>
                    Missed HB:{' '}
                    <strong className={report.missedHeartbeats > 0 ? 'text-amber-300' : 'text-slate-200'}>
                      {report.missedHeartbeats}
                    </strong>
                  </span>
                  <span>
                    Quality:{' '}
                    <strong className="uppercase text-[#f6d365]">{report.pingSummary.grade}</strong>
                  </span>
                  {report.serverRuntime !== 'unknown' && (
                    <span>
                      Host: <strong className="text-slate-200">{report.serverRuntime}</strong>
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="py-4 text-center text-slate-400">
                Running HTTPS, WebSocket handshake &amp; steady-state RTT, and HTTP fallback checks...
              </div>
            )}
          </div>

          {/* Wi-Fi Fallback & Low Graphics Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="toggle-http-fallback-btn"
              onClick={() => onToggleHttpFallback(!metrics.forcedHttpFallback)}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 font-semibold transition-colors ${
                metrics.forcedHttpFallback || metrics.mode === 'http_fallback'
                  ? 'border-amber-400/70 bg-amber-950/50 text-amber-200 hover:bg-amber-900/50'
                  : 'border-slate-700 bg-[#141c2b] text-slate-200 hover:border-[#c5a059]'
              }`}
            >
              {metrics.forcedHttpFallback ? (
                <>
                  <Wifi className="h-4 w-4 text-emerald-300" />
                  <span>Retry WebSocket Mode</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-4 w-4 text-amber-300" />
                  <span>Use HTTP Wi-Fi Fallback</span>
                </>
              )}
            </button>

            <button
              type="button"
              data-testid="enable-low-graphics-btn"
              onClick={onEnableLowGraphics}
              className={`min-h-[44px] flex items-center justify-center gap-2 rounded-xl border px-3 py-2 font-semibold transition-colors ${
                graphicsQuality === 'low'
                  ? 'border-emerald-500/60 bg-emerald-950/45 text-emerald-200'
                  : 'border-[#c5a059]/60 bg-[#1f1910] text-[#f6d365] hover:bg-[#2a2216]'
              }`}
            >
              <Zap className="h-4 w-4" />
              <span>
                {graphicsQuality === 'low'
                  ? 'Low Graphics & Data Saver (On)'
                  : 'Enable Low Graphics Mode'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};


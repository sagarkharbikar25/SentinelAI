'use client';

import React, { useEffect, useState, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { ShieldAlertSvg } from '@/components/icons/SvgIcons';
import { Volume2, VolumeX } from 'lucide-react';
import { getAlerts, markAlertRead, DaemonAlert } from '@/lib/daemon';
import { useDaemon } from '@/context/DaemonContext';
import { formatLocalTime } from '@/lib/dateUtils';
import { isSoundEnabled, setSoundEnabled, playNotificationTone } from '@/lib/sound';

const routeConfig: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Home', subtitle: 'Security console' },
  '/agents': { title: 'Agents', subtitle: 'Connected AI agents and hooks' },
  '/coverage': { title: 'Coverage', subtitle: 'Protection map and limits' },
  '/vault': { title: 'Backup vault', subtitle: 'Encrypted recovery store' },
  '/policies': { title: 'Policies', subtitle: 'Rules and risk thresholds' },
  '/audit-logs': { title: 'Log & audit', subtitle: 'Hash-chained flight recorder' },
  '/lab': { title: 'Test lab', subtitle: 'Isolated verification matrix' },
  '/settings': { title: 'Settings', subtitle: 'Preferences and policies' },
};

export default function Navbar() {
  const pathname = usePathname();
  const currentRoute = routeConfig[pathname] || { title: 'Overview', subtitle: 'Security console' };
  const { status, latencyMs, mode, dbConnected, canaryCount, lastSeenAt, refresh: refreshDaemon } = useDaemon();

  const [alerts, setAlerts] = useState<DaemonAlert[]>([]);
  const [showAlertsDropdown, setShowAlertsDropdown] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const diagnosticsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSoundOn(isSoundEnabled());
  }, []);

  const handleToggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
    if (next) playNotificationTone('allow', true);
  };

  const fetchAlerts = async () => {
    if (status !== 'online') return;
    try {
      const unreadAlerts = await getAlerts().catch(() => []);
      setAlerts(unreadAlerts);
    } catch {}
  };

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 5000);
    return () => clearInterval(interval);
  }, [status]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowAlertsDropdown(false);
      }
      if (diagnosticsRef.current && !diagnosticsRef.current.contains(event.target as Node)) {
        setShowDiagnostics(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleDismissAlert = async (alertId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await markAlertRead(alertId);
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
    } catch {}
  };

  const isOnline = status === 'online';

  return (
    <header className="h-16 border-b border-line bg-canvas px-6 flex items-center justify-between sticky top-0 z-40 select-none shrink-0">
      {/* Quiet page title */}
      <div className="min-w-0">
        <h1 className="text-[15px] font-semibold text-ink-1 leading-tight truncate">
          {currentRoute.title}
        </h1>
        <p className="text-[11px] text-ink-3 leading-tight truncate">
          {currentRoute.subtitle}
        </p>
      </div>

      {/* Right telemetry controls */}
      <div className="flex items-center gap-3">
        {/* Live status dot */}
        <div
          className="flex items-center gap-2 text-xs font-mono text-ink-2"
          title={isOnline ? `Daemon active (${latencyMs ?? '—'}ms)` : 'Daemon offline'}
        >
          <span
            className={`size-1.5 rounded-full ${
              isOnline ? 'bg-brand' : status === 'connecting' ? 'bg-caution' : 'bg-ink-3'
            }`}
          />
          <span className="hidden sm:inline">
            {isOnline ? `${mode} active` : status === 'connecting' ? 'Connecting' : 'Offline'}
          </span>
        </div>

        {/* Diagnostics */}
        <div className="relative" ref={diagnosticsRef}>
          <button
            onClick={() => {
              setShowDiagnostics((p) => !p);
              setShowAlertsDropdown(false);
            }}
            aria-label="System diagnostics"
            className="h-8 px-2.5 rounded-lg bg-surface hover:bg-well border border-line text-xs font-mono text-ink-2 hover:text-ink-1 transition-colors tabular-nums"
          >
            {isOnline && latencyMs !== null ? `${latencyMs}ms` : 'Status'}
          </button>

          {showDiagnostics && (
            <div
              className="absolute right-0 mt-2 w-64 rounded-card bg-surface border border-line z-50 p-4 space-y-2.5 font-mono text-[11px]"
              role="dialog"
              aria-label="System diagnostics"
            >
              <div className="flex items-center justify-between pb-2 border-b border-line">
                <span className="text-ink-1 font-medium font-sans text-xs">Diagnostics</span>
                <button
                  onClick={() => refreshDaemon()}
                  className="text-brand hover:text-brand-hover font-medium"
                >
                  Ping
                </button>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">Endpoint</span>
                <span className="text-ink-1">127.0.0.1:8765</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">Ledger</span>
                <span className={dbConnected ? 'text-safe-ink' : 'text-critical-ink'}>
                  {dbConnected ? 'Connected' : 'Offline'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">Canaries</span>
                <span className="text-ink-1">{canaryCount > 0 ? `${canaryCount} armed` : 'Standby'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-3">Last ping</span>
                <span className="text-ink-2">{lastSeenAt ? formatLocalTime(lastSeenAt.toISOString()) : '—'}</span>
              </div>
            </div>
          )}
        </div>

        {/* Alerts */}
        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => {
              setShowAlertsDropdown((p) => !p);
              setShowDiagnostics(false);
            }}
            aria-label={`Security alerts, ${alerts.length} unread`}
            className="relative size-8 rounded-lg bg-surface hover:bg-well border border-line text-ink-2 hover:text-ink-1 transition-colors flex items-center justify-center"
          >
            <ShieldAlertSvg className="size-4" />
            {alerts.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 bg-brand text-white font-mono text-[9px] font-semibold rounded-full flex items-center justify-center tabular-nums">
                {alerts.length}
              </span>
            )}
          </button>

          {showAlertsDropdown && (
            <div
              className="absolute right-0 mt-2 w-80 rounded-card bg-surface border border-line z-50 p-4 space-y-2.5 text-xs"
              role="dialog"
              aria-label="Security alerts"
            >
              <div className="flex items-center justify-between pb-2 border-b border-line">
                <span className="text-ink-1 font-medium">Alerts ({alerts.length})</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => playNotificationTone('ask', true)}
                    title="Test alert chime"
                    className="text-[11px] font-mono text-ink-3 hover:text-ink-1 px-1.5 py-0.5 rounded hover:bg-well transition-colors"
                  >
                    Test
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleSound}
                    aria-label={soundOn ? 'Mute notification sound' : 'Unmute notification sound'}
                    title={soundOn ? 'Sound on' : 'Sound muted'}
                    className="size-6 rounded hover:bg-well text-ink-2 hover:text-ink-1 flex items-center justify-center transition-colors"
                  >
                    {soundOn ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5 text-ink-3" />}
                  </button>
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto space-y-2">
                {alerts.length === 0 ? (
                  <p className="py-6 text-center text-ink-3 text-xs">
                    {isOnline ? 'No active alerts' : 'Daemon offline'}
                  </p>
                ) : (
                  alerts.map((alert) => (
                    <div key={alert.id} className="p-3 rounded-lg bg-well border border-line space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-medium text-ink-1 text-xs leading-snug">{alert.title}</span>
                        <button
                          onClick={(e) => handleDismissAlert(alert.id, e)}
                          aria-label={`Dismiss ${alert.title}`}
                          className="text-ink-3 hover:text-ink-1 text-xs"
                        >
                          ×
                        </button>
                      </div>
                      <p className="text-[11px] text-ink-2 line-clamp-2">{alert.description}</p>
                      <div className="flex items-center justify-between text-[10px] font-mono text-ink-3 pt-1">
                        <span className="text-critical-ink font-medium">{alert.severity}</span>
                        <span>{new Date(alert.created_at).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

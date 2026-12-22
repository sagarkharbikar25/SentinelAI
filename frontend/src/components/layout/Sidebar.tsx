'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import {
  PanelLeftClose,
  PanelLeftOpen,
  Bot,
  Shield,
  Radar,
} from 'lucide-react';
import {
  HomeSvg,
  VaultSvg,
  AuditSvg,
  LabSvg,
  SettingsSvg,
} from '@/components/icons/SvgIcons';
import { useDaemon } from '@/context/DaemonContext';
import { useNavigationLoader } from '@/context/NavigationContext';

interface NavItem {
  name: string;
  href: string;
  icon: React.ElementType;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const navGroups: NavGroup[] = [
  {
    label: 'Monitor',
    items: [
      { name: 'Home', href: '/', icon: HomeSvg },
      { name: 'Agents', href: '/agents', icon: Bot },
      { name: 'Coverage', href: '/coverage', icon: Radar },
    ],
  },
  {
    label: 'Protect',
    items: [
      { name: 'Backup vault', href: '/vault', icon: VaultSvg },
      { name: 'Policies', href: '/policies', icon: Shield },
      { name: 'Log & audit', href: '/audit-logs', icon: AuditSvg },
    ],
  },
  {
    label: 'Verify',
    items: [{ name: 'Test lab', href: '/lab', icon: LabSvg }],
  },
];

const COLLAPSE_KEY = 'sentinel_sidebar_collapsed';

export default function Sidebar() {
  const pathname = usePathname();
  const { status, activeSessionId, latencyMs } = useDaemon();
  const { startNavigation } = useNavigationLoader();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === 'true');
    } catch {}
  }, []);

  const toggleSidebar = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, String(next));
      } catch {}
      return next;
    });
  };

  // Keyboard shortcut: Ctrl+B to toggle sidebar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isOnline = status === 'online';
  const isConnecting = status === 'connecting';

  const handleNavClick = (href: string) => {
    if (href !== pathname) startNavigation(href);
  };

  return (
    <aside
      className={`border-r border-line bg-canvas flex flex-col shrink-0 select-none h-dvh sticky top-0 z-30 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        collapsed ? 'w-[68px]' : 'w-60'
      }`}
    >
      {/* Top header: Logo + Collapse toggle */}
      <div
        className={`h-16 flex items-center shrink-0 px-3 ${
          collapsed ? 'justify-center' : 'justify-between gap-2 px-4'
        }`}
      >
        <Link
          href="/"
          onClick={() => handleNavClick('/')}
          title="SentinelAI"
          className={`flex items-center gap-2.5 min-w-0 ${collapsed ? 'justify-center' : ''}`}
        >
          <div className="size-8 rounded-lg bg-surface border border-line flex items-center justify-center overflow-hidden shrink-0">
            <Image
              src="/logo.png"
              alt="SentinelAI"
              width={32}
              height={32}
              className="size-full object-cover"
              priority
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="font-semibold text-[15px] tracking-tight text-ink-1 block leading-none truncate">
                SentinelAI
              </span>
              <span className="text-[11px] font-mono text-ink-3 block mt-1 leading-none truncate">
                {isOnline ? 'Local daemon' : isConnecting ? 'Connecting' : 'Offline'}
              </span>
            </div>
          )}
        </Link>

        {!collapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Collapse sidebar"
            title="Collapse sidebar (Ctrl+B)"
            className="size-7 rounded-md text-ink-3 hover:text-ink-1 hover:bg-surface transition-colors flex items-center justify-center shrink-0"
          >
            <PanelLeftClose className="size-4" />
          </button>
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && (
        <div className="px-3 pb-2 flex justify-center">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Expand sidebar"
            title="Expand sidebar (Ctrl+B)"
            className="size-8 rounded-lg text-ink-3 hover:text-ink-1 hover:bg-surface border border-transparent hover:border-line transition-colors flex items-center justify-center"
          >
            <PanelLeftOpen className="size-4" />
          </button>
        </div>
      )}

      {/* Purposeful plan-aligned nav groups */}
      <nav className="px-3 pt-2 space-y-5 flex-1 overflow-y-auto overflow-x-hidden" aria-label="Main navigation">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed && (
              <div className="px-3 pb-1 text-[11px] font-medium text-ink-3">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => handleNavClick(item.href)}
                  title={collapsed ? item.name : undefined}
                  className={`relative flex items-center h-9 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
                    collapsed ? 'justify-center px-0' : 'gap-3 px-3'
                  } ${
                    isActive
                      ? 'bg-surface text-ink-1'
                      : 'text-ink-2 hover:bg-surface/60 hover:text-ink-1'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-brand"
                    />
                  )}
                  <Icon
                    className={`size-4 shrink-0 transition-colors ${
                      isActive ? 'text-brand' : 'text-ink-3'
                    }`}
                  />
                  {!collapsed && <span className="truncate">{item.name}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer: Settings + compact daemon status */}
      <div className="p-3 border-t border-line space-y-2 shrink-0">
        <Link
          href="/settings"
          onClick={() => handleNavClick('/settings')}
          title={collapsed ? 'Settings' : undefined}
          className={`relative flex items-center h-9 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
            collapsed ? 'justify-center px-0' : 'gap-3 px-3'
          } ${
            pathname === '/settings'
              ? 'bg-surface text-ink-1'
              : 'text-ink-2 hover:bg-surface/60 hover:text-ink-1'
          }`}
        >
          {pathname === '/settings' && (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-brand"
            />
          )}
          <SettingsSvg
            className={`size-4 shrink-0 ${
              pathname === '/settings' ? 'text-brand' : 'text-ink-3'
            }`}
          />
          {!collapsed && <span>Settings</span>}
        </Link>

        {collapsed ? (
          <div
            title={isOnline ? `Port 8765 (${latencyMs ?? '—'}ms)` : 'Daemon offline'}
            className="h-8 rounded-lg bg-surface border border-line flex items-center justify-center"
          >
            <span
              className={`size-2 rounded-full ${
                isOnline ? 'bg-safe' : isConnecting ? 'bg-caution' : 'bg-critical'
              }`}
            />
          </div>
        ) : (
          <div className="px-3 py-2 rounded-lg bg-surface border border-line text-[11px] font-mono tabular-nums space-y-1">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-ink-2">
                <span
                  className={`size-1.5 rounded-full ${
                    isOnline ? 'bg-safe' : isConnecting ? 'bg-caution' : 'bg-critical'
                  }`}
                />
                {isOnline ? 'Port 8765' : isConnecting ? 'Syncing' : 'Offline'}
              </span>
              <span className="text-ink-3">
                {isOnline && latencyMs !== null ? `${latencyMs}ms` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between text-[10px] text-ink-3">
              <span>Session</span>
              <span className="truncate max-w-[100px] text-ink-2">
                {activeSessionId ? activeSessionId.slice(0, 8) : 'Standby'}
              </span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

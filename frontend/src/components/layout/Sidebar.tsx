'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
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

const mainNavItems: NavItem[] = [
  { name: 'Home', href: '/', icon: HomeSvg },
  { name: 'Backup vault', href: '/vault', icon: VaultSvg },
  { name: 'Log & audit', href: '/audit-logs', icon: AuditSvg },
  { name: 'Test lab', href: '/lab', icon: LabSvg },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { status, activeSessionId, latencyMs } = useDaemon();
  const { startNavigation } = useNavigationLoader();

  const isOnline = status === 'online';
  const isConnecting = status === 'connecting';

  const handleNavClick = (href: string) => {
    if (href !== pathname) startNavigation(href);
  };

  return (
    <aside className="w-60 border-r border-line bg-canvas flex flex-col shrink-0 select-none h-dvh sticky top-0 z-30">
      {/* Brand header */}
      <div className="h-16 flex items-center px-5 gap-3 shrink-0">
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
        <div className="min-w-0 flex-1">
          <span className="font-semibold text-[15px] tracking-tight text-ink-1 block leading-none">
            SentinelAI
          </span>
          <span className="text-[11px] font-mono text-ink-3 block mt-1 leading-none">
            {isOnline ? 'Local daemon' : isConnecting ? 'Connecting' : 'Offline'}
          </span>
        </div>
      </div>

      {/* Primary 4-item navigation */}
      <nav className="px-3 pt-4 space-y-1 flex-1 overflow-y-auto" aria-label="Main navigation">
        {mainNavItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => handleNavClick(item.href)}
              className={`relative flex items-center gap-3 h-9 px-3 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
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
              <span className="truncate">{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Footer: Settings + compact daemon line */}
      <div className="p-3 border-t border-line space-y-2 shrink-0">
        <Link
          href="/settings"
          onClick={() => handleNavClick('/settings')}
          className={`relative flex items-center gap-3 h-9 px-3 rounded-lg text-[13px] font-medium transition-colors duration-150 ${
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
          <span>Settings</span>
        </Link>

        <div className="px-3 py-2 rounded-lg bg-surface border border-line text-[11px] font-mono tabular-nums space-y-1">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-ink-2">
              <span
                className={`size-1.5 rounded-full ${
                  isOnline
                    ? 'bg-safe'
                    : isConnecting
                    ? 'bg-caution'
                    : 'bg-critical'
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
      </div>
    </aside>
  );
}

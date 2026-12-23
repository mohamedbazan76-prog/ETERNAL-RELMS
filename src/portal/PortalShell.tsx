import React, { useState } from 'react';
import {
  ChevronDown,
  Menu,
  ShieldAlert,
  User as UserIcon,
  Wifi,
  X,
} from 'lucide-react';
import type { PublicAccount } from '../shared/portalTypes';

export interface PortalNavProps {
  currentPath: string;
  account: PublicAccount | null;
  playersOnline: number | null;
  worldName: string;
  onNavigate: (path: string) => void;
  onPlayNow: () => void;
  onOpenConnectionTest?: () => void;
  children: React.ReactNode;
}

const COMMUNITY_LINKS = [
  { path: '/characters', label: 'Characters' },
  { path: '/highscores', label: 'Highscores' },
  { path: '/guilds', label: 'Guilds' },
];

const LIBRARY_LINKS = [
  { path: '/world', label: 'World Atlas' },
  { path: '/locations/forgotten-cathedral', label: 'Forgotten Cathedral' },
  { path: '/locations/ironfist-camp', label: 'Ironfist Camp' },
  { path: '/vocations', label: 'Classes' },
  { path: '/creatures', label: 'Creatures' },
  { path: '/items', label: 'Items Database' },
  { path: '/quests', label: 'Quests' },
];

export const PortalShell: React.FC<PortalNavProps> = ({
  currentPath,
  account,
  playersOnline,
  worldName,
  onNavigate,
  onPlayNow,
  onOpenConnectionTest,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'community' | 'library' | null>(null);

  const isCommunityActive = COMMUNITY_LINKS.some(
    (l) => currentPath === l.path || currentPath.startsWith(`${l.path}/`)
  );
  const isLibraryActive =
    LIBRARY_LINKS.some((l) => currentPath === l.path) ||
    currentPath.startsWith('/vocations/') ||
    currentPath.startsWith('/locations/');

  const go = (path: string) => {
    setOpenMenu(null);
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#090c12] text-[#f0ece2]">
      {/* Sticky Single-Row Portal Header */}
      <header className="sticky top-0 z-40 border-b border-[#c5a059]/25 bg-[#090c12]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          {/* Left: Wordmark + Live World */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => go('/')}
              className="text-left font-display text-lg sm:text-xl font-bold tracking-wide text-[#f6d365] whitespace-nowrap shrink-0 hover:text-[#ffe189]"
            >
              Eternal Realms
            </button>
            <span className="hidden xl:inline text-xs font-mono-num text-[#9f9584] whitespace-nowrap shrink-0">
              {worldName} · {playersOnline !== null ? `${playersOnline} online` : 'Live'}
            </span>
          </div>

          {/* Center: Clean Top-Level Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#cbbda4]"
          >
            <button
              type="button"
              onClick={() => go('/')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#f6d365] ${
                currentPath === '/' ? 'text-[#f6d365]' : ''
              }`}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => go('/news')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#f6d365] ${
                currentPath === '/news' ? 'text-[#f6d365]' : ''
              }`}
            >
              News
            </button>

            {/* Library Dropdown (World, Creatures, Items, Quests) */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('library')}
              onMouseLeave={() => setOpenMenu((m) => (m === 'library' ? null : m))}
            >
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'library' ? null : 'library'))}
                className={`flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#f6d365] ${
                  isLibraryActive ? 'text-[#f6d365]' : ''
                }`}
              >
                <span>Atlas</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {openMenu === 'library' && (
                <div className="absolute left-0 top-full pt-2 w-48 z-50">
                  <div className="rounded-lg border border-[#c5a059]/35 bg-[#0e131d] py-1.5 shadow-2xl">
                    {LIBRARY_LINKS.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => go(item.path)}
                        className={`block w-full px-4 py-2 text-left text-xs font-medium transition-colors hover:bg-[#182030] hover:text-[#f6d365] ${
                          currentPath === item.path ? 'text-[#f6d365] bg-[#141b29]' : 'text-[#d5cab6]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Community Dropdown (Characters, Highscores, Guilds) */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('community')}
              onMouseLeave={() => setOpenMenu((m) => (m === 'community' ? null : m))}
            >
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'community' ? null : 'community'))}
                className={`flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#f6d365] ${
                  isCommunityActive ? 'text-[#f6d365]' : ''
                }`}
              >
                <span>Community</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {openMenu === 'community' && (
                <div className="absolute left-0 top-full pt-2 w-44 z-50">
                  <div className="rounded-lg border border-[#c5a059]/35 bg-[#0e131d] py-1.5 shadow-2xl">
                    {COMMUNITY_LINKS.map((item) => (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => go(item.path)}
                        className={`block w-full px-4 py-2 text-left text-xs font-medium transition-colors hover:bg-[#182030] hover:text-[#f6d365] ${
                          currentPath === item.path || currentPath.startsWith(`${item.path}/`)
                            ? 'text-[#f6d365] bg-[#141b29]'
                            : 'text-[#d5cab6]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => go('/support')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#f6d365] ${
                currentPath === '/support' ? 'text-[#f6d365]' : ''
              }`}
            >
              Support
            </button>
          </nav>

          {/* Right: Account Actions + Play Now CTA */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {account?.role === 'admin' && (
              <button
                type="button"
                data-testid="nav-admin-btn"
                onClick={() => go('/admin')}
                className={`hidden md:flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  currentPath === '/admin'
                    ? 'border-[#f6d365] bg-[#241c10] text-[#f6d365]'
                    : 'border-[#c5a059]/35 text-[#d6c299] hover:border-[#f6d365]'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Admin</span>
              </button>
            )}

            {account ? (
              <button
                type="button"
                data-testid="nav-account-btn"
                onClick={() => go('/account')}
                className={`hidden sm:flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  currentPath === '/account'
                    ? 'border-[#f6d365] bg-[#1a2232] text-[#f6d365]'
                    : 'border-slate-700 bg-[#101622] text-[#e5dcc9] hover:border-[#c5a059]'
                }`}
              >
                <UserIcon className="h-3.5 w-3.5 text-[#c5a059]" />
                <span className="max-w-[110px] truncate">{account.username}</span>
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-3">
                <button
                  type="button"
                  data-testid="nav-login-btn"
                  onClick={() => go('/login')}
                  className="text-xs font-medium text-[#d5cab6] hover:text-[#f6d365] whitespace-nowrap shrink-0"
                >
                  Login
                </button>
                <button
                  type="button"
                  data-testid="nav-register-btn"
                  onClick={() => go('/register')}
                  className="rounded-lg border border-[#c5a059]/45 px-3 py-2 text-xs font-semibold text-[#f6d365] hover:bg-[#171f2e] whitespace-nowrap shrink-0"
                >
                  Create Account
                </button>
              </div>
            )}

            {onOpenConnectionTest && (
              <button
                type="button"
                data-testid="nav-conn-test-btn"
                onClick={onOpenConnectionTest}
                title="Test Server Ping & Wi-Fi Connection"
                className="hidden sm:flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-[#0e1522] px-2.5 py-2 text-xs font-medium text-sky-200 hover:border-[#c5a059] hover:text-[#f6d365] whitespace-nowrap shrink-0"
              >
                <Wifi className="h-3.5 w-3.5 text-sky-300" />
                <span className="hidden md:inline">Conn Test</span>
              </button>
            )}

            <button
              type="button"
              data-testid="nav-play-btn"
              onClick={onPlayNow}
              className="min-h-[40px] rounded-lg bg-gradient-to-b from-[#f5d78a] to-[#c59a4a] px-4.5 py-2 font-display text-xs sm:text-sm font-bold text-[#080b10] shadow-lg shadow-[#c5a059]/20 transition-all duration-200 hover:scale-[1.03] hover:from-[#ffe69c] hover:to-[#d5aa54] active:scale-95 whitespace-nowrap shrink-0"
            >
              Play Now
            </button>

            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileOpen((v) => !v)}
              className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-[#101622] text-[#e5dcc9]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-800 bg-[#0b1019] px-4 py-4 space-y-4">
            <div className="grid grid-cols-2 gap-2 text-xs font-medium">
              {[
                { path: '/', label: 'Home' },
                { path: '/news', label: 'News' },
                { path: '/highscores', label: 'Highscores' },
                { path: '/characters', label: 'Characters' },
                { path: '/guilds', label: 'Guilds' },
                { path: '/world', label: 'World Atlas' },
                { path: '/locations/forgotten-cathedral', label: 'Forgotten Cathedral' },
                { path: '/locations/ironfist-camp', label: 'Ironfist Camp' },
                { path: '/vocations', label: 'Classes' },
                { path: '/creatures', label: 'Creatures' },
                { path: '/items', label: 'Items Database' },
                { path: '/quests', label: 'Quests' },
                { path: '/support', label: 'Support' },
                ...(account
                  ? [{ path: '/account', label: 'Account Dashboard' }]
                  : [
                      { path: '/login', label: 'Login' },
                      { path: '/register', label: 'Create Account' },
                    ]),
                ...(account?.role === 'admin' ? [{ path: '/admin', label: 'Admin Panel' }] : []),
              ].map((link) => (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => go(link.path)}
                  className={`rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    currentPath === link.path
                      ? 'border-[#c5a059] bg-[#192132] text-[#f6d365]'
                      : 'border-slate-800 bg-[#101622] text-[#d5cab6]'
                  }`}
                >
                  {link.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Portal Footer */}
      <footer className="border-t border-slate-800/90 bg-[#070a10] text-xs text-slate-400">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">
            <div className="col-span-2 sm:col-span-1 space-y-2">
              <div className="font-display text-base font-bold text-[#f6d365]">Eternal Realms</div>
              <p className="text-slate-400 leading-relaxed">
                Persistent dark fantasy 3D MMORPG spanning {worldName} Citadel, Darkwood Forest, The Ironfist Giant Camp, Egypt &amp; North Desert, The Forgotten Cathedral, and six vertical cavern depths.
              </p>
            </div>
            <div className="space-y-2">
              <div className="font-semibold text-[#d5cab6]">Account</div>
              <ul className="space-y-1.5">
                <li>
                  <button type="button" onClick={() => go('/register')} className="hover:text-[#f6d365]">
                    Create Account
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/login')} className="hover:text-[#f6d365]">
                    Login
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/account')} className="hover:text-[#f6d365]">
                    Account Management
                  </button>
                </li>
                <li>
                  <button type="button" onClick={onPlayNow} className="text-[#f6d365] hover:underline">
                    Play Now
                  </button>
                </li>
              </ul>
            </div>
            <div className="space-y-2">
              <div className="font-semibold text-[#d5cab6]">Community</div>
              <ul className="space-y-1.5">
                <li>
                  <button type="button" onClick={() => go('/characters')} className="hover:text-[#f6d365]">
                    Characters
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/highscores')} className="hover:text-[#f6d365]">
                    Highscores
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/guilds')} className="hover:text-[#f6d365]">
                    Guilds
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/news')} className="hover:text-[#f6d365]">
                    News &amp; Chronicles
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/support')} className="hover:text-[#f6d365]">
                    Support &amp; Spells
                  </button>
                </li>
              </ul>
            </div>
            <div className="space-y-2">
              <div className="font-semibold text-[#d5cab6]">World &amp; Codex</div>
              <ul className="space-y-1.5">
                <li>
                  <button type="button" onClick={() => go('/world')} className="hover:text-[#f6d365]">
                    World Atlas (6 Floors)
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/locations/forgotten-cathedral')} className="hover:text-[#f6d365]">
                    The Forgotten Cathedral
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/locations/ironfist-camp')} className="hover:text-[#f6d365]">
                    The Ironfist Giant Camp
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/vocations')} className="hover:text-[#f6d365]">
                    Playable Classes
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/creatures')} className="hover:text-[#f6d365]">
                    Creatures Bestiary
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/items')} className="hover:text-[#f6d365]">
                    Items Database
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/quests')} className="hover:text-[#f6d365]">
                    Quests
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/admin')} className="hover:text-[#f6d365]">
                    Administration
                  </button>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-8 border-t border-slate-800/80 pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>Eternal Realms Official Portal · Authoritative World: {worldName}</span>
            <span>Original Dark Fantasy MMORPG · Browser &amp; Mobile</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

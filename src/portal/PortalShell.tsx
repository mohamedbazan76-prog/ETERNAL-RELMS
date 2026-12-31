import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Menu,
  Search,
  ShieldAlert,
  User as UserIcon,
  Wifi,
  X,
} from 'lucide-react';
import type { PublicAccount } from '../shared/portalTypes';
import { RealmSearchModal } from './RealmSearchModal';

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

const WORLD_LINKS = [
  { path: '/world', label: 'Interactive World Atlas' },
  { path: '/locations/forgotten-cathedral', label: 'The Forgotten Cathedral' },
  { path: '/locations/ironfist-camp', label: 'The Ironfist Giant Camp' },
  { path: '/news', label: 'Realm Chronicles & News' },
];

const RANKINGS_LINKS = [
  { path: '/highscores', label: 'Highscores' },
  { path: '/characters', label: 'Character Lookup' },
  { path: '/guilds', label: 'Guilds Directory' },
  { path: '/pvp', label: 'PvP Rules & Arena' },
  { path: '/market', label: 'Market & Arena Hub' },
];

const CODEX_LINKS = [
  { path: '/creatures', label: 'Creatures Bestiary' },
  { path: '/items', label: 'Items & Relics Database' },
  { path: '/quests', label: 'Quests Codex' },
  { path: '/support', label: 'Support & Spellbook' },
  { path: '/store', label: 'Premium Store' },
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
  const [openMenu, setOpenMenu] = useState<'world' | 'rankings' | 'codex' | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);

  const isWorldActive =
    WORLD_LINKS.some((l) => currentPath === l.path) ||
    currentPath.startsWith('/locations/');
  const isClassesActive =
    currentPath === '/vocations' || currentPath.startsWith('/vocations/');
  const isRankingsActive = RANKINGS_LINKS.some(
    (l) => currentPath === l.path || currentPath.startsWith(`${l.path}/`)
  );
  const isCodexActive = CODEX_LINKS.some((l) => currentPath === l.path);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [currentPath]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setMobileOpen(false);
      }
      if (
        (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const go = (path: string) => {
    setOpenMenu(null);
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#070a0f] text-[#f4efe6]">
      {/* Strict Three-Zone Top Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070a0f]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-2.5 sm:px-6 lg:px-8">
          {/* Zone 1: Clean Wordmark */}
          <button
            type="button"
            onClick={() => go('/')}
            className="text-left font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#f0cd7e] whitespace-nowrap shrink-0 transition-colors hover:text-[#ffe4a0]"
          >
            Eternal Realms
          </button>

          {/* Zone 2: 5 Single-Line Navigation Links */}
          <nav
            ref={navRef}
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#c5bca8]"
          >
            <button
              type="button"
              onClick={() => go('/')}
              className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#f0cd7e] ${
                currentPath === '/' ? 'text-[#f0cd7e]' : ''
              }`}
            >
              <span>Home</span>
              {currentPath === '/' && (
                <span aria-hidden="true" className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-[#d4af6a]" />
              )}
            </button>

            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('world')}
              onMouseLeave={() => setOpenMenu((m) => (m === 'world' ? null : m))}
            >
              <button
                type="button"
                aria-expanded={openMenu === 'world'}
                aria-haspopup="menu"
                onClick={() => setOpenMenu((m) => (m === 'world' ? null : 'world'))}
                className={`relative flex items-center gap-1 py-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#f0cd7e] ${
                  isWorldActive ? 'text-[#f0cd7e]' : ''
                }`}
              >
                <span>World</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                {isWorldActive && (
                  <span aria-hidden="true" className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-[#d4af6a]" />
                )}
              </button>
              {openMenu === 'world' && (
                <div role="menu" className="absolute left-0 top-full pt-2 w-56 z-50">
                  <div className="rounded-lg border border-slate-800 bg-[#0d121a] py-1.5 shadow-2xl">
                    {WORLD_LINKS.map((item) => (
                      <button
                        key={item.path}
                        role="menuitem"
                        type="button"
                        onClick={() => go(item.path)}
                        className={`block w-full px-4 py-2 text-left text-xs font-medium transition-colors hover:bg-[#151d2a] hover:text-[#f0cd7e] ${
                          currentPath === item.path ? 'text-[#f0cd7e] bg-[#121924]' : 'text-[#d5cab6]'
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
              onClick={() => go('/vocations')}
              className={`relative py-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#f0cd7e] ${
                isClassesActive ? 'text-[#f0cd7e]' : ''
              }`}
            >
              <span>Classes</span>
              {isClassesActive && (
                <span aria-hidden="true" className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-[#d4af6a]" />
              )}
            </button>

            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('rankings')}
              onMouseLeave={() => setOpenMenu((m) => (m === 'rankings' ? null : m))}
            >
              <button
                type="button"
                aria-expanded={openMenu === 'rankings'}
                aria-haspopup="menu"
                onClick={() => setOpenMenu((m) => (m === 'rankings' ? null : 'rankings'))}
                className={`relative flex items-center gap-1 py-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#f0cd7e] ${
                  isRankingsActive ? 'text-[#f0cd7e]' : ''
                }`}
              >
                <span>Rankings</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                {isRankingsActive && (
                  <span aria-hidden="true" className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-[#d4af6a]" />
                )}
              </button>
              {openMenu === 'rankings' && (
                <div role="menu" className="absolute left-0 top-full pt-2 w-48 z-50">
                  <div className="rounded-lg border border-slate-800 bg-[#0d121a] py-1.5 shadow-2xl">
                    {RANKINGS_LINKS.map((item) => (
                      <button
                        key={item.path}
                        role="menuitem"
                        type="button"
                        onClick={() => go(item.path)}
                        className={`block w-full px-4 py-2 text-left text-xs font-medium transition-colors hover:bg-[#151d2a] hover:text-[#f0cd7e] ${
                          currentPath === item.path || currentPath.startsWith(`${item.path}/`)
                            ? 'text-[#f0cd7e] bg-[#121924]'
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

            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('codex')}
              onMouseLeave={() => setOpenMenu((m) => (m === 'codex' ? null : m))}
            >
              <button
                type="button"
                aria-expanded={openMenu === 'codex'}
                aria-haspopup="menu"
                onClick={() => setOpenMenu((m) => (m === 'codex' ? null : 'codex'))}
                className={`relative flex items-center gap-1 py-1.5 whitespace-nowrap shrink-0 transition-colors hover:text-[#f0cd7e] ${
                  isCodexActive ? 'text-[#f0cd7e]' : ''
                }`}
              >
                <span>Codex</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
                {isCodexActive && (
                  <span aria-hidden="true" className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-[#d4af6a]" />
                )}
              </button>
              {openMenu === 'codex' && (
                <div role="menu" className="absolute left-0 top-full pt-2 w-52 z-50">
                  <div className="rounded-lg border border-slate-800 bg-[#0d121a] py-1.5 shadow-2xl">
                    {CODEX_LINKS.map((item) => (
                      <button
                        key={item.path}
                        role="menuitem"
                        type="button"
                        onClick={() => go(item.path)}
                        className={`block w-full px-4 py-2 text-left text-xs font-medium transition-colors hover:bg-[#151d2a] hover:text-[#f0cd7e] ${
                          currentPath === item.path ? 'text-[#f0cd7e] bg-[#121924]' : 'text-[#d5cab6]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Zone 3: Quick Search, Account Link & Primary Play Action */}
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              data-testid="nav-codex-search-btn"
              onClick={() => setSearchOpen(true)}
              aria-label="Search Realm Codex (shortcut /)"
              title="Search Realm Codex (/)"
              className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg text-[#b7afa0] transition-colors hover:bg-[#121924] hover:text-[#f0cd7e]"
            >
              <Search className="h-4 w-4" />
            </button>

            {account?.role === 'admin' && (
              <button
                type="button"
                data-testid="nav-admin-btn"
                onClick={() => go('/admin')}
                className={`hidden md:inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  currentPath === '/admin' ? 'text-[#f0cd7e]' : 'text-[#cbbda4] hover:text-[#f0cd7e]'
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
                className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  currentPath === '/account'
                    ? 'text-[#f0cd7e]'
                    : 'text-[#e5dcc9] hover:text-[#f0cd7e]'
                }`}
              >
                <UserIcon className="h-3.5 w-3.5 text-[#d4af6a]" />
                <span className="max-w-[120px] truncate">{account.username}</span>
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-4 text-xs font-medium">
                <button
                  type="button"
                  data-testid="nav-login-btn"
                  onClick={() => go('/login')}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#f0cd7e] ${
                    currentPath === '/login' ? 'text-[#f0cd7e]' : 'text-[#d5cab6]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  data-testid="nav-register-btn"
                  onClick={() => go('/register')}
                  className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#f0cd7e] ${
                    currentPath === '/register' ? 'text-[#f0cd7e]' : 'text-[#d4af6a]'
                  }`}
                >
                  Register
                </button>
              </div>
            )}

            <button
              type="button"
              data-testid="nav-play-btn"
              onClick={onPlayNow}
              className="min-h-[40px] rounded-lg bg-gradient-to-b from-[#f0cd7e] to-[#c49744] px-5 py-2 text-xs sm:text-sm font-semibold text-[#080b10] shadow-sm transition-all duration-150 hover:from-[#f7da95] hover:to-[#d2a552] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              Play Now
            </button>

            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-lg border border-slate-800 bg-[#0d121a] text-[#e5dcc9]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile / Tablet Navigation Drawer */}
        {mobileOpen && (
          <div className="lg:hidden max-h-[80vh] overflow-y-auto border-t border-slate-800 bg-[#0a0e16] px-4 py-4 space-y-4">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setSearchOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg border border-slate-800 bg-[#0e131b] px-3.5 py-2.5 text-left text-xs text-[#b7afa0]"
            >
              <Search className="h-3.5 w-3.5 text-[#c5a059]" />
              <span>Search Realm Codex (creatures, items, quests)...</span>
            </button>

            <div className="grid grid-cols-2 gap-2 text-xs font-medium">
              {[
                { path: '/', label: 'Home' },
                { path: '/news', label: 'News' },
                { path: '/pvp', label: 'PvP Rules & Arena' },
                { path: '/highscores', label: 'Highscores' },
                { path: '/characters', label: 'Characters' },
                { path: '/guilds', label: 'Guilds' },
                { path: '/market', label: 'Market & Arena' },
                { path: '/store', label: 'Premium Store' },
                { path: '/world', label: 'World Atlas' },
                { path: '/locations/forgotten-cathedral', label: 'Forgotten Cathedral' },
                { path: '/locations/ironfist-camp', label: 'Ironfist Camp' },
                { path: '/vocations', label: 'Playable Classes' },
                { path: '/creatures', label: 'Creatures Bestiary' },
                { path: '/items', label: 'Items Database' },
                { path: '/quests', label: 'Quests Codex' },
                { path: '/support', label: 'Support' },
                ...(account
                  ? [{ path: '/account', label: 'Account Dashboard' }]
                  : [
                      { path: '/login', label: 'Login' },
                      { path: '/register', label: 'Create Account' },
                    ]),
                ...(account?.role === 'admin'
                  ? [
                      { path: '/admin', label: 'Admin Panel' },
                      { path: '/admin/orders', label: 'Payment Orders' },
                    ]
                  : []),
              ].map((link) => (
                <button
                  key={link.path}
                  type="button"
                  onClick={() => go(link.path)}
                  className={`min-h-[42px] rounded-lg border px-3 py-2 text-left transition-colors ${
                    currentPath === link.path
                      ? 'border-[#c5a059] bg-[#161e2d] text-[#f6d365]'
                      : 'border-slate-800 bg-[#0e131b] text-[#d5cab6]'
                  }`}
                >
                  {link.label}
                </button>
              ))}
            </div>

            {onOpenConnectionTest && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenConnectionTest();
                }}
                className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-800 bg-[#0e131b] px-4 py-2 text-xs font-medium text-sky-200"
              >
                <Wifi className="h-3.5 w-3.5 text-sky-300" />
                <span>Run Server Connection &amp; Ping Test</span>
              </button>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Quiet Editorial Portal Footer */}
      <footer className="border-t border-slate-800/80 bg-[#05080d] text-xs text-slate-400">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">
            <div className="col-span-2 sm:col-span-1 space-y-3">
              <div className="font-display text-xl font-bold tracking-tight text-[#f0cd7e]">Eternal Realms</div>
              <p className="text-slate-400 leading-relaxed">
                Persistent dark fantasy 3D MMORPG spanning {worldName} Citadel, Darkwood Forest, The Ironfist Giant Camp, Egypt &amp; North Desert, The Forgotten Cathedral, and six vertical cavern depths.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#d5cab6] hover:text-[#f6d365]"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span>Quick Codex Search</span>
                </button>
                {onOpenConnectionTest && (
                  <button
                    type="button"
                    data-testid="nav-conn-test-btn"
                    onClick={onOpenConnectionTest}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-300 hover:text-[#f6d365]"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    <span>Ping Test</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold text-[#d5cab6]">Account</div>
              <ul className="space-y-2">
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
                  <button type="button" onClick={onPlayNow} className="text-[#f6d365] font-medium hover:underline">
                    Launch Browser Client
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold text-[#d5cab6]">Community</div>
              <ul className="space-y-2">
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
                  <button type="button" onClick={() => go('/pvp')} className="hover:text-[#f6d365]">
                    PvP Rules &amp; Arena
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => go('/support')} className="hover:text-[#f6d365]">
                    Support &amp; Spells
                  </button>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5">
              <div className="font-semibold text-[#d5cab6]">World &amp; Codex</div>
              <ul className="space-y-2">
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
                    Quests Codex
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-800/80 pt-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Eternal Realms Portal · Realm: {worldName}
              {playersOnline !== null ? ` · ${playersOnline} active` : ''}
            </span>
            <span>Browser &amp; Mobile 3D MMORPG · Persistent Cloud Progression</span>
          </div>
        </div>
      </footer>

      <RealmSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={onNavigate}
      />
    </div>
  );
};

import { useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  BrandMarkIcon,
  CloseIcon,
  GridIcon,
  LogOutIcon,
  MenuIcon,
  PlusSquareIcon,
  SidebarToggleIcon,
} from './AppIcons';

const SIDEBAR_STORAGE_KEY = 'shipflow.ui.sidebar-collapsed';

interface NavItemConfig {
  to: string;
  label: string;
  icon: ReactNode;
  end?: boolean;
}

const NAV_ITEMS: NavItemConfig[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: <GridIcon className="w-4 h-4 shrink-0" />,
    end: true,
  },
  {
    to: '/projects/new',
    label: 'New Project',
    icon: <PlusSquareIcon className="w-4 h-4 shrink-0" />,
    end: true,
  },
];

function readCollapsedPref(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function getBreadcrumbSegments(pathname: string): string[] {
  if (pathname === '/dashboard') return ['dashboard'];
  if (pathname === '/projects/new') return ['projects', 'new'];
  const deploymentMatch = pathname.match(
    /^\/projects\/([^/]+)\/deployments\/([^/]+)/
  );
  if (deploymentMatch) {
    return [
      'projects',
      decodeURIComponent(deploymentMatch[1]),
      'deployments',
      decodeURIComponent(deploymentMatch[2]),
    ];
  }
  const projectMatch = pathname.match(/^\/projects\/([^/]+)/);
  if (projectMatch) {
    return ['projects', decodeURIComponent(projectMatch[1])];
  }
  return pathname.split('/').filter(Boolean);
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState<boolean>(() => readCollapsedPref());
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);

  const breadcrumbs = getBreadcrumbSegments(location.pathname);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage access errors
      }
      return next;
    });
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex">
      {/* Mobile flat backdrop (no blur) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (Linear-style: 240px expanded, 48px icon rail) */}
      <aside
        aria-label="Primary navigation"
        className={[
          'fixed inset-y-0 left-0 z-40 md:static md:z-auto flex flex-col shrink-0 bg-[var(--panel)] border-r border-[var(--border)] transition-[width,transform] duration-120 ease-out',
          collapsed ? 'md:w-[48px]' : 'md:w-[240px]',
          'w-[240px]',
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
        ].join(' ')}
      >
        {/* Sidebar header aligned to 48px topbar */}
        <div
          className={[
            'h-[48px] border-b border-[var(--border)] flex items-center shrink-0',
            collapsed ? 'md:justify-center md:px-0 px-3 justify-between' : 'px-3 justify-between',
          ].join(' ')}
        >
          <Link
            to="/dashboard"
            onClick={() => setMobileOpen(false)}
            title="shipFlow"
            className={[
              'flex items-center gap-2 text-[var(--text)] min-w-0 focus-visible:outline-1 focus-visible:outline-[var(--accent)] rounded-[4px]',
              collapsed ? 'md:hidden' : '',
            ].join(' ')}
          >
            <BrandMarkIcon className="w-4 h-4 shrink-0" />
            <span className="font-mono-data text-[13px] font-medium tracking-tight truncate">
              shipFlow
            </span>
          </Link>

          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden md:inline-flex items-center justify-center w-7 h-7 rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] cursor-pointer transition-colors duration-120"
          >
            <SidebarToggleIcon className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            title="Close menu"
            className="md:hidden inline-flex items-center justify-center w-7 h-7 rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] cursor-pointer transition-colors duration-120"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation links */}
        <nav className="flex-1 py-2 overflow-y-auto">
          {!collapsed && (
            <div className="px-3 pb-1.5 font-mono-data text-[10px] uppercase tracking-[0.08em] text-[var(--text-faint)] md:block">
              Console
            </div>
          )}

          <ul className="space-y-0.5">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? item.label : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    [
                      'relative flex items-center h-[36px] text-[13px] transition-colors duration-120 focus-visible:outline-1 focus-visible:outline-inset focus-visible:outline-[var(--accent)]',
                      collapsed
                        ? 'md:justify-center md:px-0 px-3 gap-2.5'
                        : 'px-3 gap-2.5',
                      isActive
                        ? 'bg-[var(--panel-hover)] text-[var(--text)] font-medium'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)]',
                    ].join(' ')
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-0 bottom-0 w-[1px] bg-[var(--accent)]"
                        />
                      )}
                      {item.icon}
                      <span
                        className={[
                          'truncate',
                          collapsed ? 'md:hidden' : '',
                        ].join(' ')}
                      >
                        {item.label}
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        {/* Account footer */}
        <div className="border-t border-[var(--border)] p-2 shrink-0">
          {user && (
            <div
              className={[
                'px-2 py-1.5 mb-1 min-w-0',
                collapsed ? 'md:hidden' : '',
              ].join(' ')}
            >
              <div className="text-[13px] font-medium text-[var(--text)] truncate">
                {user.userName}
              </div>
              <div className="font-mono-data text-[11px] text-[var(--text-muted)] truncate">
                {user.emailId}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title={loggingOut ? 'Signing out...' : 'Log out'}
            aria-label={loggingOut ? 'Signing out' : 'Log out'}
            className={[
              'w-full flex items-center h-[32px] rounded-[6px] border border-transparent text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] hover:border-[var(--border)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-120',
              collapsed ? 'md:justify-center md:px-0 px-2 gap-2' : 'px-2 gap-2',
            ].join(' ')}
          >
            <LogOutIcon className="w-4 h-4 shrink-0" />
            <span
              className={[
                'font-mono-data text-[12px] truncate',
                collapsed ? 'md:hidden' : '',
              ].join(' ')}
            >
              {loggingOut ? 'signing out…' : 'logout'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Top bar (48px) */}
        <header className="h-[48px] shrink-0 bg-[var(--bg)] border-b border-[var(--border)] px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              title="Open menu"
              className="md:hidden inline-flex items-center justify-center w-8 h-8 -ml-1 rounded-[6px] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--panel-hover)] focus-visible:outline-1 focus-visible:outline-[var(--accent)] cursor-pointer transition-colors duration-120"
            >
              <MenuIcon className="w-4 h-4" />
            </button>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 font-mono-data text-[12px] min-w-0 overflow-hidden"
            >
              <Link
                to="/dashboard"
                className="text-[var(--text-muted)] hover:text-[var(--text)] transition-colors duration-120 shrink-0"
              >
                shipflow
              </Link>
              {breadcrumbs.map((segment, index) => {
                const isLast = index === breadcrumbs.length - 1;
                return (
                  <span key={`${segment}-${index}`} className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[var(--text-faint)]">/</span>
                    <span
                      className={
                        isLast
                          ? 'text-[var(--text)] truncate'
                          : 'text-[var(--text-muted)] truncate'
                      }
                    >
                      {segment}
                    </span>
                  </span>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <kbd
              title="Command palette shortcut (available in a later phase)"
              className="hidden sm:inline-flex items-center h-[26px] px-2 rounded-[4px] border border-[var(--border)] bg-[var(--panel)] font-mono-data text-[11px] text-[var(--text-faint)]"
            >
              Cmd+K
            </kbd>
            <Link to="/projects/new" className="sf-btn-primary">
              Deploy
            </Link>
          </div>
        </header>

        {/* Page outlet */}
        <main className="flex-1 min-w-0 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

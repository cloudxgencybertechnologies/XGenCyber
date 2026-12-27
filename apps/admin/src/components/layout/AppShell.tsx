import React, { useState, useRef, useEffect, useCallback } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.js';
import { COMPANY_NAME } from '../../config/site.js';

interface NavItem {
  label: string;
  to: string;
}

const navItems: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard' },
  { label: 'Services', to: '/services' },
  { label: 'Groups', to: '/groups' },
  { label: 'Leads', to: '/leads' },
  { label: 'Content', to: '/settings' },
  { label: 'Team', to: '/team' },
  { label: 'FAQ', to: '/faqs' },
  { label: 'Downloads', to: '/downloads' },
  { label: 'Blog', to: '/blog' },
  { label: 'Newsroom', to: '/newsroom' },
  { label: 'Testimonials', to: '/testimonials' },
  { label: 'Gallery', to: '/gallery' },
  { label: 'Users', to: '/users' },
  { label: 'Audit log', to: '/audit-logs' },
  { label: 'Account', to: '/profile' },
];

export const AppShellContext = React.createContext<boolean>(false);
export const useInAppShell = (): boolean => React.useContext(AppShellContext);

export function AppShell(): React.JSX.Element {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleButtonRef = useRef<HTMLButtonElement | null>(null);

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    toggleButtonRef.current?.focus();
  }, []);

  // Handle Escape key to close mobile drawer and return focus to toggle button
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileOpen) {
        closeMobile();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, closeMobile]);

  // Close mobile drawer on route navigation
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const renderNavLinks = () => (
    <nav aria-label="Main" className="space-y-1">
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            `flex items-center px-3 py-2 min-h-[44px] rounded-[var(--radius-btn)] text-sm font-medium transition-colors ${
              isActive
                ? 'bg-soft-blue text-blue font-semibold'
                : 'text-slate hover:bg-cream hover:text-ink'
            }`
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-cream flex flex-col font-sans text-ink">
      {/* Skip to Main Content Link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-btn)] focus:bg-navy focus:px-4 focus:py-2 focus:text-white focus:shadow-md focus:outline-2 focus:outline-blue"
      >
        Skip to main content
      </a>

      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-white px-4 sm:px-6 py-3 shadow-xs">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {/* Mobile menu toggle button (< 1024px) */}
            <button
              ref={toggleButtonRef}
              type="button"
              onClick={() => setMobileOpen((open) => !open)}
              aria-expanded={mobileOpen}
              aria-controls="admin-sidebar"
              aria-label="Toggle navigation menu"
              className="lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[var(--radius-btn)] border border-border text-slate hover:bg-cream hover:text-ink focus-visible:outline-2 focus-visible:outline-blue cursor-pointer"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2"
                stroke="currentColor"
                aria-hidden="true"
              >
                {mobileOpen ? (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                ) : (
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>

            <div className="flex items-center gap-2">
              <span className="text-base sm:text-lg font-bold tracking-tight text-ink">
                {COMPANY_NAME} Admin
              </span>
              {user?.role ? (
                <span className="hidden sm:inline-flex rounded-[var(--radius-badge)] bg-soft-blue px-2 py-0.5 text-xs font-semibold text-blue uppercase">
                  {user.role}
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4">
            <span className="text-xs sm:text-sm text-slate truncate max-w-[160px] sm:max-w-xs">
              {user?.email}
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center justify-center min-h-[44px] rounded-[var(--radius-btn)] border border-border bg-white px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium text-slate hover:bg-cream hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-blue cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout Area */}
      <div className="flex-1 flex">
        {/* Desktop Sidebar (>= 1024px) */}
        <aside
          id="admin-sidebar"
          className="hidden lg:block w-60 shrink-0 border-r border-border bg-white p-4"
        >
          {renderNavLinks()}
        </aside>

        {/* Mobile Sidebar Overlay (< 1024px) */}
        {mobileOpen && (
          <div className="lg:hidden fixed inset-0 z-40 flex">
            {/* Backdrop */}
            <div
              className="fixed inset-0 bg-ink/30 transition-opacity"
              onClick={closeMobile}
              aria-hidden="true"
            />

            {/* Mobile Drawer */}
            <div className="relative flex flex-col w-64 max-w-[80%] bg-white border-r border-border p-4 shadow-lg z-50">
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-border">
                <span className="text-sm font-semibold text-ink">Navigation</span>
                <button
                  type="button"
                  onClick={closeMobile}
                  aria-label="Close navigation menu"
                  className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[var(--radius-btn)] text-slate hover:bg-cream hover:text-ink cursor-pointer"
                >
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="2"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {renderNavLinks()}
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto outline-none"
        >
          <AppShellContext.Provider value={true}>
            <Outlet />
          </AppShellContext.Provider>
        </main>
      </div>
    </div>
  );
}

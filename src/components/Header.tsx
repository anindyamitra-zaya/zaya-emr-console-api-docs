import { ChevronDown, KeyRound, Menu, Moon, Sun, X } from 'lucide-react';
import { EMR_OPTIONS, EmrFilterValue, SavedAuthStatus } from '../types/openapi';

interface HeaderProps {
  currentRoute: 'preview' | 'classic' | 'status';
  authStatus: SavedAuthStatus;
  theme: 'light' | 'dark';
  emrFilter: EmrFilterValue;
  mobileMenuOpen: boolean;
  onToggleTheme: () => void;
  onChangeEmrFilter: (emr: EmrFilterValue) => void;
  onToggleMobileMenu: () => void;
  onNavigateRoute: (route: 'preview' | 'classic' | 'status') => void;
  onOpenAuthModal: () => void;
}

export function Header({
  currentRoute,
  authStatus,
  theme,
  emrFilter,
  mobileMenuOpen,
  onToggleTheme,
  onChangeEmrFilter,
  onToggleMobileMenu,
  onNavigateRoute,
  onOpenAuthModal,
}: HeaderProps) {
  const hasCreds = Boolean(
    authStatus.hasClientId && authStatus.hasClientSecret && authStatus.hasAccessToken
  );
  const hasPartialCreds = Boolean(
    !hasCreds &&
      (authStatus.hasClientId || authStatus.hasClientSecret || authStatus.hasAccessToken)
  );

  const withEmrQuery = (path: string) =>
    emrFilter === 'all' ? path : `${path}?emr=${encodeURIComponent(emrFilter)}`;

  return (
    <header className="sticky top-0 z-30 border-b border-[#DDD9D0] dark:border-[#18323B] bg-[#EFEEEA]/95 dark:bg-[#001D28]/95 backdrop-blur-sm transition-colors">
      <div className="flex h-14 items-center justify-between gap-2 sm:gap-3 px-2.5 sm:px-5 lg:px-6 min-w-0">
        {/* Zone 1: Brand wordmark + mobile/tablet sidebar toggle */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
          {currentRoute === 'preview' && (
            <button
              type="button"
              onClick={onToggleMobileMenu}
              aria-label={mobileMenuOpen ? 'Close endpoint navigation' : 'Open endpoint navigation'}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-md border border-[#D5D1C7] bg-white text-[#2A2A2A] hover:bg-[#F7F6F3] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007C89] dark:focus-visible:outline-[#E7B75F]"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          )}
          <a
            href={withEmrQuery('/docs/preview')}
            onClick={(e) => {
              e.preventDefault();
              onNavigateRoute('preview');
            }}
            className="flex items-center gap-1.5 sm:gap-2.5 text-[#2A2A2A] dark:text-white shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007C89] dark:focus-visible:outline-[#E7B75F] rounded"
          >
            <img
              src="/favicon.svg"
              alt="Zaya"
              className="w-6 h-6 rounded shrink-0 border border-[#DDD9D0] dark:border-[#18323B]"
            />
            <span className="font-sans text-[14.5px] sm:text-[15.5px] font-bold tracking-tight whitespace-nowrap">
              <span className="lg:hidden">Zaya</span>
              <span className="hidden lg:inline">Zaya EMR Console</span>
            </span>
          </a>
        </div>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Documentation navigation"
          className="hidden md:flex items-center gap-4 lg:gap-6 text-[13.5px] lg:text-[14px] font-medium text-[#585854] dark:text-[#96A8AD] min-w-0"
        >
          <a
            href={withEmrQuery('/docs/preview')}
            onClick={(e) => {
              e.preventDefault();
              onNavigateRoute('preview');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentRoute === 'preview'
                ? 'border-[#007C89] dark:border-[#E7B75F] text-[#2A2A2A] dark:text-white font-semibold'
                : 'border-transparent hover:text-[#2A2A2A] dark:hover:text-white'
            }`}
          >
            API Preview
          </a>
          <a
            href={withEmrQuery('/docs')}
            onClick={(e) => {
              e.preventDefault();
              onNavigateRoute('classic');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentRoute === 'classic'
                ? 'border-[#007C89] dark:border-[#E7B75F] text-[#2A2A2A] dark:text-white font-semibold'
                : 'border-transparent hover:text-[#2A2A2A] dark:hover:text-white'
            }`}
          >
            Classic /docs
          </a>
          <a
            href={withEmrQuery('/docs/status')}
            onClick={(e) => {
              e.preventDefault();
              onNavigateRoute('status');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentRoute === 'status'
                ? 'border-[#007C89] dark:border-[#E7B75F] text-[#2A2A2A] dark:text-white font-semibold'
                : 'border-transparent hover:text-[#2A2A2A] dark:hover:text-white'
            }`}
          >
            API Status
          </a>
        </nav>

        {/* Zone 3: EMR filter + Theme toggle + Authorize action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="relative shrink-0">
            <select
              id="navbar-emr-filter"
              aria-label="Filter APIs by EMR"
              value={emrFilter}
              onChange={(e) => onChangeEmrFilter(e.target.value as EmrFilterValue)}
              className="h-8 sm:h-9 w-[92px] sm:w-auto truncate appearance-none rounded-md border border-[#D5D1C7] bg-white pl-2 pr-6 sm:pl-3 sm:pr-8 text-[12px] sm:text-[13px] font-medium text-[#2A2A2A] hover:bg-[#F7F6F3] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007C89]/25 dark:focus-visible:ring-[#E7B75F]/25 transition-colors cursor-pointer"
            >
              {EMR_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-[#585854] dark:text-[#96A8AD] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-md border border-[#D5D1C7] bg-white text-[#2A2A2A] hover:bg-[#F7F6F3] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007C89] dark:focus-visible:outline-[#E7B75F]"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-[#E7B75F]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-[#007C89]" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenAuthModal}
            className="inline-flex items-center gap-1.5 sm:gap-2 h-8 sm:h-9 px-2.5 sm:px-3.5 text-[12px] sm:text-[13px] font-semibold rounded-md border border-[#007C89] bg-[#007C89] text-white hover:bg-[#006570] dark:border-[#E7B75F] dark:bg-[#E7B75F] dark:text-[#001D28] dark:hover:bg-[#D9A74E] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007C89] dark:focus-visible:outline-[#E7B75F]"
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {hasCreds
                ? 'Authorized'
                : hasPartialCreds
                ? 'Auth Partial'
                : 'Authorize'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile route bar on non-preview views so < md users can switch between Preview, Classic, and Status */}
      {currentRoute !== 'preview' && (
        <nav
          aria-label="Mobile documentation navigation"
          className="md:hidden flex items-center justify-around border-t border-[#DDD9D0] dark:border-[#18323B] px-2.5 py-1.5 text-[12.5px] font-medium text-[#585854] dark:text-[#96A8AD]"
        >
          <a
            href={withEmrQuery('/docs/preview')}
            onClick={(e) => {
              e.preventDefault();
              onNavigateRoute('preview');
            }}
            className="px-2.5 py-1 rounded transition-colors hover:text-[#2A2A2A] dark:hover:text-white"
          >
            API Preview
          </a>
          <a
            href={withEmrQuery('/docs')}
            onClick={(e) => {
              e.preventDefault();
              onNavigateRoute('classic');
            }}
            aria-current={currentRoute === 'classic' ? 'page' : undefined}
            className={`px-2.5 py-1 rounded transition-colors ${
              currentRoute === 'classic'
                ? 'bg-[#E2DFD6] text-[#1D1D1B] font-semibold dark:bg-[#0C2832] dark:text-[#E7B75F]'
                : 'hover:text-[#2A2A2A] dark:hover:text-white'
            }`}
          >
            Classic /docs
          </a>
          <a
            href={withEmrQuery('/docs/status')}
            onClick={(e) => {
              e.preventDefault();
              onNavigateRoute('status');
            }}
            aria-current={currentRoute === 'status' ? 'page' : undefined}
            className={`px-2.5 py-1 rounded transition-colors ${
              currentRoute === 'status'
                ? 'bg-[#E2DFD6] text-[#1D1D1B] font-semibold dark:bg-[#0C2832] dark:text-[#E7B75F]'
                : 'hover:text-[#2A2A2A] dark:hover:text-white'
            }`}
          >
            API Status
          </a>
        </nav>
      )}
    </header>
  );
}


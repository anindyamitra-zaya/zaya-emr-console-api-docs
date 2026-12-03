import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, Search, X } from 'lucide-react';
import { EmrFilterValue, ParsedOperation, TagGroup } from '../types/openapi';
import { filterTagGroups } from '../lib/openapiParser';
import { MethodBadge } from './MethodBadge';

interface SidebarNavProps {
  tagGroups: TagGroup[];
  selectedOperation: ParsedOperation | null;
  isIntroductionActive: boolean;
  totalOperationCount: number;
  totalAllOperationCount: number;
  emrFilter: EmrFilterValue;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectIntroduction: () => void;
  onSelectOperation: (op: ParsedOperation) => void;
  onResetEmrFilter: () => void;
  onNavigateClassic: () => void;
  onNavigateStatus: () => void;
}

export function SidebarNav({
  tagGroups,
  selectedOperation,
  isIntroductionActive,
  totalOperationCount,
  totalAllOperationCount,
  emrFilter,
  mobileOpen,
  onCloseMobile,
  onSelectIntroduction,
  onSelectOperation,
  onResetEmrFilter,
  onNavigateClassic,
  onNavigateStatus,
}: SidebarNavProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedTags, setCollapsedTags] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  const filteredGroups = useMemo(
    () => filterTagGroups(tagGroups, searchQuery),
    [tagGroups, searchQuery]
  );

  // Ensure selected endpoint's group expands automatically on navigation
  useEffect(() => {
    if (!selectedOperation) return;
    setCollapsedTags((prev) => {
      if (!prev[selectedOperation.tag]) return prev;
      return { ...prev, [selectedOperation.tag]: false };
    });
  }, [selectedOperation]);

  // '/' shortcut focuses sidebar search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (e.key === '/' && !inEditable) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const visibleEndpoints = useMemo(() => {
    const list: ParsedOperation[] = [];
    for (const g of filteredGroups) {
      const isExpanded = searchQuery.trim() ? true : !collapsedTags[g.name];
      if (isExpanded) {
        list.push(...g.operations);
      }
    }
    return list;
  }, [filteredGroups, collapsedTags, searchQuery]);

  const toggleGroup = (tagName: string) => {
    setCollapsedTags((prev) => ({ ...prev, [tagName]: !prev[tagName] }));
  };

  const handleLinkKeyDown = (e: React.KeyboardEvent, index: number) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = linkRefs.current[index + 1];
      next?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (index === 0) {
        searchInputRef.current?.focus();
      } else {
        linkRefs.current[index - 1]?.focus();
      }
    }
  };

  const withEmrQuery = (path: string) =>
    emrFilter === 'all' ? path : `${path}?emr=${encodeURIComponent(emrFilter)}`;

  let flatLinkCursor = -1;

  const navContent = (
    <div className="flex flex-col h-full font-sans bg-[#EFEEEA] dark:bg-[#001D28] border-r border-[#DDD9D0] dark:border-[#18323B]">
      <div className="p-3.5 border-b border-[#DDD9D0] dark:border-[#18323B] bg-[#EFEEEA] dark:bg-[#001D28]">
        <label htmlFor="endpoint-sidebar-search" className="sr-only">
          Search endpoints by title, method, path, or resource group
        </label>
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#6B6B66] dark:text-[#96A8AD] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            id="endpoint-sidebar-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' && linkRefs.current[0]) {
                e.preventDefault();
                linkRefs.current[0].focus();
              } else if (e.key === 'Escape' && searchQuery) {
                setSearchQuery('');
              }
            }}
            placeholder="Search title, method, path, group..."
            className="w-full rounded-md border border-[#D5D1C7] dark:border-[#18323B] bg-white dark:bg-[#0C2832] pl-9 pr-8 py-2 text-[14px] text-[#2A2A2A] dark:text-[#EFEEEA] placeholder:text-[#6B6B66] dark:placeholder:text-[#96A8AD] focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear endpoint search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#6B6B66] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[#585854] bg-[#EAE7DF] border border-[#D4D0C7] dark:text-[#96A8AD] dark:bg-[#0C2832] dark:border-[#18323B] rounded px-1.5">
              /
            </kbd>
          )}
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 text-[12px] text-[#6B6B66] dark:text-[#96A8AD] tabular-nums">
          <span className="truncate">
            {searchQuery.trim()
              ? `${visibleEndpoints.length} matching of ${totalOperationCount}`
              : emrFilter !== 'all'
              ? `${totalOperationCount} of ${totalAllOperationCount} operations`
              : `${totalOperationCount} operations`}
          </span>
          <span className="shrink-0">
            {filteredGroups.length} {filteredGroups.length === 1 ? 'group' : 'groups'}
          </span>
        </div>
      </div>

      <nav
        aria-label="API Endpoints"
        className="flex-1 overflow-y-auto docs-scroll px-2.5 py-3 space-y-1.5"
      >
        {(!searchQuery.trim() ||
          'introduction getting started authorization authentication overview'.includes(
            searchQuery.trim().toLowerCase()
          )) && (
          <div className="pb-2 mb-2 border-b border-[#DDD9D0] dark:border-[#18323B]">
            <a
              href={withEmrQuery('/docs/preview')}
              onClick={(e) => {
                e.preventDefault();
                onSelectIntroduction();
                onCloseMobile();
              }}
              aria-current={isIntroductionActive ? 'page' : undefined}
              className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[14px] leading-[1.4] transition-colors focus-visible:outline-2 focus-visible:outline-[#007C89] dark:focus-visible:outline-[#E7B75F] ${
                isIntroductionActive
                  ? 'bg-[#E2DFD6] text-[#1D1D1B] font-semibold dark:bg-[#2B241E] dark:text-white'
                  : 'text-[#2A2A2A] dark:text-[#EFEEEA] font-medium hover:bg-[#E4E2DC]/80 dark:hover:bg-[#0C2832]'
              }`}
            >
              <BookOpen
                className={`w-4 h-4 shrink-0 ${
                  isIntroductionActive
                    ? 'text-[#007C89] dark:text-[#E7B75F]'
                    : 'text-[#6B6B66] dark:text-[#96A8AD]'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">Introduction</span>
            </a>
          </div>
        )}

        {filteredGroups.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <p className="text-[14px] font-medium text-[#2A2A2A] dark:text-white">
              No matching endpoints
            </p>
            <p className="text-[13px] text-[#6B6B66] dark:text-[#96A8AD] mt-1">
              Try searching by path, HTTP verb, title, or resource group.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[13px] font-semibold px-3 py-1.5 rounded bg-[#007C89] text-white hover:bg-[#006570] dark:bg-[#E7B75F] dark:text-[#001D28] dark:hover:bg-[#D9A74E] cursor-pointer"
              >
                Reset search
              </button>
              {emrFilter !== 'all' && (
                <button
                  type="button"
                  onClick={onResetEmrFilter}
                  className="text-[13px] font-semibold px-3 py-1.5 rounded border border-[#D5D1C7] bg-white text-[#2A2A2A] hover:bg-[#F7F6F3] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] cursor-pointer"
                >
                  Show all EMRs
                </button>
              )}
            </div>
          </div>
        ) : (
          filteredGroups.map((group) => {
            const isExpanded = searchQuery.trim() ? true : !collapsedTags[group.name];
            return (
              <div key={group.name} className="pb-1">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => toggleGroup(group.name)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-left hover:bg-[#E4E2DC] dark:hover:bg-[#0C2832] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#007C89] dark:focus-visible:outline-[#E7B75F]"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-[#6B6B66] dark:text-[#96A8AD] shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-[#6B6B66] dark:text-[#96A8AD] shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-[14.5px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA] truncate">
                      {group.name}
                    </span>
                  </span>
                  <span className="text-[12px] font-mono tabular-nums text-[#6B6B66] dark:text-[#96A8AD] shrink-0">
                    {group.operations.length}
                  </span>
                </button>

                {isExpanded && (
                  <ul className="mt-1 space-y-0.5 pl-2 border-l border-[#DDD9D0] dark:border-[#18323B] ml-2">
                    {group.operations.map((op) => {
                      flatLinkCursor += 1;
                      const currentIdx = flatLinkCursor;
                      const isActive = !isIntroductionActive && op.slug === selectedOperation?.slug;
                      return (
                        <li key={op.slug}>
                          <a
                            ref={(el) => {
                              linkRefs.current[currentIdx] = el;
                            }}
                            href={withEmrQuery(`/docs/preview/${op.slug}`)}
                            onClick={(e) => {
                              e.preventDefault();
                              onSelectOperation(op);
                              onCloseMobile();
                            }}
                            onKeyDown={(e) => handleLinkKeyDown(e, currentIdx)}
                            aria-current={isActive ? 'page' : undefined}
                            className={`group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[14px] leading-[1.4] transition-colors focus-visible:outline-2 focus-visible:outline-[#007C89] dark:focus-visible:outline-[#E7B75F] ${
                              isActive
                                ? 'bg-[#E2DFD6] text-[#1D1D1B] font-semibold dark:bg-[#2B241E] dark:text-white'
                                : 'text-[#3A3A36] dark:text-[#C5D1D4] font-normal hover:bg-[#E4E2DC]/80 dark:hover:bg-[#0C2832] hover:text-[#2A2A2A] dark:hover:text-white'
                            }`}
                          >
                            <MethodBadge method={op.method} compact active={isActive} />
                            <span
                              className={`truncate ${
                                op.deprecated ? 'opacity-75' : ''
                              }`}
                            >
                              {op.summary}
                            </span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })
        )}
      </nav>

      <div className="md:hidden border-t border-[#DDD9D0] dark:border-[#18323B] bg-[#EFEEEA] dark:bg-[#001D28] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13px]">
        <a
          href={withEmrQuery('/docs')}
          onClick={(e) => {
            e.preventDefault();
            onCloseMobile();
            onNavigateClassic();
          }}
          className="font-medium text-[#585854] dark:text-[#96A8AD] hover:text-[#2A2A2A] dark:hover:text-white"
        >
          Classic /docs
        </a>
        <a
          href={withEmrQuery('/docs/status')}
          onClick={(e) => {
            e.preventDefault();
            onCloseMobile();
            onNavigateStatus();
          }}
          className="font-semibold px-3 py-1 rounded bg-[#007C89] text-white dark:bg-[#E7B75F] dark:text-[#001D28]"
        >
          API Status
        </a>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent left column */}
      <aside className="hidden lg:block w-[290px] xl:w-[310px] shrink-0 h-[calc(100vh-3.5rem)] sticky top-14">
        {navContent}
      </aside>

      {/* Mobile collapsible drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 dark:bg-black/70"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile endpoint navigation"
            className="relative z-50 w-[85vw] max-w-xs h-full bg-[#EFEEEA] dark:bg-[#001D28] shadow-xl"
          >
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}

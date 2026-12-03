import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ZAYA_OPENAPI_SPEC } from './data/zayaOpenApiSpec';
import {
  filterOperationsByEmr,
  filterTagGroupsByEmr,
  findOperationByMethodPath,
  findOperationBySlug,
  isEmrFilterValue,
  operationSupportsEmr,
  parseOpenApiSpec,
} from './lib/openapiParser';
import {
  AuthCredentials,
  AuthCredentialsUpdate,
  EMR_LABELS,
  EmrFilterValue,
  HttpMethod,
  OpenApiSpec,
  ParsedOperation,
  SandboxConfig,
  SavedAuthStatus,
} from './types/openapi';
import { Header } from './components/Header';
import { SidebarNav } from './components/SidebarNav';
import { EndpointDetail } from './components/EndpointDetail';
import { ExamplesAndTryIt } from './components/ExamplesAndTryIt';
import { IntroductionPage } from './components/IntroductionPage';
import { ClassicDocsPage } from './components/ClassicDocsPage';
import { StatusPage } from './components/StatusPage';
import { AuthModal } from './components/AuthModal';

interface RouteState {
  mode: 'preview' | 'classic' | 'status';
  slug: string | null;
}

function parseBrowserPath(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/docs') {
    return { mode: 'classic', slug: null };
  }
  if (clean === '/docs/status') {
    return { mode: 'status', slug: null };
  }
  if (clean === '/docs/preview' || clean === '/docs/preview/introduction') {
    return { mode: 'preview', slug: null };
  }
  if (clean.startsWith('/docs/preview/')) {
    const slug = clean.slice('/docs/preview/'.length);
    return { mode: 'preview', slug: slug || null };
  }
  return { mode: 'preview', slug: null };
}

function readEmrFromSearch(search: string): EmrFilterValue {
  const raw = new URLSearchParams(search).get('emr');
  return isEmrFilterValue(raw) ? raw : 'all';
}

function buildUrlWithEmr(pathname: string, emr: EmrFilterValue): string {
  if (emr === 'all') return pathname;
  return `${pathname}?emr=${encodeURIComponent(emr)}`;
}

const EMPTY_AUTH_STATUS: SavedAuthStatus = {
  hasClientId: false,
  hasClientSecret: false,
  hasAccessToken: false,
  masked: {
    clientId: '<not_set>',
    clientSecret: '<not_set>',
    accessToken: '<not_set>',
  },
};

function maskCredentialValue(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '<not_set>';
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export default function App() {
  const [spec, setSpec] = useState<OpenApiSpec>(ZAYA_OPENAPI_SPEC);
  const [emrFilter, setEmrFilter] = useState<EmrFilterValue>(() =>
    readEmrFromSearch(window.location.search)
  );
  const [route, setRoute] = useState<RouteState>(() => {
    const parsed = parseBrowserPath(window.location.pathname);
    if (window.location.pathname === '/') {
      const initEmr = readEmrFromSearch(window.location.search);
      window.history.replaceState(null, '', buildUrlWithEmr('/docs/preview', initEmr));
    }
    return parsed;
  });

  const [auth, setAuth] = useState<AuthCredentials>({
    clientId: '',
    clientSecret: '',
    accessToken: '',
  });
  const [savedAuthStatus, setSavedAuthStatus] = useState<SavedAuthStatus>(EMPTY_AUTH_STATUS);
  const [sandboxConfig, setSandboxConfig] = useState<SandboxConfig>({
    configured: true,
    sandboxBaseUrl: 'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
    message: 'Connected directly to Zaya EMR API (https://zaya-emr-console-zjj2qolkja-uc.a.run.app).',
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [rightTab, setRightTab] = useState<'examples' | 'try'>('examples');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const rightPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  // Refresh schema from /openapi.json so schema changes surface automatically
  useEffect(() => {
    let active = true;
    fetch('/openapi.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && data.paths) {
          setSpec(data as OpenApiSpec);
        }
      })
      .catch(() => {
        // Fallback to bundled ZAYA_OPENAPI_SPEC
      });

    fetch('/api/sandbox/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg) => {
        if (active && cfg && typeof cfg.configured === 'boolean') {
          setSandboxConfig(cfg as SandboxConfig);
        }
      })
      .catch(() => {
        if (active) {
          setSandboxConfig({
            configured: true,
            sandboxBaseUrl: 'https://zaya-emr-console-zjj2qolkja-uc.a.run.app',
            message:
              'Connected directly to Zaya EMR API (https://zaya-emr-console-zjj2qolkja-uc.a.run.app).',
          });
        }
      });

    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((status) => {
        if (active && status && typeof status.hasClientId === 'boolean') {
          setSavedAuthStatus(status as SavedAuthStatus);
        }
      })
      .catch(() => {
        // Ignore transient session fetch errors
      });

    return () => {
      active = false;
    };
  }, []);

  const effectiveAuthStatus = useMemo<SavedAuthStatus>(() => {
    const localClientId = auth.clientId.trim();
    const localClientSecret = auth.clientSecret.trim();
    const localAccessToken = auth.accessToken.trim();
    return {
      hasClientId: Boolean(localClientId) || savedAuthStatus.hasClientId,
      hasClientSecret: Boolean(localClientSecret) || savedAuthStatus.hasClientSecret,
      hasAccessToken: Boolean(localAccessToken) || savedAuthStatus.hasAccessToken,
      masked: {
        clientId: localClientId ? maskCredentialValue(localClientId) : savedAuthStatus.masked.clientId,
        clientSecret: localClientSecret
          ? maskCredentialValue(localClientSecret)
          : savedAuthStatus.masked.clientSecret,
        accessToken: localAccessToken
          ? maskCredentialValue(localAccessToken)
          : savedAuthStatus.masked.accessToken,
      },
    };
  }, [auth, savedAuthStatus]);

  const handleSaveAuth = useCallback(async (next: AuthCredentialsUpdate) => {
    const payload: Record<string, string | null | boolean> = { keepExisting: true };
    if (next.clientId === null) {
      payload.clientId = null;
    } else if (typeof next.clientId === 'string' && next.clientId.trim()) {
      payload.clientId = next.clientId.trim();
    }
    if (next.clientSecret === null) {
      payload.clientSecret = null;
    } else if (typeof next.clientSecret === 'string' && next.clientSecret.trim()) {
      payload.clientSecret = next.clientSecret.trim();
    }
    if (next.accessToken === null) {
      payload.accessToken = null;
    } else if (typeof next.accessToken === 'string' && next.accessToken.trim()) {
      payload.accessToken = next.accessToken.trim();
    }

    const res = await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'ZayaDocsUI',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error('Failed to save authorization session.');
    }

    const status = (await res.json()) as SavedAuthStatus;
    setAuth((prev) => ({
      clientId:
        next.clientId === null
          ? ''
          : typeof next.clientId === 'string' && next.clientId.trim()
          ? next.clientId.trim()
          : prev.clientId,
      clientSecret:
        next.clientSecret === null
          ? ''
          : typeof next.clientSecret === 'string' && next.clientSecret.trim()
          ? next.clientSecret.trim()
          : prev.clientSecret,
      accessToken:
        next.accessToken === null
          ? ''
          : typeof next.accessToken === 'string' && next.accessToken.trim()
          ? next.accessToken.trim()
          : prev.accessToken,
    }));
    setSavedAuthStatus(status);
  }, []);

  const handleClearAuth = useCallback(async () => {
    setAuth({ clientId: '', clientSecret: '', accessToken: '' });
    setSavedAuthStatus(EMPTY_AUTH_STATUS);

    try {
      const res = await fetch('/api/auth/session', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'ZayaDocsUI',
        },
      });
      if (res.ok) {
        const status = (await res.json()) as SavedAuthStatus;
        setSavedAuthStatus(status);
      }
    } catch {
      // Local state is already cleared
    }
  }, []);

  // Browser back/forward navigation support
  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseBrowserPath(window.location.pathname));
      setEmrFilter(readEmrFromSearch(window.location.search));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const parsedSpec = useMemo(() => parseOpenApiSpec(spec, 147), [spec]);

  const emrCounts = useMemo(
    () => ({
      ecw: filterOperationsByEmr(parsedSpec.operations, 'ecw').length,
      meditab: filterOperationsByEmr(parsedSpec.operations, 'meditab').length,
      nextech: filterOperationsByEmr(parsedSpec.operations, 'nextech').length,
    }),
    [parsedSpec.operations]
  );

  const emrFilteredOperations = useMemo(
    () => filterOperationsByEmr(parsedSpec.operations, emrFilter),
    [parsedSpec.operations, emrFilter]
  );

  const emrFilteredTagGroups = useMemo(
    () => filterTagGroupsByEmr(parsedSpec.tagGroups, emrFilter),
    [parsedSpec.tagGroups, emrFilter]
  );

  const matchedOperationBySlug = useMemo<ParsedOperation | null>(() => {
    if (!route.slug) return null;
    return findOperationBySlug(parsedSpec.operations, route.slug) ?? null;
  }, [parsedSpec.operations, route.slug]);

  const selectedOperation = useMemo<ParsedOperation | null>(() => {
    if (!matchedOperationBySlug) return null;
    if (operationSupportsEmr(matchedOperationBySlug, emrFilter)) {
      return matchedOperationBySlug;
    }
    return null;
  }, [matchedOperationBySlug, emrFilter]);

  const unmatchedSlugState = useMemo<
    | { reason: 'emr_filtered'; operation: ParsedOperation; slug: string }
    | { reason: 'not_found'; operation: null; slug: string }
    | null
  >(() => {
    if (route.mode !== 'preview' || !route.slug || selectedOperation) return null;
    if (matchedOperationBySlug) {
      return {
        reason: 'emr_filtered',
        operation: matchedOperationBySlug,
        slug: route.slug,
      };
    }
    return {
      reason: 'not_found',
      operation: null,
      slug: route.slug,
    };
  }, [route.mode, route.slug, selectedOperation, matchedOperationBySlug]);

  const isIntroductionActive =
    route.mode === 'preview' && selectedOperation === null && unmatchedSlugState === null;

  // Update document title dynamically
  useEffect(() => {
    if (route.mode === 'classic') {
      document.title = `${spec.info.title} — Classic Reference`;
    } else if (route.mode === 'status') {
      document.title = `API Status — ${spec.info.title}`;
    } else if (selectedOperation) {
      document.title = `${selectedOperation.summary} — ${spec.info.title}`;
    } else if (unmatchedSlugState?.reason === 'emr_filtered') {
      document.title = `${unmatchedSlugState.operation.summary} — ${spec.info.title}`;
    } else if (unmatchedSlugState?.reason === 'not_found') {
      document.title = `Endpoint Not Found — ${spec.info.title}`;
    } else {
      document.title = `Introduction — ${spec.info.title}`;
    }
  }, [route.mode, selectedOperation, unmatchedSlugState, spec.info.title]);

  const navigateToIntroduction = useCallback(
    (overrideEmr?: EmrFilterValue) => {
      const activeEmr = overrideEmr ?? emrFilter;
      const nextUrl = buildUrlWithEmr('/docs/preview', activeEmr);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== nextUrl) {
        window.history.pushState(null, '', nextUrl);
      }
      setRoute({ mode: 'preview', slug: null });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [emrFilter]
  );

  const navigateToOperation = useCallback(
    (op: ParsedOperation, overrideEmr?: EmrFilterValue) => {
      const activeEmr = overrideEmr ?? emrFilter;
      const nextUrl = buildUrlWithEmr(`/docs/preview/${op.slug}`, activeEmr);
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== nextUrl) {
        window.history.pushState(null, '', nextUrl);
      }
      setRoute({ mode: 'preview', slug: op.slug });
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [emrFilter]
  );

  const handleChangeEmrFilter = useCallback(
    (nextEmr: EmrFilterValue) => {
      setEmrFilter(nextEmr);
      const nextFilteredOps = filterOperationsByEmr(parsedSpec.operations, nextEmr);

      if (route.mode === 'preview') {
        const activeOp = selectedOperation ?? matchedOperationBySlug;
        if (!activeOp) {
          const nextUrl = buildUrlWithEmr('/docs/preview', nextEmr);
          window.history.replaceState(null, '', nextUrl);
          return;
        }
        const currentSupported = operationSupportsEmr(activeOp, nextEmr);
        const targetOp = currentSupported
          ? activeOp
          : findOperationByMethodPath(nextFilteredOps, 'GET', '/v1/patients/{pid}') ||
            nextFilteredOps[0];

        if (targetOp) {
          const nextUrl = buildUrlWithEmr(`/docs/preview/${targetOp.slug}`, nextEmr);
          window.history.pushState(null, '', nextUrl);
          setRoute({ mode: 'preview', slug: targetOp.slug });
          if (!currentSupported) {
            window.scrollTo({ top: 0, behavior: 'auto' });
          }
          return;
        }
      }

      const nextUrl = buildUrlWithEmr(window.location.pathname, nextEmr);
      window.history.replaceState(null, '', nextUrl);
    },
    [parsedSpec.operations, route.mode, selectedOperation, matchedOperationBySlug]
  );

  const navigateByMethodPath = useCallback(
    (method: HttpMethod, path: string) => {
      const target = findOperationByMethodPath(parsedSpec.operations, method, path);
      if (target) {
        if (!operationSupportsEmr(target, emrFilter)) {
          setEmrFilter('all');
          navigateToOperation(target, 'all');
          return;
        }
        navigateToOperation(target);
      }
    },
    [parsedSpec.operations, emrFilter, navigateToOperation]
  );

  const navigateRoute = useCallback(
    (targetMode: 'preview' | 'classic' | 'status', op?: ParsedOperation) => {
      if (targetMode === 'classic') {
        const nextUrl = buildUrlWithEmr('/docs', emrFilter);
        if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
          window.history.pushState(null, '', nextUrl);
        }
        setRoute({ mode: 'classic', slug: null });
        setMobileMenuOpen(false);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      if (targetMode === 'status') {
        const nextUrl = buildUrlWithEmr('/docs/status', emrFilter);
        if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
          window.history.pushState(null, '', nextUrl);
        }
        setRoute({ mode: 'status', slug: null });
        setMobileMenuOpen(false);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      if (!op) {
        navigateToIntroduction();
        setMobileMenuOpen(false);
        return;
      }

      const effectiveEmr = !operationSupportsEmr(op, emrFilter) ? 'all' : emrFilter;
      if (effectiveEmr !== emrFilter) {
        setEmrFilter(effectiveEmr);
      }
      navigateToOperation(op, effectiveEmr);
      setMobileMenuOpen(false);
    },
    [emrFilter, navigateToIntroduction, navigateToOperation]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#EFEEEA] text-[#2A2A2A] dark:bg-[#001D28] dark:text-[#EFEEEA] transition-colors">
      <Header
        currentRoute={route.mode}
        authStatus={effectiveAuthStatus}
        theme={theme}
        emrFilter={emrFilter}
        mobileMenuOpen={mobileMenuOpen}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        onChangeEmrFilter={handleChangeEmrFilter}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        onNavigateRoute={(r) => navigateRoute(r)}
        onOpenAuthModal={() => setAuthModalOpen(true)}
      />

      {route.mode === 'classic' ? (
        <ClassicDocsPage
          spec={spec}
          tagGroups={emrFilteredTagGroups}
          totalOperationCount={emrFilteredOperations.length}
          emrFilter={emrFilter}
          onOpenPreview={(op) => navigateRoute('preview', op)}
        />
      ) : route.mode === 'status' ? (
        <StatusPage
          audit={parsedSpec.inventoryAudit}
          emrCounts={emrCounts}
          sandboxConfig={sandboxConfig}
          onOpenPreview={() => navigateRoute('preview')}
        />
      ) : (
        <div className="flex-1 flex flex-col lg:flex-row min-w-0">
          <SidebarNav
            tagGroups={emrFilteredTagGroups}
            selectedOperation={selectedOperation}
            isIntroductionActive={isIntroductionActive}
            totalOperationCount={emrFilteredOperations.length}
            totalAllOperationCount={parsedSpec.inventoryAudit.actualCount}
            emrFilter={emrFilter}
            mobileOpen={mobileMenuOpen}
            onCloseMobile={() => setMobileMenuOpen(false)}
            onSelectIntroduction={() => navigateToIntroduction()}
            onSelectOperation={(op) => navigateToOperation(op)}
            onResetEmrFilter={() => handleChangeEmrFilter('all')}
            onNavigateClassic={() => navigateRoute('classic')}
            onNavigateStatus={() => navigateRoute('status')}
          />

          {selectedOperation ? (
            <>
              <main className="flex-1 min-w-0 flex justify-center bg-[#EFEEEA] dark:bg-[#001D28]">
                <EndpointDetail
                  spec={spec}
                  operation={selectedOperation}
                  emrFilter={emrFilter}
                  onNavigateMethodPath={navigateByMethodPath}
                />
              </main>

              <div ref={rightPanelRef} className="w-full min-w-0 lg:w-auto shrink-0">
                <ExamplesAndTryIt
                  spec={spec}
                  operation={selectedOperation}
                  emrFilter={emrFilter}
                  auth={auth}
                  authStatus={effectiveAuthStatus}
                  onOpenAuthModal={() => setAuthModalOpen(true)}
                  onClearAuth={handleClearAuth}
                  sandboxConfig={sandboxConfig}
                  activeTab={rightTab}
                  onChangeTab={setRightTab}
                />
              </div>
            </>
          ) : unmatchedSlugState ? (
            <main className="flex-1 min-w-0 flex justify-center items-start bg-[#EFEEEA] dark:bg-[#001D28] px-4 py-10 sm:px-6 lg:px-8">
              <section
                role="status"
                className="w-full max-w-xl rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-6 space-y-4 shadow-2xs"
              >
                {unmatchedSlugState.reason === 'emr_filtered' ? (
                  <>
                    <div className="space-y-1.5">
                      <p className="text-[12px] font-semibold uppercase tracking-wider text-[#007C89] dark:text-[#E7B75F]">
                        EMR Filter Active
                      </p>
                      <h1 className="font-display text-[24px] leading-tight text-[#2A2A2A] dark:text-white">
                        Not available for {emrFilter !== 'all' ? EMR_LABELS[emrFilter] : 'current filter'}
                      </h1>
                      <p className="text-[14.5px] leading-relaxed text-[#585854] dark:text-[#96A8AD]">
                        <strong className="font-semibold text-[#2A2A2A] dark:text-white">
                          {unmatchedSlugState.operation.summary}
                        </strong>{' '}
                        (
                        <code className="font-mono text-[12.5px] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#06222C] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded">
                          {unmatchedSlugState.operation.method} {unmatchedSlugState.operation.path}
                        </code>
                        ) is{' '}
                        {unmatchedSlugState.operation.supportedEmrs.length > 0
                          ? `supported for ${unmatchedSlugState.operation.supportedEmrs
                              .map((id) => EMR_LABELS[id])
                              .join(' and ')}.`
                          : 'only listed under the All EMRs filter.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEmrFilter('all');
                          navigateToOperation(unmatchedSlugState.operation, 'all');
                        }}
                        className="inline-flex items-center justify-center rounded-md bg-[#007C89] hover:bg-[#006570] text-white dark:bg-[#E7B75F] dark:hover:bg-[#D9A74E] dark:text-[#001D28] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer"
                      >
                        Show in All EMRs
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateToIntroduction()}
                        className="inline-flex items-center justify-center rounded-md border border-[#D5D1C7] bg-white text-[#2A2A2A] hover:bg-[#F7F6F3] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer"
                      >
                        Go to Introduction
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <p className="text-[12px] font-semibold uppercase tracking-wider text-[#9F2433] dark:text-[#F47A88]">
                        404 · Unknown Endpoint
                      </p>
                      <h1 className="font-display text-[24px] leading-tight text-[#2A2A2A] dark:text-white">
                        Endpoint not found
                      </h1>
                      <p className="text-[14.5px] leading-relaxed text-[#585854] dark:text-[#96A8AD]">
                        No API endpoint matches{' '}
                        <code className="font-mono text-[12.5px] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#06222C] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded break-all">
                          /docs/preview/{unmatchedSlugState.slug}
                        </code>
                        . Choose an operation from the sidebar or return to the Introduction page.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => navigateToIntroduction()}
                        className="inline-flex items-center justify-center rounded-md bg-[#007C89] hover:bg-[#006570] text-white dark:bg-[#E7B75F] dark:hover:bg-[#D9A74E] dark:text-[#001D28] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer"
                      >
                        Go to Introduction
                      </button>
                    </div>
                  </>
                )}
              </section>
            </main>
          ) : (
            <main className="flex-1 min-w-0 flex">
              <IntroductionPage
                spec={spec}
                emrCounts={emrCounts}
                emrFilter={emrFilter}
                onChangeEmrFilter={handleChangeEmrFilter}
                onOpenAuthModal={() => setAuthModalOpen(true)}
                onNavigateMethodPath={navigateByMethodPath}
              />
            </main>
          )}
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        auth={auth}
        authStatus={effectiveAuthStatus}
        onSaveAuth={handleSaveAuth}
        onClearAuth={handleClearAuth}
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  );
}


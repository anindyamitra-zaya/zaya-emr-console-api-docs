import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  KeyRound,
  Lock,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  AuthCredentials,
  EmrFilterValue,
  OpenApiSpec,
  ParsedOperation,
  SandboxConfig,
  SandboxResponseState,
  SavedAuthStatus,
} from '../types/openapi';
import {
  generateCurlSnippet,
  generatePythonSnippet,
  getInitialParamValues,
  getOperationRequestExample,
  getOperationResponseExamples,
  isSensitiveHeaderName,
  maskSecret,
  serializeOperationRequest,
} from '../lib/openapiParser';
import { copyTextToClipboard } from '../lib/clipboard';
import { CodeBlock } from './CodeBlock';
import { MethodBadge } from './MethodBadge';
import { PathDisplay } from './PathDisplay';
import { RichInlineText } from './RichInlineText';

interface ExamplesAndTryItProps {
  spec: OpenApiSpec;
  operation: ParsedOperation;
  emrFilter: EmrFilterValue;
  auth: AuthCredentials;
  authStatus: SavedAuthStatus;
  onOpenAuthModal: () => void;
  onClearAuth: () => Promise<void>;
  sandboxConfig: SandboxConfig;
  activeTab: 'examples' | 'try';
  onChangeTab: (tab: 'examples' | 'try') => void;
}

export function ExamplesAndTryIt({
  spec,
  operation,
  emrFilter,
  auth,
  authStatus,
  onOpenAuthModal,
  onClearAuth,
  sandboxConfig,
  activeTab,
  onChangeTab,
}: ExamplesAndTryItProps) {
  const [codeLang, setCodeLang] = useState<'curl' | 'python'>('curl');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedResponse, setCopiedResponse] = useState(false);

  const [paramValues, setParamValues] = useState<Record<string, string>>(() =>
    getInitialParamValues(operation)
  );

  const initialReqExample = useMemo(
    () => getOperationRequestExample(spec, operation, emrFilter),
    [spec, operation, emrFilter]
  );

  const [bodyText, setBodyText] = useState<string>(() =>
    initialReqExample ? JSON.stringify(initialReqExample.value, null, 2) : ''
  );

  const responseExamples = useMemo(
    () => getOperationResponseExamples(spec, operation, emrFilter),
    [spec, operation, emrFilter]
  );
  const [selectedResponseIdx, setSelectedResponseIdx] = useState(0);

  const [isSending, setIsSending] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [liveResponse, setLiveResponse] = useState<SandboxResponseState | null>(null);
  const responseRef = useRef<HTMLElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (liveResponse) {
      responseRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [liveResponse]);

  // Reset per-operation state cleanly and abort any in-flight request when switching endpoints or EMR
  useEffect(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsSending(false);
    setParamValues(getInitialParamValues(operation));
    const reqEx = getOperationRequestExample(spec, operation, emrFilter);
    setBodyText(reqEx ? JSON.stringify(reqEx.value, null, 2) : '');
    setSelectedResponseIdx(0);
    setValidationError(null);
    setLiveResponse(null);
  }, [spec, operation, emrFilter]);

  const apiDisplayBase =
    sandboxConfig.sandboxBaseUrl ||
    spec.servers[0]?.url ||
    'https://zaya-emr-console-zjj2qolkja-uc.a.run.app';

  const serializedRequest = useMemo(
    () => serializeOperationRequest(apiDisplayBase, operation, paramValues),
    [apiDisplayBase, operation, paramValues]
  );

  const curlSnippet = useMemo(
    () =>
      generateCurlSnippet(
        apiDisplayBase,
        operation,
        getInitialParamValues(operation),
        initialReqExample ? JSON.stringify(initialReqExample.value, null, 2) : ''
      ),
    [apiDisplayBase, operation, initialReqExample]
  );

  const pythonSnippet = useMemo(
    () =>
      generatePythonSnippet(
        apiDisplayBase,
        operation,
        getInitialParamValues(operation),
        initialReqExample ? JSON.stringify(initialReqExample.value, null, 2) : ''
      ),
    [apiDisplayBase, operation, initialReqExample]
  );

  const requiresClientId = operation.securitySchemes.includes('clientId');
  const requiresClientSecret = operation.securitySchemes.includes('clientSecret');
  const requiresAccessToken = operation.securitySchemes.includes('accessToken');
  const isPublicEndpoint = operation.securitySchemes.length === 0;

  const maskedHeaders = useMemo(() => {
    const result: Record<string, string> = {};
    if (requiresClientId) {
      result['client_id'] = authStatus.hasClientId ? authStatus.masked.clientId : '<not_set>';
    }
    if (requiresClientSecret) {
      result['client_secret'] = authStatus.hasClientSecret
        ? authStatus.masked.clientSecret
        : '<not_set>';
    }
    if (requiresAccessToken) {
      result['access_token'] = authStatus.hasAccessToken
        ? authStatus.masked.accessToken
        : '<not_set>';
    }
    return result;
  }, [authStatus, requiresClientId, requiresClientSecret, requiresAccessToken]);

  const missingAuthHeaders = useMemo(() => {
    const missing: string[] = [];
    if (requiresClientId && !authStatus.hasClientId) missing.push('client_id');
    if (requiresClientSecret && !authStatus.hasClientSecret) missing.push('client_secret');
    if (requiresAccessToken && !authStatus.hasAccessToken) missing.push('access_token');
    return missing;
  }, [authStatus, requiresClientId, requiresClientSecret, requiresAccessToken]);

  const hasAnySavedAuth =
    authStatus.hasClientId || authStatus.hasClientSecret || authStatus.hasAccessToken;
  const isEndpointAuthorized = !isPublicEndpoint && missingAuthHeaders.length === 0;

  const bodyJsonError = useMemo(() => {
    if (!operation.requestBody || !bodyText.trim()) return null;
    try {
      JSON.parse(bodyText);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : 'Invalid JSON syntax';
    }
  }, [operation.requestBody, bodyText]);

  const activeSnippet = codeLang === 'curl' ? curlSnippet : pythonSnippet;
  const activeResponseExample = responseExamples[selectedResponseIdx] ?? responseExamples[0];

  const handleCopyCode = async () => {
    const ok = await copyTextToClipboard(activeSnippet);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1600);
    }
  };

  const handleCopyResponse = async () => {
    if (!activeResponseExample?.example) return;
    const ok = await copyTextToClipboard(
      JSON.stringify(activeResponseExample.example.value, null, 2)
    );
    if (ok) {
      setCopiedResponse(true);
      setTimeout(() => setCopiedResponse(false), 1600);
    }
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (serializedRequest.missingRequired.length > 0) {
      setValidationError(
        `Missing required parameter(s): ${serializedRequest.missingRequired.join(', ')}`
      );
      return;
    }

    if (serializedRequest.validationErrors.length > 0) {
      setValidationError(serializedRequest.validationErrors[0]);
      return;
    }

    if (bodyJsonError) {
      setValidationError(`Invalid JSON request body: ${bodyJsonError}`);
      return;
    }

    if (operation.requestBody?.required && !bodyText.trim()) {
      setValidationError('Request body is required for this endpoint.');
      return;
    }

    const outgoingHeaders: Record<string, string> = {
      ...serializedRequest.headerParams,
    };
    if (requiresClientId && auth.clientId.trim()) {
      outgoingHeaders['client_id'] = auth.clientId.trim();
    }
    if (requiresClientSecret && auth.clientSecret.trim()) {
      outgoingHeaders['client_secret'] = auth.clientSecret.trim();
    }
    if (requiresAccessToken && auth.accessToken.trim()) {
      outgoingHeaders['access_token'] = auth.accessToken.trim();
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsSending(true);
    setLiveResponse(null);

    try {
      const proxyRes = await fetch('/api/proxy', {
        method: 'POST',
        credentials: 'same-origin',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'ZayaDocsUI',
        },
        body: JSON.stringify({
          method: operation.method,
          resolvedPath: serializedRequest.resolvedPath,
          headers: outgoingHeaders,
          requiredAuthSchemes: operation.securitySchemes,
          body: operation.requestBody && bodyText.trim() ? bodyText : undefined,
        }),
      });

      const rawProxyText = await proxyRes.text();
      let payload: Record<string, any> | null = null;
      if (rawProxyText) {
        try {
          payload = JSON.parse(rawProxyText) as Record<string, any>;
        } catch {
          payload = null;
        }
      }

      if (controller.signal.aborted) return;

      if (!payload) {
        setLiveResponse({
          status: proxyRes.status,
          statusText: proxyRes.statusText || 'Proxy Error',
          elapsedMs: 0,
          contentType: proxyRes.headers.get('content-type') || 'text/plain',
          headers: {},
          rawBody: rawProxyText,
          parsedJson: null,
          isEmpty: rawProxyText.length === 0,
          errorMessage:
            'The API proxy returned a non-JSON response. Please check connectivity and try again.',
        });
        return;
      }

      if (!proxyRes.ok && payload.error) {
        setLiveResponse({
          status: proxyRes.status,
          statusText: proxyRes.statusText || 'Request Error',
          elapsedMs: payload.elapsedMs ?? 0,
          contentType: 'application/json',
          headers: {},
          rawBody: JSON.stringify(payload, null, 2),
          parsedJson: payload,
          isEmpty: false,
          errorMessage: payload.message || 'API request failed.',
        });
        return;
      }

      const rawBody = typeof payload.rawBody === 'string' ? payload.rawBody : '';
      let parsedJson: unknown | null = null;
      if (rawBody) {
        try {
          parsedJson = JSON.parse(rawBody);
        } catch {
          parsedJson = null;
        }
      }

      setLiveResponse({
        status: payload.status,
        statusText: payload.statusText || '',
        elapsedMs: payload.elapsedMs ?? 0,
        contentType: payload.contentType || 'text/plain',
        headers: payload.headers || {},
        rawBody,
        parsedJson,
        isEmpty: Boolean(payload.isEmpty || rawBody.length === 0),
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError' || controller.signal.aborted) {
        return;
      }
      setLiveResponse({
        status: 0,
        statusText: 'Network Error',
        elapsedMs: 0,
        contentType: 'text/plain',
        headers: {},
        rawBody: '',
        parsedJson: null,
        isEmpty: true,
        errorMessage:
          err instanceof Error ? err.message : 'Unable to reach API proxy endpoint.',
      });
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setIsSending(false);
      }
    }
  };

  return (
    <aside
      aria-label="Request examples and Try it"
      className="w-full min-w-0 max-w-full overflow-x-hidden lg:w-[450px] xl:w-[500px] shrink-0 bg-[#EFEEEA] dark:bg-[#001D28] text-[#2A2A2A] dark:text-[#EFEEEA] border-t lg:border-t-0 lg:border-l border-[#DDD9D0] dark:border-[#18323B] lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] flex flex-col transition-colors"
    >
      {/* Mode switcher header */}
      <div className="flex items-center justify-between gap-3 border-b border-[#DDD9D0] dark:border-[#18323B] px-4 py-3 bg-[#EFEEEA] dark:bg-[#001D28] shrink-0">
        <div
          role="tablist"
          aria-label="Right panel mode"
          className="inline-flex items-center gap-1 rounded-md bg-[#E4E1D9] border border-[#D4D0C7] dark:bg-[#06222C] p-1 dark:border-[#18323B]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'examples'}
            onClick={() => onChangeTab('examples')}
            className={`px-3 py-1 text-[13px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'examples'
                ? 'bg-white text-[#2A2A2A] shadow-xs dark:bg-[#0C2832] dark:text-white'
                : 'text-[#585854] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white'
            }`}
          >
            Examples
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'try'}
            onClick={() => onChangeTab('try')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 text-[13px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'try'
                ? 'bg-[#007C89] text-white shadow-xs dark:bg-[#E7B75F] dark:text-[#001D28]'
                : 'text-[#585854] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white'
            }`}
          >
            <Play className="w-3 h-3 fill-current" aria-hidden="true" />
            <span>Try it</span>
          </button>
        </div>

        <span
          title={operation.summary}
          className="text-[13px] font-medium text-[#585854] dark:text-[#96A8AD] truncate"
        >
          {operation.summary}
        </span>
      </div>

      {/* Scrollable panel body */}
      <div className="flex-1 min-w-0 max-w-full overflow-y-auto docs-scroll p-4 space-y-5">
        {activeTab === 'examples' ? (
          <>
            {/* Code Examples (cURL / Python) */}
            <div className="space-y-3">
              <section className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] overflow-hidden">
                <div className="flex items-center justify-between gap-2 border-b border-[#DDD9D0] dark:border-[#18323B] px-3 py-2 bg-[#F7F6F3] dark:bg-[#06222C]">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <MethodBadge method={operation.method} compact />
                    <span
                      title={operation.path}
                      className="font-mono text-[12px] text-[#3A3A36] dark:text-[#C5D1D4] truncate"
                    >
                      <PathDisplay path={operation.path} compact />
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="relative">
                      <select
                        aria-label="Select code example language"
                        value={codeLang}
                        onChange={(e) => setCodeLang(e.target.value as 'curl' | 'python')}
                        className="appearance-none h-7 rounded border border-[#D5D1C7] bg-white pl-2 pr-6 text-[12px] font-mono font-medium text-[#2A2A2A] hover:bg-[#EAE7DF] focus:border-[#007C89] focus:outline-none dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] dark:focus:border-[#E7B75F] cursor-pointer transition-colors"
                      >
                        <option value="curl">cURL</option>
                        <option value="python">Python</option>
                      </select>
                      <ChevronDown
                        className="w-3 h-3 text-[#6B6B66] dark:text-[#96A8AD] pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      aria-label={`Copy ${codeLang} example`}
                      className="inline-flex items-center justify-center w-7 h-7 rounded border border-[#D5D1C7] bg-white text-[#2A2A2A] hover:bg-[#EAE7DF] dark:bg-[#0C2832] dark:border-[#18323B] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] cursor-pointer"
                    >
                      {copiedCode ? (
                        <Check className="w-3.5 h-3.5 text-[#0D6847] dark:text-[#4CE0A0]" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTab('try')}
                      className="inline-flex items-center gap-1 h-7 rounded bg-[#007C89] hover:bg-[#006570] text-white dark:bg-[#E7B75F] dark:hover:bg-[#D9A74E] dark:text-[#001D28] px-2.5 text-[12px] font-semibold transition-colors cursor-pointer shrink-0"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                      <span>Try it</span>
                    </button>
                  </div>
                </div>
                <CodeBlock
                  code={activeSnippet}
                  language={codeLang}
                  ariaLabel={`${codeLang === 'curl' ? 'cURL' : 'Python'} request example`}
                />
              </section>
            </div>

            {/* Response Examples by status code */}
            <section className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-[#DDD9D0] dark:border-[#18323B] px-3.5 py-2.5 bg-[#F7F6F3] dark:bg-[#06222C]">
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    role="tablist"
                    aria-label="Response status codes"
                    className="flex items-center gap-1 shrink-0 overflow-x-auto"
                  >
                    {responseExamples.map((item, idx) => {
                      const isOk = item.status.startsWith('2');
                      const isSelected = idx === selectedResponseIdx;
                      return (
                        <button
                          key={item.status}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          title={item.description}
                          onClick={() => setSelectedResponseIdx(idx)}
                          className={`px-2 py-[2px] text-[12px] font-mono font-bold rounded-[4px] cursor-pointer tabular-nums transition-colors ${
                            isSelected
                              ? isOk
                                ? 'bg-[#0D6847] text-white border border-transparent dark:bg-[#137A50] dark:text-white'
                                : 'bg-[#9F2433] text-white border border-transparent dark:bg-[#7D2B38] dark:text-white'
                              : isOk
                              ? 'bg-[#E1F3EC] text-[#0D6847] border border-[#B8E2D2] hover:bg-[#D0ECE1] dark:border-transparent dark:bg-[#0C4D36] dark:text-[#4CE0A0] dark:opacity-75 dark:hover:opacity-100'
                              : 'bg-[#FCE4E7] text-[#9F2433] border border-[#F5BEC5] hover:bg-[#F9D3D8] dark:border-transparent dark:bg-[#4D2028] dark:text-[#F47A88] dark:opacity-75 dark:hover:opacity-100'
                          }`}
                        >
                          {item.status}
                        </button>
                      );
                    })}
                  </div>
                  {activeResponseExample && (
                    <span
                      title={activeResponseExample.description}
                      className="text-[12px] font-medium text-[#585854] dark:text-[#96A8AD] truncate"
                    >
                      {activeResponseExample.description.split('—')[0].trim()}
                    </span>
                  )}
                </div>

                {activeResponseExample?.example && (
                  <button
                    type="button"
                    onClick={handleCopyResponse}
                    aria-label="Copy response example JSON"
                    className="inline-flex items-center justify-center w-7 h-7 rounded border border-[#D5D1C7] bg-white text-[#2A2A2A] hover:bg-[#EAE7DF] dark:bg-[#0C2832] dark:border-[#18323B] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] shrink-0 cursor-pointer"
                  >
                    {copiedResponse ? (
                      <Check className="w-3.5 h-3.5 text-[#0D6847] dark:text-[#4CE0A0]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>

              {activeResponseExample && (
                activeResponseExample.example ? (
                  <CodeBlock
                    code={JSON.stringify(activeResponseExample.example.value, null, 2)}
                    language="json"
                    maxHeightClass="max-h-96"
                    ariaLabel={`Response example ${activeResponseExample.status} JSON`}
                  />
                ) : (
                  <div className="p-4 text-[13px] font-mono text-[#6B6B66] dark:text-[#96A8AD] bg-[#FAF9F6] dark:bg-[#081F29]">
                    No response body ({activeResponseExample.status} Empty)
                  </div>
                )
              )}
            </section>
          </>
        ) : (
          /* Try It Interactive Form */
          <form onSubmit={handleSendRequest} className="space-y-4">
            {/* Shared Session Authorization Status (Authorize once for all API pages) */}
            {isPublicEndpoint ? (
              <div className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-3.5 text-[12.5px] text-[#585854] dark:text-[#96A8AD]">
                Public endpoint — no authentication headers required.
              </div>
            ) : isEndpointAuthorized ? (
              <section
                aria-label="Saved authentication status"
                className="rounded-md border border-[#B8E2D2] bg-[#F2FBF7] dark:border-[#1B4F3E] dark:bg-[#092927] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck
                      className="w-4 h-4 text-[#0D6847] dark:text-[#4CE0A0] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[12.5px] font-semibold text-[#0D6847] dark:text-[#4CE0A0]">
                      Authorized — using saved credentials
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="text-[12px] font-semibold text-[#007C89] dark:text-[#E7B75F] hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void onClearAuth()}
                      className="text-[12px] font-medium text-[#585854] dark:text-[#96A8AD] hover:text-[#2A2A2A] dark:hover:text-white hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(maskedHeaders).map(([key, maskedVal]) => (
                    <span
                      key={key}
                      className="inline-flex items-center gap-1 rounded border border-[#CBE8DC] dark:border-[#184439] bg-white/80 dark:bg-[#062023] px-2 py-0.5 font-mono text-[11px] text-[#2A2A2A] dark:text-[#C5D1D4]"
                    >
                      <span className="text-[#585854] dark:text-[#96A8AD]">{key}:</span>
                      <span>{maskedVal}</span>
                    </span>
                  ))}
                </div>
              </section>
            ) : (
              <section
                aria-label="Authorization required"
                className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lock
                      className="w-3.5 h-3.5 text-[#007C89] dark:text-[#E7B75F] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[12.5px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA]">
                      {hasAnySavedAuth ? 'Additional credentials needed' : 'Authorization required'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {hasAnySavedAuth && (
                      <button
                        type="button"
                        onClick={() => void onClearAuth()}
                        className="text-[12px] font-medium text-[#585854] dark:text-[#96A8AD] hover:text-[#2A2A2A] dark:hover:text-white hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="inline-flex items-center gap-1.5 rounded bg-[#007C89] hover:bg-[#006570] text-white dark:bg-[#E7B75F] dark:hover:bg-[#D9A74E] dark:text-[#001D28] px-2.5 py-1 text-[12px] font-semibold transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-3 h-3" aria-hidden="true" />
                      <span>Authorize</span>
                    </button>
                  </div>
                </div>
                <p className="text-[12px] leading-relaxed text-[#585854] dark:text-[#96A8AD]">
                  Authorize once to save your credentials for every API page. Missing:{' '}
                  {missingAuthHeaders.map((headerName, idx) => (
                    <span key={headerName}>
                      {idx > 0 ? ', ' : ''}
                      <code className="font-mono text-[11px] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#06222C] dark:text-[#E7B75F] dark:border-[#18323B] px-1 py-0.5 rounded">
                        {headerName}
                      </code>
                    </span>
                  ))}
                  .
                </p>
              </section>
            )}

            {/* Generated Parameter Inputs */}
            {operation.parameters.length > 0 && (
              <fieldset className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-3.5 space-y-3">
                <legend className="px-1.5 text-[12px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA]">
                  Parameters
                </legend>
                {operation.parameters.map((param) => {
                  const inputId = `try-param-${param.in}-${param.name}`;
                  const value = paramValues[param.name] ?? '';
                  const primaryType = Array.isArray(param.schema.type)
                    ? param.schema.type.find((t) => t !== 'null')
                    : param.schema.type;
                  const isSensitiveHeader =
                    param.in === 'header' && isSensitiveHeaderName(param.name);
                  const arrayEnumOptions =
                    primaryType === 'array' &&
                    Array.isArray(param.schema.items?.enum) &&
                    param.schema.items.enum.length > 0
                      ? param.schema.items.enum.map(String)
                      : null;
                  const selectedArrayValues = arrayEnumOptions
                    ? value
                        .split(',')
                        .map((item) => item.trim())
                        .filter(Boolean)
                    : [];

                  return (
                    <div key={`${param.in}-${param.name}`}>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor={arrayEnumOptions ? undefined : inputId}
                          id={arrayEnumOptions ? `${inputId}-label` : undefined}
                          className="text-[12.5px] font-mono text-[#2A2A2A] dark:text-[#EFEEEA] flex items-center gap-1.5"
                        >
                          <span className="font-semibold">{param.name}</span>
                          <span className="text-[11px] text-[#6B6B66] dark:text-[#96A8AD]">
                            ({param.in})
                          </span>
                          {param.required && (
                            <span className="text-[11.5px] font-sans font-medium text-[#B42334] dark:text-[#F07178]">
                              Required
                            </span>
                          )}
                        </label>
                      </div>
                      {param.schema.enum ? (
                        <select
                          id={inputId}
                          value={value}
                          onChange={(e) =>
                            setParamValues((prev) => ({ ...prev, [param.name]: e.target.value }))
                          }
                          className="w-full rounded border border-[#D5D1C7] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#001D28] px-2.5 py-1.5 font-mono text-[13px] text-[#2A2A2A] dark:text-[#EFEEEA] focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
                        >
                          {!param.required && <option value="">— unset —</option>}
                          {param.schema.enum.map((opt) => (
                            <option key={String(opt)} value={String(opt)}>
                              {String(opt)}
                            </option>
                          ))}
                        </select>
                      ) : primaryType === 'boolean' ? (
                        <select
                          id={inputId}
                          value={value}
                          onChange={(e) =>
                            setParamValues((prev) => ({ ...prev, [param.name]: e.target.value }))
                          }
                          className="w-full rounded border border-[#D5D1C7] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#001D28] px-2.5 py-1.5 font-mono text-[13px] text-[#2A2A2A] dark:text-[#EFEEEA] focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
                        >
                          {!param.required && <option value="">— unset —</option>}
                          <option value="true">true</option>
                          <option value="false">false</option>
                        </select>
                      ) : arrayEnumOptions ? (
                        <div
                          role="group"
                          aria-labelledby={`${inputId}-label`}
                          className="flex flex-wrap gap-2 rounded border border-[#D5D1C7] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#001D28] p-2"
                        >
                          {arrayEnumOptions.map((opt) => {
                            const checked = selectedArrayValues.includes(opt);
                            return (
                              <label
                                key={opt}
                                className={`inline-flex items-center gap-1.5 rounded px-2 py-1 font-mono text-[12px] border cursor-pointer transition-colors ${
                                  checked
                                    ? 'border-[#007C89] bg-[#E9F4F5] text-[#006570] dark:border-[#E7B75F] dark:bg-[#13343F] dark:text-[#E7B75F]'
                                    : 'border-[#D5D1C7] bg-white text-[#2A2A2A] hover:bg-[#EAE7DF] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#C5D1D4] dark:hover:bg-[#13343F]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const nextValues = checked
                                      ? selectedArrayValues.filter((v) => v !== opt)
                                      : [...selectedArrayValues, opt];
                                    setParamValues((prev) => ({
                                      ...prev,
                                      [param.name]: nextValues.join(','),
                                    }));
                                  }}
                                  className="accent-[#007C89] dark:accent-[#E7B75F]"
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      ) : (
                        <input
                          id={inputId}
                          type={isSensitiveHeader ? 'password' : 'text'}
                          value={value}
                          autoComplete={isSensitiveHeader ? 'off' : undefined}
                          spellCheck={isSensitiveHeader ? false : undefined}
                          onChange={(e) =>
                            setParamValues((prev) => ({ ...prev, [param.name]: e.target.value }))
                          }
                          placeholder={
                            isSensitiveHeader
                              ? `Enter optional ${param.name}`
                              : param.schema.format === 'date'
                              ? 'YYYY-MM-DD'
                              : primaryType === 'array'
                              ? 'comma-separated values'
                              : `Enter ${param.name}`
                          }
                          className="w-full rounded border border-[#D5D1C7] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#001D28] px-2.5 py-1.5 font-mono text-[13px] text-[#2A2A2A] dark:text-[#EFEEEA] placeholder:text-[#6B6B66] dark:placeholder:text-[#96A8AD]/70 focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
                        />
                      )}
                      {param.description && (
                        <p className="mt-1 text-[11.5px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug">
                          <RichInlineText text={param.description} />
                        </p>
                      )}
                    </div>
                  );
                })}
              </fieldset>
            )}

            {/* Request Body Editor */}
            {operation.requestBody && (
              <fieldset className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="try-request-body"
                    className="text-[12px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA]"
                  >
                    Request Body (application/json)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (initialReqExample) {
                        setBodyText(JSON.stringify(initialReqExample.value, null, 2));
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold px-2.5 py-1 rounded bg-[#F7F6F3] text-[#007C89] border border-[#D5D1C7] hover:bg-[#EAE7DF] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] dark:hover:bg-[#13343F] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>
                      {initialReqExample?.source === 'documented'
                        ? 'Reset example'
                        : 'Reset synthetic example'}
                    </span>
                  </button>
                </div>
                <textarea
                  id="try-request-body"
                  rows={10}
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  spellCheck={false}
                  className="w-full rounded border border-[#D5D1C7] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#001D28] p-2.5 font-mono text-[12.5px] leading-relaxed text-[#2A2A2A] dark:text-[#EFEEEA] focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
                />
                {bodyJsonError && (
                  <p className="text-[12px] text-[#9F2433] dark:text-[#F47A88] font-mono">
                    {bodyJsonError}
                  </p>
                )}
              </fieldset>
            )}

            {/* Masked Request Preview */}
            <section className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA]">
                  Request Preview (Credentials Masked)
                </span>
                <MethodBadge method={operation.method} compact />
              </div>
              <div className="rounded bg-[#F7F6F3] dark:bg-[#001D28] border border-[#DDD9D0] dark:border-[#18323B] p-2.5 font-mono text-[12px] text-[#2A2A2A] dark:text-[#EFEEEA] break-all space-y-1.5">
                <div>{serializedRequest.fullUrl}</div>
                <div className="text-[#6B6B66] dark:text-[#96A8AD] border-t border-[#DDD9D0] dark:border-[#18323B] pt-1.5 space-y-0.5">
                  {Object.entries(maskedHeaders).map(([k, v]) => (
                    <div key={k}>
                      {k}: {v}
                    </div>
                  ))}
                  {Object.entries(serializedRequest.headerParams)
                    .filter(
                      ([k]) =>
                        !Object.keys(maskedHeaders).some(
                          (mk) => mk.toLowerCase() === k.toLowerCase()
                        )
                    )
                    .map(([k, v]) => (
                      <div key={k}>
                        {k}: {isSensitiveHeaderName(k) ? maskSecret(v) : v}
                      </div>
                    ))}
                </div>
                {operation.requestBody && bodyText.trim() && (
                  <div className="border-t border-[#DDD9D0] dark:border-[#18323B] pt-1.5 text-[#585854] dark:text-[#96A8AD] max-h-28 overflow-y-auto whitespace-pre-wrap">
                    {bodyText}
                  </div>
                )}
              </div>
            </section>

            {/* Validation errors */}
            {validationError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-[#F5BEC5] bg-[#FCE4E7] p-3 text-[13px] text-[#9F2433] dark:border-[#7D2B38] dark:bg-[#4D2028] dark:text-[#F47A88]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Send Request button */}
            <button
              type="submit"
              disabled={isSending}
              className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#007C89] hover:bg-[#006570] text-white dark:bg-[#E7B75F] dark:hover:bg-[#D9A74E] dark:text-[#001D28] px-4 py-2.5 text-[13px] font-semibold disabled:bg-[#E4E1D9] disabled:text-[#6B6B66] disabled:border disabled:border-[#D4D0C7] dark:disabled:bg-[#0C2832] dark:disabled:text-[#96A8AD] dark:disabled:border-[#18323B] disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isSending ? 'Sending Request...' : 'Send Request'}</span>
            </button>

            {/* Live Response Panel */}
            {liveResponse && (
              <section
                ref={responseRef}
                aria-label="Live API response output"
                className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[#DDD9D0] dark:border-[#18323B] px-3.5 py-2.5 bg-[#F7F6F3] dark:bg-[#06222C]">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono text-[12px] font-bold px-2 py-[3px] rounded-[4px] tabular-nums ${
                        liveResponse.status >= 200 && liveResponse.status < 300
                          ? 'bg-[#E1F3EC] text-[#0D6847] border border-[#B8E2D2] dark:border-transparent dark:bg-[#0C4D36] dark:text-[#4CE0A0]'
                          : 'bg-[#FCE4E7] text-[#9F2433] border border-[#F5BEC5] dark:border-transparent dark:bg-[#4D2028] dark:text-[#F47A88]'
                      }`}
                    >
                      {liveResponse.status || 'ERR'} {liveResponse.statusText}
                    </span>
                    <span className="text-[12px] font-mono text-[#6B6B66] dark:text-[#96A8AD] tabular-nums">
                      {liveResponse.elapsedMs} ms
                    </span>
                  </div>
                  <span className="text-[12px] font-mono text-[#6B6B66] dark:text-[#96A8AD] truncate">
                    {liveResponse.contentType}
                  </span>
                </div>

                {liveResponse.errorMessage && (
                  <div className="px-3.5 py-2.5 bg-[#FCE4E7] border-b border-[#F5BEC5] text-[13px] text-[#9F2433] dark:bg-[#4D2028] dark:border-[#7D2B38] dark:text-[#F47A88]">
                    {liveResponse.errorMessage}
                  </div>
                )}

                <div className={liveResponse.parsedJson !== null ? '' : 'p-3.5'}>
                  {liveResponse.isEmpty ? (
                    <p className="p-3.5 font-mono text-[13px] text-[#6B6B66] dark:text-[#96A8AD]">
                      Empty response body ({liveResponse.status} {liveResponse.statusText})
                    </p>
                  ) : liveResponse.parsedJson !== null ? (
                    <CodeBlock
                      code={JSON.stringify(liveResponse.parsedJson, null, 2)}
                      language="json"
                      maxHeightClass="max-h-80"
                      ariaLabel="Live API JSON response"
                    />
                  ) : (
                    <div className="space-y-2">
                      <p className="text-[12px] text-[#007C89] dark:text-[#E7B75F] font-medium">
                        Non-JSON response body rendered as plain text:
                      </p>
                      <pre className="overflow-x-auto text-[12.5px] leading-relaxed font-mono text-[#2A2A2A] dark:text-[#EFEEEA] max-h-80 whitespace-pre-wrap">
                        <code>{liveResponse.rawBody}</code>
                      </pre>
                    </div>
                  )}
                </div>
              </section>
            )}
          </form>
        )}
      </div>
    </aside>
  );
}

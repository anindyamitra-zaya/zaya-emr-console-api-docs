import { useState } from 'react';
import { ArrowRight, Check, Copy, KeyRound } from 'lucide-react';
import { EmrFilterValue, EmrProviderId, HttpMethod, OpenApiSpec } from '../types/openapi';
import { copyTextToClipboard } from '../lib/clipboard';
import { CodeBlock } from './CodeBlock';
import { MethodBadge } from './MethodBadge';
import { PathDisplay } from './PathDisplay';

interface IntroductionPageProps {
  spec: OpenApiSpec;
  emrCounts: Record<EmrProviderId, number>;
  emrFilter: EmrFilterValue;
  onChangeEmrFilter: (emr: EmrFilterValue) => void;
  onOpenAuthModal: () => void;
  onNavigateMethodPath: (method: HttpMethod, path: string) => void;
}

const TOC_ITEMS = [
  { id: 'overview', label: 'Overview' },
  { id: 'authorization', label: 'Authorization' },
  { id: 'link-flow', label: 'Clinic Link Flow' },
  { id: 'emr-support', label: 'EMR Coverage' },
  { id: 'async-jobs', label: 'Async Jobs & Webhooks' },
  { id: 'idempotency', label: 'Idempotency & Retries' },
  { id: 'errors', label: 'Status Codes & Conventions' },
  { id: 'quickstart', label: 'Core Endpoints' },
];

const QUICKSTART_ENDPOINTS: Array<{
  method: HttpMethod;
  path: string;
  title: string;
  note: string;
}> = [
  {
    method: 'POST',
    path: '/v1/link/token/create',
    title: 'Create link token',
    note: 'Start the clinic EMR onboarding flow.',
  },
  {
    method: 'POST',
    path: '/v1/link/token/exchange',
    title: 'Exchange public link token',
    note: 'Convert a temporary link token into an access token.',
  },
  {
    method: 'GET',
    path: '/v1/patients',
    title: 'Search or list patients',
    note: 'Find clinic patients by demographics or medical record number.',
  },
  {
    method: 'GET',
    path: '/v1/availability',
    title: 'Get open availability',
    note: 'Compute open booking windows across providers and locations.',
  },
  {
    method: 'POST',
    path: '/v1/appointments',
    title: 'Create an appointment',
    note: 'Queue a new appointment booking in the clinic EMR.',
  },
  {
    method: 'GET',
    path: '/v1/jobs/{job_id}',
    title: 'Get background job status',
    note: 'Track queued write or sync jobs through completion.',
  },
];

const STATUS_ROWS: Array<{
  code: string;
  label: string;
  tone: 'success' | 'client' | 'server';
  meaning: string;
}> = [
  {
    code: '200',
    label: 'OK',
    tone: 'success',
    meaning: 'Synchronous read or configuration update completed immediately.',
  },
  {
    code: '201',
    label: 'Created',
    tone: 'success',
    meaning: 'A new Zaya resource such as a webhook or routing rule was saved.',
  },
  {
    code: '202',
    label: 'Accepted',
    tone: 'success',
    meaning: 'An EMR write or refresh job was queued; poll the job or await a webhook.',
  },
  {
    code: '400',
    label: 'Bad Request',
    tone: 'client',
    meaning: 'Malformed input, expired link token, or an operation not yet implemented.',
  },
  {
    code: '401',
    label: 'Unauthorized',
    tone: 'client',
    meaning: 'Missing or invalid client credentials or clinic access token.',
  },
  {
    code: '403',
    label: 'Forbidden',
    tone: 'client',
    meaning: 'The organization is locked, the account was deleted, or origin is blocked.',
  },
  {
    code: '404',
    label: 'Not Found',
    tone: 'client',
    meaning: 'The requested record does not exist on the authenticated clinic account.',
  },
  {
    code: '409',
    label: 'Conflict',
    tone: 'client',
    meaning: 'Idempotency key reused with a different body, duplicate resource, or Meditab writes disabled.',
  },
  {
    code: '422',
    label: 'Unprocessable',
    tone: 'client',
    meaning: 'Request field validation failed or the connected EMR does not support this operation.',
  },
  {
    code: '429',
    label: 'Too Many Requests',
    tone: 'server',
    meaning: 'Rate limit reached on public booking routes; retry after a brief backoff.',
  },
  {
    code: '502 / 503',
    label: 'Upstream Unavailable',
    tone: 'server',
    meaning: 'The live clinic EMR or downstream lookup service is temporarily unreachable.',
  },
];

export function IntroductionPage({
  spec,
  emrCounts,
  emrFilter,
  onChangeEmrFilter,
  onOpenAuthModal,
  onNavigateMethodPath,
}: IntroductionPageProps) {
  const [copiedBaseUrl, setCopiedBaseUrl] = useState(false);
  const [authLang, setAuthLang] = useState<'curl' | 'python'>('curl');
  const [copiedExample, setCopiedExample] = useState(false);

  const baseUrl = spec.servers[0]?.url || 'https://zaya-emr-console-zjj2qolkja-uc.a.run.app';

  const curlQuickstart = `curl -X GET "${baseUrl}/v1/patients/51366" \\
  -H "client_id: $ZAYA_CLIENT_ID" \\
  -H "client_secret: $ZAYA_CLIENT_SECRET" \\
  -H "access_token: $ZAYA_ACCESS_TOKEN" \\
  -H "Accept: application/json"`;

  const pythonQuickstart = `import os
import requests

response = requests.get(
    "${baseUrl}/v1/patients/51366",
    headers={
        "client_id": os.environ["ZAYA_CLIENT_ID"],
        "client_secret": os.environ["ZAYA_CLIENT_SECRET"],
        "access_token": os.environ["ZAYA_ACCESS_TOKEN"],
        "Accept": "application/json",
    },
    timeout=30,
)
response.raise_for_status()
print(response.json())`;

  const asyncJobSample = `{
  "success": true,
  "message": "Appointment creation queued",
  "job_id": "job_3f9c2a7b81d04e6fa1c2",
  "status": "queued",
  "idempotent_replay": false
}`;

  const activeSnippet = authLang === 'curl' ? curlQuickstart : pythonQuickstart;

  const handleCopyBaseUrl = async () => {
    const ok = await copyTextToClipboard(baseUrl);
    if (ok) {
      setCopiedBaseUrl(true);
      setTimeout(() => setCopiedBaseUrl(false), 1600);
    }
  };

  const handleCopyExample = async () => {
    const ok = await copyTextToClipboard(activeSnippet);
    if (ok) {
      setCopiedExample(true);
      setTimeout(() => setCopiedExample(false), 1600);
    }
  };

  return (
    <div className="flex-1 min-w-0 flex justify-center bg-[#EFEEEA] dark:bg-[#001D28]">
      <div className="w-full max-w-[1120px] flex items-start gap-10 px-4 py-6 sm:px-6 lg:px-10 lg:py-8 min-w-0">
        {/* Main Editorial Article */}
        <article className="min-w-0 flex-1 max-w-[820px] space-y-10 pb-14">
          {/* Hero / Overview */}
          <header id="overview" className="scroll-mt-20">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12px] text-[#6B6B66] dark:text-[#96A8AD] tabular-nums">
              <span>OpenAPI {spec.openapi}</span>
              <span aria-hidden="true">·</span>
              <span>v{spec.info.version}</span>
            </div>

            <h1 className="mt-3 font-display text-[28px] sm:text-[34px] lg:text-[38px] leading-[1.14] font-normal tracking-[-0.015em] text-[#2A2A2A] dark:text-white text-balance">
              Introduction to the Zaya EMR API
            </h1>

            <p className="mt-4 text-[15.5px] sm:text-[16.5px] leading-[1.68] text-[#3A3A36] dark:text-[#C5D1D4] max-w-[70ch]">
              The Zaya EMR API provides a unified REST interface to read patient charts, check live
              provider availability, schedule appointments, and manage clinical workflows across{' '}
              <strong className="font-semibold text-[#2A2A2A] dark:text-white">
                eClinicalWorks
              </strong>
              ,{' '}
              <strong className="font-semibold text-[#2A2A2A] dark:text-white">
                Meditab IMS
              </strong>
              , and{' '}
              <strong className="font-semibold text-[#2A2A2A] dark:text-white">
                Nextech Practice+
              </strong>{' '}
              through one consistent JSON contract.
            </p>

            {/* Base URL Bar */}
            <div className="mt-5 flex w-full items-center justify-between gap-3 rounded-lg border border-[#DDD9D0] bg-white px-3.5 py-2.5 dark:border-[#18323B] dark:bg-[#0C2832] shadow-2xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-[12px] font-semibold text-[#6B6B66] dark:text-[#96A8AD] shrink-0">
                  Base URL
                </span>
                <code className="font-mono text-[13.5px] sm:text-[14px] font-semibold text-[#2A2A2A] dark:text-white truncate">
                  {baseUrl}
                </code>
              </div>
              <button
                type="button"
                onClick={handleCopyBaseUrl}
                aria-label="Copy base URL"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D5D1C7] bg-[#F7F6F3] px-2.5 py-1 text-[12px] font-medium text-[#2A2A2A] hover:bg-[#EAE7DF] dark:bg-[#06222C] dark:border-[#18323B] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] shrink-0 cursor-pointer transition-colors"
              >
                {copiedBaseUrl ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5 text-[#0D6847] dark:text-[#4CE0A0]"
                      aria-hidden="true"
                    />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            {/* Primary & Secondary Actions */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="inline-flex items-center gap-2 rounded-md bg-[#007C89] hover:bg-[#006570] text-white dark:bg-[#E7B75F] dark:hover:bg-[#D9A74E] dark:text-[#001D28] px-4 py-2 text-[13.5px] font-semibold transition-colors cursor-pointer"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>Configure API credentials</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateMethodPath('GET', '/v1/patients')}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#D5D1C7] bg-white hover:bg-[#F7F6F3] text-[#2A2A2A] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] px-4 py-2 text-[13.5px] font-semibold transition-colors cursor-pointer"
              >
                <span>Browse endpoints</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Section 1: Authorization */}
          <section
            id="authorization"
            className="scroll-mt-20 border-t border-[#DDD9D0] dark:border-[#18323B] pt-8 space-y-5"
          >
            <div>
              <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
                01. Authorization &amp; Authentication
              </h2>
              <p className="mt-2 text-[15px] leading-[1.65] text-[#585854] dark:text-[#96A8AD]">
                Every API request is sent over HTTPS and authenticated using request headers. Send
                your organization keys on every protected call, and include a clinic access token
                whenever operating on a specific connected practice account.
              </p>
            </div>

            {/* Auth Headers Table */}
            <div className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-[#DDD9D0] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#06222C] text-[12px] font-semibold text-[#585854] dark:text-[#96A8AD]">
                      <th className="px-4 py-2.5">Header</th>
                      <th className="px-4 py-2.5">Accepted Alias</th>
                      <th className="px-4 py-2.5">Scope</th>
                      <th className="px-4 py-2.5">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDD9D0] dark:divide-[#18323B]">
                    <tr>
                      <td className="px-4 py-3 font-mono font-semibold text-[#2A2A2A] dark:text-white whitespace-nowrap">
                        client_id
                      </td>
                      <td className="px-4 py-3 font-mono text-[12.5px] text-[#585854] dark:text-[#96A8AD] whitespace-nowrap">
                        client-id
                      </td>
                      <td className="px-4 py-3 text-[#585854] dark:text-[#96A8AD] whitespace-nowrap">
                        All protected routes
                      </td>
                      <td className="px-4 py-3 text-[#585854] dark:text-[#96A8AD]">
                        Your organization API client identifier.
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-mono font-semibold text-[#2A2A2A] dark:text-white whitespace-nowrap">
                        client_secret
                      </td>
                      <td className="px-4 py-3 font-mono text-[12.5px] text-[#585854] dark:text-[#96A8AD] whitespace-nowrap">
                        client-secret
                      </td>
                      <td className="px-4 py-3 text-[#585854] dark:text-[#96A8AD] whitespace-nowrap">
                        All protected routes
                      </td>
                      <td className="px-4 py-3 text-[#585854] dark:text-[#96A8AD]">
                        Your organization API client secret; keep server-side only.
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-mono font-semibold text-[#2A2A2A] dark:text-white whitespace-nowrap">
                        access_token
                      </td>
                      <td className="px-4 py-3 font-mono text-[12.5px] text-[#585854] dark:text-[#96A8AD] whitespace-nowrap">
                        access-token
                      </td>
                      <td className="px-4 py-3 text-[#585854] dark:text-[#96A8AD] whitespace-nowrap">
                        Clinic-scoped routes
                      </td>
                      <td className="px-4 py-3 text-[#585854] dark:text-[#96A8AD]">
                        Your clinic account access token obtained from the link exchange.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 text-[13.5px]">
              <div className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-4">
                <p className="font-semibold text-[#2A2A2A] dark:text-white">Account-scoped routes</p>
                <p className="mt-1 text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                  Require all three headers (
                  <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#06222C] dark:text-[#E7B75F] dark:border-[#18323B] px-1 py-0.5 rounded-[4px]">
                    client_id
                  </code>
                  ,{' '}
                  <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#06222C] dark:text-[#E7B75F] dark:border-[#18323B] px-1 py-0.5 rounded-[4px]">
                    client_secret
                  </code>
                  , and{' '}
                  <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#06222C] dark:text-[#E7B75F] dark:border-[#18323B] px-1 py-0.5 rounded-[4px]">
                    access_token
                  </code>
                  ) for patients, appointments, availability, and clinical data.
                </p>
              </div>
              <div className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-4">
                <p className="font-semibold text-[#2A2A2A] dark:text-white">
                  Organization-scoped routes
                </p>
                <p className="mt-1 text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                  Require only{' '}
                  <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#06222C] dark:text-[#E7B75F] dark:border-[#18323B] px-1 py-0.5 rounded-[4px]">
                    client_id
                  </code>{' '}
                  and{' '}
                  <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#06222C] dark:text-[#E7B75F] dark:border-[#18323B] px-1 py-0.5 rounded-[4px]">
                    client_secret
                  </code>{' '}
                  for creating link tokens, managing webhooks, and locking the organization.
                </p>
              </div>
              <div className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-4">
                <p className="font-semibold text-[#2A2A2A] dark:text-white">Public web booking</p>
                <p className="mt-1 text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                  Public widget endpoints authenticate via the clinic site key in the path and
                  enforced browser origin checks—no secret headers needed.
                </p>
              </div>
            </div>

            {/* Quickstart Authenticated Request Snippet */}
            <div className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#071D26] overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[#DDD9D0] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#0C2832]">
                <div className="flex items-center gap-2 min-w-0">
                  <MethodBadge method="GET" compact />
                  <span className="font-mono text-[12px] text-[#585854] dark:text-[#96A8AD] truncate">
                    /v1/patients/51366
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center p-0.5 rounded bg-[#EAE7DF] dark:bg-[#06222C] border border-[#D4D0C7] dark:border-[#18323B]">
                    <button
                      type="button"
                      onClick={() => setAuthLang('curl')}
                      className={`px-2 py-0.5 text-[11.5px] font-medium rounded cursor-pointer transition-colors ${
                        authLang === 'curl'
                          ? 'bg-white text-[#007C89] shadow-2xs dark:bg-[#0C2832] dark:text-[#E7B75F]'
                          : 'text-[#585854] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white'
                      }`}
                    >
                      cURL
                    </button>
                    <button
                      type="button"
                      onClick={() => setAuthLang('python')}
                      className={`px-2 py-0.5 text-[11.5px] font-medium rounded cursor-pointer transition-colors ${
                        authLang === 'python'
                          ? 'bg-white text-[#007C89] shadow-2xs dark:bg-[#0C2832] dark:text-[#E7B75F]'
                          : 'text-[#585854] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white'
                      }`}
                    >
                      Python
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyExample}
                    aria-label="Copy authenticated example"
                    className="inline-flex items-center justify-center w-7 h-7 rounded border border-[#D5D1C7] bg-white text-[#585854] hover:text-[#2A2A2A] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] dark:hover:text-white cursor-pointer"
                  >
                    {copiedExample ? (
                      <Check
                        className="w-3.5 h-3.5 text-[#0D6847] dark:text-[#4CE0A0]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
              <CodeBlock
                code={activeSnippet}
                language={authLang}
                ariaLabel="Authenticated API request example"
              />
            </div>
          </section>

          {/* Section 2: Clinic Link Flow */}
          <section
            id="link-flow"
            className="scroll-mt-20 border-t border-[#DDD9D0] dark:border-[#18323B] pt-8 space-y-4"
          >
            <div>
              <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
                02. Obtaining a Clinic Access Token
              </h2>
              <p className="mt-2 text-[15px] leading-[1.65] text-[#585854] dark:text-[#96A8AD]">
                Clinic accounts connect to Zaya through a short-lived hosted onboarding flow so your
                application never handles raw EMR passwords.
              </p>
            </div>

            <ol className="divide-y divide-[#DDD9D0] dark:divide-[#18323B] rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832]">
              <li className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[#2A2A2A] dark:text-white">
                    1. Create a link token from your backend
                  </p>
                  <p className="mt-1 text-[13.5px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                    Call the link creation endpoint with your organization credentials to receive a
                    hosted onboarding URL for the clinic administrator.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateMethodPath('POST', '/v1/link/token/create')}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3 py-1.5 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#007C89] hover:bg-[#EAE7DF] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#E7B75F] dark:hover:bg-[#13343F] shrink-0 cursor-pointer"
                >
                  <MethodBadge method="POST" compact />
                  <span className="font-mono">/v1/link/token/create</span>
                </button>
              </li>

              <li className="p-4">
                <p className="text-[14.5px] font-semibold text-[#2A2A2A] dark:text-white">
                  2. Clinic administrator connects their EMR
                </p>
                <p className="mt-1 text-[13.5px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                  The clinic signs in through the hosted Zaya Link page. Upon success, Zaya returns
                  a one-time public token to your redirect callback.
                </p>
              </li>

              <li className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[#2A2A2A] dark:text-white">
                    3. Exchange the public token for an access token
                  </p>
                  <p className="mt-1 text-[13.5px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                    Submit the one-time public token from your server to receive a permanent clinic
                    access token and store it securely per practice.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateMethodPath('POST', '/v1/link/token/exchange')}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3 py-1.5 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#007C89] hover:bg-[#EAE7DF] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#E7B75F] dark:hover:bg-[#13343F] shrink-0 cursor-pointer"
                >
                  <MethodBadge method="POST" compact />
                  <span className="font-mono">/v1/link/token/exchange</span>
                </button>
              </li>

              <li className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-semibold text-[#2A2A2A] dark:text-white">
                    4. Rotate credentials without downtime
                  </p>
                  <p className="mt-1 text-[13.5px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                    Whenever security policy requires key rotation, issue a fresh access token and
                    invalidate the previous credential in one call.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateMethodPath('POST', '/v1/account/rotate-access-token')}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3 py-1.5 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#007C89] hover:bg-[#EAE7DF] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#E7B75F] dark:hover:bg-[#13343F] shrink-0 cursor-pointer"
                >
                  <MethodBadge method="POST" compact />
                  <span className="font-mono">/v1/account/rotate-access-token</span>
                </button>
              </li>
            </ol>
          </section>

          {/* Section 3: Supported EMRs */}
          <section
            id="emr-support"
            className="scroll-mt-20 border-t border-[#DDD9D0] dark:border-[#18323B] pt-8 space-y-4"
          >
            <div>
              <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
                03. Supported EMRs &amp; Filtering
              </h2>
              <p className="mt-2 text-[15px] leading-[1.65] text-[#585854] dark:text-[#96A8AD]">
                Use the EMR selector in the top bar—or click a platform below—to narrow the sidebar,
                request schemas, and code examples exclusively to the medical record system your
                clinic uses.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-3.5">
              {(
                [
                  {
                    id: 'ecw' as EmrProviderId,
                    name: 'eClinicalWorks',
                    count: emrCounts.ecw,
                    notes:
                      'Full support for patients, appointments, availability, insurance, balances, telephone encounters, and routing configuration.',
                  },
                  {
                    id: 'meditab' as EmrProviderId,
                    name: 'Meditab IMS',
                    count: emrCounts.meditab,
                    notes:
                      'Supports patients, combined bookings, availability, and working-hour blocks. Write endpoints require clinic write access to be enabled.',
                  },
                  {
                    id: 'nextech' as EmrProviderId,
                    name: 'Nextech Practice+',
                    count: emrCounts.nextech,
                    notes:
                      'Supports patients, live web-booking slots, combined bookings, and public booking widgets. Appointment updates support cancellation only.',
                  },
                ] as const
              ).map((emr) => {
                const isSelected = emrFilter === emr.id;
                return (
                  <div
                    key={emr.id}
                    className={`rounded-lg border p-4 flex flex-col justify-between gap-4 bg-white dark:bg-[#0C2832] transition-colors ${
                      isSelected
                        ? 'border-[#007C89] dark:border-[#E7B75F]'
                        : 'border-[#DDD9D0] dark:border-[#18323B]'
                    }`}
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-[15px] font-semibold text-[#2A2A2A] dark:text-white">
                          {emr.name}
                        </h3>
                        <span className="font-mono text-[12px] text-[#6B6B66] dark:text-[#96A8AD] tabular-nums">
                          {emr.count} APIs
                        </span>
                      </div>
                      <p className="mt-2 text-[13px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                        {emr.notes}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onChangeEmrFilter(isSelected ? 'all' : emr.id)}
                      className={`w-full rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#007C89] text-white hover:bg-[#006570] dark:bg-[#E7B75F] dark:text-[#001D28] dark:hover:bg-[#D9A74E]'
                          : 'border border-[#D5D1C7] bg-[#F7F6F3] text-[#2A2A2A] hover:bg-[#EAE7DF] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#EFEEEA] dark:hover:bg-[#13343F]'
                      }`}
                    >
                      {isSelected ? 'Showing only this EMR (Reset)' : `Filter to ${emr.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 4: Async Jobs & Webhooks */}
          <section
            id="async-jobs"
            className="scroll-mt-20 border-t border-[#DDD9D0] dark:border-[#18323B] pt-8 space-y-4"
          >
            <div>
              <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
                04. Async Jobs &amp; Webhooks
              </h2>
              <p className="mt-2 text-[15px] leading-[1.65] text-[#585854] dark:text-[#96A8AD]">
                Read endpoints typically respond synchronously with{' '}
                <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                  200 OK
                </code>{' '}
                from Zaya&apos;s synced clinic cache. Write operations and live EMR refreshes queue
                a background job and immediately return{' '}
                <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                  202 Accepted
                </code>{' '}
                with a tracking identifier.
              </p>
            </div>

            <div className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#071D26] overflow-hidden">
              <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#DDD9D0] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#0C2832]">
                <div className="flex items-center gap-2 text-[12px]">
                  <span className="font-mono font-bold px-2 py-0.5 rounded-[4px] bg-[#E1F3EC] text-[#0D6847] border border-[#B8E2D2] dark:border-transparent dark:bg-[#0C4D36] dark:text-[#4CE0A0]">
                    202
                  </span>
                  <span className="font-medium text-[#2A2A2A] dark:text-[#EFEEEA]">Job queued</span>
                </div>
                <span className="font-mono text-[11.5px] text-[#6B6B66] dark:text-[#96A8AD]">
                  application/json
                </span>
              </div>
              <CodeBlock
                code={asyncJobSample}
                language="json"
                ariaLabel="Example 202 queued job response"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5 text-[13.5px]">
              <div className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-4 flex flex-col justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#2A2A2A] dark:text-white">
                    Poll job completion
                  </p>
                  <p className="mt-1 text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                    Query the job status endpoint until the job transitions from queued or running
                    to completed or failed, with the full EMR outcome attached.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateMethodPath('GET', '/v1/jobs/{job_id}')}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#007C89] dark:text-[#E7B75F] hover:underline w-fit cursor-pointer"
                >
                  <span>View Get background job status</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-4 flex flex-col justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#2A2A2A] dark:text-white">
                    Subscribe via webhooks
                  </p>
                  <p className="mt-1 text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                    Register an HTTPS webhook endpoint (or pass per-request callback URLs) to
                    receive signed completion events in real time without polling.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateMethodPath('POST', '/v1/webhooks')}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#007C89] dark:text-[#E7B75F] hover:underline w-fit cursor-pointer"
                >
                  <span>View Create a webhook</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* Section 5: Idempotency & Retries */}
          <section
            id="idempotency"
            className="scroll-mt-20 border-t border-[#DDD9D0] dark:border-[#18323B] pt-8 space-y-4"
          >
            <div>
              <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
                05. Idempotency &amp; Safe Retries
              </h2>
              <p className="mt-2 text-[15px] leading-[1.65] text-[#585854] dark:text-[#96A8AD]">
                Network timeouts happen—especially during patient registration and appointment
                booking. Use these optional headers on write endpoints to make retries completely
                safe.
              </p>
            </div>

            <div className="divide-y divide-[#DDD9D0] dark:divide-[#18323B] rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832]">
              <div className="p-4">
                <div className="flex items-baseline gap-2">
                  <code className="font-mono text-[13.5px] font-semibold text-[#2A2A2A] dark:text-white">
                    Idempotency-Key
                  </code>
                  <span className="font-mono text-[12px] text-[#6B6B66] dark:text-[#96A8AD]">
                    header · string
                  </span>
                </div>
                <p className="mt-1.5 text-[13.5px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                  Supply a unique key per logical write request (such as a UUID). Retrying with the
                  exact same key and request payload returns the original job instead of creating a
                  duplicate booking. Reusing the same key with a different payload returns{' '}
                  <strong className="font-semibold text-[#2A2A2A] dark:text-white">
                    409 Request conflict
                  </strong>
                  .
                </p>
              </div>
              <div className="p-4">
                <div className="flex items-baseline gap-2">
                  <code className="font-mono text-[13.5px] font-semibold text-[#2A2A2A] dark:text-white">
                    X-Zaya-Job-Expires-At
                  </code>
                  <span className="font-mono text-[12px] text-[#6B6B66] dark:text-[#96A8AD]">
                    header · ISO 8601 date-time
                  </span>
                </div>
                <p className="mt-1.5 text-[13.5px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                  Optional expiration timestamp for time-sensitive writes. If a queued job cannot be
                  executed before this deadline, Zaya cancels it automatically instead of booking a
                  stale slot.
                </p>
              </div>
              <div className="p-4">
                <div className="flex items-baseline gap-2">
                  <code className="font-mono text-[13.5px] font-semibold text-[#2A2A2A] dark:text-white">
                    X-Request-Id
                  </code>
                  <span className="font-mono text-[12px] text-[#6B6B66] dark:text-[#96A8AD]">
                    response header
                  </span>
                </div>
                <p className="mt-1.5 text-[13.5px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                  Returned on every response for end-to-end support tracing. Log this identifier in
                  your backend alongside any error responses.
                </p>
              </div>
            </div>
          </section>

          {/* Section 6: Status Codes & Conventions */}
          <section
            id="errors"
            className="scroll-mt-20 border-t border-[#DDD9D0] dark:border-[#18323B] pt-8 space-y-4"
          >
            <div>
              <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
                06. Status Codes &amp; Conventions
              </h2>
              <p className="mt-2 text-[15px] leading-[1.65] text-[#585854] dark:text-[#96A8AD]">
                All JSON payloads use UTF-8 encoding, ISO 8601 dates (
                <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                  YYYY-MM-DD
                </code>
                ), and page-based pagination (
                <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                  page
                </code>{' '}
                and{' '}
                <code className="font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                  limit
                </code>
                ).
              </p>
            </div>

            <div className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13.5px]">
                  <thead>
                    <tr className="border-b border-[#DDD9D0] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#06222C] text-[12px] font-semibold text-[#585854] dark:text-[#96A8AD]">
                      <th className="px-4 py-2.5 w-28">Status</th>
                      <th className="px-4 py-2.5 w-44">Meaning</th>
                      <th className="px-4 py-2.5">When It Occurs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DDD9D0] dark:divide-[#18323B]">
                    {STATUS_ROWS.map((row) => {
                      const badgeStyle =
                        row.tone === 'success'
                          ? 'bg-[#E1F3EC] text-[#0D6847] border border-[#B8E2D2] dark:border-transparent dark:bg-[#0C4D36] dark:text-[#4CE0A0]'
                          : row.tone === 'client'
                          ? 'bg-[#FCE4E7] text-[#9F2433] border border-[#F5BEC5] dark:border-transparent dark:bg-[#4D2028] dark:text-[#F47A88]'
                          : 'bg-[#FCEAD9] text-[#944D11] border border-[#F3CAA5] dark:border-transparent dark:bg-[#4E351A] dark:text-[#F2A65A]';
                      return (
                        <tr key={row.code}>
                          <td className="px-4 py-2.5 whitespace-nowrap">
                            <span
                              className={`font-mono text-[12px] font-bold px-2 py-[2px] rounded-[4px] tabular-nums ${badgeStyle}`}
                            >
                              {row.code}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-medium text-[#2A2A2A] dark:text-[#EFEEEA] whitespace-nowrap">
                            {row.label}
                          </td>
                          <td className="px-4 py-2.5 text-[#585854] dark:text-[#96A8AD]">
                            {row.meaning}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Section 7: Core Endpoints Quickstart */}
          <section
            id="quickstart"
            className="scroll-mt-20 border-t border-[#DDD9D0] dark:border-[#18323B] pt-8 space-y-4"
          >
            <div>
              <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
                07. Core Endpoints Quickstart
              </h2>
              <p className="mt-2 text-[15px] leading-[1.65] text-[#585854] dark:text-[#96A8AD]">
                Jump directly into the most common endpoints to inspect request schemas, copy cURL
                or Python snippets, or send live test requests directly.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {QUICKSTART_ENDPOINTS.map((item) => (
                <button
                  key={`${item.method}-${item.path}`}
                  type="button"
                  onClick={() => onNavigateMethodPath(item.method, item.path)}
                  className="group text-left rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-4 hover:border-[#007C89] dark:hover:border-[#E7B75F] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MethodBadge method={item.method} compact />
                      <code className="font-mono text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white truncate">
                        <PathDisplay path={item.path} compact />
                      </code>
                    </div>
                    <ArrowRight
                      className="w-3.5 h-3.5 text-[#6B6B66] group-hover:text-[#007C89] dark:text-[#96A8AD] dark:group-hover:text-[#E7B75F] shrink-0 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 text-[14px] font-semibold text-[#2A2A2A] dark:text-white">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[13px] text-[#585854] dark:text-[#96A8AD] leading-snug">
                    {item.note}
                  </p>
                </button>
              ))}
            </div>
          </section>
        </article>

        {/* Right Sticky Table of Contents (xl+) */}
        <aside
          aria-label="On this page"
          className="hidden xl:block w-[210px] shrink-0 sticky top-20 pt-1"
        >
          <p className="text-[12px] font-semibold text-[#6B6B66] dark:text-[#96A8AD] mb-3">
            On this page
          </p>
          <ul className="space-y-2 border-l border-[#DDD9D0] dark:border-[#18323B] pl-3.5 text-[13px]">
            {TOC_ITEMS.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className="block text-[#585854] hover:text-[#007C89] dark:text-[#96A8AD] dark:hover:text-[#E7B75F] transition-colors"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

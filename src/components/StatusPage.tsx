import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  RefreshCw,
  Server,
  ShieldAlert,
} from 'lucide-react';
import { InventoryAudit } from '../lib/openapiParser';
import { SandboxConfig } from '../types/openapi';

interface StatusServiceItem {
  id: string;
  name: string;
  status: 'operational' | 'degraded' | 'down';
  detail: string;
}

interface LiveProbeResult {
  id: string;
  label: string;
  path: string;
  httpStatus: number | null;
  latencyMs: number | null;
  ok: boolean;
}

interface ApiStatusPayload {
  overallStatus: 'operational' | 'degraded';
  checkedAt: string;
  uptimeSeconds: number;
  spec: {
    title: string;
    version: string;
    openApiVersion: string;
    verifiedOperations: number;
    expectedOperations: number;
    tagGroups: number;
  };
  sandbox: {
    configured: boolean;
    status: string;
    sandboxBaseUrl: string | null;
  };
  services: StatusServiceItem[];
}

interface StatusPageProps {
  audit: InventoryAudit;
  emrCounts: {
    ecw: number;
    meditab: number;
    nextech: number;
  };
  sandboxConfig: SandboxConfig;
  onOpenPreview: () => void;
}

export function StatusPage({ audit, emrCounts, sandboxConfig, onOpenPreview }: StatusPageProps) {
  const emrConnectors = [
    {
      name: 'eClinicalWorks (eCW)',
      scope: 'Patients, Appointments, Availability Sync, Telephone Encounters & Config, Insurance, Balances & Clinical Cache',
      status: `${emrCounts.ecw} ops`,
    },
    {
      name: 'Meditab IMS',
      scope: 'Patients, Appointments, Bookings, Providers, Schedule Blocks, GHL Intake & Write-Guarded Jobs',
      status: `${emrCounts.meditab} ops`,
    },
    {
      name: 'Nextech Practice+',
      scope: 'Patients, Availability Slots, Appointments (Cancel), Bookings, Locations, Visit Types & Public Web Booking',
      status: `${emrCounts.nextech} ops`,
    },
  ];
  const [statusData, setStatusData] = useState<ApiStatusPayload | null>(null);
  const [probes, setProbes] = useState<LiveProbeResult[]>([]);
  const [isChecking, setIsChecking] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>('');

  const runLiveChecks = useCallback(async () => {
    setIsChecking(true);

    const targets = [
      { id: 'status-api', label: 'Platform Status API', path: '/api/status' },
      { id: 'openapi', label: 'OpenAPI 3.1 Schema', path: '/openapi.json' },
      { id: 'llms', label: 'AI Agent Index (llms.txt)', path: '/llms.txt' },
      { id: 'mcp', label: 'MCP Server Descriptor', path: '/mcp' },
    ];

    const results = await Promise.all(
      targets.map(async (target): Promise<LiveProbeResult> => {
        const started = performance.now();
        try {
          const res = await fetch(target.path, { cache: 'no-store' });
          const latencyMs = Math.max(1, Math.round(performance.now() - started));
          if (target.id === 'status-api' && res.ok) {
            const payload = (await res.json()) as ApiStatusPayload;
            setStatusData(payload);
          }
          return {
            id: target.id,
            label: target.label,
            path: target.path,
            httpStatus: res.status,
            latencyMs,
            ok: res.ok,
          };
        } catch {
          return {
            id: target.id,
            label: target.label,
            path: target.path,
            httpStatus: null,
            latencyMs: null,
            ok: false,
          };
        }
      })
    );

    setProbes(results);
    setLastRefreshed(new Date().toLocaleTimeString());
    setIsChecking(false);
  }, []);

  useEffect(() => {
    void runLiveChecks();
  }, [runLiveChecks]);

  const allProbesHealthy = probes.length > 0 && probes.every((p) => p.ok);

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 w-full space-y-10">
      {/* Header banner */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DDD9D0] dark:border-[#18323B] pb-8">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#007C89] dark:text-[#E7B75F]">
            <Activity className="w-4 h-4" aria-hidden="true" />
            <span>Zaya EMR Console Platform Status</span>
          </div>
          <h1 className="mt-2 font-display text-3xl sm:text-[42px] leading-[1.1] font-normal tracking-[-0.015em] text-[#2A2A2A] dark:text-white">
            API Status
          </h1>
          <p className="mt-2.5 text-[15px] leading-relaxed text-[#585854] dark:text-[#96A8AD] max-w-2xl">
            Live health checks across the Zaya EMR Console API documentation server, OpenAPI schema
            verification, MCP endpoints, and direct Try-it API gateway.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void runLiveChecks()}
            disabled={isChecking}
            className="inline-flex items-center gap-2 rounded-md border border-[#D5D1C7] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#2A2A2A] hover:bg-[#F7F6F3] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isChecking ? 'Checking...' : 'Refresh checks'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenPreview}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#007C89] hover:bg-[#006570] text-white dark:bg-[#E7B75F] dark:hover:bg-[#D9A74E] dark:text-[#001D28] px-4 py-2 text-[13px] font-semibold transition-colors cursor-pointer"
          >
            <span>Browse API Reference</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Overall health banner */}
      <section
        aria-label="Overall system status"
        className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3.5">
          {allProbesHealthy ? (
            <CheckCircle2
              className="w-6 h-6 text-[#0D6847] dark:text-[#4CE0A0] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : (
            <ShieldAlert
              className="w-6 h-6 text-[#007C89] dark:text-[#E7B75F] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          )}
          <div>
            <h2 className="text-lg font-semibold text-[#2A2A2A] dark:text-white">
              {allProbesHealthy
                ? 'Documentation & Schema Services Operational'
                : 'Verifying Platform Endpoints'}
            </h2>
            <p className="mt-1 text-[14.5px] text-[#585854] dark:text-[#96A8AD]">
              Verified{' '}
              <span className="font-mono font-semibold bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                {audit.actualCount}/{audit.expectedCount}
              </span>{' '}
              unique OpenAPI operations across {audit.byTag.length} resource groups with zero
              duplicate method/path definitions.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-[13px] text-[#6B6B66] dark:text-[#96A8AD] font-mono tabular-nums">
          {statusData && (
            <span>Uptime: {statusData.uptimeSeconds}s</span>
          )}
          {lastRefreshed && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              Checked {lastRefreshed}
            </span>
          )}
        </div>
      </section>

      {/* Live Endpoint Probes */}
      <section className="space-y-4">
        <h2 className="text-[22px] font-bold text-[#2A2A2A] dark:text-white">
          Live Endpoint Probes
        </h2>
        <div className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] divide-y divide-[#DDD9D0] dark:divide-[#18323B]">
          {probes.map((probe) => (
            <div
              key={probe.id}
              className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      probe.ok ? 'bg-[#0D6847] dark:bg-[#4CE0A0]' : 'bg-[#9F2433] dark:bg-[#F47A88]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-[15px] font-semibold text-[#2A2A2A] dark:text-white">
                    {probe.label}
                  </span>
                </div>
                <a
                  href={probe.path}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 font-mono text-[13px] text-[#007C89] dark:text-[#E7B75F] hover:underline pl-5"
                >
                  <span>{probe.path}</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>

              <div className="flex items-center gap-3 font-mono text-[13px] tabular-nums">
                {probe.latencyMs !== null && (
                  <span className="text-[#6B6B66] dark:text-[#96A8AD]">{probe.latencyMs} ms</span>
                )}
                <span
                  className={`px-2 py-[3px] rounded-[4px] font-bold ${
                    probe.ok
                      ? 'bg-[#E1F3EC] text-[#0D6847] border border-[#B8E2D2] dark:border-transparent dark:bg-[#0C4D36] dark:text-[#4CE0A0]'
                      : 'bg-[#FCE4E7] text-[#9F2433] border border-[#F5BEC5] dark:border-transparent dark:bg-[#4D2028] dark:text-[#F47A88]'
                  }`}
                >
                  {probe.httpStatus ? `HTTP ${probe.httpStatus}` : 'Unreachable'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Sandbox & EMR Connector Readiness */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold text-[#2A2A2A] dark:text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-[#007C89] dark:text-[#E7B75F]" aria-hidden="true" />
              <span>Live API Try-It Gateway</span>
            </h2>
            <span
              className={`font-mono text-[12px] font-bold px-2 py-[2px] rounded-[4px] ${
                sandboxConfig.configured
                  ? 'bg-[#E1F3EC] text-[#0D6847] border border-[#B8E2D2] dark:border-transparent dark:bg-[#0C4D36] dark:text-[#4CE0A0]'
                  : 'bg-[#FCEAD9] text-[#944D11] border border-[#F3CAA5] dark:border-transparent dark:bg-[#4E351A] dark:text-[#F2A65A]'
              }`}
            >
              {sandboxConfig.configured ? 'Active' : 'Standby'}
            </span>
          </div>
          <p className="text-[13.5px] leading-relaxed text-[#585854] dark:text-[#96A8AD]">
            {sandboxConfig.message}
          </p>
          {sandboxConfig.sandboxBaseUrl && (
            <div className="rounded border border-[#DDD9D0] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#06222C] px-3 py-2 font-mono text-[13px] text-[#2A2A2A] dark:text-[#EFEEEA] break-all">
              {sandboxConfig.sandboxBaseUrl}
            </div>
          )}
          {statusData?.services && (
            <div className="border-t border-[#DDD9D0] dark:border-[#18323B] pt-3 space-y-2.5">
              {statusData.services.map((svc) => (
                <div key={svc.id} className="flex items-start justify-between gap-3 text-[13px]">
                  <div>
                    <div className="font-medium text-[#2A2A2A] dark:text-[#EFEEEA]">{svc.name}</div>
                    <div className="text-[#6B6B66] dark:text-[#96A8AD]">{svc.detail}</div>
                  </div>
                  <span
                    className={`font-mono text-[12px] shrink-0 ${
                      svc.status === 'operational'
                        ? 'text-[#0D6847] dark:text-[#E7B75F]'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {svc.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-5 space-y-4">
          <h2 className="text-[17px] font-semibold text-[#2A2A2A] dark:text-white">
            EMR Connector Profiles
          </h2>
          <div className="divide-y divide-[#DDD9D0] dark:divide-[#18323B]">
            {emrConnectors.map((conn) => (
              <div key={conn.name} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                <div>
                  <div className="text-[15px] font-semibold text-[#2A2A2A] dark:text-[#EFEEEA]">
                    {conn.name}
                  </div>
                  <p className="text-[13px] text-[#585854] dark:text-[#96A8AD] mt-0.5">{conn.scope}</p>
                </div>
                <span className="font-mono text-[12px] font-semibold text-[#0D6847] dark:text-[#E7B75F] shrink-0">
                  {conn.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Resource Coverage Summary */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[22px] font-semibold text-[#2A2A2A] dark:text-white">
            Verified Operation Coverage ({audit.actualCount} / {audit.expectedCount})
          </h2>
          <span className="text-[13px] font-mono text-[#6B6B66] dark:text-[#96A8AD]">
            {audit.byTag.length} resource groups
          </span>
        </div>

        <div className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] overflow-hidden">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-[#F7F6F3] dark:bg-[#06222C] border-b border-[#DDD9D0] dark:border-[#18323B] text-[#585854] dark:text-[#96A8AD]">
              <tr>
                <th className="px-5 py-3 font-semibold">Resource Group</th>
                <th className="px-5 py-3 font-semibold text-right">Unique Operations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD9D0]/70 dark:divide-[#18323B]">
              {audit.byTag.map((row) => (
                <tr
                  key={row.tag}
                  className="hover:bg-[#F7F6F3]/60 dark:hover:bg-[#13343F]/40 transition-colors"
                >
                  <td className="px-5 py-2.5 font-medium text-[#2A2A2A] dark:text-[#EFEEEA]">
                    {row.tag}
                  </td>
                  <td className="px-5 py-2.5 text-right font-mono tabular-nums text-[#585854] dark:text-[#96A8AD]">
                    {row.count}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#F7F6F3] dark:bg-[#06222C] border-t border-[#DDD9D0] dark:border-[#18323B]">
              <tr>
                <td className="px-5 py-3 font-semibold text-[#2A2A2A] dark:text-white">
                  Total Unique HTTP Method + Path Pairs
                </td>
                <td className="px-5 py-3 text-right font-mono font-bold tabular-nums text-[#007C89] dark:text-[#E7B75F]">
                  {audit.actualCount}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
    </main>
  );
}

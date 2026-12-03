import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Box,
  Check,
  ChevronDown,
  Code2,
  Copy,
  FileText,
  MessageSquare,
  Plug,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  EmrFilterValue,
  HttpMethod,
  OpenApiParameter,
  OpenApiSpec,
  ParsedOperation,
} from '../types/openapi';
import { getEditorialOverride } from '../data/editorialOverrides';
import { generateEndpointMarkdown } from '../lib/markdownExport';
import { copyTextToClipboard } from '../lib/clipboard';
import { MethodBadge } from './MethodBadge';
import { PathDisplay } from './PathDisplay';
import { SchemaViewer } from './SchemaViewer';
import { RichInlineText } from './RichInlineText';

interface EndpointDetailProps {
  spec: OpenApiSpec;
  operation: ParsedOperation;
  emrFilter: EmrFilterValue;
  onNavigateMethodPath: (method: HttpMethod, path: string) => void;
}

const LOCATION_LABELS: Array<{ key: OpenApiParameter['in']; title: string }> = [
  { key: 'path', title: 'Path parameters' },
  { key: 'query', title: 'Query parameters' },
  { key: 'header', title: 'Header parameters' },
  { key: 'cookie', title: 'Cookie parameters' },
];

function toBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function formatInlineCodeValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((item) => formatInlineCodeValue(item)).join(', ');
  return JSON.stringify(value);
}

export function EndpointDetail({
  spec,
  operation,
  emrFilter,
  onNavigateMethodPath,
}: EndpointDetailProps) {
  const [copiedPath, setCopiedPath] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'page' | 'mcp'>('idle');
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [activeRequestMedia, setActiveRequestMedia] = useState(0);
  const copyMenuRef = useRef<HTMLDivElement>(null);

  const editorial = getEditorialOverride(operation.method, operation.path);
  const serverBase = spec.servers[0]?.url || 'https://zaya-emr-console-zjj2qolkja-uc.a.run.app';

  useEffect(() => {
    setActiveRequestMedia(0);
    setCopyMenuOpen(false);
  }, [operation.slug]);

  useEffect(() => {
    if (!copyMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (copyMenuRef.current && !copyMenuRef.current.contains(e.target as Node)) {
        setCopyMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCopyMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [copyMenuOpen]);

  const handleCopyPath = async () => {
    const ok = await copyTextToClipboard(`${serverBase}${operation.path}`);
    if (ok) {
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1600);
    }
  };

  const handleCopyPage = async () => {
    const md = generateEndpointMarkdown(spec, operation);
    const ok = await copyTextToClipboard(md);
    if (ok) {
      setCopyStatus('page');
      setCopyMenuOpen(false);
      setTimeout(() => setCopyStatus('idle'), 1800);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const mcpServerUrl = `${origin}/mcp`;
  const markdownUrl = `${origin}/docs/preview/${operation.slug}.md`;
  const aiQuestionPrompt = `Read ${markdownUrl} and help me integrate ${operation.method} ${operation.path} (${operation.summary}) from the ${spec.info.title}.`;

  const handleCopyMcpServer = async () => {
    const ok = await copyTextToClipboard(mcpServerUrl);
    if (ok) {
      setCopyStatus('mcp');
      setCopyMenuOpen(false);
      setTimeout(() => setCopyStatus('idle'), 2000);
    }
  };

  const cursorInstallUrl = `cursor://anysphere.cursor-deeplink/mcp/install?name=zaya-emr-console&config=${encodeURIComponent(
    toBase64Utf8(JSON.stringify({ url: mcpServerUrl }))
  )}`;

  const vscodeInstallUrl = `vscode:mcp/install?${encodeURIComponent(
    JSON.stringify({
      name: 'zaya-emr-console',
      type: 'http',
      url: mcpServerUrl,
    })
  )}`;

  const requestMediaEntries = operation.requestBody
    ? Object.entries(operation.requestBody.content)
    : [];
  const selectedMedia = requestMediaEntries[activeRequestMedia] ?? requestMediaEntries[0];

  return (
    <article className="min-w-0 w-full flex-1 px-4 py-5 sm:px-6 lg:px-7 lg:py-6 max-w-[840px]">
      {/* Resource breadcrumb */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#6B6B66] dark:text-[#96A8AD]">
        <span className="font-semibold text-[#007C89] dark:text-[#E7B75F]">{operation.tag}</span>
        <span aria-hidden="true">/</span>
        <span className="font-mono text-[12px]">{operation.id}</span>
      </div>

      {/* Editorial H1 Title + Copy Page Split Dropdown */}
      <div className="mt-2.5 flex flex-wrap items-start justify-between gap-4">
        <h1 className="font-display text-[24px] sm:text-[28px] lg:text-[30px] leading-[1.18] font-normal tracking-[-0.015em] text-[#2A2A2A] dark:text-white text-balance min-w-0 flex-1">
          {operation.summary}
        </h1>

        <div ref={copyMenuRef} className="relative shrink-0">
          <div className="inline-flex items-stretch rounded-md border border-[#D5D1C7] bg-white dark:border-[#18323B] dark:bg-[#0C2832] overflow-hidden shadow-xs">
            <button
              type="button"
              onClick={handleCopyPage}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] font-medium text-[#2A2A2A] hover:bg-[#F7F6F3] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copyStatus === 'page' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#007C89] dark:text-[#E7B75F]" aria-hidden="true" />
                  <span className="text-[#007C89] dark:text-[#E7B75F]">Copied page</span>
                </>
              ) : copyStatus === 'mcp' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#007C89] dark:text-[#E7B75F]" aria-hidden="true" />
                  <span className="text-[#007C89] dark:text-[#E7B75F]">Copied MCP</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
                  <span>Copy page</span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-label="More page copy and AI integration options"
              aria-expanded={copyMenuOpen}
              aria-haspopup="menu"
              onClick={() => setCopyMenuOpen((v) => !v)}
              className="inline-flex items-center justify-center px-2 border-l border-[#D5D1C7] text-[#6B6B66] hover:bg-[#F7F6F3] hover:text-[#2A2A2A] dark:border-[#18323B] dark:text-[#96A8AD] dark:hover:bg-[#13343F] dark:hover:text-white transition-colors cursor-pointer"
            >
              <ChevronDown
                className={`w-3 h-3 transition-transform ${copyMenuOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {copyMenuOpen && (
            <div
              role="menu"
              aria-label="Copy page and AI tools"
              className="absolute right-0 mt-1.5 w-60 rounded-lg border border-[#D5D1C7] bg-white dark:border-[#18323B] dark:bg-[#0C2832] shadow-xl py-1 z-40"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleCopyPage}
                className="w-full flex items-start gap-2.5 px-2.5 py-1.5 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#13343F] transition-colors cursor-pointer"
              >
                <span className="w-6 h-6 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#585854] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] flex items-center justify-center shrink-0 mt-0.5">
                  <Copy className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white leading-tight">
                    Copy page
                  </span>
                  <span className="block text-[11px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug mt-0.5">
                    Copy page as Markdown for LLMs
                  </span>
                </span>
              </button>

              <a
                role="menuitem"
                href={`/docs/preview/${operation.slug}.md`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setCopyMenuOpen(false)}
                className="w-full flex items-start gap-2.5 px-2.5 py-1.5 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#13343F] transition-colors"
              >
                <span className="w-6 h-6 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#585854] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] flex items-center justify-center shrink-0 mt-0.5">
                  <FileText className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white leading-tight">
                    <span>View as Markdown</span>
                    <ArrowUpRight className="w-3 h-3 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
                  </span>
                  <span className="block text-[11px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug mt-0.5">
                    View this page as plain text
                  </span>
                </span>
              </a>

              <a
                role="menuitem"
                href={`https://chatgpt.com/?q=${encodeURIComponent(aiQuestionPrompt)}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setCopyMenuOpen(false)}
                className="w-full flex items-start gap-2.5 px-2.5 py-1.5 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#13343F] transition-colors"
              >
                <span className="w-6 h-6 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#585854] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] flex items-center justify-center shrink-0 mt-0.5">
                  <MessageSquare className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white leading-tight">
                    <span>Open in ChatGPT</span>
                    <ArrowUpRight className="w-3 h-3 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
                  </span>
                  <span className="block text-[11px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug mt-0.5">
                    Ask questions about this page
                  </span>
                </span>
              </a>

              <a
                role="menuitem"
                href={`https://claude.ai/new?q=${encodeURIComponent(aiQuestionPrompt)}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setCopyMenuOpen(false)}
                className="w-full flex items-start gap-2.5 px-2.5 py-1.5 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#13343F] transition-colors"
              >
                <span className="w-6 h-6 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#585854] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] flex items-center justify-center shrink-0 mt-0.5">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white leading-tight">
                    <span>Open in Claude</span>
                    <ArrowUpRight className="w-3 h-3 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
                  </span>
                  <span className="block text-[11px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug mt-0.5">
                    Ask questions about this page
                  </span>
                </span>
              </a>

              <a
                role="menuitem"
                href={`https://www.perplexity.ai/search?q=${encodeURIComponent(aiQuestionPrompt)}`}
                target="_blank"
                rel="noreferrer"
                onClick={() => setCopyMenuOpen(false)}
                className="w-full flex items-start gap-2.5 px-2.5 py-1.5 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#13343F] transition-colors"
              >
                <span className="w-6 h-6 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#585854] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] flex items-center justify-center shrink-0 mt-0.5">
                  <Search className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white leading-tight">
                    <span>Open in Perplexity</span>
                    <ArrowUpRight className="w-3 h-3 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
                  </span>
                  <span className="block text-[11px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug mt-0.5">
                    Ask questions about this page
                  </span>
                </span>
              </a>

              <div className="my-1 border-t border-[#DDD9D0] dark:border-[#18323B]" />

              <button
                type="button"
                role="menuitem"
                onClick={handleCopyMcpServer}
                className="w-full flex items-start gap-2.5 px-2.5 py-1.5 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#13343F] transition-colors cursor-pointer"
              >
                <span className="w-6 h-6 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#585854] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] flex items-center justify-center shrink-0 mt-0.5">
                  <Plug className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white leading-tight">
                    Copy MCP Server
                  </span>
                  <span className="block text-[11px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug mt-0.5">
                    Copy MCP Server URL to clipboard
                  </span>
                </span>
              </button>

              <a
                role="menuitem"
                href={cursorInstallUrl}
                onClick={() => setCopyMenuOpen(false)}
                className="w-full flex items-start gap-2.5 px-2.5 py-1.5 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#13343F] transition-colors"
              >
                <span className="w-6 h-6 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#585854] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] flex items-center justify-center shrink-0 mt-0.5">
                  <Box className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white leading-tight">
                    <span>Connect to Cursor</span>
                    <ArrowUpRight className="w-3 h-3 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
                  </span>
                  <span className="block text-[11px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug mt-0.5">
                    Install MCP Server on Cursor
                  </span>
                </span>
              </a>

              <a
                role="menuitem"
                href={vscodeInstallUrl}
                onClick={() => setCopyMenuOpen(false)}
                className="w-full flex items-start gap-2.5 px-2.5 py-1.5 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#13343F] transition-colors"
              >
                <span className="w-6 h-6 rounded border border-[#D5D1C7] bg-[#F7F6F3] text-[#585854] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] flex items-center justify-center shrink-0 mt-0.5">
                  <Code2 className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2A2A2A] dark:text-white leading-tight">
                    <span>Connect to VS Code</span>
                    <ArrowUpRight className="w-3 h-3 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
                  </span>
                  <span className="block text-[11px] text-[#6B6B66] dark:text-[#96A8AD] leading-snug mt-0.5">
                    Install MCP Server on VS Code
                  </span>
                </span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Single-line Method + /path bar spanning full middle column width */}
      <div
        data-testid="endpoint-path-bar"
        className="mt-4 flex w-full items-center gap-2.5 rounded-lg border border-[#DDD9D0] bg-white px-3 py-2 dark:border-[#18323B] dark:bg-[#0C2832] shadow-2xs"
      >
        <MethodBadge method={operation.method} />
        <code className="flex flex-1 items-center font-mono text-[13.5px] sm:text-[14px] whitespace-nowrap overflow-x-auto docs-scroll min-w-0">
          <PathDisplay path={operation.path} className="font-semibold text-[#2A2A2A] dark:text-white" />
        </code>
        <button
          type="button"
          onClick={handleCopyPath}
          aria-label="Copy endpoint URL"
          title={`Copy ${serverBase}${operation.path}`}
          className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-[#D5D1C7] bg-[#F7F6F3] text-[#2A2A2A] hover:bg-[#EAE7DF] dark:bg-[#06222C] dark:border-[#18323B] dark:text-[#EFEEEA] dark:hover:bg-[#13343F] transition-colors shrink-0 cursor-pointer"
        >
          {copiedPath ? (
            <Check className="w-3.5 h-3.5 text-[#0D6847] dark:text-[#4CE0A0]" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Legacy API notice */}
      {operation.deprecated && (
        <div
          role="note"
          className="mt-5 flex items-start gap-2.5 rounded-md border border-[#F3CAA5] bg-[#FCEAD9] p-4 text-[13px] text-[#5B2E08] dark:border-[#4E351A] dark:bg-[#0C2832] dark:text-[#EFEEEA]"
        >
          <AlertTriangle className="w-4 h-4 text-[#944D11] dark:text-[#F2A65A] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[#944D11] dark:text-[#F2A65A]">Legacy API</p>
            <p className="mt-1 leading-relaxed text-[#6E390D] dark:text-[#96A8AD]">
              This is a legacy endpoint retained for backward compatibility with older integrations.
              Use the standard endpoint for new integrations.
            </p>
          </div>
        </div>
      )}

      {/* Description & editorial overview */}
      <p className="mt-5 text-[15.5px] sm:text-[16.5px] leading-[1.65] text-[#2A2A2A] dark:text-[#EFEEEA]">
        <RichInlineText text={editorial?.overviewNote || operation.description} />
      </p>

      {/* Editorial deep-dive sections (key endpoints) */}
      {editorial?.sections && editorial.sections.length > 0 && (
        <div className="mt-6 space-y-4">
          {editorial.sections.map((section) => (
            <section
              key={section.title}
              className="rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-4 sm:p-5"
            >
              <h2 className="text-[16px] font-semibold text-[#2A2A2A] dark:text-white">
                <RichInlineText text={section.title} />
              </h2>
              <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#585854] dark:text-[#96A8AD]">
                <RichInlineText text={section.body} />
              </p>

              {section.bullets && section.bullets.length > 0 && (
                <dl className="mt-4 space-y-2.5 border-t border-[#DDD9D0] dark:border-[#18323B] pt-3.5">
                  {section.bullets.map((item) => (
                    <div key={item.label} className="text-[14px] leading-relaxed">
                      <dt className="font-semibold text-[#2A2A2A] dark:text-white inline">
                        <RichInlineText text={item.label} />:{' '}
                      </dt>
                      <dd className="text-[#585854] dark:text-[#96A8AD] inline">
                        <RichInlineText text={item.detail} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {section.relatedLinks && section.relatedLinks.length > 0 && (
                <div className="mt-4 pt-3.5 border-t border-[#DDD9D0] dark:border-[#18323B] space-y-2">
                  {section.relatedLinks.map((link) => (
                    <div
                      key={`${link.method}-${link.path}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#06222C] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <MethodBadge method={link.method} compact />
                          <code className="font-mono text-[13px] text-[#2A2A2A] dark:text-white">
                            <PathDisplay path={link.path} compact />
                          </code>
                        </div>
                        <p className="text-[12.5px] text-[#585854] dark:text-[#96A8AD] mt-1">
                          <RichInlineText text={link.note} />
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateMethodPath(link.method, link.path)}
                        className="inline-flex items-center gap-1 text-[13px] font-semibold px-3 py-1.5 rounded bg-white text-[#007C89] border border-[#D5D1C7] hover:bg-[#EAE7DF] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] dark:hover:bg-[#13343F] shrink-0 cursor-pointer transition-colors"
                      >
                        <span>Open endpoint</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {/* Authentication requirements */}
      <section className="mt-7 border-t border-[#DDD9D0] dark:border-[#18323B] pt-6">
        <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
          Authentication
        </h2>
        {operation.securitySchemes.length === 0 ? (
          <p className="mt-3 text-[14px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
            Public endpoint — no authentication headers required.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#DDD9D0] dark:divide-[#18323B]">
            {operation.securitySchemes.map((schemeName) => {
              const scheme = spec.components.securitySchemes[schemeName];
              if (!scheme) return null;
              return (
                <div key={schemeName} className="py-3 text-[14px]">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <code className="font-mono font-semibold text-[#2A2A2A] dark:text-white">
                      {scheme.name || schemeName}
                    </code>
                    {scheme.in && (
                      <span className="font-mono text-[12.5px] text-[#6B6B66] dark:text-[#96A8AD]">
                        {scheme.in}
                      </span>
                    )}
                  </div>
                  {scheme.description && (
                    <p className="mt-1 text-[14px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                      <RichInlineText text={scheme.description} />
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Parameters grouped by location */}
      {operation.parameters.length > 0 && (
        <section className="mt-7 border-t border-[#DDD9D0] dark:border-[#18323B] pt-6">
          <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
            Parameters
          </h2>
          <div className="mt-4 space-y-6">
            {LOCATION_LABELS.map(({ key, title }) => {
              const groupParams = operation.parameters.filter((p) => p.in === key);
              if (groupParams.length === 0) return null;
              return (
                <div key={key}>
                  <h3 className="text-[12.5px] font-semibold uppercase tracking-wider text-[#6B6B66] dark:text-[#96A8AD] mb-2">
                    {title}
                  </h3>
                  <div className="divide-y divide-[#DDD9D0] dark:divide-[#18323B] border-t border-[#DDD9D0] dark:border-[#18323B]">
                    {groupParams.map((param) => {
                      const paramDescription =
                        param.description || `${param.name.replace(/_/g, ' ')} parameter.`;
                      const allowedValues = param.schema.enum ?? param.schema.items?.enum;

                      return (
                        <div key={`${param.in}-${param.name}`} className="py-3.5 text-[14px]">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                            <code className="font-mono font-semibold text-[#2A2A2A] dark:text-white">
                              {param.name}
                            </code>
                            <span className="font-mono text-[13px] text-[#6B6B66] dark:text-[#96A8AD]">
                              {param.schema.type === 'array' ||
                              (Array.isArray(param.schema.type) && param.schema.type.includes('array'))
                                ? `array<${
                                    Array.isArray(param.schema.items?.type)
                                      ? param.schema.items?.type.join(' | ')
                                      : param.schema.items?.type ?? 'string'
                                  }>`
                                : param.schema.format
                                ? `${
                                    Array.isArray(param.schema.type)
                                      ? param.schema.type.join(' | ')
                                      : param.schema.type
                                  } (${param.schema.format})`
                                : Array.isArray(param.schema.type)
                                ? param.schema.type.join(' | ')
                                : param.schema.type}
                            </span>
                            {param.required && (
                              <span className="text-[13px] font-medium text-[#B42334] dark:text-[#F07178]">
                                Required
                              </span>
                            )}
                            {param.deprecated && (
                              <span className="text-[11.5px] font-semibold px-1.5 py-0.5 rounded-[4px] bg-[#FCEAD9] text-[#944D11] border border-[#F3CAA5] dark:border-transparent dark:bg-[#4E351A] dark:text-[#F2A65A]">
                                deprecated
                              </span>
                            )}
                            {param.schema.default !== undefined && (
                              <span className="font-mono text-[12px] text-[#585854] dark:text-[#96A8AD]">
                                default:{' '}
                                <code className="bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                                  {formatInlineCodeValue(param.schema.default)}
                                </code>
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 text-[14px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
                            <RichInlineText text={paramDescription} />
                          </p>

                          {allowedValues && allowedValues.length > 0 && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px] text-[#585854] dark:text-[#96A8AD]">
                              <span className="font-medium text-[#6B6B66] dark:text-[#96A8AD]">
                                Allowed values:
                              </span>
                              {allowedValues.map((val) => (
                                <code
                                  key={String(val)}
                                  className="font-mono text-[12px] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]"
                                >
                                  {String(val)}
                                </code>
                              ))}
                            </div>
                          )}

                          {(() => {
                            const paramExample =
                              param.example !== undefined
                                ? param.example
                                : param.schema.example !== undefined
                                ? param.schema.example
                                : Array.isArray(param.schema.examples) &&
                                  param.schema.examples.length > 0
                                ? param.schema.examples[0]
                                : undefined;
                            if (paramExample === undefined) return null;
                            return (
                              <div className="mt-2 text-[12px] text-[#6B6B66] dark:text-[#96A8AD]">
                                Example:{' '}
                                <code className="font-mono bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                                  {formatInlineCodeValue(paramExample)}
                                </code>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Request Body */}
      {operation.requestBody && selectedMedia && (
        <section className="mt-7 border-t border-[#DDD9D0] dark:border-[#18323B] pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
                Request body
              </h2>
              {operation.requestBody.required && (
                <span className="text-[13px] font-medium text-[#B42334] dark:text-[#F07178]">
                  Required
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              {requestMediaEntries.map(([mt], idx) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setActiveRequestMedia(idx)}
                  className={`px-2.5 py-1 text-[12px] font-mono rounded border cursor-pointer transition-colors ${
                    idx === activeRequestMedia
                      ? 'border-[#007C89] bg-[#E9F4F5] text-[#006570] font-semibold dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#E7B75F]'
                      : 'border-[#D5D1C7] bg-white text-[#585854] hover:text-[#2A2A2A] dark:border-[#18323B] dark:bg-[#06222C] dark:text-[#96A8AD] dark:hover:text-white'
                  }`}
                >
                  {mt}
                </button>
              ))}
            </div>
          </div>
          {operation.requestBody.description && (
            <p className="mt-2 text-[14.5px] text-[#585854] dark:text-[#96A8AD]">
              <RichInlineText text={operation.requestBody.description} />
            </p>
          )}
          <div className="mt-3 rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] px-4 py-2">
            <SchemaViewer
              key={`${operation.slug}-${emrFilter}-req-${activeRequestMedia}`}
              spec={spec}
              schema={selectedMedia[1].schema}
              emrFilter={emrFilter}
            />
          </div>
        </section>
      )}

      {/* Documented Responses */}
      <section className="mt-7 border-t border-[#DDD9D0] dark:border-[#18323B] pt-6">
        <h2 className="text-[22px] sm:text-[24px] leading-[1.3] font-bold text-[#2A2A2A] dark:text-white">
          Responses
        </h2>
        <div className="mt-4 space-y-3">
          {(() => {
            const responseEntries = Object.entries(operation.responses);
            const has2xx = responseEntries.some(([code]) => code.startsWith('2'));
            return responseEntries.map(([status, resp], idx) => {
              const isSuccess = status.startsWith('2');
              const isClientError = status.startsWith('4');
              const statusBadgeColor = isSuccess
                ? 'bg-[#E1F3EC] text-[#0D6847] border border-[#B8E2D2] dark:border-transparent dark:bg-[#0C4D36] dark:text-[#4CE0A0]'
                : isClientError
                ? 'bg-[#FCE4E7] text-[#9F2433] border border-[#F5BEC5] dark:border-transparent dark:bg-[#4D2028] dark:text-[#F47A88]'
                : 'bg-[#FCEAD9] text-[#944D11] border border-[#F3CAA5] dark:border-transparent dark:bg-[#4E351A] dark:text-[#F2A65A]';
              const firstMedia = resp.content ? Object.entries(resp.content)[0] : undefined;

              return (
                <details
                  key={`${operation.slug}-${status}`}
                  open={isSuccess || (!has2xx && idx === 0)}
                  className="group rounded-md border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832]"
                >
                  <summary className="flex items-center justify-between gap-3 px-4 py-3 cursor-pointer list-none hover:bg-[#F7F6F3] dark:hover:bg-[#13343F]/50">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`font-mono text-[12px] font-bold px-2 py-[3px] rounded-[4px] tabular-nums shrink-0 ${statusBadgeColor}`}
                      >
                        {status}
                      </span>
                      <span className="text-[14px] font-medium text-[#2A2A2A] dark:text-[#EFEEEA] truncate">
                        {resp.description}
                      </span>
                    </div>
                    {firstMedia?.[1].schema && (
                      <ChevronDown
                        className="w-4 h-4 text-[#6B6B66] dark:text-[#96A8AD] shrink-0 transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      />
                    )}
                  </summary>
                  {firstMedia?.[1].schema && (
                    <div className="border-t border-[#DDD9D0] dark:border-[#18323B] px-4 py-2 bg-[#F7F6F3]/60 dark:bg-[#06222C]/70">
                      <SchemaViewer
                        key={`${operation.slug}-${emrFilter}-resp-${status}`}
                        spec={spec}
                        schema={firstMedia[1].schema}
                        showRequired={false}
                        emrFilter={emrFilter}
                      />
                    </div>
                  )}
                </details>
              );
            });
          })()}
        </div>
      </section>
    </article>
  );
}

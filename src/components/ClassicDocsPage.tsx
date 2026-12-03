import { useMemo, useState } from 'react';
import { ArrowRight, Bot, ChevronDown, ChevronRight, FileJson, Search, X } from 'lucide-react';
import { EmrFilterValue, OpenApiSpec, ParsedOperation, TagGroup } from '../types/openapi';
import { filterTagGroups } from '../lib/openapiParser';
import { MethodBadge } from './MethodBadge';
import { PathDisplay } from './PathDisplay';
import { RichInlineText } from './RichInlineText';
import { SchemaViewer } from './SchemaViewer';

interface ClassicDocsPageProps {
  spec: OpenApiSpec;
  tagGroups: TagGroup[];
  totalOperationCount: number;
  emrFilter: EmrFilterValue;
  onOpenPreview: (op?: ParsedOperation) => void;
}

export function ClassicDocsPage({
  spec,
  tagGroups,
  totalOperationCount,
  emrFilter,
  onOpenPreview,
}: ClassicDocsPageProps) {
  const [filterText, setFilterText] = useState('');
  const [expandedOps, setExpandedOps] = useState<Record<string, boolean>>({});

  const filteredGroups = useMemo(
    () => filterTagGroups(tagGroups, filterText),
    [tagGroups, filterText]
  );

  const toggleOp = (slug: string) => {
    setExpandedOps((prev) => ({ ...prev, [slug]: !prev[slug] }));
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 space-y-6 w-full">
      <div className="rounded-lg border border-[#DDD9D0] dark:border-[#18323B] bg-white dark:bg-[#0C2832] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6B6B66] dark:text-[#96A8AD]">
            <span className="font-mono">OpenAPI {spec.openapi}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">v{spec.info.version}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{totalOperationCount} operations</span>
          </div>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-normal text-[#2A2A2A] dark:text-white">
            {spec.info.title} — Classic Reference
          </h1>
          <p className="mt-1 text-sm text-[#585854] dark:text-[#96A8AD] max-w-2xl">
            {spec.info.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href="/llms.txt"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D5D1C7] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#2A2A2A] hover:bg-[#F7F6F3] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F]"
          >
            <Bot className="w-3.5 h-3.5 text-[#007C89] dark:text-[#E7B75F]" aria-hidden="true" />
            <span>/llms.txt</span>
          </a>
          <a
            href="/openapi.json"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D5D1C7] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#2A2A2A] hover:bg-[#F7F6F3] dark:border-[#18323B] dark:bg-[#0C2832] dark:text-[#EFEEEA] dark:hover:bg-[#13343F]"
          >
            <FileJson className="w-3.5 h-3.5 text-[#007C89] dark:text-[#E7B75F]" aria-hidden="true" />
            <span>/openapi.json</span>
          </a>
          <button
            type="button"
            onClick={() => onOpenPreview()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#007C89] hover:bg-[#006570] text-white dark:bg-[#E7B75F] dark:hover:bg-[#D9A74E] dark:text-[#001D28] px-4 py-2 text-[13px] font-semibold cursor-pointer"
          >
            <span>Open New API Preview</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <label htmlFor="classic-docs-filter" className="sr-only">
          Filter classic OpenAPI operations
        </label>
        <Search
          className="w-4 h-4 text-[#6B6B66] dark:text-[#96A8AD] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id="classic-docs-filter"
          type="search"
          value={filterText}
          onChange={(e) => setFilterText(e.target.value)}
          placeholder="Filter endpoints..."
          className="w-full rounded-md border border-[#D5D1C7] dark:border-[#18323B] bg-white dark:bg-[#0C2832] pl-9 pr-8 py-2 text-[13.5px] text-[#2A2A2A] dark:text-[#EFEEEA] placeholder:text-[#6B6B66] dark:placeholder:text-[#96A8AD] focus:border-[#007C89] dark:focus:border-[#E7B75F] focus:outline-none"
        />
        {filterText && (
          <button
            type="button"
            onClick={() => setFilterText('')}
            aria-label="Clear classic filter"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[#6B6B66] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="space-y-6">
        {filteredGroups.map((group) => (
          <section key={group.name} className="space-y-2">
            <div className="flex items-baseline justify-between border-b border-[#DDD9D0] dark:border-[#18323B] pb-2">
              <h2 className="text-base font-bold text-[#2A2A2A] dark:text-white">{group.name}</h2>
              <span className="text-xs font-mono text-[#6B6B66] dark:text-[#96A8AD] tabular-nums">
                {group.operations.length} endpoints
              </span>
            </div>

            <div className="divide-y divide-[#DDD9D0] dark:divide-[#18323B] border border-[#DDD9D0] dark:border-[#18323B] rounded-md bg-white dark:bg-[#0C2832]">
              {group.operations.map((op) => {
                const isOpen = Boolean(expandedOps[op.slug]);
                return (
                  <div key={op.slug}>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 hover:bg-[#F7F6F3] dark:hover:bg-[#13343F]/50">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleOp(op.slug)}
                        className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                      >
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-[#6B6B66] dark:text-[#96A8AD] shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-[#6B6B66] dark:text-[#96A8AD] shrink-0" />
                        )}
                        <MethodBadge method={op.method} compact />
                        <code className="font-mono text-xs font-medium text-[#2A2A2A] dark:text-[#EFEEEA] truncate">
                          <PathDisplay path={op.path} compact />
                        </code>
                        <span className="text-xs text-[#6B6B66] dark:text-[#96A8AD] truncate hidden sm:inline">
                          {op.summary}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenPreview(op)}
                        className="text-xs font-medium text-[#007C89] dark:text-[#E7B75F] hover:underline shrink-0 cursor-pointer"
                      >
                        View in Preview
                      </button>
                    </div>

                    {isOpen && (
                      <div className="border-t border-[#DDD9D0] dark:border-[#18323B] bg-[#F7F6F3] dark:bg-[#06222C] px-5 py-4 space-y-3 text-xs">
                        <p className="text-[#585854] dark:text-[#96A8AD]">
                          <RichInlineText text={op.description} />
                        </p>
                        {op.parameters.length > 0 && (
                          <div>
                            <h3 className="font-semibold text-[#2A2A2A] dark:text-white mb-1">
                              Parameters
                            </h3>
                            <ul className="space-y-1 font-mono text-[11px] text-[#585854] dark:text-[#96A8AD]">
                              {op.parameters.map((p) => (
                                <li key={`${p.in}-${p.name}`}>
                                  {p.name} ({p.in}) {p.required ? '· required' : ''} —{' '}
                                  <span className="font-sans text-[#585854] dark:text-[#96A8AD]">
                                    <RichInlineText text={p.description ?? ''} />
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {(() => {
                          const preferred = ['200', '201', '202'];
                          const primaryCode =
                            preferred.find((code) => op.responses[code]?.content?.['application/json']?.schema) ||
                            Object.keys(op.responses).find(
                              (code) => op.responses[code]?.content?.['application/json']?.schema
                            );
                          const primarySchema = primaryCode
                            ? op.responses[primaryCode]?.content?.['application/json']?.schema
                            : undefined;
                          if (!primaryCode || !primarySchema) return null;
                          return (
                            <div>
                              <h3 className="font-semibold text-[#2A2A2A] dark:text-white mb-1">
                                {primaryCode} Schema
                              </h3>
                              <SchemaViewer
                                key={`${op.slug}-${emrFilter}-${primaryCode}`}
                                spec={spec}
                                schema={primarySchema}
                                showRequired={false}
                                emrFilter={emrFilter}
                              />
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}

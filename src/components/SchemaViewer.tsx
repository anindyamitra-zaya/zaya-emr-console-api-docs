import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { EmrFilterValue, OpenApiSchema, OpenApiSpec } from '../types/openapi';
import { getRefName, resolveSchema } from '../lib/openapiParser';
import { RichInlineText } from './RichInlineText';

interface SchemaViewerProps {
  spec: OpenApiSpec;
  schema: OpenApiSchema | undefined;
  name?: string;
  required?: boolean;
  showRequired?: boolean;
  emrFilter?: EmrFilterValue;
  depth?: number;
  visitedRefs?: Set<string>;
}

function formatSchemaType(
  resolved: OpenApiSchema,
  spec?: OpenApiSpec,
  emrFilter: EmrFilterValue = 'all'
): string {
  if (resolved.oneOf) return 'oneOf';
  if (resolved.anyOf) return 'anyOf';
  const types = Array.isArray(resolved.type) ? resolved.type : resolved.type ? [resolved.type] : ['object'];
  const isNullable = types.includes('null');
  const nonNullTypes = types.filter((t) => t !== 'null');
  const primary = nonNullTypes[0] ?? 'null';

  if (primary === 'array' && resolved.items) {
    let itemType: string;
    const itemUnion = resolved.items.oneOf ?? resolved.items.anyOf;
    if (resolved.items.$ref) {
      itemType = getRefName(resolved.items.$ref) ?? 'object';
    } else if (itemUnion && spec && emrFilter !== 'all') {
      const matched = itemUnion.filter((variant) => {
        const vResolved = resolveSchema(spec, variant);
        const variantEmrs = variant['x-emrs'] ?? vResolved['x-emrs'];
        return !variantEmrs || variantEmrs.length === 0 || variantEmrs.includes(emrFilter);
      });
      if (matched.length === 1) {
        const single = matched[0];
        const sResolved = resolveSchema(spec, single);
        itemType =
          single.title ||
          sResolved.title ||
          (single.$ref ? getRefName(single.$ref) : undefined) ||
          (Array.isArray(sResolved.type) ? sResolved.type.join(' | ') : sResolved.type ?? 'object');
      } else {
        itemType = resolved.items.oneOf ? 'oneOf' : 'anyOf';
      }
    } else if (resolved.items.oneOf) {
      itemType = 'oneOf';
    } else if (resolved.items.anyOf) {
      itemType = 'anyOf';
    } else if (Array.isArray(resolved.items.type)) {
      itemType = resolved.items.type.join(' | ');
    } else {
      itemType = resolved.items.type ?? 'object';
    }
    const others = nonNullTypes.slice(1);
    const parts = [`array<${itemType}>`, ...others, ...(isNullable ? ['null'] : [])];
    return parts.join(' | ');
  }

  const base = types.join(' | ');
  return resolved.format ? `${base} (${resolved.format})` : base;
}

function formatInlineCodeValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((item) => formatInlineCodeValue(item)).join(', ');
  return JSON.stringify(value);
}

export function SchemaViewer({
  spec,
  schema,
  name,
  required = false,
  showRequired = true,
  emrFilter = 'all',
  depth = 0,
  visitedRefs = new Set(),
}: SchemaViewerProps) {
  const [expanded, setExpanded] = useState(depth < 2);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  if (!schema) return null;

  const isCircular = Boolean(schema.$ref && visitedRefs.has(schema.$ref));
  const nextVisited = new Set(visitedRefs);
  if (schema.$ref) nextVisited.add(schema.$ref);

  const resolved = isCircular
    ? { type: 'object', description: `Circular reference (${getRefName(schema.$ref)})` }
    : resolveSchema(spec, schema, visitedRefs);

  const rawVariants = resolved.oneOf ?? resolved.anyOf;
  const filteredVariants = rawVariants
    ? emrFilter === 'all'
      ? rawVariants
      : (() => {
          const matched = rawVariants.filter((variant) => {
            const vResolved = resolveSchema(spec, variant, nextVisited);
            const variantEmrs = variant['x-emrs'] ?? vResolved['x-emrs'];
            return !variantEmrs || variantEmrs.length === 0 || variantEmrs.includes(emrFilter);
          });
          return matched.length > 0 ? matched : rawVariants;
        })()
    : undefined;

  const showVariantTabs = Boolean(filteredVariants && filteredVariants.length > 1);
  const safeVariantIdx = filteredVariants
    ? Math.min(selectedVariantIdx, filteredVariants.length - 1)
    : 0;
  const activeVariantSchema = filteredVariants
    ? filteredVariants[safeVariantIdx] ?? filteredVariants[0]
    : undefined;
  const effective = activeVariantSchema
    ? resolveSchema(spec, activeVariantSchema, nextVisited)
    : resolved;

  const isUnwrappedSingleVariant = Boolean(filteredVariants && filteredVariants.length === 1);
  const displaySchema = isUnwrappedSingleVariant ? effective : resolved;

  const hasNestedProps = Boolean(
    !isCircular && effective.properties && Object.keys(effective.properties).length > 0
  );
  const hasArrayItems = Boolean(
    !isCircular &&
      (effective.type === 'array' || (Array.isArray(effective.type) && effective.type.includes('array'))) &&
      effective.items
  );
  const isExpandable = hasNestedProps || hasArrayItems || showVariantTabs;

  const requiredSet = new Set(effective.required ?? []);
  const typeLabel = formatSchemaType(displaySchema, spec, emrFilter);
  const allowedValues =
    displaySchema.enum ??
    (displaySchema.items && !displaySchema.items.$ref ? displaySchema.items.enum : undefined);
  const fieldDescription =
    displaySchema.description ||
    resolved.description ||
    (name ? `${name.replace(/_/g, ' ')} (${typeLabel}) field.` : undefined);

  return (
    <div className={depth > 0 ? 'pl-4 border-l border-[#DDD9D0] dark:border-[#18323B]' : ''}>
      <div className="py-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-[14px]">
          {isExpandable && name ? (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 font-mono font-semibold text-[#2A2A2A] dark:text-white hover:text-[#007C89] dark:hover:text-[#E7B75F] cursor-pointer"
            >
              {expanded ? (
                <ChevronDown className="w-4 h-4 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-4 h-4 text-[#6B6B66] dark:text-[#96A8AD]" aria-hidden="true" />
              )}
              <span>{name}</span>
            </button>
          ) : name ? (
            <code className="font-mono font-semibold text-[#2A2A2A] dark:text-white">{name}</code>
          ) : null}

          <span className="font-mono text-[13px] text-[#6B6B66] dark:text-[#96A8AD]">{typeLabel}</span>

          {showRequired && required && (
            <span className="text-[13px] font-medium text-[#B42334] dark:text-[#F07178]">
              Required
            </span>
          )}
          {resolved.nullable && (
            <span className="text-[11.5px] px-1.5 py-0.5 rounded-[4px] bg-[#EAE7DF] text-[#585854] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#96A8AD] dark:border-[#18323B]">
              nullable
            </span>
          )}
          {resolved.deprecated && (
            <span className="text-[11.5px] font-semibold px-1.5 py-0.5 rounded-[4px] bg-[#FCEAD9] text-[#944D11] border border-[#F3CAA5] dark:border-transparent dark:bg-[#4E351A] dark:text-[#F2A65A]">
              deprecated
            </span>
          )}
          {resolved.default !== undefined && (
            <span className="text-[12px] font-mono text-[#585854] dark:text-[#96A8AD]">
              default:{' '}
              <code className="bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]">
                {formatInlineCodeValue(resolved.default)}
              </code>
            </span>
          )}
        </div>

        {fieldDescription && (
          <p className="mt-1.5 text-[14px] text-[#585854] dark:text-[#96A8AD] leading-relaxed">
            <RichInlineText text={fieldDescription} />
          </p>
        )}

        {(resolved.minimum !== undefined ||
          resolved.maximum !== undefined ||
          resolved.minLength !== undefined ||
          resolved.maxLength !== undefined ||
          resolved.pattern) && (
          <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12px] font-mono text-[#6B6B66] dark:text-[#96A8AD]">
            {resolved.minimum !== undefined && <span>min: {resolved.minimum}</span>}
            {resolved.maximum !== undefined && <span>max: {resolved.maximum}</span>}
            {resolved.minLength !== undefined && <span>minLength: {resolved.minLength}</span>}
            {resolved.maxLength !== undefined && <span>maxLength: {resolved.maxLength}</span>}
            {resolved.pattern && <span>pattern: {resolved.pattern}</span>}
          </div>
        )}

        {allowedValues && allowedValues.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-[#585854] dark:text-[#96A8AD]">
            <span className="font-medium text-[#6B6B66] dark:text-[#96A8AD]">Allowed values:</span>
            {allowedValues.map((v) => (
              <code
                key={String(v)}
                className="font-mono text-[12px] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]"
              >
                {String(v)}
              </code>
            ))}
          </div>
        )}
      </div>

      {showVariantTabs && filteredVariants && (
        <div className="mb-2 flex flex-wrap items-center gap-1 p-0.5 bg-[#EAE7DF] border border-[#D4D0C7] dark:bg-[#06222C] dark:border-[#18323B] rounded-md w-fit">
          {filteredVariants.map((variant, idx) => {
            const vResolved = resolveSchema(spec, variant, nextVisited);
            const label =
              variant.title ||
              vResolved.title ||
              getRefName(variant.$ref) ||
              (variant.type === 'null' ? 'null' : typeof variant.type === 'string' ? variant.type : `Variant ${idx + 1}`);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedVariantIdx(idx)}
                className={`px-2.5 py-1 text-[12px] font-medium rounded transition-colors cursor-pointer ${
                  safeVariantIdx === idx
                    ? 'bg-white text-[#007C89] shadow-xs dark:bg-[#0C2832] dark:text-[#E7B75F]'
                    : 'text-[#585854] hover:text-[#2A2A2A] dark:text-[#96A8AD] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {expanded && hasNestedProps && (
        <div className="divide-y divide-[#DDD9D0]/80 dark:divide-[#18323B]">
          {Object.entries(effective.properties ?? {}).map(([propName, propSchema]) => (
            <SchemaViewer
              key={propName}
              spec={spec}
              schema={propSchema}
              name={propName}
              required={requiredSet.has(propName)}
              showRequired={showRequired}
              emrFilter={emrFilter}
              depth={depth + 1}
              visitedRefs={nextVisited}
            />
          ))}
        </div>
      )}

      {expanded && hasArrayItems && effective.items && (
        <div className="mt-1">
          <div className="text-[12px] font-mono text-[#6B6B66] dark:text-[#96A8AD] pl-4 pb-1">items[]</div>
          <SchemaViewer
            spec={spec}
            schema={effective.items}
            showRequired={showRequired}
            emrFilter={emrFilter}
            depth={depth + 1}
            visitedRefs={nextVisited}
          />
        </div>
      )}
    </div>
  );
}

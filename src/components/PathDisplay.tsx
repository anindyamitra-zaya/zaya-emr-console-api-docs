import { Fragment } from 'react';

interface PathDisplayProps {
  path: string;
  compact?: boolean;
  className?: string;
}

const PATH_VAR_PATTERN = /(\{[^}]+\})/g;

export function PathDisplay({ path, compact = false, className = '' }: PathDisplayProps) {
  const parts = path.split(PATH_VAR_PATTERN);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith('{') && part.endsWith('}')) {
          return (
            <span
              key={`${idx}-${part}`}
              className={`inline-flex items-center align-baseline rounded-[4px] border font-mono font-semibold leading-tight bg-[#E5F2F3] text-[#005E68] border-[#BBDDE0] dark:bg-[#2B241A] dark:text-[#E7B75F] dark:border-[#4D3F27] ${
                compact ? 'px-1 py-[0.5px] mx-[1px] text-[0.94em]' : 'px-1.5 py-[1px] mx-[1.5px] text-[0.92em]'
              }`}
            >
              {part}
            </span>
          );
        }
        return <Fragment key={`${idx}-${part}`}>{part}</Fragment>;
      })}
    </span>
  );
}

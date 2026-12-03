import { useMemo } from 'react';
import { CodeLanguage, CodeTokenType, tokenizeCode } from '../lib/codeHighlight';

interface CodeBlockProps {
  code: string;
  language: CodeLanguage;
  maxHeightClass?: string;
  ariaLabel?: string;
}

const TOKEN_CLASSES: Record<CodeTokenType, string> = {
  plain: 'text-[#1E293B] dark:text-[#E2ECEF]',
  key: 'text-[#8250DF] dark:text-[#C594C5]',
  keyLevel2: 'text-[#B4690E] dark:text-[#ECC478]',
  keyLevel3: 'text-[#C93B3B] dark:text-[#E57878]',
  string: 'text-[#2E7D32] dark:text-[#98C87A]',
  number: 'text-[#C25E00] dark:text-[#E09153]',
  boolean: 'text-[#0F766E] font-medium dark:text-[#56C2D6]',
  keyword: 'text-[#B4690E] font-medium dark:text-[#F0C674]',
  function: 'text-[#0969DA] dark:text-[#6EB5FF]',
  flag: 'text-[#475569] dark:text-[#CBD5E1]',
  variable: 'text-[#9A6700] font-medium dark:text-[#F0C674]',
  comment: 'text-[#64748B] italic dark:text-[#6B8690]',
  bracket: 'text-[#0969DA] dark:text-[#6EB5FF]',
  punctuation: 'text-[#64748B] dark:text-[#8DA5AE]',
};

export function CodeBlock({
  code,
  language,
  maxHeightClass = '',
  ariaLabel,
}: CodeBlockProps) {
  const tokenizedLines = useMemo(() => tokenizeCode(code, language), [code, language]);

  return (
    <div
      role={ariaLabel ? 'region' : undefined}
      aria-label={ariaLabel}
      className={`overflow-auto docs-scroll bg-white dark:bg-[#071D26] ${maxHeightClass}`}
    >
      <pre className="py-3 pr-4 font-mono text-[12.5px] leading-[1.65] tabular-nums min-w-max">
        <code>
          {tokenizedLines.map((tokens, lineIdx) => (
            <div
              key={lineIdx}
              className="flex items-start hover:bg-[#F5F8FE] dark:hover:bg-[#0D2B38]/70 px-3"
            >
              <span
                aria-hidden="true"
                className="select-none w-8 pr-3 text-right text-[11.5px] leading-[1.65] text-[#94A3B8] dark:text-[#5B7782] shrink-0"
              >
                {lineIdx + 1}
              </span>
              <span className="whitespace-pre">
                {tokens.length === 0 ? (
                  ' '
                ) : (
                  tokens.map((tok, tokIdx) => (
                    <span key={tokIdx} className={TOKEN_CLASSES[tok.type]}>
                      {tok.text}
                    </span>
                  ))
                )}
              </span>
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}

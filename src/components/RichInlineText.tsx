import { Fragment } from 'react';

interface RichInlineTextProps {
  text: string;
  codeClassName?: string;
}

export function RichInlineText({
  text,
  codeClassName = 'font-mono text-[0.88em] bg-[#EAE7DF] text-[#1F1F1D] border border-[#D4D0C7] dark:bg-[#0C2832] dark:text-[#E7B75F] dark:border-[#18323B] px-1.5 py-0.5 rounded-[4px]',
}: RichInlineTextProps) {
  if (!text) return null;
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
          return (
            <code key={idx} className={codeClassName}>
              {part.slice(1, -1)}
            </code>
          );
        }
        if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
          return (
            <strong key={idx} className="font-semibold text-[#2A2A2A] dark:text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </>
  );
}

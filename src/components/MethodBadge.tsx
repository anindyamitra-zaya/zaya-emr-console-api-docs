import { HttpMethod } from '../types/openapi';

const DEFAULT_BADGE_STYLES: Record<HttpMethod, string> = {
  GET: 'bg-[#E1F3EC] text-[#0D6847] border border-[#B8E2D2] dark:border-transparent dark:bg-[#0C4D36] dark:text-[#4CE0A0]',
  POST: 'bg-[#E2EEFC] text-[#1A5699] border border-[#BED7F7] dark:border-transparent dark:bg-[#1A3D6E] dark:text-[#70B5FF]',
  PUT: 'bg-[#FBF0D9] text-[#855B0E] border border-[#EED6A3] dark:border-transparent dark:bg-[#463718] dark:text-[#F5C76B]',
  PATCH: 'bg-[#FCEAD9] text-[#944D11] border border-[#F3CAA5] dark:border-transparent dark:bg-[#4E351A] dark:text-[#F2A65A]',
  DELETE: 'bg-[#FCE4E7] text-[#9F2433] border border-[#F5BEC5] dark:border-transparent dark:bg-[#4D2028] dark:text-[#F47A88]',
};

const ACTIVE_BADGE_STYLES: Record<HttpMethod, string> = {
  GET: 'bg-[#0D6847] text-white border border-transparent dark:bg-[#137A50] dark:text-white',
  POST: 'bg-[#1A5699] text-white border border-transparent dark:bg-[#255FA8] dark:text-white',
  PUT: 'bg-[#855B0E] text-white border border-transparent dark:bg-[#6A531E] dark:text-white',
  PATCH: 'bg-[#944D11] text-white border border-transparent dark:bg-[#7A4E22] dark:text-white',
  DELETE: 'bg-[#9F2433] text-white border border-transparent dark:bg-[#7D2B38] dark:text-white',
};

interface MethodBadgeProps {
  method: HttpMethod;
  tone?: 'auto' | 'light' | 'dark';
  compact?: boolean;
  active?: boolean;
}

export function MethodBadge({
  method,
  compact = false,
  active = false,
}: MethodBadgeProps) {
  const palette = active ? ACTIVE_BADGE_STYLES[method] : DEFAULT_BADGE_STYLES[method];
  const label = compact && method === 'DELETE' ? 'DEL' : method;

  return (
    <span
      className={`inline-flex items-center justify-center font-mono font-bold uppercase tracking-wider rounded-[4px] shrink-0 whitespace-nowrap ${
        compact ? 'w-11 py-[2px] text-[10.5px]' : 'px-2.5 py-[3px] text-[12px]'
      } ${palette}`}
    >
      {label}
    </span>
  );
}

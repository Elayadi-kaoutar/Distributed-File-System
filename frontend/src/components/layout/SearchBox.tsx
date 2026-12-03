import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  /** Explains what typing does right now (e.g. "Filtering this folder"). */
  scopeHint?: string;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * Raycast-style search: typing filters the current folder instantly; a result row
 * under the field (or Enter) searches every folder on the cluster.
 */
export const SearchBox = forwardRef<HTMLInputElement, SearchBoxProps>(function SearchBox({ value, onChange, onSubmit, scopeHint }, ref) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  useImperativeHandle(ref, () => input.current as HTMLInputElement);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((e.target as HTMLElement)?.tagName ?? '') || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const q = value.trim();
  return (
    <div className="relative w-full max-w-xl">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        ref={input}
        type="text"
        role="searchbox"
        aria-label="Search files"
        placeholder="Search files and folders"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && q) onSubmit(q);
          if (e.key === 'Escape') { if (value) onChange(''); else input.current?.blur(); }
        }}
        className="field h-9 !rounded-[10px] bg-subtle pl-9 pr-16 shadow-none hover:bg-subtle focus:bg-surface"
      />
      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
        {value ? (
          <button onClick={() => { onChange(''); input.current?.focus(); }} aria-label="Clear search" className="focus-ring rounded-md p-1 text-ink-3 hover:bg-line hover:text-ink">
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="hidden rounded-md border border-line-strong bg-surface px-1.5 py-0.5 font-sans text-[11px] font-medium text-ink-3 sm:block">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        )}
      </div>

      {focused && q && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 animate-pop overflow-hidden rounded-xl border border-line bg-surface p-1.5 shadow-pop">
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSubmit(q)}
            className="flex w-full items-center gap-3 rounded-lg bg-accent-soft px-3 py-2.5 text-left"
          >
            <Search className="h-4 w-4 text-accent-ink" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-sm text-ink">Search all folders for <span className="font-medium">“{q}”</span></span>
            <CornerDownLeft className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
          </button>
          {scopeHint && <p className={cn('px-3 pb-1 pt-2 text-xs text-ink-3')}>{scopeHint}</p>}
        </div>
      )}
    </div>
  );
});

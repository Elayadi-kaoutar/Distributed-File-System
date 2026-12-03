import { Folder } from 'lucide-react';
import { iconFor } from '@/lib/fileTypes';
import { cn } from '@/lib/cn';

const TILE = { sm: 'h-8 w-8 rounded-lg', md: 'h-10 w-10 rounded-[10px]', lg: 'h-14 w-14 rounded-xl' };
const GLYPH = { sm: 'h-4 w-4', md: 'h-5 w-5', lg: 'h-7 w-7' };

/** Folders use the accent; files stay neutral so colour carries meaning, not decoration. */
export function FileIcon({ name, isDirectory, size = 'md' }: { name: string; isDirectory: boolean; size?: keyof typeof TILE }) {
  const Icon = isDirectory ? Folder : iconFor(name);
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center',
        TILE[size],
        isDirectory ? 'bg-accent-soft text-accent-ink' : 'bg-subtle text-ink-2',
      )}
      aria-hidden
    >
      <Icon className={cn(GLYPH[size], isDirectory && 'fill-accent/20')} strokeWidth={1.75} />
    </span>
  );
}

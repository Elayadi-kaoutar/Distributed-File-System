import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  className?: string;
}

export function Checkbox({ checked, onChange, label, className }: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
      className={cn(
        'focus-ring flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border transition-colors duration-100',
        checked ? 'border-accent bg-accent text-white' : 'border-line-strong bg-surface text-transparent hover:border-ink-3',
        className,
      )}
    >
      <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
    </button>
  );
}

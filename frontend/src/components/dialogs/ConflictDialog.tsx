import { Copy, Replace } from 'lucide-react';
import type { ConflictPolicy } from '@/api/fileSystem';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { plural } from '@/lib/format';

interface ConflictDialogProps {
  request: { names: string[] } | null;
  onResolve: (policy: ConflictPolicy | null) => void;
}

/** Shown when an upload would overwrite existing files. */
export function ConflictDialog({ request, onResolve }: ConflictDialogProps) {
  const names = request?.names ?? [];
  const single = names.length === 1;
  return (
    <Modal
      open={!!request}
      onClose={() => onResolve(null)}
      title={single ? `“${names[0]}” already exists` : `${plural(names.length, 'file')} already exist`}
      description="Choose what to do with the uploaded files that share a name with existing ones."
      footer={<Button onClick={() => onResolve(null)}>Cancel upload</Button>}
    >
      {!single && (
        <ul className="mb-4 max-h-28 space-y-1 overflow-y-auto rounded-lg border border-line bg-canvas px-3 py-2 text-[13px] text-ink-2">
          {names.map((n) => <li key={n} className="truncate">{n}</li>)}
        </ul>
      )}
      <div className="grid gap-2.5">
        <button
          data-autofocus
          onClick={() => onResolve('keep-both')}
          className="focus-ring flex items-start gap-3 rounded-xl border border-line-strong p-3.5 text-left transition-colors hover:border-accent hover:bg-accent-soft"
        >
          <Copy className="mt-0.5 h-[18px] w-[18px] text-accent-ink" aria-hidden />
          <span>
            <span className="block text-sm font-medium text-ink">Keep both</span>
            <span className="block text-[13px] text-ink-3">Add a number to the new file’s name, e.g. “report (1).pdf”.</span>
          </span>
        </button>
        <button
          onClick={() => onResolve('replace')}
          className="focus-ring flex items-start gap-3 rounded-xl border border-line-strong p-3.5 text-left transition-colors hover:border-bad hover:bg-bad-soft"
        >
          <Replace className="mt-0.5 h-[18px] w-[18px] text-bad" aria-hidden />
          <span>
            <span className="block text-sm font-medium text-ink">Replace existing</span>
            <span className="block text-[13px] text-ink-3">The current version is deleted from the storage servers.</span>
          </span>
        </button>
      </div>
    </Modal>
  );
}

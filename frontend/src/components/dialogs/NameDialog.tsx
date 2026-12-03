import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { describeError } from '@/api/http';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { validateName } from '@/lib/path';

interface NameDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  label: string;
  placeholder?: string;
  submitLabel: string;
  /** Names already present in the folder, for instant duplicate feedback. */
  existingNames?: string[];
  onSubmit: (name: string) => Promise<void>;
  onClose: () => void;
}

export function NameDialog({ open, title, description, label, placeholder, submitLabel, existingNames = [], onSubmit, onClose }: NameDialogProps) {
  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => { if (open) { setValue(''); setTouched(false); setBusy(false); setServerError(null); } }, [open]);

  const name = value.trim();
  const problem = validateName(value) ?? (existingNames.includes(name) ? `“${name}” already exists in this folder.` : null);
  // Validate live as soon as something is typed; only nag about an empty field after interaction.
  const shown = serverError ?? (touched || value.length > 0 ? problem : null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem) return;
    setBusy(true);
    setServerError(null);
    try {
      await onSubmit(name);
      onClose();
    } catch (err) {
      setServerError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} description={description} locked={busy}>
      <form onSubmit={submit} noValidate>
        <label htmlFor="name-input" className="mb-1.5 block text-[13px] font-medium text-ink-2">{label}</label>
        <input
          id="name-input"
          data-autofocus
          value={value}
          onChange={(e) => { setValue(e.target.value); setServerError(null); }}
          onBlur={() => setTouched(true)}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!shown}
          aria-describedby="name-error"
          className={`field ${shown ? 'border-bad focus:border-bad focus:ring-bad/15' : ''}`}
        />
        <p id="name-error" role={shown ? 'alert' : undefined} className="mt-2 min-h-[18px] text-[13px] text-bad">{shown}</p>
        <div className="-mx-5 -mb-4 mt-2 flex flex-col-reverse gap-2 border-t border-line bg-canvas/60 px-5 py-3.5 sm:flex-row sm:justify-end">
          <Button type="button" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>{submitLabel}</Button>
        </div>
      </form>
    </Modal>
  );
}

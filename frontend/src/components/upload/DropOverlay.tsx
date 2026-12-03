import { useEffect, useRef, useState } from 'react';
import { UploadArt } from '@/components/ui/Illustrations';
import { itemsFromDataTransfer, type UploadItem } from '@/lib/dropItems';

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

/**
 * Window-wide drop target. Always swallows file drops (so the browser never navigates
 * away), but only uploads when a destination folder exists.
 */
export function DropOverlay({ targetLabel, onItems }: { targetLabel: string | null; onItems: (items: UploadItem[]) => void }) {
  const [visible, setVisible] = useState(false);
  const depth = useRef(0);
  const cb = useRef({ targetLabel, onItems });
  cb.current = { targetLabel, onItems };

  useEffect(() => {
    const enter = (e: DragEvent) => { if (!hasFiles(e)) return; e.preventDefault(); depth.current++; setVisible(!!cb.current.targetLabel); };
    const over = (e: DragEvent) => { if (hasFiles(e)) e.preventDefault(); };
    const leave = (e: DragEvent) => { if (!hasFiles(e)) return; if (--depth.current <= 0) { depth.current = 0; setVisible(false); } };
    const drop = async (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault(); depth.current = 0; setVisible(false);
      if (!cb.current.targetLabel || !e.dataTransfer) return;
      cb.current.onItems(await itemsFromDataTransfer(e.dataTransfer));
    };
    window.addEventListener('dragenter', enter); window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragover', over); window.removeEventListener('dragleave', leave); window.removeEventListener('drop', drop); };
  }, []);

  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[55] bg-canvas/70 p-3 backdrop-blur-sm animate-fade" aria-hidden>
      <div className="flex h-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-accent bg-accent-soft/70">
        <UploadArt />
        <p className="mt-4 text-base font-semibold text-ink">Drop to upload</p>
        <p className="mt-1 text-sm text-ink-3">Files and folders will be saved to {targetLabel}</p>
      </div>
    </div>
  );
}

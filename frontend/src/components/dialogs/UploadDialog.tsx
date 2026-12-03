import { useRef, useState } from 'react';
import { FileUp, FolderUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { UploadArt } from '@/components/ui/Illustrations';
import { Modal } from '@/components/ui/Modal';
import { cn } from '@/lib/cn';
import { itemsFromDataTransfer, itemsFromFileList, type UploadItem } from '@/lib/dropItems';

interface UploadDialogProps {
  open: boolean;
  targetPath: string;
  onClose: () => void;
  onItems: (items: UploadItem[]) => void;
}

export function UploadDialog({ open, targetPath, onClose, onItems }: UploadDialogProps) {
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  const deliver = (items: UploadItem[]) => { if (items.length) { onItems(items); onClose(); } };

  return (
    <Modal open={open} onClose={onClose} title="Upload" description={<>Files will be saved to <span className="font-medium text-ink-2">{targetPath}</span>.</>} size="lg">
      <div
        data-dropzone
        onDragEnter={(e) => { e.preventDefault(); e.stopPropagation(); depth.current++; setOver(true); }}
        onDragLeave={(e) => { e.stopPropagation(); if (--depth.current <= 0) { depth.current = 0; setOver(false); } }}
        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onDrop={async (e) => {
          e.preventDefault(); e.stopPropagation(); depth.current = 0; setOver(false);
          deliver(await itemsFromDataTransfer(e.dataTransfer));
        }}
        className={cn(
          'flex flex-col items-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors duration-150',
          over ? 'border-accent bg-accent-soft' : 'border-line-strong bg-canvas/50',
        )}
      >
        <UploadArt />
        <p className="mt-4 text-sm font-medium text-ink">{over ? 'Release to upload' : 'Drag files or folders here'}</p>
        <p className="mt-1 text-[13px] text-ink-3">or choose them from your computer</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2.5">
          <Button variant="primary" icon={<FileUp className="h-4 w-4" />} onClick={() => filesInput.current?.click()} data-autofocus>Choose files</Button>
          <Button icon={<FolderUp className="h-4 w-4" />} onClick={() => folderInput.current?.click()}>Choose folder</Button>
        </div>
        <input ref={filesInput} type="file" multiple hidden onChange={(e) => { deliver(itemsFromFileList(e.target.files)); e.target.value = ''; }} />
        <input
          ref={folderInput} type="file" hidden
          {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
          onChange={(e) => { deliver(itemsFromFileList(e.target.files)); e.target.value = ''; }}
        />
      </div>
    </Modal>
  );
}

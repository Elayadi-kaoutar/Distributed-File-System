import { useEffect, useState } from 'react';
import { Download, Eye, X } from 'lucide-react';
import { fetchFileMeta, readFile, saveBlob, type FsEntry } from '@/api/fileSystem';
import { describeError } from '@/api/http';
import { Button, IconButton } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { FileIcon } from '@/components/files/FileIcon';
import { formatBytes } from '@/lib/format';
import { isAbort } from '@/lib/async';
import { mimeOf, PREVIEW_LIMIT, previewKindOf, typeLabel, type PreviewKind } from '@/lib/fileTypes';

type State =
  | { phase: 'loading'; progress?: number }
  | { phase: 'ready'; kind: PreviewKind; url?: string; text?: string }
  | { phase: 'unavailable'; reason: 'unsupported' | 'too-large' }
  | { phase: 'error'; message: string };

interface PreviewDialogProps {
  entry: FsEntry | null;
  onClose: () => void;
}

export function PreviewDialog({ entry, onClose }: PreviewDialogProps) {
  const [state, setState] = useState<State>({ phase: 'loading' });
  const [info, setInfo] = useState<{ size?: number; server?: string }>({});
  const [blob, setBlob] = useState<Blob | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!entry) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    setState({ phase: 'loading' });
    setInfo({});
    setBlob(null);

    (async () => {
      try {
        const kind = previewKindOf(entry.name);
        const meta = await fetchFileMeta(entry.path, controller.signal);
        setInfo({ size: meta.size, server: meta.server });
        if (!kind) return setState({ phase: 'unavailable', reason: 'unsupported' });
        if (meta.size > PREVIEW_LIMIT[kind]) return setState({ phase: 'unavailable', reason: 'too-large' });

        const content = await readFile(entry.path, {
          signal: controller.signal,
          onProgress: (read, total) => setState({ phase: 'loading', progress: total ? read / total : 1 }),
        });
        setInfo({ size: content.size, server: content.server });
        const typed = new Blob([content.blob], { type: mimeOf(entry.name) });
        setBlob(typed);
        if (kind === 'text') {
          let text = await typed.text();
          if (/\.json$/i.test(entry.name)) { try { text = JSON.stringify(JSON.parse(text), null, 2); } catch { /* show raw */ } }
          setState({ phase: 'ready', kind, text });
        } else {
          objectUrl = URL.createObjectURL(typed);
          setState({ phase: 'ready', kind, url: objectUrl });
        }
      } catch (e) {
        if (!isAbort(e)) setState({ phase: 'error', message: describeError(e) });
      }
    })();

    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [entry]);

  const download = async () => {
    if (!entry) return;
    setDownloading(true);
    try {
      saveBlob(blob ?? (await readFile(entry.path)).blob, entry.name);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal open={!!entry} onClose={onClose} size="xl" bare>
      {entry && (
        <div className="flex max-h-[92vh] flex-col">
          <header className="flex items-center gap-3 border-b border-line px-4 py-3 sm:px-5">
            <FileIcon name={entry.name} isDirectory={false} size="sm" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-semibold text-ink">{entry.name}</h2>
              <p className="truncate text-xs text-ink-3">
                {typeLabel(entry.name, false)}
                {info.size != null && ` · ${formatBytes(info.size)}`}
                {info.server && ` · stored on ${info.server}`}
              </p>
            </div>
            <Button variant="primary" size="sm" icon={<Download className="h-4 w-4" />} onClick={download} loading={downloading} className="hidden sm:inline-flex">Download</Button>
            <IconButton label="Download" onClick={download} className="sm:hidden"><Download className="h-4 w-4" /></IconButton>
            <IconButton label="Close preview" onClick={onClose}><X className="h-[18px] w-[18px]" /></IconButton>
          </header>

          <div className="flex min-h-[320px] flex-1 items-center justify-center overflow-auto bg-canvas">
            {state.phase === 'loading' && (
              <div className="w-64 text-center" role="status">
                <p className="mb-3 text-sm text-ink-3">{state.progress == null ? 'Locating file…' : `Reading from storage · ${Math.round(state.progress * 100)}%`}</p>
                <ProgressBar value={state.progress} />
              </div>
            )}
            {state.phase === 'error' && (
              <div className="px-6 text-center" role="alert">
                <p className="text-sm font-medium text-ink">Couldn’t open this file</p>
                <p className="mt-1 text-sm text-ink-3">{state.message}</p>
              </div>
            )}
            {state.phase === 'unavailable' && (
              <div className="flex flex-col items-center px-6 py-10 text-center">
                <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-subtle text-ink-3"><Eye className="h-6 w-6" aria-hidden /></span>
                <p className="text-sm font-medium text-ink">{state.reason === 'too-large' ? 'This file is too large to preview' : 'No preview available for this file type'}</p>
                <p className="mt-1 max-w-xs text-sm text-ink-3">Download it to open it on your computer.</p>
                <Button variant="primary" className="mt-5" icon={<Download className="h-4 w-4" />} onClick={download} loading={downloading}>Download {info.size != null && `(${formatBytes(info.size)})`}</Button>
              </div>
            )}
            {state.phase === 'ready' && state.kind === 'image' && <img src={state.url} alt={entry.name} className="max-h-[72vh] max-w-full object-contain p-4" />}
            {state.phase === 'ready' && state.kind === 'video' && <video src={state.url} controls className="max-h-[72vh] w-full bg-black" />}
            {state.phase === 'ready' && state.kind === 'audio' && <audio src={state.url} controls className="w-full max-w-lg p-6" />}
            {state.phase === 'ready' && state.kind === 'pdf' && <iframe src={state.url} title={entry.name} className="h-[72vh] w-full border-0 bg-white" />}
            {state.phase === 'ready' && state.kind === 'text' && (
              state.text
                ? <pre className="max-h-[72vh] w-full flex-1 self-start overflow-auto whitespace-pre p-5 font-mono text-[12.5px] leading-relaxed text-ink-2">{state.text}</pre>
                : <p className="text-sm text-ink-3">This file is empty.</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

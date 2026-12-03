import { useRef } from 'react';
import { itemsFromFileList, type UploadItem } from '@/lib/dropItems';

/** Hidden native inputs behind "Upload files" / "Upload folder" menu items. */
export function useFilePickers(onItems: (items: UploadItem[]) => void) {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const handle = (e: React.ChangeEvent<HTMLInputElement>) => { onItems(itemsFromFileList(e.target.files)); e.target.value = ''; };
  const inputs = (
    <>
      <input ref={files} type="file" multiple hidden onChange={handle} />
      <input ref={folder} type="file" hidden {...({ webkitdirectory: '', directory: '' } as Record<string, string>)} onChange={handle} />
    </>
  );
  return { openFiles: () => files.current?.click(), openFolder: () => folder.current?.click(), inputs };
}

/** A file picked or dropped by the user, with its path relative to the upload target. */
export interface UploadItem {
  file: File;
  /** "a.txt" or "photos/2024/a.jpg" (folders are preserved). */
  relativePath: string;
}

/** Items from <input type=file multiple> or <input webkitdirectory>. */
export function itemsFromFileList(list: FileList | null): UploadItem[] {
  return Array.from(list ?? []).map((file) => ({
    file,
    relativePath: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
}

type FsEntry = FileSystemEntry;

const readEntries = (reader: FileSystemDirectoryReader) =>
  new Promise<FsEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));

async function walk(entry: FsEntry, prefix: string, out: UploadItem[]) {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
    out.push({ file, relativePath: prefix + entry.name });
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) { // readEntries returns batches until it yields an empty array
      const batch = await readEntries(reader);
      if (!batch.length) break;
      for (const child of batch) await walk(child, `${prefix}${entry.name}/`, out);
    }
  }
}

/** Expands dropped folders recursively; falls back to the flat file list. */
export async function itemsFromDataTransfer(dt: DataTransfer): Promise<UploadItem[]> {
  const entries = Array.from(dt.items ?? [])
    .map((i) => (i.kind === 'file' ? i.webkitGetAsEntry?.() ?? null : null))
    .filter((e): e is FsEntry => e !== null);
  if (!entries.length) return itemsFromFileList(dt.files);
  const out: UploadItem[] = [];
  for (const entry of entries) await walk(entry, '', out);
  return out;
}

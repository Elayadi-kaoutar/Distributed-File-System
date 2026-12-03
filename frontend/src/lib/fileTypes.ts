import {
  File, FileArchive, FileAudio, FileCode, FileImage, FileJson, FileSpreadsheet,
  FileText, FileType, FileVideo, Presentation, type LucideIcon,
} from 'lucide-react';

export type FileKind =
  | 'image' | 'video' | 'audio' | 'pdf' | 'archive' | 'code' | 'json'
  | 'text' | 'sheet' | 'doc' | 'slides' | 'other';

const BY_EXT: Record<FileKind, string[]> = {
  image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'],
  video: ['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'ogv'],
  audio: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'oga'],
  pdf: ['pdf'],
  archive: ['zip', 'tar', 'gz', 'tgz', 'rar', '7z', 'jar', 'bz2'],
  code: ['js', 'jsx', 'ts', 'tsx', 'java', 'py', 'c', 'h', 'cpp', 'cs', 'go', 'rs', 'rb', 'php', 'sh', 'html', 'css', 'xml', 'yml', 'yaml', 'sql', 'kt', 'swift', 'make', 'mk'],
  json: ['json'],
  text: ['txt', 'md', 'log', 'ini', 'cfg', 'conf', 'readme', 'rtf'],
  sheet: ['csv', 'tsv', 'xls', 'xlsx', 'ods'],
  doc: ['doc', 'docx', 'odt', 'pages'],
  slides: ['ppt', 'pptx', 'odp', 'key'],
  other: [],
};

const EXT_TO_KIND = new Map<string, FileKind>(
  (Object.entries(BY_EXT) as [FileKind, string[]][]).flatMap(([kind, exts]) => exts.map((e) => [e, kind] as const)),
);

const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', bmp: 'image/bmp', ico: 'image/x-icon', avif: 'image/avif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4', ogv: 'video/ogg',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', aac: 'audio/aac',
  pdf: 'application/pdf', json: 'application/json', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv',
};

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function kindOf(name: string): FileKind {
  return EXT_TO_KIND.get(extensionOf(name)) ?? 'other';
}

export function mimeOf(name: string): string {
  return MIME[extensionOf(name)] ?? 'application/octet-stream';
}

const ICONS: Record<FileKind, LucideIcon> = {
  image: FileImage, video: FileVideo, audio: FileAudio, pdf: FileType, archive: FileArchive,
  code: FileCode, json: FileJson, text: FileText, sheet: FileSpreadsheet, doc: FileText,
  slides: Presentation, other: File,
};
export const iconFor = (name: string): LucideIcon => ICONS[kindOf(name)];

const LABELS: Record<FileKind, string> = {
  image: 'Image', video: 'Video', audio: 'Audio', pdf: 'PDF document', archive: 'Archive', code: 'Source code',
  json: 'JSON', text: 'Text', sheet: 'Spreadsheet', doc: 'Document', slides: 'Presentation', other: 'File',
};
export function typeLabel(name: string, isDirectory: boolean): string {
  if (isDirectory) return 'Folder';
  const ext = extensionOf(name);
  const kind = kindOf(name);
  return kind === 'other' ? (ext ? `${ext.toUpperCase()} file` : 'File') : LABELS[kind];
}

export type PreviewKind = 'image' | 'video' | 'audio' | 'pdf' | 'text';

/** How (and whether) a file can be previewed in the browser. */
export function previewKindOf(name: string): PreviewKind | null {
  const kind = kindOf(name);
  if (kind === 'image' || kind === 'video' || kind === 'audio' || kind === 'pdf') return kind;
  if (kind === 'text' || kind === 'code' || kind === 'json' || kind === 'sheet') return 'text';
  // Extension-less files (README, Makefile, LICENSE…) are almost always plain text.
  if (kind === 'other' && extensionOf(name) === '') return 'text';
  return null;
}

/** Largest file (bytes) we will fetch just to preview it. Reads go through JSON/Base64. */
export const PREVIEW_LIMIT: Record<PreviewKind, number> = {
  text: 2 * 1024 * 1024,
  image: 25 * 1024 * 1024,
  pdf: 40 * 1024 * 1024,
  audio: 60 * 1024 * 1024,
  video: 80 * 1024 * 1024,
};

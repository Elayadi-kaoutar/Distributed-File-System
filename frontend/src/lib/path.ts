/** Helpers for DFS paths: absolute, '/'-separated, no ':' and no '..' components. */

export const ROOT = '/';

export function normalize(path: string): string {
  const parts = path.split('/').filter(Boolean);
  return '/' + parts.join('/');
}

export function segments(path: string): string[] {
  return path.split('/').filter(Boolean);
}

export function join(dir: string, name: string): string {
  return normalize(`${dir}/${name}`);
}

export function parentOf(path: string): string {
  const parts = segments(path);
  parts.pop();
  return '/' + parts.join('/');
}

export function basename(path: string): string {
  const parts = segments(path);
  return parts[parts.length - 1] ?? '';
}

/** Returns an error message, or null if the name is acceptable to the naming server. */
export function validateName(raw: string): string | null {
  const name = raw.trim();
  if (!name) return 'Enter a name.';
  if (name.length > 255) return 'Names can be at most 255 characters.';
  if (name === '.' || name === '..') return 'That name is reserved.';
  if (name.includes('/')) return 'Names cannot contain “/”.';
  if (name.includes(':')) return 'Names cannot contain “:”.';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(name)) return 'Names cannot contain control characters.';
  return null;
}

export function splitExtension(name: string): { stem: string; ext: string } {
  const dot = name.lastIndexOf('.');
  if (dot <= 0) return { stem: name, ext: '' };
  return { stem: name.slice(0, dot), ext: name.slice(dot) };
}

/** "report.pdf" → "report (2).pdf" */
export function numberedName(name: string, n: number): string {
  const { stem, ext } = splitExtension(name);
  return `${stem} (${n})${ext}`;
}

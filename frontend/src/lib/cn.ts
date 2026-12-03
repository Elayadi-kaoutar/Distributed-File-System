export type ClassValue = string | false | null | undefined | 0;

/** Tiny className joiner (no Tailwind merge needed: components own their classes). */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ');
}

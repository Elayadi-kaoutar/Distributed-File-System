#!/usr/bin/env node
/**
 * Fails (exit 1) if code in src/ starts keeping tokens or other credentials in the browser.
 *
 * The user token lives in an HttpOnly cookie managed by server/proxy.mjs, so JavaScript must never
 * see it. Storage tokens (60 s, one path) only exist in memory and travel in an Authorization header.
 *
 * Rules:
 *   1. sessionStorage, indexedDB, document.cookie and cookieStore are not used anywhere in src/.
 *   2. localStorage is only used in ALLOWED_FILES (theme and view preferences).
 *   3. In any file that touches localStorage or usePersistedState, no string literal looks like a
 *      credential (token, jwt, bearer, secret, password, credential, session, auth).
 *
 * Usage: npm run check:token-storage
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../src', import.meta.url));
const ALLOWED_FILES = new Set(['hooks/useTheme.ts', 'hooks/usePersistedState.ts']);
const FORBIDDEN_ANYWHERE = [
  [/\bsessionStorage\b/, 'sessionStorage'],
  [/\bindexedDB\b/, 'indexedDB'],
  [/\bdocument\s*\.\s*cookie\b/, 'document.cookie'],
  [/\bcookieStore\b/, 'cookieStore'],
];
const CREDENTIAL_WORDS = /token|jwt|bearer|secret|passw|credential|session|auth/i;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (/\.(ts|tsx)$/.test(name)) yield full;
  }
}

/** Blanks out comments, keeping line numbers, so that prose does not trigger the rules. */
function stripComments(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const problems = [];
for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file).split(sep).join('/');
  const lines = stripComments(readFileSync(file, 'utf8')).split(/\r?\n/);
  const touchesStorage = lines.some((l) => /\blocalStorage\b|\busePersistedState\b/.test(l));

  lines.forEach((line, i) => {
    const at = `src/${rel}:${i + 1}`;
    for (const [re, label] of FORBIDDEN_ANYWHERE) {
      if (re.test(line)) problems.push(`${at}  ${label} is not allowed (the token must stay in the HttpOnly cookie)`);
    }
    if (/\blocalStorage\b/.test(line) && !ALLOWED_FILES.has(rel)) {
      problems.push(`${at}  localStorage is only allowed in ${[...ALLOWED_FILES].join(', ')}`);
    }
    if (touchesStorage) {
      for (const m of line.matchAll(/(['"`])((?:\\.|(?!\1).)*)\1/g)) {
        if (CREDENTIAL_WORDS.test(m[2])) problems.push(`${at}  credential-like string ${m[0]} in a file that writes to browser storage`);
      }
    }
  });
}

if (problems.length) {
  console.error('check:token-storage FAILED\n' + problems.map((p) => '  ' + p).join('\n'));
  process.exit(1);
}
console.log('check:token-storage OK: no token-like data is stored in the browser.');

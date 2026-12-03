/**
 * Line illustrations drawn with theme tokens, so they follow light/dark automatically.
 * Stroke = line-strong, fills = surface/subtle, single accent highlight.
 */
const common = { viewBox: '0 0 200 140', fill: 'none', width: 200, height: 140, 'aria-hidden': true } as const;
const stroke = 'rgb(var(--line-strong))';
const surface = 'rgb(var(--surface))';
const subtle = 'rgb(var(--subtle))';
const accent = 'rgb(var(--accent))';
const accentSoft = 'rgb(var(--accent-soft))';

export function EmptyFolderArt() {
  return (
    <svg {...common}>
      <ellipse cx="100" cy="124" rx="62" ry="6" fill={subtle} />
      <path d="M34 48c0-5 4-9 9-9h31l11 12h72c5 0 9 4 9 9v53c0 5-4 9-9 9H43c-5 0-9-4-9-9V48z" fill={accentSoft} stroke={stroke} strokeWidth="1.5" />
      <rect x="46" y="58" width="108" height="56" rx="8" fill={surface} stroke={stroke} strokeWidth="1.5" />
      <path d="M46 74h108" stroke={stroke} strokeWidth="1.5" />
      <rect x="58" y="88" width="46" height="5" rx="2.5" fill={subtle} />
      <rect x="58" y="99" width="28" height="5" rx="2.5" fill={subtle} />
      <circle cx="136" cy="96" r="12" fill={accent} />
      <path d="M136 90v12M130 96h12" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function NoResultsArt() {
  return (
    <svg {...common}>
      <ellipse cx="100" cy="124" rx="56" ry="6" fill={subtle} />
      <rect x="42" y="26" width="86" height="88" rx="10" fill={surface} stroke={stroke} strokeWidth="1.5" />
      <rect x="56" y="42" width="40" height="5" rx="2.5" fill={subtle} />
      <rect x="56" y="55" width="58" height="5" rx="2.5" fill={subtle} />
      <rect x="56" y="68" width="30" height="5" rx="2.5" fill={subtle} />
      <circle cx="132" cy="84" r="26" fill={accentSoft} stroke={accent} strokeWidth="2.5" />
      <path d="M151 103l16 16" stroke={accent} strokeWidth="5" strokeLinecap="round" />
      <path d="M123 84h18" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function OfflineArt() {
  return (
    <svg {...common}>
      <ellipse cx="100" cy="126" rx="60" ry="5" fill={subtle} />
      <rect x="52" y="22" width="96" height="30" rx="8" fill={surface} stroke={stroke} strokeWidth="1.5" />
      <rect x="52" y="58" width="96" height="30" rx="8" fill={surface} stroke={stroke} strokeWidth="1.5" />
      <circle cx="68" cy="37" r="4" fill={stroke} />
      <circle cx="68" cy="73" r="4" fill={stroke} />
      <rect x="82" y="34" width="40" height="5" rx="2.5" fill={subtle} />
      <rect x="82" y="70" width="28" height="5" rx="2.5" fill={subtle} />
      <path d="M100 88v14" stroke={stroke} strokeWidth="1.5" strokeDasharray="3 4" />
      <circle cx="100" cy="108" r="14" fill={accentSoft} stroke={accent} strokeWidth="2" />
      <path d="M94 102l12 12M106 102l-12 12" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function UploadArt() {
  return (
    <svg viewBox="0 0 120 84" fill="none" width="120" height="84" aria-hidden>
      <rect x="14" y="30" width="38" height="46" rx="6" fill={surface} stroke={stroke} strokeWidth="1.5" transform="rotate(-8 33 53)" />
      <rect x="68" y="30" width="38" height="46" rx="6" fill={surface} stroke={stroke} strokeWidth="1.5" transform="rotate(8 87 53)" />
      <rect x="40" y="20" width="40" height="52" rx="7" fill={accentSoft} stroke={accent} strokeWidth="2" />
      <path d="M60 58V36m0 0l-8 8m8-8l8 8" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

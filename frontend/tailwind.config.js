/** Semantic colour tokens live in src/index.css as RGB channels so that both
 *  themes share one set of component classes and opacity modifiers still work. */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: token('canvas'),
        surface: token('surface'),
        subtle: token('subtle'),
        line: token('line'),
        'line-strong': token('line-strong'),
        ink: token('ink'),
        'ink-2': token('ink-2'),
        'ink-3': token('ink-3'),
        accent: token('accent'),
        'accent-hover': token('accent-hover'),
        'accent-soft': token('accent-soft'),
        'accent-ink': token('accent-ink'),
        ok: token('ok'),
        'ok-soft': token('ok-soft'),
        bad: token('bad'),
        'bad-soft': token('bad-soft'),
        warn: token('warn'),
        'warn-soft': token('warn-soft'),
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px rgb(var(--shadow) / 0.04)',
        lift: '0 1px 2px rgb(var(--shadow) / 0.05), 0 10px 28px -10px rgb(var(--shadow) / 0.16)',
        pop: '0 2px 4px rgb(var(--shadow) / 0.06), 0 16px 40px -8px rgb(var(--shadow) / 0.22)',
      },
      keyframes: {
        pop: { from: { opacity: 0, transform: 'translateY(6px) scale(.97)' }, to: { opacity: 1, transform: 'none' } },
        fade: { from: { opacity: 0 }, to: { opacity: 1 } },
        'slide-in': { from: { opacity: 0, transform: 'translateX(16px)' }, to: { opacity: 1, transform: 'none' } },
        'slide-up': { from: { opacity: 0, transform: 'translateY(12px)' }, to: { opacity: 1, transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        indeterminate: { '0%': { transform: 'translateX(-100%)' }, '100%': { transform: 'translateX(250%)' } },
      },
      animation: {
        pop: 'pop .16s cubic-bezier(.2,.8,.2,1)',
        fade: 'fade .15s ease-out',
        'slide-in': 'slide-in .22s cubic-bezier(.2,.8,.2,1)',
        'slide-up': 'slide-up .22s cubic-bezier(.2,.8,.2,1)',
        indeterminate: 'indeterminate 1.3s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

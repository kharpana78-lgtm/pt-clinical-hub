/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        panel: 'var(--panel)',
        ink: 'var(--ink)',
        inksoft: 'var(--ink-soft)',
        muted: 'var(--muted)',
        line: 'var(--line)',
        accent: 'var(--accent)',
        accentink: 'var(--accent-ink)',
        accentsoft: 'var(--accent-soft)',
        warn: 'var(--warn)',
        warnsoft: 'var(--warn-soft)',
        ok: 'var(--ok)',
        oksoft: 'var(--ok-soft)',
        bad: 'var(--bad)',
        badsoft: 'var(--bad-soft)',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', '"Segoe UI"', '"Noto Sans"', '"Noto Sans Arabic"', '"Geeza Pro"', 'Tahoma', 'sans-serif'],
      },
      borderRadius: { xl2: '1.1rem' },
    },
  },
  plugins: [],
}

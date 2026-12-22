/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/**/*.html', './src/**/*.js', './src/**/*.jsx'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'monospace']
      },
      colors: {
        qg: {
          text: 'var(--qg-text)',
          brand: 'var(--qg-brand)',
          action: 'var(--qg-action)',
          actionHover: 'var(--qg-action-hover)',
          muted: 'var(--qg-muted)',
          border: 'var(--qg-border)',
          header: 'var(--qg-chrome)',
          surface: 'var(--qg-surface)',
          rowHover: 'var(--qg-surface-hover)',
          rowSelected: 'var(--qg-selected)',
          activeBg: 'var(--qg-success-surface)',
          activeText: 'var(--qg-success)',
          pendingBg: 'var(--qg-warning-surface)',
          pendingText: 'var(--qg-warning)',
          expiredBg: 'var(--qg-error-surface)',
          expiredText: 'var(--qg-error)'
        }
      }
    }
  },
  plugins: []
};

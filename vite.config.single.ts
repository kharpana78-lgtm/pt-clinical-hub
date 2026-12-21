import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

/**
 * Self-contained build: one index.html with all JS and CSS inlined, usable from
 * a file:// URL on an iPad with no server.
 *
 * The CSP lists the exact API hosts the app talks to. No 'unsafe-eval'.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  'connect-src https://www.ebi.ac.uk https://eutils.ncbi.nlm.nih.gov',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

export default defineConfig({
  base: './',
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: 'inject-csp',
      transformIndexHtml(html: string) {
        return html.replace(
          '</head>',
          `    <meta http-equiv="Content-Security-Policy" content="${CSP}" />\n  </head>`,
        )
      },
    },
  ],
  build: {
    outDir: 'dist-single',
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    target: 'es2019',
  },
})

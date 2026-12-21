import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/security/**/*.test.ts'],
    environmentMatchGlobs: [['tests/security/sanitize.test.ts', 'jsdom']],
    reporters: 'default',
  },
})

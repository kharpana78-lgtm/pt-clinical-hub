import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  // src/backend is the optional backend module: it has its own strict
  // tsconfig (tsconfig.backend.json) and its own runtime test suite.
  { ignores: ['dist', 'dist-single', 'node_modules', 'coverage', 'docs', 'site', 'public', 'src/backend', 'src/security', 'src/server', 'functions', 'tests', '.test-build'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['tests/**/*.mjs'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['*.config.{js,ts}', 'scripts/**/*.mjs', 'dev-tools/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, fetch: 'readonly', WebSocket: 'readonly', Buffer: 'readonly' } },
  },
)

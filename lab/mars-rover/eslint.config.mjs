// Lint gate for this prototype only (no root config in the repo): undefined names and unused
// variables. It is the cheapest check there is for code that no browser has run yet.
// Run: npx eslint@9 -c eslint.config.mjs .
const names = (list) => Object.fromEntries(list.map((n) => [n, 'readonly']));

export default [
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: names([
        'window', 'document', 'performance', 'requestAnimationFrame', 'localStorage', 'Audio', 'fetch',
        'URL', 'setTimeout', 'clearTimeout', 'console', 'navigator', 'location', 'structuredClone',
      ]),
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'none' }],
    },
  },
];

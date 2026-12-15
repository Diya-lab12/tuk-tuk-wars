import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'dev-dist/', 'node_modules/'] },
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      ...js.configs.recommended.rules,
      // the game code is kept as it was written in the artifact; only real errors are enforced here
      'no-unused-vars': 'off', 'no-empty': 'off', 'no-cond-assign': 'off', 'no-sparse-arrays': 'off',
      'no-fallthrough': 'off', 'no-case-declarations': 'off', 'no-useless-escape': 'off', 'no-control-regex': 'off',
      'no-unused-private-class-members': 'off', 'no-useless-assignment': 'off', 'preserve-caught-error': 'off',
    },
  },
  {
    files: ['api/**/*.js', 'tests/**/*.js', '*.config.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } },
    rules: { ...js.configs.recommended.rules, 'no-control-regex': 'off' },
  },
];

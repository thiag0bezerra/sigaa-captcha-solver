import js from '@eslint/js';
import { type Config, defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier/flat';
import importX from 'eslint-plugin-import-x';
import nodePlugin from 'eslint-plugin-n';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import noComments from './lint/no-comments.ts';

const config: Config[] = defineConfig(
  { ignores: ['node_modules/**'] },
  {
    extends: [
      js.configs.all,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      unicorn.configs.all,
      importX.flatConfigs.recommended,
      nodePlugin.configs['flat/recommended-module'],
      prettier,
    ],
    files: ['**/*.ts'],
    languageOptions: {
      ecmaVersion: 2024,
      globals: globals.node,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      sourceType: 'module',
    },
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
    plugins: { project: noComments },
    rules: {
      '@typescript-eslint/init-declarations': 'error',
      '@typescript-eslint/max-params': ['error', { max: 3 }],
      '@typescript-eslint/no-magic-numbers': ['error', { enforceConst: true, ignore: [0, 1] }],
      '@typescript-eslint/prefer-readonly-parameter-types': [
        'error',
        {
          allow: [
            { from: 'package', name: 'Page', package: 'playwright-core' },
            { from: 'package', name: 'RuleContext', package: 'eslint' },
          ],
          ignoreInferredTypes: true,
        },
      ],
      'func-style': ['error', 'declaration'],
      'init-declarations': 'off',
      'max-params': 'off',
      'max-statements': ['error', { max: 10 }],
      'no-magic-numbers': 'off',
      'no-ternary': 'off',
      'one-var': ['error', 'never'],
      'project/no-comments': 'error',
      'sort-imports': ['error', { ignoreCase: true, ignoreDeclarationSort: true }],
      'unicorn/prefer-uint8array-base64': 'off',
      'unicorn/prefer-uint8array-hex': 'off',
    },
    settings: {
      'import-x/extensions': ['.ts'],
      'import-x/parsers': { '@typescript-eslint/parser': ['.ts'] },
      'import-x/resolver-next': [
        importX.createNodeResolver({ extensions: ['.ts', '.js', '.mjs', '.cjs', '.json'] }),
      ],
    },
  },
  { files: ['src/altcha.ts'], rules: { 'no-await-in-loop': 'off' } },
);

export default config;

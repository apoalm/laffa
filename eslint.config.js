import js from '@eslint/js'
import betterTailwindcss from 'eslint-plugin-better-tailwindcss'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

import { restrictedPhysicalClasses } from './tooling/eslint/rtl-classes.js'
import { restrictedArbitraryClasses } from './tooling/eslint/token-classes.js'

// packages/shared and packages/api also run on mobile later, so nothing web-only may enter them.
const webOnlyModules = ['@tanstack/react-start', 'react-dom']
const webOnlyGlobals = ['window', 'document', 'localStorage', 'sessionStorage', 'navigator']

export default defineConfig(
  globalIgnores([
    '**/dist/',
    '**/.output/',
    '**/.nitro/',
    '**/.tanstack/',
    '**/.turbo/',
    '**/routeTree.gen.ts',
    '**/playwright-report/',
    '**/test-results/',
    '.superpowers/',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    plugins: { 'better-tailwindcss': betterTailwindcss },
    // The stylesheet that defines which classes exist.
    settings: { 'better-tailwindcss': { entryPoint: 'packages/ui/src/styles/globals.css' } },
    rules: {
      'better-tailwindcss/no-unknown-classes': 'error',
      // The plugin's default selectors cover className, cn() and cva().
      'better-tailwindcss/no-restricted-classes': [
        'error',
        { restrict: [...restrictedPhysicalClasses, ...restrictedArbitraryClasses] },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-explicit-any': 'error' },
  },
  {
    files: ['packages/{shared,api}/**/*.{js,jsx,ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: webOnlyModules.flatMap((name) => [name, `${name}/*`]),
              message: 'Web-only module: not allowed in packages/shared or packages/api.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...webOnlyGlobals.map((name) => ({
          name,
          message: 'Browser-only global: not allowed in packages/shared or packages/api.',
        })),
      ],
    },
  },
)

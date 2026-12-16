import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Clean-architecture dependency rule: imports point inward only (see CLAUDE.md).
//   domain <- application <- infrastructure | state | ui <- app
const LAYERS = ['domain', 'application', 'infrastructure', 'state', 'ui', 'app'];
const ALLOWED = {
  domain: [],
  application: ['domain'],
  infrastructure: ['domain', 'application'],
  state: ['domain', 'application'],
  ui: ['domain', 'application', 'state'],
  app: ['domain', 'application', 'infrastructure', 'state', 'ui'],
};
const FEATURES = ['game-screen', 'world-news', 'map', 'bestiary'];

const noRelativeUp = {
  group: ['../../*'],
  message: 'Cross-folder imports use the @/ alias so the layer is visible.',
};

const layerPatterns = (layer) =>
  LAYERS.filter((l) => l !== layer && !ALLOWED[layer].includes(l)).map((l) => ({
    group: [`@/${l}`, `@/${l}/*`],
    message: `${layer} must not depend on ${l} (dependency rule: inward only).`,
  }));

const restrict = (files, patterns, paths = []) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { paths, patterns }] },
});

function layerRules() {
  const framework = (layer, names) =>
    names.map((name) => ({ name, message: `${layer} must stay framework-free.` }));
  const react = ['react', 'react-dom', 'react/jsx-runtime'];

  return [
    restrict(
      ['src/domain/**'],
      [noRelativeUp, ...layerPatterns('domain')],
      [
        ...framework('domain', react),
        ...framework('domain', ['zustand', 'zustand/vanilla', '@tanstack/react-query']),
      ],
    ),
    restrict(
      ['src/application/**'],
      [noRelativeUp, ...layerPatterns('application')],
      [
        ...framework('application', react),
        ...framework('application', ['zustand', 'zustand/vanilla', '@tanstack/react-query']),
      ],
    ),
    restrict(
      ['src/infrastructure/**'],
      [noRelativeUp, ...layerPatterns('infrastructure')],
      [
        ...framework('infrastructure', react),
        ...framework('infrastructure', ['zustand', 'zustand/vanilla', '@tanstack/react-query']),
      ],
    ),
    // state: vanilla stores only; React bindings live in ui/hooks.
    restrict(
      ['src/state/**'],
      [noRelativeUp, ...layerPatterns('state')],
      [...framework('state', [...react, 'zustand', '@tanstack/react-query'])],
    ),
    restrict(['src/ui/**'], [noRelativeUp, ...layerPatterns('ui')]),
    // ui feature folders must not import each other; share via ui/layout or ui/hooks.
    ...FEATURES.map((f) =>
      restrict(
        [`src/ui/features/${f}/**`],
        [
          noRelativeUp,
          ...layerPatterns('ui'),
          ...FEATURES.filter((o) => o !== f).map((o) => ({
            group: [`@/ui/features/${o}`, `@/ui/features/${o}/*`],
            message: 'Feature folders must not import each other.',
          })),
        ],
      ),
    ),
  ];
}

export default tseslint.config(
  { ignores: ['dist', '.worktrees', 'dist-bench', '.asset-import', 'node_modules', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  { files: ['scripts/**/*.mjs'], languageOptions: { globals: globals.node } },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  ...layerRules(),
  prettier,
);

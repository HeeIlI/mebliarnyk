// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Module boundaries (ADR-1). Each module gets the global rules plus its own bans.
 * Cross-module imports go through the module's public entry: `@/geometry`, never `@/geometry/x`.
 */
const MODULES = [
  'app',
  'domain',
  'geometry',
  'editor2d',
  'scene3d',
  'state',
  'catalog',
  'recognition',
  'budget',
  'persistence',
  'io',
  'ui',
];

const UI_LIBS = ['react', 'react-dom', 'react-dom/*', 'react/*'];
const KONVA = ['konva', 'konva/*', 'react-konva'];
const THREE = ['three', 'three/*', '@react-three/*'];
const STORAGE = ['dexie'];
const STATE_LIBS = ['zustand', 'zustand/*'];

/** @param {string[]} allowed modules this module may import from (besides itself) */
const onlyModules = (self, allowed) =>
  MODULES.filter((m) => m !== self && !allowed.includes(m)).map((m) => `@/${m}`);

/** @typedef {{ libs?: string[]; modules?: string[]; catalogApi?: boolean; message: string }} Boundary */
/** @param {Boundary} opts */
const restrict = ({ libs = [], modules = [], catalogApi = false, message }) => [
  'error',
  {
    paths: catalogApi
      ? [
          {
            name: '@/catalog',
            allowImportNames: ['loadMaterials', 'resolveModel'],
            allowTypeImports: true,
            message: '3D may only import catalog types, loadMaterials and resolveModel.',
          },
        ]
      : [],
    patterns: [
      {
        group: ['@/*/*'],
        message: 'Import other modules only through their public entry, e.g. `@/geometry`.',
      },
      {
        regex: `^(?:[.][.]/)+(?:${MODULES.join('|')})(?:/|$)`,
        message: 'Cross-module imports use the `@/<module>` alias, not relative paths.',
      },
      ...(libs.length || modules.length ? [{ group: [...libs, ...modules], message }] : []),
    ],
  },
];

/** @type {Record<string, Boundary>} */
const BOUNDARIES = {
  domain: {
    libs: [...UI_LIBS, ...KONVA, ...THREE, ...STORAGE, ...STATE_LIBS, 'immer', 'rbush'],
    modules: onlyModules('domain', []),
    message: 'src/domain is pure TypeScript + Zod. It depends on nothing else (ADR-1, ADR-2).',
  },
  geometry: {
    libs: [...UI_LIBS, ...KONVA, ...THREE, ...STORAGE, ...STATE_LIBS],
    modules: onlyModules('geometry', ['domain']),
    message: 'src/geometry is pure TypeScript: only @/domain and rbush (ADR-1).',
  },
  budget: {
    libs: [...UI_LIBS, ...KONVA, ...THREE, ...STORAGE, ...STATE_LIBS],
    modules: onlyModules('budget', ['domain']),
    message: 'src/budget is pure calculation over the document: only @/domain.',
  },
  state: {
    libs: [...KONVA, ...THREE, ...STORAGE],
    modules: onlyModules('state', ['domain', 'geometry']),
    message: 'src/state owns the store and commands; no rendering or storage libs (ADR-4).',
  },
  persistence: {
    libs: [...UI_LIBS, ...KONVA, ...THREE],
    modules: onlyModules('persistence', ['domain', 'io']),
    message: 'src/persistence: Dexie adapters and migrations only (ADR-11).',
  },
  io: {
    libs: [...UI_LIBS, ...KONVA, ...THREE, ...STORAGE],
    modules: onlyModules('io', ['domain', 'geometry']),
    message: 'src/io: import/export and validation; pure apart from file APIs.',
  },
  catalog: {
    libs: [...UI_LIBS, ...KONVA, ...THREE, ...STORAGE],
    modules: onlyModules('catalog', ['domain', 'geometry', 'state']),
    message: 'Catalog UI belongs in src/app/catalog.',
  },
  recognition: {
    libs: [...UI_LIBS, ...KONVA, ...THREE, ...STORAGE, ...STATE_LIBS, 'immer', 'rbush', 'zod'],
    modules: onlyModules('recognition', ['domain', 'geometry']),
    message: 'Plan recognition runs in a worker and may only depend on domain and geometry.',
  },
  editor2d: {
    libs: [...THREE, ...STORAGE],
    modules: onlyModules('editor2d', ['domain', 'geometry', 'state', 'ui']),
    message: 'src/editor2d renders with Konva only and talks to the store (ADR-8).',
  },
  scene3d: {
    libs: [...KONVA, ...STORAGE],
    modules: onlyModules('scene3d', ['domain', 'geometry', 'state', 'ui', 'catalog']),
    catalogApi: true,
    message: 'src/scene3d renders with three/R3F only and reads the store (ADR-9).',
  },
  ui: {
    libs: [...KONVA, ...THREE, ...STORAGE, ...STATE_LIBS],
    modules: onlyModules('ui', []),
    message: 'src/ui is reusable presentational components and design tokens only.',
  },
  app: {
    libs: [...KONVA, ...THREE, ...STORAGE],
    message: 'src/app composes modules; rendering and storage live in their own modules.',
  },
};

export default tseslint.config(
  {
    ignores: ['dist', 'dist-win', 'coverage', 'playwright-report', 'test-results', 'node_modules'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      ecmaVersion: 2023,
      globals: { ...globals.browser },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': 'allow-with-description' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-restricted-imports': restrict({ message: '' }),
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  ...Object.entries(BOUNDARIES).map(([module, opts]) => ({
    files: [`src/${module}/**/*.{ts,tsx}`],
    rules: { 'no-restricted-imports': restrict(opts) },
  })),
  {
    // Tests may skip-check nothing, but they may use non-null assertions on fixtures.
    files: ['**/*.test.{ts,tsx}', '**/*.bench.ts', 'e2e/**/*.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  { files: ['**/*.{js,mjs}'], ...tseslint.configs.disableTypeChecked },
  {
    files: ['*.config.{js,ts}', 'scripts/**/*.{js,mjs,ts}', 'e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
  prettier,
);

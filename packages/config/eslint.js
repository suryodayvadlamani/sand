import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const SERVER_ONLY = [
  '@sanvad/ai',
  '@sanvad/ai/*',
  '@sanvad/db',
  '@sanvad/db/*',
  '@sanvad/server',
  '@sanvad/server/*',
];
const MODEL_SDKS = ['@anthropic-ai/sdk', '@anthropic-ai/sdk/*', 'openai', 'openai/*'];

const restrict = (...groups) => ({
  '@typescript-eslint/no-restricted-imports': ['error', { patterns: groups }],
});
const modelSdkRule = {
  group: MODEL_SDKS,
  message: 'Only the AI module (packages/server/src/ai) may import a model provider’s SDK.',
};
const serverOnlyRule = {
  group: SERVER_ONLY,
  message: 'Server-only package. Client code may use contracts, api-client, domain and theme.',
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/.next/**',
      '**/.expo/**',
      '**/.local/**',
      '**/node_modules/**',
      '**/next-env.d.ts',
      '**/expo-env.d.ts',
      '**/nativewind-env.d.ts',
      'packages/db/migrations/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    extends: [...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      ...restrict(modelSdkRule),
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/consistent-type-definitions': 'off',
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      '@typescript-eslint/no-misused-promises': [
        'error',
        { checksVoidReturn: { attributes: false } },
      ],
      // Nest declares its plain option objects as classes.
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
      'no-console': 'error',
    },
  },
  {
    files: ['packages/server/src/ai/**/*.ts'],
    rules: { '@typescript-eslint/no-restricted-imports': 'off' },
  },
  {
    // Boundary rule: client apps and the packages they share never reach server code.
    files: [
      'apps/{web,mobile}/**/*.{ts,tsx}',
      'packages/{contracts,domain,theme,api-client}/**/*.{ts,tsx}',
    ],
    rules: restrict(modelSdkRule, serverOnlyRule),
  },
  {
    files: ['**/*.tsx', 'packages/api-client/**/*.ts'],
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        module: 'writable',
        require: 'readonly',
        __dirname: 'readonly',
        URL: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  {
    files: ['**/*.test.ts', '**/*.e2e.ts', '**/test/**/*.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
);

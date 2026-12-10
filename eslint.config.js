// ESLint 9 flat config — quy tắc phụ thuộc theo ARCHITECTURE.md mục 4, P1-02.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const HARD_MAX_LINES = 400;

/** Rule cục bộ: lỗi khi file vượt 400 dòng (cảnh báo 300 dùng `max-lines` có sẵn). */
const dwPlugin = {
  rules: {
    'max-lines-hard': {
      meta: { type: 'suggestion', schema: [] },
      create(context) {
        return {
          Program(node) {
            const n = context.sourceCode.lines.length;
            if (n > HARD_MAX_LINES) {
              context.report({ node, message: `File có ${n} dòng, vượt giới hạn cứng ${HARD_MAX_LINES} dòng.` });
            }
          },
        };
      },
    },
  },
};

const NODE_BUILTINS = ['fs', 'path', 'os', 'crypto', 'child_process', 'http', 'https', 'net', 'url', 'util', 'stream'];
// Regex neo đầu chuỗi: tên trần (vd. "net") trong pattern kiểu gitignore khớp cả "./net", nên dùng regex.
const NODE_BUILTIN_REGEX = `^(node:)?(${NODE_BUILTINS.join('|')})(/.*)?$`;

// Flat config: một rule khai báo ở block sau THAY options của block trước (không gộp). Block con của client và
// block physics vì vậy phải trải lại các pattern/selector chung dưới đây.
const FORWARD_REF_SELECTOR = {
  selector: "CallExpression[callee.name='forwardRef']",
  message: 'Không dùng forwardRef (ARCHITECTURE.md mục 4).',
};
// Tương đương `react/no-danger` (không thêm eslint-plugin-react): client không bao giờ chèn HTML thô; chat, tên và
// thông báo hệ thống luôn là text node (PROTOCOL.md mục 11.4, M4 S0).
const NO_DANGER_SELECTOR = {
  selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
  message: 'Không dùng dangerouslySetInnerHTML: mọi chữ từ server hiển thị dạng text thuần (PROTOCOL.md mục 11.4).',
};
const CLIENT_BASE_PATTERNS = [
  { group: ['@dw/server', '**/apps/server/**', '@nestjs/*'], message: 'Client không import code server.' },
  { regex: NODE_BUILTIN_REGEX, message: 'Client không dùng API Node.' },
];

const TRANSCENDENTAL = [
  'random',
  'sin',
  'cos',
  'tan',
  'asin',
  'acos',
  'atan',
  'atan2',
  'sinh',
  'cosh',
  'tanh',
  'exp',
  'expm1',
  'log',
  'log1p',
  'log2',
  'log10',
  'pow',
  'cbrt',
  'hypot',
];

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/coverage/**',
      '**/*.d.ts',
      'docs/**',
      'qa/**',
      'playwright-report/**',
      'test-results/**',
      'apps/server/prisma/migrations/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: { dw: dwPlugin },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-ignore': true, 'ts-expect-error': 'allow-with-description' },
      ],
      'max-lines': ['warn', { max: 300 }],
      'dw/max-lines-hard': 'error',
      'no-restricted-syntax': ['error', FORWARD_REF_SELECTOR],
    },
  },
  // Node: server, tools, file cấu hình ở gốc
  {
    files: ['apps/server/**/*.{ts,mts,cts,js,mjs}', 'tools/**/*.{ts,mjs,js}', '*.{js,mjs,cjs,ts}', 'e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
  // File CommonJS nạp trước của integration test (A-301): `require`, `process`, `module` của Node
  {
    files: ['apps/server/test/**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
  },
  // Trình duyệt: client; không chèn HTML thô (NO_DANGER_SELECTOR)
  {
    files: ['apps/client/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    rules: { 'no-restricted-syntax': ['error', FORWARD_REF_SELECTOR, NO_DANGER_SELECTOR] },
  },
  // packages/shared: TS thuần, chỉ được import zod (không React, Phaser, NestJS, DOM, API Node, @dw/*)
  {
    files: ['packages/shared/src/**/*.ts'],
    ignores: ['packages/shared/src/**/*.spec.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', 'react/*', 'phaser', 'phaser/*', '@nestjs/*', 'zustand', 'zustand/*'],
              message: 'packages/shared chỉ được import zod.',
            },
            { group: ['@dw/*'], message: 'packages/shared không import package @dw/* nào.' },
            { regex: NODE_BUILTIN_REGEX, message: 'packages/shared không dùng API Node.' },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'Date', message: 'Code dùng chung phải tất định: không dùng Date.' },
        { name: 'window', message: 'packages/shared không dùng DOM.' },
        { name: 'document', message: 'packages/shared không dùng DOM.' },
        { name: 'performance', message: 'packages/shared không dùng API đồng hồ.' },
      ],
    },
  },
  // physics: tất định tuyệt đối (ARCHITECTURE.md mục 9.6)
  {
    files: ['packages/shared/src/physics/**/*.ts'],
    ignores: ['packages/shared/src/physics/**/*.spec.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        ...TRANSCENDENTAL.map((property) => ({
          object: 'Math',
          property,
          message: `physics không dùng Math.${property} (tất định, ARCHITECTURE.md mục 9.6).`,
        })),
      ],
      'no-restricted-syntax': [
        'error',
        FORWARD_REF_SELECTOR,
        {
          selector: "BinaryExpression[operator='**']",
          message: 'physics không dùng toán tử ** (tất định, ARCHITECTURE.md mục 9.6).',
        },
        {
          selector: "AssignmentExpression[operator='**=']",
          message: 'physics không dùng toán tử **= (tất định, ARCHITECTURE.md mục 9.6).',
        },
      ],
    },
  },
  // server: không import client, React, Phaser
  {
    files: ['apps/server/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', 'phaser', '@dw/client', '**/apps/client/**'],
              message: 'Server không import code client.',
            },
          ],
        },
      ],
    },
  },
  // client: không import server, API Node
  {
    files: ['apps/client/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: CLIENT_BASE_PATTERNS,
        },
      ],
    },
  },
  // client/src/game: Phaser, không React
  {
    files: ['apps/client/src/game/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', 'react/*', 'zustand'],
              message: 'game/ không import React hay hook zustand (dùng zustand/vanilla).',
            },
            { group: ['**/features/**', '**/app/**'], message: 'game/ không import features/ hay app/.' },
            {
              group: ['**/i18n/**'],
              message: 'game/ không import i18n/: chuỗi hiển thị nhận qua GameText do app/ truyền vào (C0).',
            },
            ...CLIENT_BASE_PATTERNS,
          ],
        },
      ],
    },
  },
  // client/src/input: bàn phím, cảm ứng (có component React touch-controls); của game/ chỉ dùng game/bridge/
  {
    files: ['apps/client/src/input/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(phaser(/.*)?|.*/game/(?!bridge/).*|.*/features/.*|.*/app/.*)$',
              message: 'input/ chỉ dùng game/bridge/ của game/, không import Phaser, features/ hay app/ (C0).',
            },
            ...CLIENT_BASE_PATTERNS,
          ],
        },
      ],
    },
  },
  // client/src/features: React, không Phaser
  {
    files: ['apps/client/src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'phaser',
                '**/game/scenes/**',
                '**/game/systems/**',
                '**/game/entities/**',
                '**/game/runtime/**',
                '**/game/audio/**',
              ],
              message: 'features/ không import Phaser hay nội bộ game/.',
            },
            {
              group: ['**/input/**'],
              message: 'features/ không import input/: chế độ cảm ứng nhận qua prop từ app/ (C0).',
            },
            ...CLIENT_BASE_PATTERNS,
          ],
        },
      ],
    },
  },
);

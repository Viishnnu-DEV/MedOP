import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['**/dist/**', '**/coverage/**', '**/artifacts/**', '**/cache/**', '**/typechain-types/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
);

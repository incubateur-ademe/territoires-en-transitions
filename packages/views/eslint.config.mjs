import { defineConfig } from 'eslint/config';
import { frontendLuxonImportBan } from '../../eslint-frontend.config.mjs';
import eslintNextjsConfig from '../../eslint-nextjs.config.mjs';
import baseConfig from '../../eslint.config.mjs';

const eslintConfig = defineConfig([
  ...eslintNextjsConfig,
  ...baseConfig,
  frontendLuxonImportBan(),
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      'react/jsx-no-literals': [
        'error',
        { allowedStrings: ['-', '+', '%', '€'] },
      ],
    },
  },
  {
    files: ['**/*.stories.tsx', '**/*.fixture.tsx', '**/__tests__/**/*.tsx'],
    rules: {
      'react/jsx-no-literals': 'off',
    },
  },
]);

export default eslintConfig;

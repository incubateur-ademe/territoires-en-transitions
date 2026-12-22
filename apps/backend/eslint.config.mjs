import baseConfig from '../../eslint.config.mjs';

// Du plus bas au plus haut : un domaine n'importe que depuis sa couche ou celles
// du dessous.
const layers = [
  ['utils', 'users', 'shared'],
  ['collectivites'],
  ['indicateurs'],
  ['referentiels', 'plans'],
  ['demarches'],
  ['metrics'],
];

const domainBoundaries = layers.slice(0, -1).map((domains, index) => {
  const higherDomains = layers.slice(index + 1).flat();
  return {
    files: domains.map((domain) => `src/${domain}/**/*.{ts,tsx}`),
    ignores: [
      '**/*.{spec,e2e-spec,live-spec,test,test-fixture,fixture}.ts',
      '**/{fixtures,__fixtures__,tests}/**',
      // Racines de composition : elles assemblent tous les domaines.
      'src/utils/trpc/trpc.router.ts',
      'src/utils/mcp/**',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: `^(?:@tet/backend/|(?:\\.\\.?/)*\\.\\./)(?:${higherDomains.join('|')})/`,
              message: `Ordre des domaines : ${domains.join(', ')} ne peut pas importer depuis une couche supérieure (${higherDomains.join(', ')}). Déplacer ce code dans le domaine supérieur, ou faire appeler le domaine inférieur par le supérieur.`,
            },
          ],
        },
      ],
    },
  };
});

const config = [
  ...baseConfig,
  ...domainBoundaries,
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allowCircularSelfDependency: true,
          banTransitiveDependencies: false,
          allow: ['@tet/backend/*'],
          depConstraints: [
            {
              sourceTag: '*',
              onlyDependOnLibsWithTags: ['*'],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {},
  }
];

export default config;

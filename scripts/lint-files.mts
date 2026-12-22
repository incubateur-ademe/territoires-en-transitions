// Lint d'une liste de fichiers (hook de pre-commit, make lint files=…).
//
// PIÈGE : en flat config, ESLint résout sa configuration depuis le CWD et non
// depuis le fichier linté. Lancé de la racine il ignore les eslint.config.mjs
// par projet et laisse passer ce que `nx run-many -t lint` (la CI) refuse. On
// reproduit donc le découpage de nx : un groupe par projet, projet en CWD.
//
// CLI plutôt qu'API : seule la CLI applique eslint-suppressions.json.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';

const CONFIG_NAMES = ['eslint.config.mjs', 'eslint.config.mts'];

const args = process.argv.slice(2).filter(Boolean);
const shouldFix = args.includes('--fix');
const files = args.filter((arg) => arg !== '--fix');
if (!files.length) process.exit(0);

const repoRoot = resolve(
  execFileSync('git', ['rev-parse', '--show-toplevel'], {
    encoding: 'utf8',
  }).trim()
);

const projectDirOf = (file: string): string => {
  let dir = dirname(resolve(file));
  for (;;) {
    if (CONFIG_NAMES.some((name) => existsSync(resolve(dir, name)))) return dir;
    if (dir === repoRoot || dir === dirname(dir)) return repoRoot;
    dir = dirname(dir);
  }
};

const groups = new Map<string, string[]>();
for (const file of files) {
  const dir = projectDirOf(file);
  const group = groups.get(dir) ?? [];
  group.push(relative(dir, resolve(file)));
  groups.set(dir, group);
}

const eslintBin = resolve(repoRoot, 'node_modules/.bin/eslint');
let failed = false;

for (const [dir, group] of groups) {
  const { status, error } = spawnSync(
    eslintBin,
    [
      '--no-warn-ignored',
      // --quiet écarterait aussi les corrections des règles en avertissement.
      shouldFix ? '--fix' : '--quiet',
      '--',
      ...group,
    ],
    { cwd: dir, stdio: 'inherit' }
  );
  if (error) console.error(error.message);
  if (status !== 0) failed = true;
}

process.exit(failed ? 1 : 0);

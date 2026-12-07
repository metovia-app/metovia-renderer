import { mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { npm } from './npm.mjs';

const root = new URL('../packages/', import.meta.url);
const destination = fileURLToPath(
  new URL('../.audit/tarballs/', import.meta.url),
);
await mkdir(destination, { recursive: true });
for (const name of (await readdir(root))
  .filter((name) => name.endsWith('-renderer'))
  .sort()) {
  const dist = fileURLToPath(new URL(name + '/dist/', root));
  npm(['pack', '--ignore-scripts', '--pack-destination', destination, '.'], {
    cwd: dist,
    stdio: 'inherit',
  });
}

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtemp, copyFile, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { npm } from './npm.mjs';

const root = new URL('../', import.meta.url);
const rendererNames = ['article', 'edition', 'forms', 'asat', 'author'];
const project = await mkdtemp(join(tmpdir(), 'metovia-renderer-consumer-'));
try {
  const dependencies = {};
  for (const kind of rendererNames) {
    const { name, version } = JSON.parse(
      await readFile(
        new URL('packages/' + kind + '-renderer/package.json', root),
        'utf8',
      ),
    );
    const tarball = 'metovia-' + kind + '-renderer-' + version + '.tgz';
    await copyFile(
      new URL('.audit/tarballs/' + tarball, root),
      join(project, tarball),
    );
    dependencies[name] = 'file:./' + tarball;
  }
  const { devDependencies } = JSON.parse(
    await readFile(new URL('package.json', root), 'utf8'),
  );
  const consumerTools = [
    'react',
    'react-dom',
    '@types/react',
    '@types/react-dom',
    'typescript',
  ];
  await writeFile(
    join(project, 'package.json'),
    JSON.stringify({
      private: true,
      type: 'module',
      dependencies: {
        ...dependencies,
        ...Object.fromEntries(
          consumerTools.map((name) => [name, devDependencies[name]]),
        ),
      },
    }),
  );
  for (const file of ['ssr.mjs', 'types.tsx']) {
    await copyFile(
      new URL('tests/consumer/' + file, root),
      join(project, file),
    );
  }
  await copyFile(
    new URL('tests/fixtures/edition.json', root),
    join(project, 'edition.json'),
  );
  npm(['install', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: project,
    stdio: 'inherit',
  });
  execFileSync(process.execPath, ['ssr.mjs'], {
    cwd: project,
    stdio: 'inherit',
  });
  execFileSync(
    process.execPath,
    [
      'node_modules/typescript/bin/tsc',
      '--noEmit',
      '--strict',
      '--skipLibCheck',
      '--module',
      'NodeNext',
      '--jsx',
      'react-jsx',
      'types.tsx',
    ],
    { cwd: project, stdio: 'inherit' },
  );
  for (const kind of rendererNames) {
    const pkg = '@metovia/' + kind + '-renderer';
    const base = join(project, 'node_modules', pkg);
    const manifest = JSON.parse(
      await readFile(join(base, 'package.json'), 'utf8'),
    );
    assert.equal(manifest.private, undefined);
    assert.deepEqual(Object.keys(manifest.dependencies), ['zod']);
    const checksums = JSON.parse(
      await readFile(join(base, 'checksums.json'), 'utf8'),
    );
    for (const [file, hash] of Object.entries(checksums)) {
      assert.equal(
        createHash('sha256')
          .update(await readFile(join(base, file)))
          .digest('hex'),
        hash,
      );
      assert.equal(manifest.exports['./' + file], './' + file);
    }
    await readFile(join(base, 'styles.css'));
    const notices = await readFile(
      join(base, 'THIRD_PARTY_NOTICES.txt'),
      'utf8',
    );
    assert.match(notices, /^zod /m);
  }
  console.log(
    'Five packed renderers installed outside the workspace: SSR, declarations and asset hashes passed.',
  );
} finally {
  await rm(project, { recursive: true, force: true });
}

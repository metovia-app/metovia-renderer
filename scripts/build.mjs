import { build } from 'esbuild';
import { generateDtsBundle } from 'dts-bundle-generator';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const kind = process.argv[2];
const browserEntries = {
  article: [
    ['browser', 'article', 'MetoviaArticle'],
    ['browser-category', 'category', 'MetoviaCategory'],
    [
      'browser-category-navigation',
      'category-navigation',
      'MetoviaCategoryNavigation',
    ],
  ],
  edition: [['browser', 'edition', 'MetoviaEdition']],
  forms: [['browser', 'forms', 'MetoviaForms']],
  asat: [['browser', 'asat', 'MetoviaASAT']],
  author: [['browser', 'author', 'MetoviaAuthor']],
};
if (!Object.hasOwn(browserEntries, kind)) throw new Error('Choose a renderer');
const entries = browserEntries[kind];
const interactive = kind === 'forms' || kind === 'asat';
const headlessEntry = interactive
  ? 'client.ts'
  : kind === 'author'
    ? 'headless.ts'
    : undefined;
const workspace = new URL('../', import.meta.url);
const root = new URL('packages/' + kind + '-renderer/', workspace);
const dist = new URL('dist/', root);
const path = (base, name) => fileURLToPath(new URL(name, base));
const manifest = JSON.parse(
  await readFile(new URL('package.json', root), 'utf8'),
);
const shared = JSON.parse(
  await readFile(new URL('packages/shared/package.json', workspace), 'utf8'),
);
const source = (file) => path(root, 'src/' + file);
const output = (file) => path(dist, file);
await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const esm = {
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  external: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client'],
  jsx: 'automatic',
  minify: true,
};
const clientBoundary = { js: "'use client';" };
await build({
  ...esm,
  entryPoints: [source('index.tsx')],
  outfile: output('index.js'),
  ...(interactive && { banner: clientBoundary }),
  ...(kind === 'article' && {
    plugins: [
      {
        name: 'preserve-consent-client-boundary',
        setup(builder) {
          builder.onResolve({ filter: /\/external-embed$/ }, () => ({
            path: './external-embed.js',
            external: true,
          }));
        },
      },
    ],
  }),
});
if (kind === 'article') {
  await build({
    ...esm,
    entryPoints: [source('external-embed.tsx')],
    outfile: output('external-embed.js'),
    banner: clientBoundary,
  });
}
if (headlessEntry) {
  await build({
    ...esm,
    entryPoints: [source(headlessEntry)],
    outfile: output('headless.js'),
  });
}

const declarationConfig = new URL(
  '.audit/types/' + kind + '/tsconfig.json',
  workspace,
);
await mkdir(new URL('./', declarationConfig), { recursive: true });
await writeFile(
  declarationConfig,
  JSON.stringify({
    extends: '../../../tsconfig.json',
    compilerOptions: {
      baseUrl: '../../..',
      paths: Object.fromEntries(
        Object.entries(shared.exports).map(([entry, file]) => [
          shared.name + entry.slice(1),
          ['packages/shared/' + file.slice(2)],
        ]),
      ),
    },
  }),
);
for (const [file, declaration] of [
  ['index.tsx', 'index.d.ts'],
  ...(headlessEntry ? [[headlessEntry, 'headless.d.ts']] : []),
]) {
  const [types] = generateDtsBundle(
    [
      {
        filePath: source(file),
        libraries: {
          inlinedLibraries: [shared.name],
          importedLibraries: ['react', 'react-dom', 'zod'],
        },
        output: { noBanner: true },
      },
    ],
    { preferredConfigPath: fileURLToPath(declarationConfig) },
  );
  if (!types || /(?:from|import\()\s*['"]@metovia\//.test(types)) {
    throw new Error('Public declarations must be self-contained');
  }
  await writeFile(output(declaration), types);
}

await copyFile(source('styles.css'), output('styles.css'));
await copyFile(new URL('LICENSE', workspace), output('LICENSE'));
await copyFile(new URL('CHANGELOG.md', root), output('CHANGELOG.md'));
await copyFile(new URL('README.md', workspace), output('README.md'));

const assets = {};
const license = await readFile(new URL('LICENSE', workspace), 'utf8');
const require = createRequire(import.meta.url);
const reactDom = require.resolve('react-dom/package.json');
const sharedRequire = createRequire(
  new URL('packages/shared/package.json', workspace),
);
const bundledPackages = [
  require.resolve('react/package.json'),
  reactDom,
  createRequire(reactDom).resolve('scheduler/package.json'),
  sharedRequire.resolve('zod/package.json'),
];
const notices = (
  await Promise.all(
    bundledPackages.map(async (file) => {
      const { name, version } = JSON.parse(await readFile(file, 'utf8'));
      const text = await readFile(
        new URL('LICENSE', pathToFileURL(file)),
        'utf8',
      );
      return (
        name + ' ' + version + '\n' + text.replaceAll('\r\n', '\n').trimEnd()
      );
    }),
  )
).join('\n\n');
await writeFile(output('THIRD_PARTY_NOTICES.txt'), notices + '\n');
for (const [entry, name, namespace] of entries) {
  const asset = name + '.js';
  await build({
    entryPoints: [source(entry + '.tsx')],
    outfile: output(asset),
    bundle: true,
    format: 'iife',
    globalName: namespace,
    loader: { '.css': 'text' },
    platform: 'browser',
    jsx: 'automatic',
    minify: true,
    banner: { js: '/*!\n' + license.trimEnd() + '\n\n' + notices + '\n*/' },
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const bytes = await readFile(output(asset));
  if (bytes.length > 750000 || gzipSync(bytes).length > 200000) {
    throw new Error(asset + ' exceeds 750 KB raw / 200 KB gzip');
  }
  assets[asset] = createHash('sha256').update(bytes).digest('hex');
}
await writeFile(output('checksums.json'), JSON.stringify(assets) + '\n');

const jsExport = (name) => ({
  types: './' + name + '.d.ts',
  import: './' + name + '.js',
});
await writeFile(
  output('package.json'),
  JSON.stringify(
    {
      name: manifest.name,
      version: manifest.version,
      description: 'Official Metovia ' + kind + ' renderer',
      license: 'MIT',
      repository: {
        type: 'git',
        url: 'git+https://github.com/metovia-app/metovia-renderer.git',
        directory: 'packages/' + kind + '-renderer',
      },
      publishConfig: {
        access: 'public',
        registry: 'https://registry.npmjs.org/',
      },
      type: 'module',
      types: './index.d.ts',
      exports: {
        '.': jsExport('index'),
        './styles.css': './styles.css',
        ...Object.fromEntries(
          entries.map(([, name]) => ['./' + name + '.js', './' + name + '.js']),
        ),
        ...(headlessEntry && { './headless': jsExport('headless') }),
      },
      // Zod is referenced by the public declarations.
      dependencies: { zod: shared.dependencies.zod },
      peerDependencies: manifest.peerDependencies,
    },
    null,
    2,
  ) + '\n',
);

import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';

export function npm(args, options = {}) {
  const windows = process.platform === 'win32';
  return execFileSync(
    windows ? process.execPath : 'npm',
    windows
      ? [
          join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'),
          ...args,
        ]
      : args,
    { encoding: 'utf8', ...options },
  );
}

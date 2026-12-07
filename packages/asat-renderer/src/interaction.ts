import type { AsatConfig, AsatReceipt } from '@metovia/renderer-contracts/asat';
import { AsatError, asatApiBase, submitBinary, submitScale } from './client';

export type ActiveAsat = Extract<AsatConfig, { acceptingRatings: true }>;
export type Rating = boolean | 1 | 2 | 3 | 4 | 5;
type Attempt = { key: string; value: Rating; saved?: boolean };
const inflight = new Map<string, Promise<AsatReceipt>>();
// Storage may be disabled by the host/browser. Keep one in-memory fallback per document.
const fallback = new Map<string, string>();
function read(key: string) {
  try {
    return sessionStorage.getItem(key) ?? fallback.get(key);
  } catch {
    return fallback.get(key);
  }
}
function save(key: string, value: string) {
  fallback.set(key, value);
  try {
    sessionStorage.setItem(key, value);
  } catch {
    /* Storage is optional. */
  }
}
function attemptKey(config: ActiveAsat, apiBase?: string) {
  const day = new Date().toISOString().slice(0, 10);
  return [
    'metovia-asat',
    asatApiBase(apiBase),
    config.articleId,
    config.version,
    day,
  ].join(':');
}
export function previousAttempt(
  config: ActiveAsat,
  apiBase?: string,
): Attempt | undefined {
  try {
    const value = read(attemptKey(config, apiBase));
    return value ? (JSON.parse(value) as Attempt) : undefined;
  } catch {
    return undefined;
  }
}

export function rateArticle(
  config: ActiveAsat,
  value: Rating,
  apiBase?: string,
) {
  const key = attemptKey(config, apiBase);
  const sending = inflight.get(key);
  if (sending) return sending;
  const previous = previousAttempt(config, apiBase);
  if (previous?.saved)
    return Promise.reject(
      new AsatError(
        409,
        'already_rated',
        'Du hast diese Fassung bereits bewertet.',
      ),
    );
  const attempt = previous ?? { key: crypto.randomUUID(), value };
  save(key, JSON.stringify(attempt));
  const readerKey = [
    'metovia-asat-reader',
    asatApiBase(apiBase),
    config.articleId,
    key.slice(-10),
  ].join(':');
  const readerId = read(readerKey) ?? crypto.randomUUID();
  save(readerKey, readerId);
  const fields = {
    articleId: config.articleId,
    version: config.version,
    idempotencyKey: attempt.key,
    readerId,
  };
  const submitted =
    typeof attempt.value === 'boolean'
      ? submitBinary({ ...fields, value: attempt.value }, { apiBase })
      : submitScale({ ...fields, value: attempt.value }, { apiBase });
  const tracked = submitted
    .then((receipt) => {
      save(key, JSON.stringify({ ...attempt, saved: true }));
      return receipt;
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, tracked);
  return tracked;
}

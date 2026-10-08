import { assetKeys, findPermanenceWording, type DocKind, type ImageAsset } from '@vichitra/shared';

/**
 * Pure content checks shared by validate-content and backup-pull (unit-tested in
 * infra/test/scripts.test.ts). Works on parsed docs, so it sees exactly what the site renders.
 */

const ASSET_PATH = /^media\/(designs|posts|brand|site)\/\d{8}-[A-Za-z0-9_-]{10}$/;

function isAsset(value: unknown): value is ImageAsset {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<ImageAsset>;
  return (
    typeof v.path === 'string' &&
    ASSET_PATH.test(v.path) &&
    typeof v.ext === 'string' &&
    Array.isArray(v.widths)
  );
}

/** Every ImageAsset referenced anywhere in the docs (found structurally, so new fields are covered too). */
export function collectAssets(...docs: unknown[]): ImageAsset[] {
  const found = new Map<string, ImageAsset>();
  const walk = (value: unknown) => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (isAsset(value))
      found.set(`${value.path}|${value.ext}|${value.widths.join(',')}`, value);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  docs.forEach(walk);
  return [...found.values()];
}

/** S3 keys of every variant file (`media/…/960.webp`) the docs point at. */
export function referencedMediaKeys(...docs: unknown[]): string[] {
  return [...new Set(collectAssets(...docs).flatMap((a) => assetKeys(a)))].sort();
}

export interface CopyProblem {
  doc: DocKind;
  path: string;
  kind: 'permanence' | 'placeholder';
  detail: string;
}

/** Strings that are identifiers or links, not customer-facing copy. */
const NON_COPY_KEYS = new Set([
  'id',
  'path',
  'ext',
  'dominant',
  'url',
  'href',
  'mapsUrl',
  'mapEmbedUrl',
  'code',
  'schemaVersion',
  'updatedAt',
  'updatedBy',
  'createdAt',
  'publishAt',
  'startAt',
  'endAt',
]);

/** The only places allowed to mention permanence: the "Are your tattoos permanent?" FAQ and the footer disclaimer. */
export const PERMANENCE_FAQ_ID = 'f_permanent1';

function allowlisted(doc: DocKind, path: (string | number)[], root: unknown): boolean {
  if (doc !== 'settings') return false;
  if (path[0] === 'footer' && path[1] === 'disclaimer') return true;
  if (path[0] === 'faq' && typeof path[1] === 'number') {
    const faq = (root as { faq?: { id?: string }[] }).faq;
    return faq?.[path[1]]?.id === PERMANENCE_FAQ_ID;
  }
  return false;
}

/** A literal placeholder range like "X–Y days" must never reach customers. */
const PLACEHOLDER = /\bX\s*[–—-]\s*Y\b/;

const formatPath = (path: (string | number)[]) =>
  path.reduce<string>((s, p) => (typeof p === 'number' ? `${s}[${p}]` : s ? `${s}.${p}` : p), '');

/** Permanence wording and literal placeholders in every copy string of a doc. */
export function findCopyProblems(doc: DocKind, data: unknown): CopyProblem[] {
  const problems: CopyProblem[] = [];
  const walk = (value: unknown, path: (string | number)[]) => {
    if (typeof value === 'string') {
      const key = path[path.length - 1];
      if (
        (typeof key === 'string' && NON_COPY_KEYS.has(key)) ||
        /^(https:\/\/|media\/)/.test(value)
      )
        return;
      if (!allowlisted(doc, path, data))
        for (const hit of findPermanenceWording(value))
          problems.push({
            doc,
            path: formatPath(path),
            kind: 'permanence',
            detail: `"${hit.phrase}" in "${value}"`,
          });
      if (PLACEHOLDER.test(value))
        problems.push({
          doc,
          path: formatPath(path),
          kind: 'placeholder',
          detail: `literal placeholder in "${value}"`,
        });
    } else if (Array.isArray(value)) value.forEach((v, i) => walk(v, [...path, i]));
    else if (value && typeof value === 'object')
      for (const [k, v] of Object.entries(value)) walk(v, [...path, k]);
  };
  walk(data, []);
  return problems;
}

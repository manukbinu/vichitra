/** Structural equality for JSON-like values (content docs never contain Dates, Maps or cycles). */
export function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(
    (k) =>
      Object.hasOwn(b, k) &&
      deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

/**
 * Read a "section" of a content doc by a dotted path. Inside arrays a segment is matched
 * against item ids, so `designs.d_abc123` is the design with that id and `posts.p_x`
 * the post with that id. Missing segments resolve to undefined.
 */
export function getSection(doc: unknown, path: string): unknown {
  if (!path) return doc;
  let cur: unknown = doc;
  for (const seg of path.split('.')) {
    if (cur === null || cur === undefined) return undefined;
    if (Array.isArray(cur)) {
      cur = cur.find(
        (item: unknown) =>
          typeof item === 'object' && item !== null && (item as { id?: unknown }).id === seg,
      );
    } else if (typeof cur === 'object') {
      cur = (cur as Record<string, unknown>)[seg];
    } else {
      return undefined;
    }
  }
  return cur;
}

/** True when every listed section is unchanged between two versions of a doc. */
export function sectionsEqual(a: unknown, b: unknown, paths: readonly string[]): boolean {
  return paths.every((p) => deepEqual(getSection(a, p), getSection(b, p)));
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

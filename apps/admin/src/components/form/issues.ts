import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { DocValidationError } from '@/data/docs';

/** Prefix segment that matches any array index (e.g. the post being edited). */
export const ANY_INDEX = Symbol('any-index');

/**
 * Show a doc-level validation failure (thrown by the strict parse before saving) on the
 * matching form fields. `prefix` is the doc path of the form's root, e.g. ['contact'] or
 * ['posts', 4]. Returns how many issues were placed on fields.
 */
export function applyDocIssues<T extends FieldValues>(
  error: unknown,
  prefix: readonly PropertyKey[],
  setError: UseFormSetError<T>,
): number {
  if (!(error instanceof DocValidationError)) return 0;
  let placed = 0;
  for (const issue of error.issues) {
    if (
      !prefix.every((p, i) =>
        p === ANY_INDEX ? typeof issue.path[i] === 'number' : issue.path[i] === p,
      )
    )
      continue;
    const rest = issue.path.slice(prefix.length).map(String);
    if (!rest.length) continue;
    setError(rest.join('.') as Path<T>, { type: 'server', message: issue.message });
    placed++;
  }
  return placed;
}

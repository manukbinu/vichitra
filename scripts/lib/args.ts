import { parseArgs, type ParseArgsOptionDescriptor } from 'node:util';
import { fail } from './log.ts';

type Options = Record<string, ParseArgsOptionDescriptor>;

/**
 * Strict `node:util` parseArgs plus --help/-h. Unknown flags fail with the usage text,
 * so typos like `--dryrun` never silently do the real thing.
 */
export function parseCli<const O extends Options>(
  usage: string,
  options: O,
  argv = process.argv.slice(2),
) {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(usage.trim());
    process.exit(0);
  }
  try {
    return parseArgs({ args: argv, options, strict: true, allowPositionals: false }).values;
  } catch (e) {
    return fail(`${(e as Error).message}\n\n${usage.trim()}`);
  }
}

/** Shared --stage option (infra/config/<stage>.json). */
export const STAGE_OPTION = { stage: { type: 'string', default: 'prod' } } as const;

export function oneOf<const T extends readonly string[]>(
  name: string,
  value: unknown,
  allowed: T,
): T[number] {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value))
    return value as T[number];
  return fail(
    `--${name} must be one of: ${allowed.join(', ')} (got ${value === undefined ? 'nothing' : String(value)})`,
  );
}

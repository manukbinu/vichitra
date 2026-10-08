import { createInterface } from 'node:readline/promises';
import { styleText } from 'node:util';

/** Tiny console helpers. Colours are dropped automatically when output is not a TTY / NO_COLOR is set. */
type Color = Parameters<typeof styleText>[0];
const paint = (color: Color, text: string) => styleText(color, text, { stream: process.stdout });

export const log = {
  step: (msg: string) => console.log(`\n${paint('cyan', '›')} ${paint('bold', msg)}`),
  info: (msg: string) => console.log(`  ${msg}`),
  ok: (msg: string) => console.log(`  ${paint('green', '✓')} ${msg}`),
  warn: (msg: string) => console.warn(`  ${paint('yellow', '!')} ${msg}`),
  error: (msg: string) => console.error(`  ${paint('red', '✗')} ${msg}`),
  dim: (msg: string) => console.log(`  ${paint('gray', msg)}`),
  /** Aligned columns; first row is the header. */
  table(rows: string[][]) {
    const widths = rows[0]?.map((_, i) => Math.max(...rows.map((r) => (r[i] ?? '').length))) ?? [];
    rows.forEach((row, n) => {
      const line = row
        .map((cell, i) => cell.padEnd(widths[i] ?? 0))
        .join('  ')
        .trimEnd();
      console.log(`  ${n === 0 ? paint('bold', line) : line}`);
    });
  },
};

/** An expected failure: printed without a stack trace. */
export class ScriptError extends Error {
  override name = 'ScriptError';
}

export function fail(message: string): never {
  throw new ScriptError(message);
}

/** Ask y/N on an interactive terminal. Non-interactive runs must pass --yes instead. */
export async function confirm(question: string, assumeYes = false): Promise<boolean> {
  if (assumeYes) return true;
  if (!process.stdin.isTTY)
    fail(`${question} — not an interactive terminal; re-run with --yes to confirm.`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`  ${question} [y/N] `);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

const CREDENTIAL_ERRORS = new Set([
  'CredentialsProviderError',
  'ExpiredToken',
  'ExpiredTokenException',
  'InvalidClientTokenId',
  'UnrecognizedClientException',
  'TokenRefreshRequired',
]);

const isCredentialError = (name?: string) =>
  !!name && (CREDENTIAL_ERRORS.has(name) || /SSO|Credential/.test(name));

/** Human hint for the errors people actually hit (no credentials, expired SSO session…). */
export function explain(error: unknown): string {
  const e = error as { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };
  const message = e?.message ?? String(error);
  if (isCredentialError(e?.name))
    return (
      `${message}\n  AWS credentials are missing or expired. Sign in with \`aws sso login --profile <name>\` ` +
      'and set AWS_PROFILE=<name> (PowerShell: $env:AWS_PROFILE="<name>").'
    );
  if (e?.name === 'AccessDenied' || e?.$metadata?.httpStatusCode === 403)
    return `${message}\n  Access denied: check that AWS_PROFILE points at the Vichitra account with admin rights.`;
  return message;
}

/** Run a script's main(): expected errors print one line, unexpected ones a stack (or set VICHITRA_DEBUG=1). */
export function run(main: () => Promise<void>): void {
  main().catch((error: unknown) => {
    if (error instanceof ScriptError) log.error(error.message);
    else {
      log.error(explain(error));
      const e = error as { name?: string; $metadata?: unknown };
      const known = !!e?.$metadata || isCredentialError(e?.name);
      if (process.env.VICHITRA_DEBUG || !known)
        console.error(error instanceof Error ? error.stack : error);
    }
    process.exitCode = 1;
  });
}

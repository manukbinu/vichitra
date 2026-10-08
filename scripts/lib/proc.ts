import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fail, log } from './log.ts';
import { INFRA_DIR, REPO_ROOT } from './paths.ts';

/**
 * Child processes are always `node <script>` (process.execPath) with an argv array:
 * no shell, no quoting rules, identical on PowerShell, cmd and Git Bash.
 */
export function runNode(
  script: string,
  args: readonly string[],
  options: { cwd: string; env?: NodeJS.ProcessEnv },
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
      stdio: 'inherit',
      shell: false,
    });
    child.on('error', reject);
    child.on('exit', (code, signal) => resolve(signal ? 1 : (code ?? 1)));
  });
}

const require = createRequire(import.meta.url);

/** node_modules/aws-cdk/bin/cdk (the CLI pinned in infra/package.json). */
export function cdkBin(): string {
  try {
    return require.resolve('aws-cdk/bin/cdk');
  } catch {
    const fallback = join(REPO_ROOT, 'node_modules', 'aws-cdk', 'bin', 'cdk');
    if (existsSync(fallback)) return fallback;
    return fail('aws-cdk is not installed. Run `npm ci` at the repo root.');
  }
}

/** Run the CDK CLI in infra/ (where cdk.json lives). Throws on a non-zero exit. */
export async function runCdk(args: readonly string[]): Promise<void> {
  log.dim(`cdk ${args.join(' ')}`);
  const code = await runNode(cdkBin(), args, { cwd: INFRA_DIR });
  if (code !== 0) fail(`cdk ${args[0] ?? ''} failed (exit code ${code}).`);
}

/** npm's own JS entry point, so npm can be run without a shell on every OS. */
function npmCli(): string | null {
  const fromEnv = process.env.npm_execpath;
  if (fromEnv && /npm-cli\.js$/.test(fromEnv) && existsSync(fromEnv)) return fromEnv;
  const nodeDir = dirname(process.execPath);
  const candidates = [
    join(nodeDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'), // Windows installer layout
    join(nodeDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'), // Unix layout
  ];
  return candidates.find((c) => existsSync(c)) ?? null;
}

export async function runNpm(args: readonly string[], env?: NodeJS.ProcessEnv): Promise<void> {
  const cli = npmCli();
  if (!cli)
    fail(`Cannot locate npm. Run \`npm ${args.join(' ')}\` yourself, then re-run this script.`);
  log.dim(`npm ${args.join(' ')}`);
  const code = await runNode(cli, args, { cwd: REPO_ROOT, env });
  if (code !== 0) fail(`npm ${args.join(' ')} failed (exit code ${code}).`);
}

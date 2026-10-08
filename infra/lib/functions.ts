import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** CloudFront Function sources live as plain JS in infra/functions (unit-tested as text). */
export type FunctionName = 'site-viewer-request' | 'admin-viewer-request';

export function functionPath(name: FunctionName): string {
  return fileURLToPath(new URL(`../functions/${name}.js`, import.meta.url));
}

/** Function source with placeholders substituted. Only host names may be injected. */
export function functionCode(
  name: FunctionName,
  replacements: Record<string, string> = {},
): string {
  let code = readFileSync(functionPath(name), 'utf8');
  for (const [placeholder, value] of Object.entries(replacements)) {
    if (!/^__[A-Z_]+__$/.test(placeholder)) throw new Error(`Bad placeholder ${placeholder}`);
    if (!/^[a-z0-9.-]*$/.test(value))
      throw new Error(`Refusing to inject "${value}" into ${name}.js`);
    if (!code.includes(placeholder)) throw new Error(`${name}.js has no ${placeholder}`);
    code = code.split(placeholder).join(value);
  }
  return code;
}

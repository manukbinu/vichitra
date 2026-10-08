import { DescribeStacksCommand, type CloudFormationClient } from '@aws-sdk/client-cloudformation';
import { CERT_OUTPUT_KEY, OUTPUT_KEYS, type StackOutputs } from '../../infra/lib/outputs.ts';
import { certStackName, mainStackName, type InfraConfig } from './config.ts';
import { fail } from './log.ts';

export type { StackOutputs };

const isMissingStack = (e: unknown) => /does not exist/i.test((e as Error)?.message ?? '');

async function describeOutputs(
  client: CloudFormationClient,
  stackName: string,
): Promise<Record<string, string> | null> {
  try {
    const { Stacks } = await client.send(new DescribeStacksCommand({ StackName: stackName }));
    const stack = Stacks?.[0];
    if (!stack) return null;
    const status = stack.StackStatus ?? '';
    // A first deploy that failed (or is still running) has no usable outputs yet.
    if (
      ['CREATE_FAILED', 'ROLLBACK_COMPLETE', 'ROLLBACK_FAILED', 'ROLLBACK_IN_PROGRESS'].includes(
        status,
      )
    )
      fail(
        `Stack ${stackName} is ${status}. Check the CloudFormation console, fix the cause and deploy again.`,
      );
    if (status.endsWith('_IN_PROGRESS') && !stack.Outputs?.length)
      fail(`Stack ${stackName} is ${status}; wait for it to finish and try again.`);
    return Object.fromEntries(
      (stack.Outputs ?? []).map((o) => [o.OutputKey ?? '', o.OutputValue ?? '']),
    );
  } catch (e) {
    if (isMissingStack(e)) return null;
    throw e;
  }
}

/** Typed outputs of Vichitra-<stage> (DescribeStacks). Clear error when it isn't deployed yet. */
export async function getStackOutputs(
  client: CloudFormationClient,
  config: InfraConfig,
): Promise<StackOutputs> {
  const name = mainStackName(config);
  const outputs = await describeOutputs(client, name);
  if (!outputs)
    fail(
      `Stack ${name} was not found in ${config.region}. Deploy the infrastructure first: ` +
        '`npm run bootstrap` (once per account) then `npm run deploy:infra`.',
    );
  const missing = OUTPUT_KEYS.filter((key) => !outputs[key]);
  if (missing.length)
    fail(
      `Stack ${name} is missing outputs ${missing.join(', ')}. Re-run \`npm run deploy:infra\` to update it.`,
    );
  return outputs as StackOutputs;
}

/** CertificateArn output of Vichitra-<stage>-cert (us-east-1), or null when not deployed. */
export async function getCertificateArnOutput(client: CloudFormationClient, config: InfraConfig) {
  const outputs = await describeOutputs(client, certStackName(config));
  return outputs?.[CERT_OUTPUT_KEY] || null;
}

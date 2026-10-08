import type { App } from 'aws-cdk-lib';
import {
  CERT_REGION,
  certStackName,
  mainStackName,
  type InfraConfig,
} from '../config/load-config.ts';
import { CertStack } from './cert-stack.ts';
import { VichitraStack } from './vichitra-stack.ts';

export interface AddStacksOptions {
  config: InfraConfig;
  /** Synthesize only the us-east-1 certificate stack (`deploy:infra -- --cert`). */
  certOnly?: boolean;
  /** Account for both stacks. Empty → environment-agnostic account (synth without credentials). */
  account?: string;
}

export interface VichitraStacks {
  main?: VichitraStack;
  cert?: CertStack;
}

/**
 * Adds the stacks for one stage to `app`:
 *  - Vichitra-<stage>       ap-south-1 (always, unless certOnly)
 *  - Vichitra-<stage>-cert  us-east-1, only when domain.enabled
 * The main stack never references the cert stack: the certificate ARN travels through
 * config (no crossRegionReferences, which would add a Lambda custom resource).
 */
export function addStacks(app: App, options: AddStacksOptions): VichitraStacks {
  const { config, certOnly = false } = options;
  const account = options.account || undefined;
  const stage = config.stage;

  if (certOnly && !config.domain.enabled)
    throw new Error(`certOnly requested but domain.enabled is false in infra/config/${stage}.json`);

  const stacks: VichitraStacks = {};
  if (config.domain.enabled)
    stacks.cert = new CertStack(app, certStackName(config), {
      env: { account, region: CERT_REGION },
      config,
      description: `Vichitra Ink ${stage}: ACM certificate for CloudFront`,
    });

  if (!certOnly)
    stacks.main = new VichitraStack(app, mainStackName(config), {
      env: { account, region: config.region },
      config,
      description: `Vichitra Ink ${stage}: static site + admin (S3, CloudFront, Cognito). No database, no Lambda.`,
      terminationProtection: true,
    });

  return stacks;
}

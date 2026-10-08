/**
 * CloudFormation output names of the main stack. Kept free of CDK imports so the deploy
 * scripts (scripts/lib/stack-outputs.ts) can share them without loading aws-cdk-lib.
 */
export const OUTPUT_KEYS = [
  'Region',
  'SiteUrl',
  'AdminUrl',
  'SiteBucketName',
  'AdminBucketName',
  'ContentBucketName',
  'SiteDistributionId',
  'AdminDistributionId',
  'SiteDistributionDomainName',
  'AdminDistributionDomainName',
  'UserPoolId',
  'UserPoolClientId',
  'IdentityPoolId',
] as const;

export type OutputKey = (typeof OUTPUT_KEYS)[number];
export type StackOutputs = Record<OutputKey, string>;

/** Output of the us-east-1 certificate stack. */
export const CERT_OUTPUT_KEY = 'CertificateArn';

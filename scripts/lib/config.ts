import {
  CERT_REGION,
  certStackName,
  loadConfig,
  mainStackName,
  type InfraConfig,
} from '../../infra/config/load-config.ts';
import { fail } from './log.ts';

export { CERT_REGION, certStackName, mainStackName, type InfraConfig };

/** infra/config/<stage>.json, validated. Every script reads the region and names from here. */
export function infraConfig(stage: unknown = 'prod'): InfraConfig {
  try {
    return loadConfig(typeof stage === 'string' ? stage : 'prod');
  } catch (e) {
    return fail((e as Error).message);
  }
}

/** Public site origin: the apex once a domain is enabled, else the CloudFront URL from the stack. */
export function expectedSiteUrl(config: InfraConfig, cloudFrontSiteUrl: string): string {
  return config.domain.enabled ? `https://${config.domain.apex}` : cloudFrontSiteUrl;
}

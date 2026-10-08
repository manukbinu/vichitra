import type { Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { parseConfig } from '../config/load-config.ts';
import { CERT_OUTPUT_KEY } from '../lib/outputs.ts';
import { DOMAIN_CONFIG, synth, testConfig } from './helpers.ts';

const noZone = parseConfig({
  ...DOMAIN_CONFIG,
  domain: { ...DOMAIN_CONFIG.domain, useRoute53: false, hostedZoneId: '', certificateArn: '' },
});

describe('certificate stack (us-east-1)', () => {
  it('exists only when a domain is enabled', () => {
    const plain = synth(testConfig());
    expect(plain.stacks.cert).toBeUndefined();
    expect(plain.stacks.main?.region).toBe('ap-south-1');

    const withDomain = synth(parseConfig(DOMAIN_CONFIG));
    expect(withDomain.stacks.cert?.region).toBe('us-east-1');
    expect(withDomain.stacks.cert?.stackName).toBe('Vichitra-prod-cert');
    expect(withDomain.stacks.main?.stackName).toBe('Vichitra-prod');
    // No cross-region wiring: the main stack must not depend on the cert stack.
    expect(withDomain.stacks.main?.dependencies ?? []).toHaveLength(0);
  });

  it('covers apex, www and admin with DNS validation through Route 53', () => {
    const cert = synth(parseConfig(DOMAIN_CONFIG)).cert as Template;
    cert.hasResourceProperties('AWS::CertificateManager::Certificate', {
      DomainName: 'example.com',
      SubjectAlternativeNames: ['www.example.com', 'admin.example.com'],
      ValidationMethod: 'DNS',
      DomainValidationOptions: [
        { DomainName: 'example.com', HostedZoneId: 'Z0123456789ABC' },
        { DomainName: 'www.example.com', HostedZoneId: 'Z0123456789ABC' },
        { DomainName: 'admin.example.com', HostedZoneId: 'Z0123456789ABC' },
      ],
    });
    expect(Object.keys(cert.toJSON().Outputs as object)).toContain(CERT_OUTPUT_KEY);
  });

  it('uses plain DNS validation (records added by hand) without Route 53', () => {
    const { cert, stacks } = synth(noZone, { certOnly: true });
    expect(stacks.main).toBeUndefined();
    const template = cert as Template;
    template.hasResourceProperties('AWS::CertificateManager::Certificate', {
      DomainName: 'example.com',
      ValidationMethod: 'DNS',
    });
    const [certificate] = Object.values(
      template.toJSON().Resources as Record<string, { Properties: object }>,
    );
    expect(JSON.stringify(certificate)).not.toContain('HostedZoneId');
  });

  it('adds no Lambda or custom resources', () => {
    for (const template of [
      synth(parseConfig(DOMAIN_CONFIG)).cert,
      synth(noZone, { certOnly: true }).cert,
    ]) {
      const types = Object.values(
        (template as Template).toJSON().Resources as Record<string, { Type: string }>,
      ).map((r) => r.Type);
      expect(types).toEqual(['AWS::CertificateManager::Certificate']);
    }
  });
});

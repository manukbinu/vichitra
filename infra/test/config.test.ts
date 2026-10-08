import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  bucketName,
  contentBucketHost,
  loadConfig,
  mainStackName,
  certStackName,
  parseConfig,
  siteHosts,
} from '../config/load-config.ts';
import { BASE_CONFIG, CERT_ARN, DOMAIN_CONFIG, synth, testConfig } from './helpers.ts';

const tmp = mkdtempSync(join(tmpdir(), 'vichitra-config-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

function writeStage(stage: string, raw: unknown) {
  writeFileSync(join(tmp, `${stage}.json`), JSON.stringify(raw));
}

describe('infra/config/prod.json', () => {
  it('is valid and has the agreed defaults', () => {
    const c = loadConfig('prod', { env: {} });
    expect(c.stage).toBe('prod');
    expect(c.region).toBe('ap-south-1');
    expect(c.nameSuffix).toMatch(/^[a-z0-9]{6}$/);
    expect(c.budgetUsd).toBeGreaterThan(0);
    expect(c.extraAdminOrigins.every((o) => !o.includes('localhost'))).toBe(true);
    expect(c.contentNoncurrentDays).toBe(365);
    expect(c.contentNoncurrentKeep).toBe(30);
    expect(c.mediaNoncurrentDays).toBe(90);
    expect(c.refreshTokenDays).toBe(30);
  });
});

describe('loadConfig / parseConfig', () => {
  it('lets VICHITRA_BUDGET_EMAIL override budgetEmail', () => {
    writeStage('envtest', { ...BASE_CONFIG, stage: 'envtest', budgetEmail: '' });
    expect(loadConfig('envtest', { dir: tmp, env: {} }).budgetEmail).toBe('');
    expect(
      loadConfig('envtest', { dir: tmp, env: { VICHITRA_BUDGET_EMAIL: 'ops@example.com' } })
        .budgetEmail,
    ).toBe('ops@example.com');
    expect(() =>
      loadConfig('envtest', { dir: tmp, env: { VICHITRA_BUDGET_EMAIL: 'nope' } }),
    ).toThrow(/budgetEmail/);
  });

  it('rejects a stage mismatch, unknown keys and bad stage names', () => {
    writeStage('other', { ...BASE_CONFIG });
    expect(() => loadConfig('other', { dir: tmp, env: {} })).toThrow(/stage "prod"/);
    expect(() => parseConfig({ ...BASE_CONFIG, surprise: 1 })).toThrow();
    expect(() => loadConfig('../etc', { dir: tmp })).toThrow(/Invalid stage/);
  });

  it('throws when the domain is enabled without apex / adminHost', () => {
    const domain = { ...BASE_CONFIG.domain, enabled: true };
    expect(() => parseConfig({ ...BASE_CONFIG, domain })).toThrow(/domain\.apex/);
    expect(() =>
      parseConfig({ ...BASE_CONFIG, domain: { ...domain, apex: 'example.com' } }),
    ).toThrow(/domain\.adminHost/);
    expect(() =>
      parseConfig({
        ...BASE_CONFIG,
        domain: { ...domain, apex: 'example.com', adminHost: 'www.example.com' },
      }),
    ).toThrow(/adminHost/);
  });

  it('requires a hosted zone id with Route 53 and a us-east-1 certificate ARN', () => {
    expect(() =>
      parseConfig({ ...DOMAIN_CONFIG, domain: { ...DOMAIN_CONFIG.domain, hostedZoneId: '' } }),
    ).toThrow(/hostedZoneId/);
    expect(() =>
      parseConfig({
        ...DOMAIN_CONFIG,
        domain: {
          ...DOMAIN_CONFIG.domain,
          certificateArn: CERT_ARN.replace('us-east-1', 'ap-south-1'),
        },
      }),
    ).toThrow(/us-east-1/);
  });

  it('rejects localhost admin origins on prod and non-https origins anywhere', () => {
    expect(() =>
      parseConfig({ ...BASE_CONFIG, extraAdminOrigins: ['https://localhost:5174'] }),
    ).toThrow(/localhost/);
    expect(() =>
      parseConfig({ ...BASE_CONFIG, extraAdminOrigins: ['http://admin.example.com'] }),
    ).toThrow();
    expect(
      parseConfig({ ...BASE_CONFIG, stage: 'dev', extraAdminOrigins: ['https://localhost:5174'] })
        .stage,
    ).toBe('dev');
  });
});

describe('derived names', () => {
  const c = testConfig();
  it('builds bucket names and hosts from literals', () => {
    expect(bucketName(c, 'site')).toBe('vichitra-prod-site-abc123');
    expect(bucketName(c, 'admin')).toBe('vichitra-prod-admin-abc123');
    expect(bucketName(c, 'content')).toBe('vichitra-prod-content-abc123');
    expect(contentBucketHost(c)).toBe('vichitra-prod-content-abc123.s3.ap-south-1.amazonaws.com');
    expect(mainStackName(c)).toBe('Vichitra-prod');
    expect(certStackName(c)).toBe('Vichitra-prod-cert');
    expect(siteHosts(c)).toEqual([]);
    expect(siteHosts(parseConfig(DOMAIN_CONFIG))).toEqual(['example.com', 'www.example.com']);
  });
});

describe('synth guard rails', () => {
  it('fails with a clear message when budgetEmail is empty', () => {
    expect(() => synth(testConfig({ budgetEmail: '' }))).toThrow(
      /budgetEmail is empty.*VICHITRA_BUDGET_EMAIL/s,
    );
  });

  it('fails when a domain is enabled but no certificate ARN is configured yet', () => {
    const config = parseConfig({
      ...DOMAIN_CONFIG,
      domain: { ...DOMAIN_CONFIG.domain, certificateArn: '' },
    });
    expect(() => synth(config)).toThrow(/deploy:infra -- --cert/);
    // …while the certificate stack alone still synthesizes (that is how the ARN is obtained).
    expect(synth(config, { certOnly: true }).stacks.main).toBeUndefined();
  });

  it('refuses certOnly without a domain', () => {
    expect(() => synth(testConfig(), { certOnly: true })).toThrow(/domain\.enabled is false/);
  });
});

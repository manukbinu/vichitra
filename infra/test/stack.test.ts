import { Match, type Template } from 'aws-cdk-lib/assertions';
import { beforeAll, describe, expect, it } from 'vitest';
import { CACHE_CONTROL } from '@vichitra/shared';
import { parseConfig } from '../config/load-config.ts';
import { OUTPUT_KEYS } from '../lib/outputs.ts';
import {
  DOMAIN_CONFIG,
  CERT_ARN,
  onlyResource,
  referencedIds,
  render,
  resourcesOf,
  synth,
  testConfig,
} from './helpers.ts';

/** AWS managed CachingOptimized policy id. */
const CACHING_OPTIMIZED = '658327ea-f89d-4fab-a63d-7e88639e58f6';

type Json = Record<string, unknown>;
type Statement = {
  Sid?: string;
  Effect: string;
  Action: string | string[];
  Resource: unknown;
  Condition?: Json;
  Principal?: unknown;
};

let t: Template;
let resources: Record<string, { Type: string; Properties: Json; DependsOn?: string[] }>;

beforeAll(() => {
  t = synth(testConfig()).main as Template;
  resources = t.toJSON().Resources;
});

const logicalId = (type: string, predicate: (p: Json) => boolean) => {
  const hit = Object.entries(resources).find(
    ([, r]) => r.Type === type && predicate(r.Properties ?? {}),
  );
  if (!hit) throw new Error(`No ${type} matched`);
  return hit[0];
};

const bucketId = (role: string) =>
  logicalId('AWS::S3::Bucket', (p) => p.BucketName === `vichitra-prod-${role}-abc123`);

function distribution(comment: string) {
  const [id, r] = onlyResource(
    t,
    'AWS::CloudFront::Distribution',
    (res) => (res.Properties?.DistributionConfig as Json).Comment === comment,
  );
  return { id, config: (r.Properties as Json).DistributionConfig as Json };
}

function behaviors(config: Json): Record<string, Json> {
  const out: Record<string, Json> = { default: config.DefaultCacheBehavior as Json };
  for (const b of config.CacheBehaviors as Json[]) out[b.PathPattern as string] = b;
  return out;
}

function editorStatements(): Statement[] {
  const [, policy] = onlyResource(t, 'AWS::IAM::Policy', (r) =>
    String((r.Properties?.PolicyName as string) ?? '').includes('EditorPolicy'),
  );
  return ((policy.Properties as Json).PolicyDocument as { Statement: Statement[] }).Statement;
}

const actions = (s: Statement) => (Array.isArray(s.Action) ? s.Action : [s.Action]);
const resourcePaths = (s: Statement) =>
  (Array.isArray(s.Resource) ? s.Resource : [s.Resource]).map(render);

describe('zero Lambda', () => {
  it('has no Lambda functions and no custom resources', () => {
    for (const template of [t, synth(parseConfig(DOMAIN_CONFIG)).main as Template]) {
      template.resourceCountIs('AWS::Lambda::Function', 0);
      template.resourceCountIs('AWS::Lambda::LayerVersion', 0);
      template.resourceCountIs('AWS::CloudFormation::CustomResource', 0);
      const types = Object.values(
        template.toJSON().Resources as Record<string, { Type: string }>,
      ).map((r) => r.Type);
      expect(types.filter((type) => type.startsWith('Custom::'))).toEqual([]);
    }
  });

  it('has no database of any kind', () => {
    const types = Object.values(resources).map((r) => r.Type);
    expect(
      types.filter((type) =>
        /DynamoDB|RDS|DocDB|ElastiCache|Neptune|AppSync|ApiGateway/.test(type),
      ),
    ).toEqual([]);
  });

  it('synthesizes without circular dependencies', () => {
    // Template.fromStack already throws on cycles; assert the intended one-way edges too.
    const deps = (id: string) => {
      const r = resources[id];
      return new Set([...referencedIds(r?.Properties), ...(r?.DependsOn ?? [])]);
    };
    const site = distribution('vichitra-prod public site').id;
    const admin = distribution('vichitra-prod admin portal').id;
    const content = bucketId('content');
    expect(deps(content).has(admin)).toBe(true); // CORS → admin distribution
    expect(deps(content).has(site)).toBe(false);
    expect(deps(site).has(content)).toBe(true); // origin → content bucket
    expect(deps(admin).has(content)).toBe(false);
    const adminHeaders = logicalId(
      'AWS::CloudFront::ResponseHeadersPolicy',
      (p) => (p.ResponseHeadersPolicyConfig as Json).Comment === 'vichitra-prod admin portal',
    );
    expect(deps(adminHeaders).size).toBe(0); // CSP from literals only
  });
});

describe('S3 buckets', () => {
  it('creates exactly the three private buckets', () => {
    t.resourceCountIs('AWS::S3::Bucket', 3);
    for (const role of ['site', 'admin', 'content']) {
      const id = bucketId(role);
      const r = resources[id] as unknown as Json;
      expect(r.DeletionPolicy).toBe('Retain');
      expect(r.UpdateReplacePolicy).toBe('Retain');
      expect(resources[id]?.Properties).toMatchObject({
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          BlockPublicPolicy: true,
          IgnorePublicAcls: true,
          RestrictPublicBuckets: true,
        },
        OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] },
        BucketEncryption: {
          ServerSideEncryptionConfiguration: [
            { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
          ],
        },
      });
      // TLS-only bucket policy.
      t.hasResourceProperties('AWS::S3::BucketPolicy', {
        Bucket: { Ref: id },
        PolicyDocument: {
          Statement: Match.arrayWith([
            Match.objectLike({
              Effect: 'Deny',
              Action: 's3:*',
              Condition: { Bool: { 'aws:SecureTransport': 'false' } },
            }),
          ]),
        },
      });
    }
  });

  it('only lets CloudFront read (GetObject) through OAC, and never publicly', () => {
    for (const [, policy] of resourcesOf(t, 'AWS::S3::BucketPolicy')) {
      const statements = ((policy.Properties as Json).PolicyDocument as { Statement: Statement[] })
        .Statement;
      for (const s of statements.filter((x) => x.Effect === 'Allow')) {
        expect(s.Principal).toEqual({ Service: 'cloudfront.amazonaws.com' });
        expect(actions(s)).toEqual(['s3:GetObject']);
        expect(
          render(s.Condition?.StringEquals && (s.Condition.StringEquals as Json)['AWS:SourceArn']),
        ).toMatch(/:distribution\//);
      }
    }
    t.resourceCountIs('AWS::CloudFront::CloudFrontOriginAccessIdentity', 0);
  });

  it('versions the content bucket with the agreed lifecycle rules', () => {
    const p = resources[bucketId('content')]?.Properties as Json;
    expect(p.VersioningConfiguration).toEqual({ Status: 'Enabled' });
    expect((p.LifecycleConfiguration as Json).Rules).toEqual([
      {
        Id: 'content-noncurrent',
        Prefix: 'content/',
        Status: 'Enabled',
        NoncurrentVersionExpiration: { NoncurrentDays: 365, NewerNoncurrentVersions: 30 },
      },
      {
        Id: 'media-noncurrent',
        Prefix: 'media/',
        Status: 'Enabled',
        NoncurrentVersionExpiration: { NoncurrentDays: 90 },
      },
      { Id: 'expired-delete-markers', Status: 'Enabled', ExpiredObjectDeleteMarker: true },
      {
        Id: 'abort-incomplete-uploads',
        Status: 'Enabled',
        AbortIncompleteMultipartUpload: { DaysAfterInitiation: 1 },
      },
    ]);
    for (const role of ['site', 'admin'])
      expect(resources[bucketId(role)]?.Properties.VersioningConfiguration).toBeUndefined();
  });

  it('allows CORS from the admin distribution only', () => {
    const p = resources[bucketId('content')]?.Properties as Json;
    const rules = (p.CorsConfiguration as { CorsRules: Json[] }).CorsRules;
    expect(rules).toHaveLength(1);
    const rule = rules[0] as Json;
    expect(rule.AllowedMethods).toEqual(['GET', 'HEAD', 'PUT', 'DELETE']);
    expect(rule.AllowedHeaders).toEqual(['*']);
    expect(rule.ExposedHeaders).toEqual(['ETag', 'x-amz-version-id']);
    expect(rule.MaxAge).toBe(3600);
    const origins = (rule.AllowedOrigins as unknown[]).map(render);
    expect(origins).toEqual([
      `https://\${${distribution('vichitra-prod admin portal').id}.DomainName}`,
    ]);
    expect(origins.join(' ')).not.toMatch(/localhost|\*/);
    for (const role of ['site', 'admin'])
      expect(resources[bucketId(role)]?.Properties.CorsConfiguration).toBeUndefined();
  });
});

describe('site distribution', () => {
  it('uses PriceClass_200, HTTP/2+3, IPv6, index.html and HTTPS everywhere', () => {
    const { config } = distribution('vichitra-prod public site');
    expect(config).toMatchObject({
      PriceClass: 'PriceClass_200',
      HttpVersion: 'http2and3',
      IPV6Enabled: true,
      DefaultRootObject: 'index.html',
      Enabled: true,
    });
    for (const b of Object.values(behaviors(config)))
      expect(b.ViewerProtocolPolicy).toBe('redirect-to-https');
  });

  it('routes paths to the right origins through OAC', () => {
    const { config } = distribution('vichitra-prod public site');
    const origins = config.Origins as Json[];
    expect(origins).toHaveLength(2);
    for (const o of origins) {
      expect(o.OriginAccessControlId).toBeDefined();
      expect(o.S3OriginConfig).toEqual({ OriginAccessIdentity: '' });
    }
    const originOf = (bucket: string) =>
      (origins.find((o) => render(o.DomainName).includes(bucketId(bucket))) as Json).Id;
    const b = behaviors(config);
    expect(Object.keys(b).sort()).toEqual(['/assets/*', '/content/*', '/media/*', 'default']);
    expect(b.default?.TargetOriginId).toBe(originOf('site'));
    expect(b['/assets/*']?.TargetOriginId).toBe(originOf('site'));
    // One origin object (one OAC grant) for both content paths.
    expect(b['/content/*']?.TargetOriginId).toBe(originOf('content'));
    expect(b['/media/*']?.TargetOriginId).toBe(originOf('content'));
  });

  it('applies the agreed cache policies', () => {
    const b = behaviors(distribution('vichitra-prod public site').config);
    const html = logicalId('AWS::CloudFront::CachePolicy', (p) =>
      String((p.CachePolicyConfig as Json).Comment).includes('HTML'),
    );
    const contentJson = logicalId('AWS::CloudFront::CachePolicy', (p) =>
      String((p.CachePolicyConfig as Json).Comment).includes('content JSON'),
    );
    expect(b.default?.CachePolicyId).toEqual({ Ref: html });
    expect(b['/assets/*']?.CachePolicyId).toBe(CACHING_OPTIMIZED);
    expect(b['/media/*']?.CachePolicyId).toBe(CACHING_OPTIMIZED);
    expect(b['/content/*']?.CachePolicyId).toEqual({ Ref: contentJson });

    const none = {
      CookiesConfig: { CookieBehavior: 'none' },
      HeadersConfig: { HeaderBehavior: 'none' },
      QueryStringsConfig: { QueryStringBehavior: 'none' },
      EnableAcceptEncodingGzip: true,
      EnableAcceptEncodingBrotli: true,
    };
    expect(resources[html]?.Properties.CachePolicyConfig).toMatchObject({
      MinTTL: 0,
      DefaultTTL: 300,
      MaxTTL: 31_536_000,
      ParametersInCacheKeyAndForwardedToOrigin: none,
    });
    expect(resources[contentJson]?.Properties.CachePolicyConfig).toMatchObject({
      MinTTL: 0,
      DefaultTTL: 60,
      MaxTTL: 300,
      ParametersInCacheKeyAndForwardedToOrigin: none,
    });
    // The upload Cache-Control the edge honours (s-maxage) stays inside the policy's max TTL.
    expect(Number(/s-maxage=(\d+)/.exec(CACHE_CONTROL.contentJson)?.[1])).toBeLessThanOrEqual(300);
  });

  it('serves /404.html with a real 404 for missing objects', () => {
    const { config } = distribution('vichitra-prod public site');
    expect(config.CustomErrorResponses).toEqual([
      { ErrorCode: 403, ResponseCode: 404, ResponsePagePath: '/404.html', ErrorCachingMinTTL: 10 },
      { ErrorCode: 404, ResponseCode: 404, ResponsePagePath: '/404.html', ErrorCachingMinTTL: 10 },
    ]);
  });

  it('runs the site viewer-request function (JS 2.0) on the default behavior only', () => {
    const fn = logicalId('AWS::CloudFront::Function', (p) =>
      String(p.FunctionCode).includes('CANONICAL_HOST'),
    );
    expect(resources[fn]?.Properties).toMatchObject({
      AutoPublish: true,
      FunctionConfig: { Runtime: 'cloudfront-js-2.0' },
    });
    expect(resources[fn]?.Properties.FunctionCode).toContain("var CANONICAL_HOST = '';");
    expect(resources[fn]?.Properties.FunctionCode).not.toContain('__CANONICAL_HOST__');
    const b = behaviors(distribution('vichitra-prod public site').config);
    expect(b.default?.FunctionAssociations).toEqual([
      { EventType: 'viewer-request', FunctionARN: { 'Fn::GetAtt': [fn, 'FunctionARN'] } },
    ]);
    for (const path of ['/assets/*', '/content/*', '/media/*'])
      expect(b[path]?.FunctionAssociations).toBeUndefined();
  });
});

describe('admin distribution', () => {
  it('serves the admin bucket with the SPA function and no error responses', () => {
    const { config } = distribution('vichitra-prod admin portal');
    expect(config).toMatchObject({
      PriceClass: 'PriceClass_200',
      HttpVersion: 'http2and3',
      IPV6Enabled: true,
    });
    expect(config.CustomErrorResponses).toBeUndefined();
    const origins = config.Origins as Json[];
    expect(origins).toHaveLength(1);
    expect(render(origins[0]?.DomainName)).toContain(bucketId('admin'));
    const fn = logicalId('AWS::CloudFront::Function', (p) =>
      String((p.FunctionConfig as Json).Comment).startsWith('SPA fallback'),
    );
    expect(resources[fn]?.Properties.FunctionConfig).toMatchObject({
      Runtime: 'cloudfront-js-2.0',
    });
    expect(resources[fn]?.Properties.FunctionCode).toContain("request.uri = '/index.html'");
    const b = behaviors(config);
    expect(b.default?.FunctionAssociations).toEqual([
      { EventType: 'viewer-request', FunctionARN: { 'Fn::GetAtt': [fn, 'FunctionARN'] } },
    ]);
    for (const behavior of Object.values(b))
      expect(behavior.ViewerProtocolPolicy).toBe('redirect-to-https');
  });
});

describe('response headers policies', () => {
  const policy = (comment: string) =>
    resources[
      logicalId(
        'AWS::CloudFront::ResponseHeadersPolicy',
        (p) => (p.ResponseHeadersPolicyConfig as Json).Comment === comment,
      )
    ]?.Properties.ResponseHeadersPolicyConfig as Json;

  const security = {
    StrictTransportSecurity: {
      AccessControlMaxAgeSec: 63_072_000,
      IncludeSubdomains: true,
      Override: true,
    },
    ContentTypeOptions: { Override: true },
    FrameOptions: { FrameOption: 'DENY', Override: true },
    ReferrerPolicy: { ReferrerPolicy: 'strict-origin-when-cross-origin', Override: true },
  };

  it('site: HSTS, nosniff, DENY, referrer, permissions and the strict CSP', () => {
    const p = policy('vichitra-prod public site');
    expect(p.SecurityHeadersConfig).toMatchObject(security);
    const csp = ((p.SecurityHeadersConfig as Json).ContentSecurityPolicy as Json)
      .ContentSecurityPolicy as string;
    expect(csp).toMatch(/^default-src 'self'; script-src 'self'; /);
    expect(csp).toContain("form-action 'none'");
    expect(csp).toContain('upgrade-insecure-requests');
    const headers = (p.CustomHeadersConfig as { Items: Json[] }).Items.map((h) => h.Header);
    expect(headers).toEqual(['Permissions-Policy']);
  });

  it('admin: same plus noindex and the AWS connect-src', () => {
    const p = policy('vichitra-prod admin portal');
    expect(p.SecurityHeadersConfig).toMatchObject(security);
    const csp = ((p.SecurityHeadersConfig as Json).ContentSecurityPolicy as Json)
      .ContentSecurityPolicy as string;
    expect(csp).toContain('https://vichitra-prod-content-abc123.s3.ap-south-1.amazonaws.com');
    expect(csp).toContain('https://cognito-idp.ap-south-1.amazonaws.com');
    expect(csp).not.toMatch(/Token|\$\{/);
    const items = (p.CustomHeadersConfig as { Items: Json[] }).Items;
    expect(items).toContainEqual({
      Header: 'X-Robots-Tag',
      Value: 'noindex, nofollow',
      Override: true,
    });
    expect(items.map((h) => h.Header)).toContain('Permissions-Policy');
  });

  it('content/media: sandboxed; content JSON revalidated by browsers', () => {
    const behaviorsOf = behaviors(distribution('vichitra-prod public site').config);
    for (const [comment, path] of [
      ['vichitra-prod content JSON', '/content/*'],
      ['vichitra-prod media', '/media/*'],
    ] as const) {
      const p = policy(comment);
      expect(p.SecurityHeadersConfig).toMatchObject({
        ContentSecurityPolicy: {
          ContentSecurityPolicy: "default-src 'none'; sandbox",
          Override: true,
        },
        ContentTypeOptions: { Override: true },
      });
      const id = logicalId(
        'AWS::CloudFront::ResponseHeadersPolicy',
        (x) => (x.ResponseHeadersPolicyConfig as Json).Comment === comment,
      );
      expect(behaviorsOf[path]?.ResponseHeadersPolicyId).toEqual({ Ref: id });
    }
    expect(policy('vichitra-prod content JSON').CustomHeadersConfig).toEqual({
      Items: [{ Header: 'Cache-Control', Value: 'no-cache', Override: true }],
    });
    expect(policy('vichitra-prod media').CustomHeadersConfig).toBeUndefined();
  });
});

describe('Cognito', () => {
  it('user pool: invite-only, email sign-in, TOTP MFA required, strong passwords, retained', () => {
    const [id, pool] = onlyResource(t, 'AWS::Cognito::UserPool');
    expect(pool.Properties).toMatchObject({
      UserPoolTier: 'ESSENTIALS',
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: true },
      UsernameAttributes: ['email'],
      UsernameConfiguration: { CaseSensitive: false },
      MfaConfiguration: 'ON',
      EnabledMfas: ['SOFTWARE_TOKEN_MFA'],
      DeletionProtection: 'ACTIVE',
      AccountRecoverySetting: { RecoveryMechanisms: [{ Name: 'verified_email', Priority: 1 }] },
      Policies: {
        PasswordPolicy: {
          MinimumLength: 12,
          RequireUppercase: true,
          RequireLowercase: true,
          RequireNumbers: true,
          PasswordHistorySize: 3,
          TemporaryPasswordValidityDays: 7,
        },
      },
    });
    expect((resources[id] as unknown as Json).DeletionPolicy).toBe('Retain');
    const invite = (pool.Properties?.AdminCreateUserConfig as Json).InviteMessageTemplate as Json;
    expect(invite.EmailSubject).toBe('Your Vichitra Ink admin login');
    const body = render(invite.EmailMessage);
    expect(body).toContain(
      `https://\${${distribution('vichitra-prod admin portal').id}.DomainName}`,
    );
    expect(body).toContain('{username}');
    expect(body).toContain('{####}');
    t.resourceCountIs('AWS::IAM::Role', 3); // editor + the identity pool's two (unused) defaults; no SMS role
  });

  it('app client: SRP only, no secret, no OAuth, short tokens', () => {
    t.resourceCountIs('AWS::Cognito::UserPoolClient', 1);
    t.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      GenerateSecret: false,
      ExplicitAuthFlows: ['ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      AllowedOAuthFlowsUserPoolClient: false,
      PreventUserExistenceErrors: 'ENABLED',
      EnableTokenRevocation: true,
      AccessTokenValidity: 60,
      IdTokenValidity: 60,
      RefreshTokenValidity: 30 * 24 * 60,
      TokenValidityUnits: { AccessToken: 'minutes', IdToken: 'minutes', RefreshToken: 'minutes' },
      ReadAttributes: ['email'],
      WriteAttributes: [],
    });
  });

  it('identity pool: authenticated only, enhanced flow, token role mapping with Deny', () => {
    t.hasResourceProperties('AWS::Cognito::IdentityPool', {
      AllowUnauthenticatedIdentities: false,
      AllowClassicFlow: false,
      CognitoIdentityProviders: [Match.objectLike({ ServerSideTokenCheck: true })],
    });
    const [, attachment] = onlyResource(t, 'AWS::Cognito::IdentityPoolRoleAttachment');
    const mappings = Object.values((attachment.Properties as Json).RoleMappings as Json);
    expect(mappings).toHaveLength(1);
    expect(mappings[0]).toMatchObject({ Type: 'Token', AmbiguousRoleResolution: 'Deny' });
  });

  it("'admins' group maps to the editor role", () => {
    const editor = logicalId('AWS::IAM::Role', (p) =>
      String(p.Description ?? '').startsWith('Vichitra admin portal editor'),
    );
    t.hasResourceProperties('AWS::Cognito::UserPoolGroup', {
      GroupName: 'admins',
      RoleArn: { 'Fn::GetAtt': [editor, 'Arn'] },
    });
  });
});

describe('editor role (least privilege)', () => {
  it('trusts only authenticated identities of this identity pool, for 1 hour', () => {
    const editor = logicalId('AWS::IAM::Role', (p) =>
      String(p.Description ?? '').startsWith('Vichitra admin portal editor'),
    );
    const pool = logicalId('AWS::Cognito::IdentityPool', () => true);
    const role = resources[editor]?.Properties as Json;
    expect(role.MaxSessionDuration).toBe(3600);
    expect(role.ManagedPolicyArns).toBeUndefined();
    expect((role.AssumeRolePolicyDocument as { Statement: Statement[] }).Statement).toEqual([
      {
        Effect: 'Allow',
        Principal: { Federated: 'cognito-identity.amazonaws.com' },
        Action: ['sts:AssumeRoleWithWebIdentity', 'sts:TagSession'],
        Condition: {
          StringEquals: { 'cognito-identity.amazonaws.com:aud': { Ref: pool } },
          'ForAnyValue:StringLike': { 'cognito-identity.amazonaws.com:amr': 'authenticated' },
        },
      },
    ]);
  });

  it('has exactly the agreed statements', () => {
    const content = bucketId('content');
    const site = distribution('vichitra-prod public site').id;
    const arn = (suffix: string) => `\${${content}.Arn}/${suffix}`;
    const summary = editorStatements().map((s) => ({
      effect: s.Effect,
      actions: actions(s),
      resources: resourcePaths(s),
      condition: s.Condition,
    }));
    expect(summary).toEqual([
      {
        effect: 'Allow',
        actions: ['s3:GetObject'],
        resources: [arn('content/*.json'), arn('media/*')],
        condition: undefined,
      },
      {
        effect: 'Allow',
        actions: ['s3:PutObject'],
        resources: [arn('content/*.json')],
        condition: { Null: { 's3:if-match': 'false' } },
      },
      {
        effect: 'Allow',
        actions: ['s3:PutObject'],
        resources: [arn('content/*.json')],
        condition: { Null: { 's3:if-none-match': 'false' } },
      },
      {
        effect: 'Allow',
        actions: ['s3:PutObject'],
        resources: [arn('media/*.webp'), arn('media/*.jpg'), arn('media/*.png')],
        condition: { Null: { 's3:if-none-match': 'false' } },
      },
      {
        effect: 'Allow',
        actions: ['s3:DeleteObject'],
        resources: [arn('media/*')],
        condition: undefined,
      },
      {
        effect: 'Allow',
        actions: ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'],
        resources: [`arn:\${AWS::Partition}:cloudfront::123456789012:distribution/\${${site}}`],
        condition: undefined,
      },
      {
        effect: 'Deny',
        actions: ['s3:PutObject'],
        resources: [arn('*')],
        condition: { StringNotEqualsIfExists: { 's3:x-amz-storage-class': 'STANDARD' } },
      },
      {
        effect: 'Deny',
        actions: ['s3:PutObject'],
        resources: [arn('*')],
        condition: { Null: { 's3:x-amz-server-side-encryption-customer-algorithm': 'false' } },
      },
    ]);
  });

  it('can never list, destroy versions or touch ACLs (no IAM policy anywhere grants it)', () => {
    const granted = resourcesOf(t, 'AWS::IAM::Policy').flatMap(([, p]) =>
      ((p.Properties as Json).PolicyDocument as { Statement: Statement[] }).Statement.filter(
        (s) => s.Effect === 'Allow',
      ).flatMap(actions),
    );
    for (const action of granted) {
      expect(action).not.toMatch(/\*|List|Version|Acl|PutBucket|DeleteBucket/);
    }
    t.resourceCountIs('AWS::IAM::ManagedPolicy', 0);
    // The identity pool's default roles carry no permissions at all.
    for (const [, role] of resourcesOf(t, 'AWS::IAM::Role'))
      expect((role.Properties as Json).Policies).toBeUndefined();
  });
});

describe('budget and outputs', () => {
  it('emails at 80% actual and 100% forecast of the monthly budget', () => {
    t.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: { BudgetType: 'COST', TimeUnit: 'MONTHLY', BudgetLimit: { Amount: 5, Unit: 'USD' } },
      NotificationsWithSubscribers: [
        {
          Notification: {
            NotificationType: 'ACTUAL',
            ComparisonOperator: 'GREATER_THAN',
            Threshold: 80,
            ThresholdType: 'PERCENTAGE',
          },
          Subscribers: [{ SubscriptionType: 'EMAIL', Address: 'alerts@example.com' }],
        },
        {
          Notification: {
            NotificationType: 'FORECASTED',
            ComparisonOperator: 'GREATER_THAN',
            Threshold: 100,
            ThresholdType: 'PERCENTAGE',
          },
          Subscribers: [{ SubscriptionType: 'EMAIL', Address: 'alerts@example.com' }],
        },
      ],
    });
  });

  it('exports every output the deploy scripts read', () => {
    const outputs = t.toJSON().Outputs as Record<string, { Value: unknown }>;
    for (const key of OUTPUT_KEYS) expect(outputs[key], key).toBeDefined();
    expect(outputs.Region?.Value).toBe('ap-south-1');
    expect(render(outputs.SiteUrl?.Value)).toMatch(
      /^https:\/\/\$\{SiteDistribution\w+\.DomainName\}$/,
    );
    expect(render(outputs.AdminUrl?.Value)).toMatch(
      /^https:\/\/\$\{AdminDistribution\w+\.DomainName\}$/,
    );
  });

  it('never hard-codes a domain while none is configured', () => {
    expect(JSON.stringify(t.toJSON())).not.toMatch(/vichitra(ink)?\.com/i);
    t.resourceCountIs('AWS::Route53::RecordSet', 0);
    for (const comment of ['vichitra-prod public site', 'vichitra-prod admin portal']) {
      const { config } = distribution(comment);
      expect(config.Aliases).toBeUndefined();
      expect(config.ViewerCertificate).toBeUndefined();
    }
  });
});

describe('with a domain attached', () => {
  let d: Template;
  let dr: Record<string, { Type: string; Properties: Json }>;
  beforeAll(() => {
    d = synth(parseConfig(DOMAIN_CONFIG)).main as Template;
    dr = d.toJSON().Resources;
  });

  const dist = (comment: string) =>
    Object.values(dr).find(
      (r) =>
        r.Type === 'AWS::CloudFront::Distribution' &&
        (r.Properties.DistributionConfig as Json).Comment === comment,
    )?.Properties.DistributionConfig as Json;

  it('attaches hosts + the configured certificate ARN (no cross-region reference)', () => {
    const viewerCertificate = {
      AcmCertificateArn: CERT_ARN,
      SslSupportMethod: 'sni-only',
      MinimumProtocolVersion: 'TLSv1.2_2021',
    };
    expect(dist('vichitra-prod public site')).toMatchObject({
      Aliases: ['example.com', 'www.example.com'],
      ViewerCertificate: viewerCertificate,
    });
    expect(dist('vichitra-prod admin portal')).toMatchObject({
      Aliases: ['admin.example.com'],
      ViewerCertificate: viewerCertificate,
    });
    d.resourceCountIs('AWS::CertificateManager::Certificate', 0);
    d.resourceCountIs('AWS::SSM::Parameter', 0);
  });

  it('redirects to the canonical apex and creates Route 53 aliases', () => {
    const fn = Object.values(dr).find(
      (r) =>
        r.Type === 'AWS::CloudFront::Function' &&
        String(r.Properties.FunctionCode).includes('CANONICAL_HOST'),
    );
    expect(fn?.Properties.FunctionCode).toContain("var CANONICAL_HOST = 'example.com';");
    const records = Object.values(dr)
      .filter((r) => r.Type === 'AWS::Route53::RecordSet')
      .map((r) => `${String(r.Properties.Name)} ${String(r.Properties.Type)}`)
      .sort();
    expect(records).toEqual([
      'admin.example.com. A',
      'admin.example.com. AAAA',
      'example.com. A',
      'example.com. AAAA',
      'www.example.com. A',
      'www.example.com. AAAA',
    ]);
  });

  it('allows the admin host in CORS, CSP previews and the invitation', () => {
    const content = Object.values(dr).find(
      (r) =>
        r.Type === 'AWS::S3::Bucket' && r.Properties.BucketName === 'vichitra-prod-content-abc123',
    );
    const origins = (
      (content?.Properties.CorsConfiguration as { CorsRules: Json[] }).CorsRules[0]
        ?.AllowedOrigins as unknown[]
    ).map(render);
    expect(origins).toHaveLength(2);
    expect(origins).toContain('https://admin.example.com');
    const adminPolicy = Object.values(dr).find(
      (r) =>
        r.Type === 'AWS::CloudFront::ResponseHeadersPolicy' &&
        (r.Properties.ResponseHeadersPolicyConfig as Json).Comment === 'vichitra-prod admin portal',
    );
    expect(JSON.stringify(adminPolicy)).toContain('https://*.cloudfront.net https://example.com;');
    const pool = Object.values(dr).find((r) => r.Type === 'AWS::Cognito::UserPool');
    expect(JSON.stringify(pool?.Properties.AdminCreateUserConfig)).toContain(
      'Sign in at: https://admin.example.com',
    );
    const outputs = d.toJSON().Outputs as Record<string, { Value: unknown }>;
    expect(outputs.SiteUrl?.Value).toBe('https://example.com');
    expect(outputs.AdminUrl?.Value).toBe('https://admin.example.com');
  });
});

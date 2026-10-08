import { Duration } from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import { Construct } from 'constructs';

/**
 * Response-headers policies and the CSP strings they carry. CSPs are built from
 * config literals only (never from CloudFormation tokens), so they can be measured
 * at synth time and cannot create dependency cycles.
 */

/** CloudFront's limit for the Content-Security-Policy value in a response headers policy. */
export const CSP_MAX_LENGTH = 1783;

export type CspDirectives = Record<string, readonly string[]>;

/** Serialize directives; throws when the result would not fit in a CloudFront policy. */
export function buildCsp(directives: CspDirectives): string {
  const csp = Object.entries(directives)
    .map(([name, sources]) => (sources.length ? `${name} ${sources.join(' ')}` : name))
    .join('; ');
  if (csp.length > CSP_MAX_LENGTH)
    throw new Error(
      `CSP is ${csp.length} chars; CloudFront allows at most ${CSP_MAX_LENGTH}: ${csp.slice(0, 80)}…`,
    );
  if (/\$\{Token\[|[\r\n]/.test(csp))
    throw new Error('CSP must be built from literals, not CDK tokens');
  return csp;
}

const SITE_DIRECTIVES: CspDirectives = {
  'default-src': ["'self'"],
  'script-src': ["'self'"],
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:'],
  'font-src': ["'self'"],
  'connect-src': ["'self'"],
  'frame-src': ['https://www.google.com'],
  'object-src': ["'none'"],
  'base-uri': ["'self'"],
  'form-action': ["'none'"],
  'frame-ancestors': ["'none'"],
  'upgrade-insecure-requests': [],
};

/** Public site: self-hosted everything; Google Maps embed is the only frame. */
export function siteCsp(): string {
  return buildCsp(SITE_DIRECTIVES);
}

export interface AdminCspOptions {
  region: string;
  /** e.g. vichitra-prod-content-abc123.s3.ap-south-1.amazonaws.com */
  contentBucketHost: string;
  /** Apex domain when one is enabled (site images are previewed from it). */
  apex?: string;
}

/**
 * Admin portal: same as the site plus the AWS endpoints its browser SDK calls. Site
 * images are previewed from https://*.cloudfront.net (the site distribution's token
 * must not appear here — that would be a CloudFormation cycle) or the apex domain.
 */
export function adminCsp(o: AdminCspOptions): string {
  return buildCsp({
    ...SITE_DIRECTIVES,
    'img-src': [
      "'self'",
      'data:',
      'blob:',
      'https://*.cloudfront.net',
      ...(o.apex ? [`https://${o.apex}`] : []),
    ],
    'connect-src': [
      "'self'",
      `https://cognito-idp.${o.region}.amazonaws.com`,
      `https://cognito-identity.${o.region}.amazonaws.com`,
      `https://${o.contentBucketHost}`,
      'https://cloudfront.amazonaws.com',
    ],
    'worker-src': ["'self'", 'blob:'],
    'form-action': ["'self'"],
  });
}

/** /content/* and /media/*: nothing in these responses may ever execute on the site origin. */
export function contentCsp(): string {
  return buildCsp({ 'default-src': ["'none'"], sandbox: [] });
}

export const PERMISSIONS_POLICY =
  'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=(), browsing-topics=()';

const HSTS: cloudfront.ResponseSecurityHeadersBehavior['strictTransportSecurity'] = {
  accessControlMaxAge: Duration.days(730),
  includeSubdomains: true,
  override: true,
};

function pageSecurity(csp: string): cloudfront.ResponseSecurityHeadersBehavior {
  return {
    strictTransportSecurity: HSTS,
    contentTypeOptions: { override: true },
    frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
    referrerPolicy: {
      referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
      override: true,
    },
    contentSecurityPolicy: { contentSecurityPolicy: csp, override: true },
  };
}

export interface SecurityHeadersProps extends AdminCspOptions {
  stage: string;
}

/** The four response-headers policies used by the two distributions. */
export class SecurityHeaders extends Construct {
  readonly site: cloudfront.ResponseHeadersPolicy;
  readonly admin: cloudfront.ResponseHeadersPolicy;
  /** /content/*: also tells browsers to revalidate JSON every time (edge still caches ≤60s). */
  readonly content: cloudfront.ResponseHeadersPolicy;
  readonly media: cloudfront.ResponseHeadersPolicy;

  constructor(scope: Construct, id: string, props: SecurityHeadersProps) {
    super(scope, id);
    const permissions = { header: 'Permissions-Policy', value: PERMISSIONS_POLICY, override: true };

    this.site = new cloudfront.ResponseHeadersPolicy(this, 'Site', {
      comment: `vichitra-${props.stage} public site`,
      securityHeadersBehavior: pageSecurity(siteCsp()),
      customHeadersBehavior: { customHeaders: [permissions] },
    });

    this.admin = new cloudfront.ResponseHeadersPolicy(this, 'Admin', {
      comment: `vichitra-${props.stage} admin portal`,
      securityHeadersBehavior: pageSecurity(adminCsp(props)),
      customHeadersBehavior: {
        customHeaders: [
          permissions,
          { header: 'X-Robots-Tag', value: 'noindex, nofollow', override: true },
        ],
      },
    });

    const sandboxed: cloudfront.ResponseSecurityHeadersBehavior = {
      strictTransportSecurity: HSTS,
      contentTypeOptions: { override: true },
      contentSecurityPolicy: { contentSecurityPolicy: contentCsp(), override: true },
    };

    this.content = new cloudfront.ResponseHeadersPolicy(this, 'Content', {
      comment: `vichitra-${props.stage} content JSON`,
      securityHeadersBehavior: sandboxed,
      customHeadersBehavior: {
        customHeaders: [{ header: 'Cache-Control', value: 'no-cache', override: true }],
      },
    });

    this.media = new cloudfront.ResponseHeadersPolicy(this, 'Media', {
      comment: `vichitra-${props.stage} media`,
      securityHeadersBehavior: sandboxed,
    });
  }
}

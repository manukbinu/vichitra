import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import {
  IdentityPool,
  IdentityPoolProviderUrl,
  UserPoolAuthenticationProvider,
} from 'aws-cdk-lib/aws-cognito-identitypool';
import type * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as iam from 'aws-cdk-lib/aws-iam';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

export const ADMIN_GROUP = 'admins';

export interface AdminAuthProps {
  stage: string;
  contentBucket: s3.IBucket;
  /** The admin may invalidate this distribution only. */
  siteDistribution: cloudfront.IDistribution;
  /** https://… admin portal URL, put in the invitation email. */
  adminUrl: string;
  refreshTokenDays: number;
}

/** The invitation Cognito emails to a new admin. {username}/{####} are filled by Cognito. */
export function invitationBody(adminUrl: string): string {
  return [
    'Hello,',
    '',
    'You have been invited to manage the Vichitra Ink website.',
    '',
    `Sign in at: ${adminUrl}`,
    'Email: {username}',
    'Temporary password: {####}',
    '',
    'On first sign-in you will choose your own password and connect an authenticator app',
    '(Google Authenticator, Microsoft Authenticator, 1Password…). The temporary password expires in 7 days.',
  ].join('<br>');
}

/**
 * Admin sign-in: Cognito User Pool (SRP + mandatory TOTP) → Identity Pool → 1-hour
 * credentials for the least-privilege editor role. No content is stored in Cognito.
 */
export class AdminAuth extends Construct {
  readonly userPool: cognito.UserPool;
  readonly client: cognito.UserPoolClient;
  readonly identityPool: IdentityPool;
  readonly editorRole: iam.Role;

  constructor(scope: Construct, id: string, props: AdminAuthProps) {
    super(scope, id);

    this.userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `vichitra-${props.stage}-admins`,
      featurePlan: cognito.FeaturePlan.ESSENTIALS,
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      signInCaseSensitive: false,
      // TOTP only: an SMS/email second factor could be SIM-swapped to hijack the WhatsApp number.
      mfa: cognito.Mfa.REQUIRED,
      mfaSecondFactor: { otp: true, sms: false },
      passwordPolicy: {
        minLength: 12,
        requireUppercase: true,
        requireLowercase: true,
        requireDigits: true,
        requireSymbols: false,
        passwordHistorySize: 3,
        tempPasswordValidity: Duration.days(7),
      },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      userInvitation: {
        emailSubject: 'Your Vichitra Ink admin login',
        emailBody: invitationBody(props.adminUrl),
      },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    this.client = this.userPool.addClient('AdminClient', {
      userPoolClientName: `vichitra-${props.stage}-admin`,
      generateSecret: false,
      authFlows: { userSrp: true },
      disableOAuth: true,
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
      accessTokenValidity: Duration.hours(1),
      idTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(props.refreshTokenDays),
      readAttributes: new cognito.ClientAttributes().withStandardAttributes({ email: true }),
      writeAttributes: new cognito.ClientAttributes(),
    });

    // Default authenticated/unauthenticated roles are created empty by the L2; the editor
    // role is reached ONLY through the `admins` group claim (token mapping, ambiguous → Deny).
    this.identityPool = new IdentityPool(this, 'IdentityPool', {
      identityPoolName: `vichitra_${props.stage}_admin`,
      allowUnauthenticatedIdentities: false,
      allowClassicFlow: false,
      authenticationProviders: {
        userPools: [
          new UserPoolAuthenticationProvider({
            userPool: this.userPool,
            userPoolClient: this.client,
            disableServerSideTokenCheck: false,
          }),
        ],
      },
      roleMappings: [
        {
          mappingKey: 'adminPool',
          providerUrl: IdentityPoolProviderUrl.userPool(this.userPool, this.client),
          useToken: true,
          resolveAmbiguousRoles: false,
        },
      ],
    });

    this.editorRole = new iam.Role(this, 'EditorRole', {
      description: 'Vichitra admin portal editor (content bucket + site invalidation only)',
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.FederatedPrincipal(
        'cognito-identity.amazonaws.com',
        {
          StringEquals: { 'cognito-identity.amazonaws.com:aud': this.identityPool.identityPoolId },
          'ForAnyValue:StringLike': { 'cognito-identity.amazonaws.com:amr': 'authenticated' },
        },
        'sts:AssumeRoleWithWebIdentity',
      ).withSessionTags(),
    });

    new iam.Policy(this, 'EditorPolicy', {
      roles: [this.editorRole],
      statements: editorStatements(props.contentBucket, props.siteDistribution),
    });

    // Created beside (not under) the user pool: the identity pool depends on the whole
    // UserPool construct subtree, so a child group (which needs the editor role, which
    // trusts the identity pool) would form a CloudFormation cycle.
    new cognito.UserPoolGroup(this, 'AdminsGroup', {
      userPool: this.userPool,
      groupName: ADMIN_GROUP,
      description: 'Website editors (owner + developer)',
      precedence: 0,
      role: this.editorRole,
    });
  }
}

/**
 * Least privilege for the browser. JSON writes must be conditional (If-Match or
 * If-None-Match), media is create-only, nothing can list the bucket or destroy
 * versions — so every overwrite stays restorable.
 */
export function editorStatements(
  bucket: s3.IBucket,
  siteDistribution: cloudfront.IDistribution,
): iam.PolicyStatement[] {
  const json = bucket.arnForObjects('content/*.json');
  const media = bucket.arnForObjects('media/*');
  const mediaImages = ['webp', 'jpg', 'png'].map((ext) => bucket.arnForObjects(`media/*.${ext}`));
  return [
    new iam.PolicyStatement({
      sid: 'ReadContent',
      actions: ['s3:GetObject'],
      resources: [json, media],
    }),
    new iam.PolicyStatement({
      sid: 'UpdateJsonIfMatch',
      actions: ['s3:PutObject'],
      resources: [json],
      conditions: { Null: { 's3:if-match': 'false' } },
    }),
    new iam.PolicyStatement({
      sid: 'CreateJsonIfNoneMatch',
      actions: ['s3:PutObject'],
      resources: [json],
      conditions: { Null: { 's3:if-none-match': 'false' } },
    }),
    new iam.PolicyStatement({
      sid: 'CreateMediaOnly',
      actions: ['s3:PutObject'],
      resources: mediaImages,
      conditions: { Null: { 's3:if-none-match': 'false' } },
    }),
    new iam.PolicyStatement({
      sid: 'DeleteMedia',
      actions: ['s3:DeleteObject'],
      resources: [media],
    }),
    new iam.PolicyStatement({
      sid: 'InvalidateSite',
      actions: ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'],
      resources: [siteDistribution.distributionArn],
    }),
    new iam.PolicyStatement({
      sid: 'DenyNonStandardStorage',
      effect: iam.Effect.DENY,
      actions: ['s3:PutObject'],
      resources: [bucket.arnForObjects('*')],
      conditions: { StringNotEqualsIfExists: { 's3:x-amz-storage-class': 'STANDARD' } },
    }),
    new iam.PolicyStatement({
      sid: 'DenySseC',
      effect: iam.Effect.DENY,
      actions: ['s3:PutObject'],
      resources: [bucket.arnForObjects('*')],
      conditions: { Null: { 's3:x-amz-server-side-encryption-customer-algorithm': 'false' } },
    }),
  ];
}

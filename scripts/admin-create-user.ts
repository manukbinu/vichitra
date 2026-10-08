/**
 * npm run admin:create-user -- --email owner@example.com [--resend] [--stage prod]
 *
 * Invites an admin. Cognito generates the temporary password and EMAILS it with the
 * admin URL, so it never appears in this terminal or in shell history. The user is
 * added to the `admins` group (the only path to the editor IAM role). On first sign-in
 * they choose a password and pair an authenticator app (TOTP MFA is mandatory).
 */
import {
  AdminAddUserToGroupCommand,
  AdminCreateUserCommand,
  AdminGetUserCommand,
  type CognitoIdentityProviderClient,
} from '@aws-sdk/client-cognito-identity-provider';
import { z } from 'zod';
import { STAGE_OPTION, parseCli } from './lib/args.ts';
import { awsClients, errorName } from './lib/aws.ts';
import { infraConfig } from './lib/config.ts';
import { fail, log, run } from './lib/log.ts';
import { getStackOutputs } from './lib/stack-outputs.ts';

/** Must match ADMIN_GROUP in infra/lib/constructs/admin-auth.ts (kept literal to avoid loading CDK). */
const ADMIN_GROUP = 'admins';

const USAGE = `
Usage: npm run admin:create-user -- --email someone@example.com [--resend]

  --email    the admin's email address (also their sign-in name)
  --resend   re-send the invitation (only while the user has not signed in yet)
  --stage    infra/config/<stage>.json to use (default prod)
`;

async function userStatus(
  cognito: CognitoIdentityProviderClient,
  userPoolId: string,
  email: string,
) {
  try {
    const user = await cognito.send(
      new AdminGetUserCommand({ UserPoolId: userPoolId, Username: email }),
    );
    return user.UserStatus ?? 'UNKNOWN';
  } catch (e) {
    if (errorName(e) === 'UserNotFoundException') return null;
    throw e;
  }
}

run(async () => {
  const args = parseCli(USAGE, {
    ...STAGE_OPTION,
    email: { type: 'string' },
    resend: { type: 'boolean', default: false },
  });
  const parsed = z.email().safeParse(args.email?.trim().toLowerCase());
  if (!parsed.success) fail(`--email must be a valid email address.\n${USAGE}`);
  const email = parsed.data;

  const config = infraConfig(args.stage);
  const { cognito, cloudFormation } = awsClients(config);
  const outputs = await getStackOutputs(cloudFormation, config);
  const userPoolId = outputs.UserPoolId;

  const status = await userStatus(cognito, userPoolId, email);
  if (status && !args.resend) {
    log.info(`${email} already exists (status ${status}).`);
    if (status === 'FORCE_CHANGE_PASSWORD')
      log.info('They have not signed in yet: add --resend to email a new invitation.');
  } else if (status && args.resend) {
    if (status !== 'FORCE_CHANGE_PASSWORD')
      fail(
        `${email} has already signed in (status ${status}); use "Forgot password" on the sign-in page instead.`,
      );
    await cognito.send(
      new AdminCreateUserCommand({
        UserPoolId: userPoolId,
        Username: email,
        MessageAction: 'RESEND',
        DesiredDeliveryMediums: ['EMAIL'],
      }),
    );
    log.ok(`Invitation re-sent to ${email}.`);
  } else {
    await cognito.send(
      new AdminCreateUserCommand({
        UserPoolId: userPoolId,
        Username: email,
        // The invitation goes to this address, so it is verified (needed for "Forgot password").
        UserAttributes: [
          { Name: 'email', Value: email },
          { Name: 'email_verified', Value: 'true' },
        ],
        DesiredDeliveryMediums: ['EMAIL'],
      }),
    );
    log.ok(`Invitation emailed to ${email} by Cognito (temporary password valid for 7 days).`);
  }

  await cognito.send(
    new AdminAddUserToGroupCommand({
      UserPoolId: userPoolId,
      Username: email,
      GroupName: ADMIN_GROUP,
    }),
  );
  log.ok(`${email} is in the "${ADMIN_GROUP}" group.`);
  log.step('Next');
  log.info(`They sign in at ${outputs.AdminUrl} with the emailed temporary password,`);
  log.info('choose their own password and scan the QR code with an authenticator app.');
  log.dim('The invitation can land in spam: it comes from no-reply@verificationemail.com.');
});

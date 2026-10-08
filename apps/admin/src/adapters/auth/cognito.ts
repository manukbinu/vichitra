import { Amplify } from 'aws-amplify';
import {
  confirmResetPassword,
  confirmSignIn,
  fetchAuthSession,
  fetchUserAttributes,
  getCurrentUser,
  resetPassword,
  setUpTOTP,
  signIn,
  signOut,
  updateMFAPreference,
  updatePassword,
  verifyTOTPSetup,
  type SignInOutput,
} from 'aws-amplify/auth';
import type { AdminRuntimeConfig } from '@vichitra/shared';
import {
  TOTP_ISSUER,
  type AdminUser,
  type AuthAdapter,
  type AwsCredentials,
  type SignInStep,
  type TotpSetup,
} from './types';

/**
 * Cognito via Amplify v6 (auth category only). The user pool requires TOTP MFA, so a
 * first sign-in walks: temporary password → new password → pair authenticator (QR) → done.
 */
export class CognitoAuth implements AuthAdapter {
  readonly mode = 'aws' as const;
  private pendingEmail = '';

  constructor(config: AdminRuntimeConfig) {
    Amplify.configure({
      Auth: {
        Cognito: {
          userPoolId: config.userPoolId,
          userPoolClientId: config.userPoolClientId,
          identityPoolId: config.identityPoolId,
          loginWith: { email: true },
          allowGuestAccess: false,
        },
      },
    });
  }

  async getCurrentUser(): Promise<AdminUser | null> {
    try {
      const user = await getCurrentUser();
      const loginId = user.signInDetails?.loginId;
      if (loginId) return { email: loginId };
      const attrs = await fetchUserAttributes();
      return { email: attrs.email ?? user.username };
    } catch {
      return null;
    }
  }

  async signIn(email: string, password: string): Promise<SignInStep> {
    this.pendingEmail = email.trim();
    try {
      return await this.next(await signIn({ username: this.pendingEmail, password }));
    } catch (e) {
      // A stale session from an earlier visit blocks a fresh sign-in; clear it and retry once.
      if ((e as Error).name === 'UserAlreadyAuthenticatedException') {
        await signOut();
        return this.next(await signIn({ username: this.pendingEmail, password }));
      }
      throw e;
    }
  }

  async confirmNewPassword(newPassword: string): Promise<SignInStep> {
    return this.next(await confirmSignIn({ challengeResponse: newPassword }));
  }

  async confirmTotp(code: string): Promise<SignInStep> {
    return this.next(await confirmSignIn({ challengeResponse: code.trim() }));
  }

  async verifyTotpSetup(code: string): Promise<SignInStep> {
    return this.next(await confirmSignIn({ challengeResponse: code.trim() }));
  }

  async forgotPassword(email: string): Promise<{ destination?: string }> {
    const out = await resetPassword({ username: email.trim() });
    return { destination: out.nextStep.codeDeliveryDetails.destination };
  }

  async confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void> {
    await confirmResetPassword({
      username: email.trim(),
      confirmationCode: code.trim(),
      newPassword,
    });
  }

  async changePassword(oldPassword: string, newPassword: string): Promise<void> {
    await updatePassword({ oldPassword, newPassword });
  }

  async setupTotp(): Promise<TotpSetup> {
    const details = await setUpTOTP();
    const user = await this.getCurrentUser();
    return {
      uri: details.getSetupUri(TOTP_ISSUER, user?.email).toString(),
      secret: details.sharedSecret,
    };
  }

  async verifyTotp(code: string): Promise<void> {
    await verifyTOTPSetup({ code: code.trim() });
    await updateMFAPreference({ totp: 'PREFERRED' });
  }

  async signOut(options?: { global?: boolean }): Promise<void> {
    await signOut({ global: options?.global ?? false });
  }

  async getAwsCredentials(): Promise<AwsCredentials> {
    const session = await fetchAuthSession();
    const creds = session.credentials;
    if (!creds) throw new Error('Your session has expired. Please sign in again.');
    return {
      accessKeyId: creds.accessKeyId,
      secretAccessKey: creds.secretAccessKey,
      sessionToken: creds.sessionToken,
      expiration: creds.expiration,
    };
  }

  /** Map Amplify's nextStep to the screens we have. TOTP is the only MFA type offered. */
  private async next(out: SignInOutput): Promise<SignInStep> {
    const step = out.nextStep;
    switch (step.signInStep) {
      case 'DONE':
        return { step: 'done' };
      case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED':
        return { step: 'new-password-required' };
      case 'CONTINUE_SIGN_IN_WITH_TOTP_SETUP':
        return {
          step: 'totp-setup',
          uri: step.totpSetupDetails
            .getSetupUri(TOTP_ISSUER, this.pendingEmail || undefined)
            .toString(),
          secret: step.totpSetupDetails.sharedSecret,
        };
      case 'CONFIRM_SIGN_IN_WITH_TOTP_CODE':
        return { step: 'totp-code' };
      case 'CONTINUE_SIGN_IN_WITH_MFA_SELECTION':
      case 'CONTINUE_SIGN_IN_WITH_MFA_SETUP_SELECTION':
        return this.next(await confirmSignIn({ challengeResponse: 'TOTP' }));
      case 'RESET_PASSWORD':
        return { step: 'reset-password' };
      default:
        throw new Error(
          `This sign-in step is not supported here (${step.signInStep}). Ask your developer for help.`,
        );
    }
  }
}

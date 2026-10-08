/**
 * Sign-in for the admin. Production = Cognito (SRP + required TOTP MFA) via Amplify v6;
 * local development = a one-click stand-in. Screens only talk to this interface.
 */
export interface AdminUser {
  email: string;
}

export interface TotpSetup {
  /** otpauth:// URI rendered as a QR code. */
  uri: string;
  /** Same secret, for typing into an authenticator app by hand. */
  secret: string;
}

/** Where the sign-in state machine goes next. */
export type SignInStep =
  | { step: 'done' }
  | { step: 'new-password-required' }
  | ({ step: 'totp-setup' } & TotpSetup)
  | { step: 'totp-code' }
  | { step: 'reset-password' };

/** Temporary AWS credentials from the Identity Pool (S3 + CloudFront calls). */
export interface AwsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  expiration?: Date;
}

export interface AuthAdapter {
  readonly mode: 'aws' | 'local';
  getCurrentUser(): Promise<AdminUser | null>;
  signIn(email: string, password: string): Promise<SignInStep>;
  /** First sign-in: replace the temporary password from the invitation email. */
  confirmNewPassword(newPassword: string): Promise<SignInStep>;
  /** Sign-in with an existing authenticator: the 6-digit code. */
  confirmTotp(code: string): Promise<SignInStep>;
  /** First sign-in: the first code from the newly paired authenticator. */
  verifyTotpSetup(code: string): Promise<SignInStep>;
  /** Emails a reset code. Returns where it was sent (masked), when known. */
  forgotPassword(email: string): Promise<{ destination?: string }>;
  confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void>;
  changePassword(oldPassword: string, newPassword: string): Promise<void>;
  /** Re-pair an authenticator app while signed in (new phone). */
  setupTotp(): Promise<TotpSetup>;
  verifyTotp(code: string): Promise<void>;
  /** global: also signs out every other device (revokes refresh tokens). */
  signOut(options?: { global?: boolean }): Promise<void>;
  getAwsCredentials(): Promise<AwsCredentials>;
}

/** Shown on the authenticator app next to the account name. */
export const TOTP_ISSUER = 'Vichitra Ink Admin';

/** Mirrors the Cognito password policy in infra (12+ chars, upper, lower, digit). */
export function passwordProblems(pw: string): string[] {
  const problems: string[] = [];
  if (pw.length < 12) problems.push('at least 12 characters');
  if (!/[A-Z]/.test(pw)) problems.push('a capital letter');
  if (!/[a-z]/.test(pw)) problems.push('a small letter');
  if (!/\d/.test(pw)) problems.push('a number');
  return problems;
}

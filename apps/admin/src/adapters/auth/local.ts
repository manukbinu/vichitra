import type { AdminUser, AuthAdapter, AwsCredentials, SignInStep, TotpSetup } from './types';

/**
 * DEV-ONLY stand-in for Cognito: one click signs you in as a local user. Only reachable
 * when `import.meta.env.DEV && config.mode === 'local'` (see adapters/index.ts), so a
 * production build tree-shakes this module away (checked by test/dist.test.ts).
 */
const KEY = 'vichitra-local-auth';
export const LOCAL_USER_EMAIL = 'owner@local.test';

function read(): AdminUser | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AdminUser) : null;
  } catch {
    return null;
  }
}

export class LocalAuth implements AuthAdapter {
  readonly mode = 'local' as const;

  async getCurrentUser(): Promise<AdminUser | null> {
    return read();
  }

  async signIn(email: string): Promise<SignInStep> {
    const user = { email: email.trim() || LOCAL_USER_EMAIL };
    try {
      sessionStorage.setItem(KEY, JSON.stringify(user));
    } catch {
      /* private mode: stay signed in for this page only */
    }
    return { step: 'done' };
  }

  async confirmNewPassword(): Promise<SignInStep> {
    return { step: 'done' };
  }

  async confirmTotp(): Promise<SignInStep> {
    return { step: 'done' };
  }

  async verifyTotpSetup(): Promise<SignInStep> {
    return { step: 'done' };
  }

  async forgotPassword(): Promise<{ destination?: string }> {
    return { destination: 'your local inbox (nothing is sent in local mode)' };
  }

  async confirmForgotPassword(): Promise<void> {}

  async changePassword(): Promise<void> {}

  async setupTotp(): Promise<TotpSetup> {
    const secret = 'LOCALMODEDEMOSECRET234567';
    return {
      uri: `otpauth://totp/Local:${LOCAL_USER_EMAIL}?secret=${secret}&issuer=Local`,
      secret,
    };
  }

  async verifyTotp(): Promise<void> {}

  async signOut(): Promise<void> {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }

  async getAwsCredentials(): Promise<AwsCredentials> {
    throw new Error('Local mode does not use AWS.');
  }
}

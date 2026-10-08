import { LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { friendlyAuthError } from '@/adapters/auth/errors';
import { passwordProblems, type SignInStep } from '@/adapters/auth/types';
import { useAuth } from '@/auth/context';
import { Splash } from '@/auth/RequireAuth';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/misc';
import { useServices } from '@/data/services';
import { AuthLayout } from './AuthLayout';
import { CodeField, PlainField } from './PlainField';
import { TotpPairing } from './TotpPairing';

type Stage =
  Exclude<SignInStep, { step: 'done' } | { step: 'reset-password' }> | { step: 'credentials' };

const TITLES: Record<Stage['step'], { title: string; description: string }> = {
  credentials: {
    title: 'Sign in',
    description: 'Manage designs, events, offers and website text.',
  },
  'new-password-required': {
    title: 'Choose your password',
    description: 'This is your first sign-in. Replace the temporary password from the email.',
  },
  'totp-setup': {
    title: 'Protect your account',
    description: 'Connect an authenticator app. You’ll use it each time you sign in.',
  },
  'totp-code': {
    title: 'Enter your code',
    description: 'Open your authenticator app and type the 6-digit code.',
  },
};

/**
 * Sign-in state machine (Cognito via the auth adapter):
 * credentials → [new password] → [pair authenticator | authenticator code] → done.
 */
export function LoginScreen() {
  const { auth, dev } = useServices();
  const { status, user, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [stage, setStage] = useState<Stage>({ step: 'credentials' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === 'loading') return <Splash />;
  if (user) return <Navigate to={from} replace />;

  const advance = async (next: SignInStep) => {
    setCode('');
    if (next.step === 'done') {
      await refresh();
      navigate(from, { replace: true });
      return;
    }
    if (next.step === 'reset-password') {
      navigate('/forgot-password', { state: { email, reason: 'reset-required' } });
      return;
    }
    setStage(next);
  };

  const run = async (action: () => Promise<SignInStep>) => {
    setBusy(true);
    setError(null);
    try {
      await advance(await action());
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    switch (stage.step) {
      case 'credentials':
        void run(() => auth.signIn(email, password));
        break;
      case 'new-password-required': {
        const problems = passwordProblems(newPassword);
        if (problems.length) return setError(`Your new password needs ${problems.join(', ')}.`);
        if (newPassword !== confirmPassword) return setError('The two passwords don’t match.');
        void run(() => auth.confirmNewPassword(newPassword));
        break;
      }
      case 'totp-setup':
        void run(() => auth.verifyTotpSetup(code));
        break;
      case 'totp-code':
        void run(() => auth.confirmTotp(code));
        break;
    }
  };

  const { title, description } = TITLES[stage.step];
  return (
    <AuthLayout title={title} description={description}>
      {dev ? (
        <div className="mb-5 space-y-2">
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            loading={busy}
            onClick={() => void run(() => auth.signIn(email, ''))}
          >
            <LogIn aria-hidden /> {dev.signInLabel}
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            No password or authenticator needed on this computer.
          </p>
        </div>
      ) : null}
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {stage.step === 'credentials' ? (
          <>
            <PlainField
              label="Email"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <PlainField
              label="Password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </>
        ) : null}

        {stage.step === 'new-password-required' ? (
          <>
            <PlainField
              label="New password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              hint="At least 12 characters, with a capital letter, a small letter and a number."
              required
            />
            <PlainField
              label="Type it again"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </>
        ) : null}

        {stage.step === 'totp-setup' ? (
          <>
            <TotpPairing uri={stage.uri} secret={stage.secret} />
            <CodeField value={code} onChange={setCode} />
          </>
        ) : null}

        {stage.step === 'totp-code' ? <CodeField value={code} onChange={setCode} /> : null}

        {error ? <Notice tone="danger">{error}</Notice> : null}

        <Button
          type="submit"
          variant={dev ? 'secondary' : 'primary'}
          size="lg"
          loading={busy}
          disabled={
            (stage.step === 'totp-setup' || stage.step === 'totp-code') && code.length !== 6
          }
        >
          {stage.step === 'credentials'
            ? 'Sign in'
            : stage.step === 'new-password-required'
              ? 'Save password'
              : 'Continue'}
        </Button>

        {stage.step === 'credentials' ? (
          <Link
            to="/forgot-password"
            state={{ email }}
            className="text-center text-[15px] font-semibold text-link hover:underline"
          >
            Forgot password?
          </Link>
        ) : (
          <button
            type="button"
            className="text-center text-sm font-semibold text-muted-foreground hover:text-foreground"
            onClick={() => {
              setStage({ step: 'credentials' });
              setError(null);
            }}
          >
            Start again
          </button>
        )}
      </form>
    </AuthLayout>
  );
}

import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { friendlyAuthError } from '@/adapters/auth/errors';
import { passwordProblems } from '@/adapters/auth/types';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/misc';
import { useServices } from '@/data/services';
import { AuthLayout } from './AuthLayout';
import { PlainField } from './PlainField';

/** Reset by emailed code: email → code + new password → back to sign-in. */
export function ForgotPasswordScreen() {
  const { auth } = useServices();
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as { email?: string; reason?: string };
  const [email, setEmail] = useState(state.email ?? '');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!email.trim()) return setError('Enter the email you sign in with.');
    setBusy(true);
    setError(null);
    try {
      const { destination } = await auth.forgotPassword(email);
      setSentTo(destination ?? email);
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e: FormEvent) => {
    e.preventDefault();
    const problems = passwordProblems(password);
    if (problems.length) return setError(`Your new password needs ${problems.join(', ')}.`);
    setBusy(true);
    setError(null);
    try {
      await auth.confirmForgotPassword(email, code, password);
      toast.success('Password changed. Please sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Reset your password"
      description={
        state.reason === 'reset-required'
          ? 'Your password must be reset before you can sign in.'
          : 'We’ll email you a code to choose a new password.'
      }
    >
      {sentTo === null ? (
        <form onSubmit={(e) => void sendCode(e)} className="flex flex-col gap-4" noValidate>
          <PlainField
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button type="submit" variant="primary" size="lg" loading={busy}>
            Email me a code
          </Button>
        </form>
      ) : (
        <form onSubmit={(e) => void reset(e)} className="flex flex-col gap-4" noValidate>
          <Notice tone="info">
            We sent a code to {sentTo}. It can take a minute to arrive — check spam too.
          </Notice>
          <PlainField
            label="Code from the email"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={(e) => setCode(e.target.value.trim())}
            required
          />
          <PlainField
            label="New password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint="At least 12 characters, with a capital letter, a small letter and a number."
            required
          />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <Button type="submit" variant="primary" size="lg" loading={busy}>
            Save new password
          </Button>
          <button
            type="button"
            className="text-sm font-semibold text-muted-foreground hover:text-foreground"
            onClick={() => void sendCode()}
          >
            Send the code again
          </button>
        </form>
      )}
      <Link
        to="/login"
        className="mt-4 block text-center text-[15px] font-semibold text-link hover:underline"
      >
        Back to sign in
      </Link>
    </AuthLayout>
  );
}

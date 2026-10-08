import { KeyRound, LogOut, Smartphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { friendlyAuthError } from '@/adapters/auth/errors';
import { passwordProblems, type TotpSetup } from '@/adapters/auth/types';
import { useAuth } from '@/auth/context';
import { PageHeader } from '@/components/layout/PageHeader';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, Notice } from '@/components/ui/misc';
import { useServices } from '@/data/services';
import { CodeField, PlainField } from './auth/PlainField';
import { TotpPairing } from './auth/TotpPairing';

function ChangePassword() {
  const { auth } = useServices();
  const [oldPw, setOldPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problems = newPw ? passwordProblems(newPw) : [];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (problems.length) return setError(`The new password needs ${problems.join(', ')}.`);
    if (newPw !== again) return setError('The two new passwords don’t match.');
    setBusy(true);
    try {
      await auth.changePassword(oldPw, newPw);
      setOldPw('');
      setNewPw('');
      setAgain('');
      toast.success('Password changed.');
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Change password"
        description="At least 12 characters with a capital letter, a small letter and a number."
      />
      <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate>
        <PlainField
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={oldPw}
          onChange={(e) => setOldPw(e.target.value)}
          required
        />
        <PlainField
          label="New password"
          type="password"
          autoComplete="new-password"
          value={newPw}
          onChange={(e) => setNewPw(e.target.value)}
          hint={
            problems.length
              ? `Still needs: ${problems.join(', ')}`
              : newPw
                ? 'Looks good.'
                : undefined
          }
          required
        />
        <PlainField
          label="New password again"
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          required
        />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          disabled={!oldPw || !newPw || !again}
        >
          {busy ? null : <KeyRound aria-hidden />} Change password
        </Button>
      </form>
    </Card>
  );
}

function RepairAuthenticator() {
  const { auth } = useServices();
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      setSetup(await auth.setupTotp());
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await auth.verifyTotp(code);
      setSetup(null);
      setCode('');
      toast.success('New authenticator app connected. The old one no longer works.');
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Authenticator app"
        description="Got a new phone? Connect the authenticator app on it here. The old app stops working once the new one is confirmed."
      />
      {setup ? (
        <form onSubmit={(e) => void verify(e)} className="space-y-4">
          <TotpPairing uri={setup.uri} secret={setup.secret} />
          <CodeField value={code} onChange={setCode} />
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary" loading={busy} disabled={code.length !== 6}>
              Confirm new app
            </Button>
            <Button variant="ghost" onClick={() => setSetup(null)} disabled={busy}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <>
          {error ? (
            <Notice tone="danger" className="mb-3">
              {error}
            </Notice>
          ) : null}
          <Button loading={busy} onClick={() => void start()}>
            {busy ? null : <Smartphone aria-hidden />} Connect a new phone
          </Button>
        </>
      )}
    </Card>
  );
}

export function AccountScreen() {
  const { user, signOut } = useAuth();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <PageHeader title="My account" description={user?.email} />
      <div className="space-y-4">
        <ChangePassword />
        <RepairAuthenticator />
        <Card>
          <CardHeader
            title="Sign out everywhere"
            description="Lost a phone, or signed in on someone else’s device? This signs out every device, including this one."
          />
          <Button variant="destructive" onClick={() => setConfirm(true)}>
            <LogOut aria-hidden /> Sign out everywhere
          </Button>
        </Card>
      </div>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sign out on every device?</AlertDialogTitle>
            <AlertDialogDescription>
              You’ll need your password and authenticator code to sign in again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void signOut({ global: true })}>
              Sign out everywhere
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

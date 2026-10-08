import { ChevronRight, ExternalLink, LogOut, UserRound, Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth } from '@/auth/context';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/misc';
import { useServices } from '@/data/services';

function Row({
  to,
  href,
  icon,
  title,
  hint,
}: {
  to?: string;
  href?: string;
  icon: ReactNode;
  title: string;
  hint: string;
}) {
  const body = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted [&_svg]:size-5">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{title}</span>
        <span className="block text-sm text-muted-foreground">{hint}</span>
      </span>
      {href ? (
        <ExternalLink className="size-4 text-muted-foreground" aria-hidden />
      ) : (
        <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
      )}
    </>
  );
  const cls = 'flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted/60';
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {body}
    </a>
  ) : (
    <Link to={to ?? '/'} className={cls}>
      {body}
    </Link>
  );
}

/** Phone "More" tab: the pages that don't fit in the bottom bar. */
export function MoreScreen() {
  const { config } = useServices();
  const { user, signOut } = useAuth();
  return (
    <>
      <PageHeader title="More" description={user ? `Signed in as ${user.email}` : undefined} />
      <Card className="divide-y overflow-hidden p-0 sm:p-0">
        <Row
          to="/account"
          icon={<UserRound />}
          title="My account"
          hint="Password, authenticator app, sign out everywhere"
        />
        <Row
          to="/maintenance"
          icon={<Wrench />}
          title="Backup & refresh"
          hint="Download a backup, refresh the website"
        />
        <Row
          href={config.siteUrl}
          icon={<ExternalLink />}
          title="View the website"
          hint="Opens in a new tab"
        />
      </Card>
      <Button variant="secondary" className="mt-6 w-full sm:w-auto" onClick={() => void signOut()}>
        <LogOut aria-hidden /> Sign out
      </Button>
    </>
  );
}

export function NotFoundScreen() {
  return (
    <Card className="mx-auto max-w-lg text-center">
      <h1 className="text-lg font-bold">Page not found</h1>
      <p className="mt-1 text-muted-foreground">This admin page doesn’t exist.</p>
      <Button asChild variant="primary" className="mt-4">
        <Link to="/">Go to the dashboard</Link>
      </Button>
    </Card>
  );
}

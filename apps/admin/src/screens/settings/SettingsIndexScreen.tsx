import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Card } from '@/components/ui/misc';
import { useDoc } from '@/data/hooks';
import { reviewRoute } from '@/data/needsReview';
import { SETTINGS_PAGES } from './meta';

/** List of settings pages, with a badge where details still need the owner's confirmation. */
export function SettingsIndexScreen() {
  const settings = useDoc('settings');
  const pending = settings.data?.data.meta.needsReview ?? [];
  const countFor = (slug: string) =>
    pending.filter((key) => reviewRoute(key) === `/settings/${slug}`).length;
  return (
    <>
      <PageHeader title="Website settings" description="Each page has its own Save button." />
      <Card className="divide-y overflow-hidden p-0 sm:p-0">
        {SETTINGS_PAGES.map((page) => {
          const Icon = page.icon;
          const count = countFor(page.slug);
          return (
            <Link
              key={page.slug}
              to={`/settings/${page.slug}`}
              className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted/60"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{page.title}</span>
                <span className="block text-sm text-muted-foreground">{page.description}</span>
              </span>
              {count ? <Badge tone="warning">{count} to confirm</Badge> : null}
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          );
        })}
      </Card>
    </>
  );
}

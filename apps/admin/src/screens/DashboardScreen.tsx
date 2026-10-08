import {
  ArrowRight,
  CircleCheck,
  ExternalLink,
  ImagePlus,
  ListChecks,
  MessageCircle,
  Percent,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  CATEGORY_IDS,
  formatIstRange,
  getPostStatus,
  MAX_DESIGNS,
  POST_TYPE_LABEL,
  selectSitePosts,
  WARN_DESIGNS,
} from '@vichitra/shared';
import { useAuth } from '@/auth/context';
import { CategoryChip } from '@/components/brand';
import { DocFallback } from '@/components/DocFallback';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardHeader, Notice } from '@/components/ui/misc';
import { useDocMutation, useDocs } from '@/data/hooks';
import { reviewLabel, reviewRoute } from '@/data/needsReview';
import { useServices } from '@/data/services';
import { useNow } from '@/lib/useNow';
import { pluralize } from '@/lib/utils';
import { STATUS_TONE, statusLabel } from './posts/postMeta';

function QuickAction({
  to,
  icon,
  label,
  hint,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  hint: string;
}) {
  return (
    <Link
      to={to}
      className="group flex items-center gap-3 rounded-lg border bg-card p-3.5 shadow-xs transition-colors hover:border-brand-to/60 hover:bg-accent"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-md bg-brand-gradient text-brand-ink [&_svg]:size-5">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{label}</span>
        <span className="block truncate text-sm text-muted-foreground">{hint}</span>
      </span>
      <ArrowRight
        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}

export function DashboardScreen() {
  const docs = useDocs(['settings', 'gallery', 'posts'] as const);
  const { config } = useServices();
  const { user } = useAuth();
  const now = useNow();
  const { mutate, isSaving } = useDocMutation('settings');

  if (!docs.ready) return <DocFallback {...docs.state} />;
  const { settings, gallery, posts } = docs.docs;
  const review = settings.data.meta.needsReview;
  const sitePosts = selectSitePosts(posts.data.posts, now).slice(0, 5);
  const designCount = gallery.data.designs.length;

  const confirm = (key: string) =>
    void mutate(
      (draft) => {
        draft.meta.needsReview = draft.meta.needsReview.filter((k) => k !== key);
      },
      { section: [], label: 'Confirmation checklist', confirmsReview: [key] },
    );

  return (
    <>
      <PageHeader
        title={`Hello${user?.email ? `, ${user.email.split('@')[0]}` : ''}`}
        description="Everything you change here is live on your website as soon as you press Save."
        actions={
          <Button asChild variant="secondary">
            <a href={config.siteUrl} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden /> Open website
            </a>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 [&>*]:min-w-0">
        <div className="space-y-4 lg:col-span-3">
          {review.length ? (
            <Card aria-labelledby="review-title">
              <CardHeader
                id="review-title"
                title={
                  <span className="flex items-center gap-2">
                    <ListChecks className="size-5 text-brand-from" aria-hidden />
                    {pluralize(review.length, 'detail')} {review.length === 1 ? 'needs' : 'need'}{' '}
                    your confirmation
                  </span>
                }
                description="These are placeholders until you check them. Review the text, then tap Confirm."
              />
              <ul className="divide-y">
                {review.map((key) => (
                  <li key={key} className="flex flex-wrap items-center gap-2 py-2.5">
                    <span className="min-w-0 flex-1 text-[15px] font-medium">
                      {reviewLabel(key)}
                    </span>
                    <span className="flex gap-1.5">
                      <Button asChild size="sm" variant="ghost">
                        <Link to={reviewRoute(key)}>Review</Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isSaving}
                        onClick={() => confirm(key)}
                      >
                        <CircleCheck aria-hidden /> Confirm
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <Notice tone="success" icon={<CircleCheck />} title="All details confirmed">
              Nothing is waiting for your confirmation.
            </Notice>
          )}

          <Card aria-labelledby="posts-title">
            <CardHeader
              id="posts-title"
              title="On the website now"
              description="Live and upcoming events, offers and announcements."
              action={
                <Button asChild size="sm" variant="ghost">
                  <Link to="/posts">All posts</Link>
                </Button>
              }
            />
            {sitePosts.length ? (
              <ul className="divide-y">
                {sitePosts.map((p) => {
                  const status = getPostStatus(p, now);
                  const when = formatIstRange(p.startAt, p.endAt, p.allDay, now);
                  return (
                    <li key={p.id}>
                      <Link
                        to={`/posts/${p.id}`}
                        className="flex items-center gap-3 py-2.5 hover:bg-muted/50"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{p.title}</span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {POST_TYPE_LABEL[p.type]}
                            {when ? ` · ${when}` : ''}
                          </span>
                        </span>
                        <Badge tone={STATUS_TONE[status]}>{statusLabel(status)}</Badge>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[15px] text-muted-foreground">
                Nothing live right now. Create an offer or event to show one.
              </p>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="grid gap-2.5">
            <QuickAction
              to="/gallery/agni?upload=1"
              icon={<ImagePlus />}
              label="Upload designs"
              hint="Add photos to Agni, Chandra or Kaal"
            />
            <QuickAction
              to="/posts/new?type=offer"
              icon={<Percent />}
              label="New offer"
              hint="A deal or discount for customers"
            />
            <QuickAction
              to="/settings/contact"
              icon={<MessageCircle />}
              label="Edit contact"
              hint="Phone, WhatsApp and messages"
            />
          </div>

          <Card aria-labelledby="gallery-title">
            <CardHeader
              id="gallery-title"
              title="Gallery"
              description={`${pluralize(designCount, 'design')} in total`}
            />
            <ul className="space-y-2">
              {CATEGORY_IDS.map((id) => {
                const all = gallery.data.designs.filter((d) => d.category === id);
                const live = all.filter((d) => d.published).length;
                const name = settings.data.categories.find((c) => c.id === id)?.name;
                return (
                  <li key={id}>
                    <Link
                      to={`/gallery/${id}`}
                      className="flex items-center gap-3 rounded-md border p-3 hover:bg-muted/60"
                    >
                      <CategoryChip category={id} label={name} />
                      <span className="flex-1 text-sm text-muted-foreground">
                        {live} on website{all.length - live ? ` · ${all.length - live} hidden` : ''}
                      </span>
                      <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {designCount >= WARN_DESIGNS ? (
              <Notice tone="warning" className="mt-3">
                You have {designCount} designs. The gallery holds up to {MAX_DESIGNS}; consider
                removing old ones.
              </Notice>
            ) : null}
          </Card>
        </div>
      </div>
    </>
  );
}

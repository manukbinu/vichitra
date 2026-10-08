import { CalendarDays, ChevronDown, Megaphone, Pin, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  formatIstRange,
  getPostStatus,
  MAX_POSTS,
  POST_TYPE_LABEL,
  POST_TYPES,
  type PostStatus,
  type PostType,
} from '@vichitra/shared';
import { AssetImage } from '@/components/AssetImage';
import { DocFallback } from '@/components/DocFallback';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { NativeSelect } from '@/components/ui/input';
import { Badge, Card, Notice } from '@/components/ui/misc';
import { useDocs } from '@/data/hooks';
import { useNow } from '@/lib/useNow';
import { STATUS_HELP, STATUS_TONE, statusLabel, TYPE_HELP } from './postMeta';

type StatusFilter = 'all' | PostStatus;

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'live', label: 'Live' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'scheduled', label: 'Scheduled' },
  { id: 'draft', label: 'Drafts' },
  { id: 'expired', label: 'Expired' },
];

const STATUS_RANK: Record<PostStatus, number> = {
  live: 0,
  upcoming: 1,
  scheduled: 2,
  draft: 3,
  expired: 4,
};

export function NewPostMenu({ label = 'New post' }: { label?: string }) {
  const navigate = useNavigate();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="primary">
          <Plus aria-hidden /> {label} <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        {POST_TYPES.map((t) => (
          <DropdownMenuItem
            key={t}
            onSelect={() => navigate(`/posts/new?type=${t}`)}
            className="flex-col items-start gap-0 py-2"
          >
            <span className="font-bold">{POST_TYPE_LABEL[t]}</span>
            <span className="text-xs text-muted-foreground">{TYPE_HELP[t]}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function PostsScreen() {
  const docs = useDocs(['posts'] as const);
  const now = useNow();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [type, setType] = useState<'all' | PostType>('all');

  if (!docs.ready) return <DocFallback {...docs.state} />;
  const all = docs.docs.posts.data.posts.map((p) => ({ post: p, status: getPostStatus(p, now) }));
  const counts = Object.fromEntries(
    STATUS_FILTERS.map((f) => [
      f.id,
      f.id === 'all' ? all.length : all.filter((x) => x.status === f.id).length,
    ]),
  );
  const list = all
    .filter(
      (x) => (status === 'all' || x.status === status) && (type === 'all' || x.post.type === type),
    )
    .sort(
      (a, b) =>
        Number(b.post.pinned) - Number(a.post.pinned) ||
        STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
        b.post.createdAt.localeCompare(a.post.createdAt),
    );

  return (
    <>
      <PageHeader
        title="Events & offers"
        description="Events, announcements, offers and discounts. Statuses update automatically by date (India time)."
        actions={<NewPostMenu />}
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div
          className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
          role="group"
          aria-label="Filter by status"
        >
          {STATUS_FILTERS.map((f) => (
            <Button
              key={f.id}
              size="sm"
              variant={status === f.id ? 'primary' : 'ghost'}
              aria-pressed={status === f.id}
              onClick={() => setStatus(f.id)}
            >
              {f.label}
              <span className="text-xs opacity-70">{counts[f.id]}</span>
            </Button>
          ))}
        </div>
        <NativeSelect
          aria-label="Filter by type"
          className="h-9 sm:ml-auto sm:w-48"
          value={type}
          onChange={(e) => setType(e.target.value as 'all' | PostType)}
        >
          <option value="all">All types</option>
          {POST_TYPES.map((t) => (
            <option key={t} value={t}>
              {POST_TYPE_LABEL[t]}
            </option>
          ))}
        </NativeSelect>
      </div>

      {all.length >= MAX_POSTS - 10 ? (
        <Notice tone="warning" className="mb-4">
          You have {all.length} posts (the limit is {MAX_POSTS}). Delete old expired posts to make
          room.
        </Notice>
      ) : null}

      {list.length === 0 ? (
        <Card className="py-10 text-center">
          <Megaphone className="mx-auto mb-2 size-10 text-muted-foreground" aria-hidden />
          <p className="text-lg font-bold">
            {all.length ? 'Nothing matches this filter' : 'No posts yet'}
          </p>
          <p className="text-[15px] text-muted-foreground">
            Create an event, announcement, offer or discount.
          </p>
        </Card>
      ) : (
        <ul className="space-y-2.5">
          {list.map(({ post, status: s }) => {
            const when = formatIstRange(post.startAt, post.endAt, post.allDay, now);
            return (
              <li key={post.id}>
                <Link
                  to={`/posts/${post.id}`}
                  className="flex items-center gap-3 rounded-lg border bg-card p-3 shadow-xs transition-colors hover:bg-muted/40"
                >
                  <div className="size-16 shrink-0 overflow-hidden rounded-md bg-muted">
                    {post.image ? (
                      <AssetImage asset={post.image} alt="" sizes="64px" displayWidth={160} />
                    ) : (
                      <div className="grid h-full place-items-center text-muted-foreground">
                        <CalendarDays className="size-6" aria-hidden />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={STATUS_TONE[s]} title={STATUS_HELP[s]}>
                        {statusLabel(s)}
                      </Badge>
                      <Badge>{POST_TYPE_LABEL[post.type]}</Badge>
                      {post.pinned ? (
                        <Badge tone="dark">
                          <Pin aria-hidden /> Pinned
                        </Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 truncate font-bold">{post.title}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      {when || post.summary || 'No dates'}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

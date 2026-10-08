import { zodResolver } from '@hookform/resolvers/zod';
import { Copy, EyeOff, Trash } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import {
  type CTA_KINDS,
  nowIstIso,
  POST_TYPE_LABEL,
  POST_TYPES,
  type Post,
  type PostType,
  type SettingsDoc,
} from '@vichitra/shared';
import { DocFallback } from '@/components/DocFallback';
import { SelectField, SwitchField, TextAreaField, TextField } from '@/components/form/fields';
import { ImageField } from '@/components/form/ImageField';
import { ANY_INDEX, applyDocIssues } from '@/components/form/issues';
import { SaveBar } from '@/components/form/SaveBar';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { useAssetTracker } from '@/components/form/useAssetTracker';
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
import { Label } from '@/components/ui/label';
import { Card, CardHeader, Notice } from '@/components/ui/misc';
import { Switch } from '@/components/ui/switch';
import { useDocMutation, useDocs } from '@/data/hooks';
import { useServices } from '@/data/services';
import { newPostId } from '@/lib/ids';
import { useNow } from '@/lib/useNow';
import {
  convertForAllDay,
  DEFAULT_CTA_LABEL,
  formToPost,
  newPostValues,
  PostForm,
  postToForm,
  type PostFormOutput,
  type PostFormValues,
} from './postForm';
import { PostPreview } from './PostPreview';
import { TYPE_HELP } from './postMeta';

const isPostType = (v: string | null): v is PostType =>
  (POST_TYPES as readonly string[]).includes(v ?? '');

const CTA_OPTIONS: Array<{ value: (typeof CTA_KINDS)[number]; label: string }> = [
  { value: 'whatsapp', label: 'WhatsApp message' },
  { value: 'call', label: 'Phone call' },
  { value: 'link', label: 'Link to a page' },
  { value: 'none', label: 'No button' },
];

/** /posts/new?type=… and /posts/:id share one editor; the key remounts it per post. */
export function PostEditorRoute() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const type = params.get('type');
  return (
    <PostEditorScreen
      key={id ?? `new-${type}`}
      postId={id ?? null}
      newType={isPostType(type) ? type : 'announcement'}
    />
  );
}

function PostEditorScreen({ postId, newType }: { postId: string | null; newType: PostType }) {
  const docs = useDocs(['posts', 'settings'] as const);
  if (!docs.ready) return <DocFallback {...docs.state} />;
  const post = postId ? (docs.docs.posts.data.posts.find((p) => p.id === postId) ?? null) : null;
  if (postId && !post)
    return (
      <Card className="mx-auto max-w-lg text-center">
        <h1 className="text-lg font-bold">Post not found</h1>
        <p className="mt-1 text-muted-foreground">It may have been deleted on another device.</p>
        <Button asChild className="mt-4">
          <Link to="/posts">Back to posts</Link>
        </Button>
      </Card>
    );
  return <PostEditor post={post} newType={newType} settings={docs.docs.settings.data} />;
}

function PostEditor({
  post,
  newType,
  settings,
}: {
  post: Post | null;
  newType: PostType;
  settings: SettingsDoc;
}) {
  const navigate = useNavigate();
  const now = useNow();
  const { janitor } = useServices();
  const { mutate, isSaving } = useDocMutation('posts');
  const tracker = useAssetTracker();
  const [id] = useState(() => post?.id ?? newPostId());
  const [goTo, setGoTo] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const form = useForm<PostFormValues, unknown, PostFormOutput>({
    resolver: zodResolver(PostForm),
    defaultValues: post ? postToForm(post) : newPostValues(newType),
  });
  const { isDirty } = form.formState;
  const values = useWatch({ control: form.control }) as PostFormValues;

  // Navigate only after the form is clean, so the unsaved-changes guard lets us through.
  useEffect(() => {
    if (goTo && !form.formState.isDirty) navigate(goTo, { replace: true });
  }, [goTo, form.formState.isDirty, navigate]);

  // Saved elsewhere while nothing is typed here → show the latest version.
  useEffect(() => {
    if (post && !form.formState.isDirty) form.reset(postToForm(post));
  }, [post, form]);

  const save = form.handleSubmit(async (v) => {
    const stamp = nowIstIso();
    const next = formToPost(v, { id, createdAt: post?.createdAt ?? stamp, updatedAt: stamp });
    const outcome = await mutate(
      (draft) => {
        const i = draft.posts.findIndex((p) => p.id === id);
        if (i >= 0) draft.posts[i] = next;
        else draft.posts.unshift(next);
      },
      { section: `posts.${id}`, label: v.title },
    );
    if (outcome.status === 'saved') {
      const saved = outcome.doc.posts.find((p) => p.id === id);
      if (saved) form.reset(postToForm(saved));
      void tracker.cleanup();
      if (!post) setGoTo(`/posts/${id}`);
    } else if (outcome.status === 'discarded' && post) {
      form.reset(postToForm(post));
    } else if (outcome.status === 'failed') {
      // Only this post changed, so any per-post issue belongs to it.
      applyDocIssues(outcome.error, ['posts', ANY_INDEX], form.setError);
    }
  });

  const duplicate = async () => {
    if (!post) return;
    const copyId = newPostId();
    const stamp = nowIstIso();
    const copy: Post = {
      ...structuredClone(post),
      id: copyId,
      title: `${post.title} (copy)`.slice(0, 100),
      published: false,
      pinned: false,
      showInAnnouncementBar: false,
      createdAt: stamp,
      updatedAt: stamp,
    };
    const outcome = await mutate(
      (draft) => {
        draft.posts.unshift(copy);
      },
      { section: `posts.${copyId}`, label: copy.title },
    );
    if (outcome.status === 'saved') {
      toast.info('Copy created as a draft — change the dates, then publish it.');
      navigate(`/posts/${copyId}`);
    }
  };

  const remove = async () => {
    if (!post) return;
    const outcome = await mutate(
      (draft) => {
        draft.posts = draft.posts.filter((p) => p.id !== post.id);
      },
      { section: `posts.${post.id}`, label: `Delete “${post.title}”` },
    );
    if (outcome.status === 'saved') {
      void janitor.purge([post.image], { invalidate: true });
      form.reset(postToForm(post));
      setGoTo('/posts');
    }
  };

  const type = values.type;
  const showOffer =
    type === 'offer' ||
    type === 'discount' ||
    Boolean(values.couponCode || values.discountLabel || values.terms);
  const showVenue =
    type === 'event' || Boolean(values.venueName || values.venueAddress || values.venueMapsUrl);
  const dateType = values.allDay ? 'date' : 'datetime-local';

  return (
    <>
      <UnsavedChangesGuard when={isDirty && !goTo} />
      <PageHeader
        back={{ to: '/posts', label: 'All posts' }}
        title={post ? 'Edit post' : `New ${POST_TYPE_LABEL[newType].toLowerCase()}`}
        description={TYPE_HELP[type]}
        actions={
          post ? (
            <>
              <Button
                variant="secondary"
                onClick={() => void duplicate()}
                disabled={isDirty || isSaving}
                title={isDirty ? 'Save first' : undefined}
              >
                <Copy aria-hidden /> Duplicate
              </Button>
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={() => setConfirmDelete(true)}
                disabled={isSaving}
              >
                <Trash aria-hidden /> Delete
              </Button>
            </>
          ) : null
        }
      />

      <div className="grid gap-5 lg:grid-cols-5">
        <form
          id="post-form"
          onSubmit={(e) => void save(e)}
          className="space-y-4 lg:col-span-3"
          noValidate
        >
          <Card>
            <CardHeader title="What is it?" />
            <div className="space-y-4">
              <SelectField
                control={form.control}
                name="type"
                label="Type"
                options={POST_TYPES.map((t) => ({ value: t, label: POST_TYPE_LABEL[t] }))}
              />
              <TextField control={form.control} name="title" label="Title" maxLength={100} />
              <TextField
                control={form.control}
                name="summary"
                label="Short summary"
                description="One line shown on cards and in the announcement bar."
                maxLength={200}
              />
              <TextAreaField
                control={form.control}
                name="body"
                label="Details"
                description="Plain text. Line breaks are kept."
                rows={5}
                maxLength={3000}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="Picture" description="Optional. Shown on the events page." />
            <div className="space-y-4">
              <Controller
                control={form.control}
                name="image"
                render={({ field }) => (
                  <ImageField
                    label="Image"
                    value={field.value ?? null}
                    onChange={field.onChange}
                    preset="post"
                    tracker={tracker}
                    alt={values.imageAlt ?? ''}
                  />
                )}
              />
              {values.image ? (
                <TextField
                  control={form.control}
                  name="imageAlt"
                  label="Describe the picture (for blind visitors)"
                  maxLength={160}
                />
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="When (India time)"
              description="Leave empty if it has no dates. Statuses change automatically."
            />
            <div className="space-y-4">
              <Controller
                control={form.control}
                name="allDay"
                render={({ field }) => (
                  <div className="flex items-start justify-between gap-4">
                    <Label htmlFor="all-day">
                      All day
                      <span className="block text-sm font-normal text-muted-foreground">
                        Dates only — the whole last day counts.
                      </span>
                    </Label>
                    <Switch
                      id="all-day"
                      checked={Boolean(field.value)}
                      onCheckedChange={(on) => {
                        field.onChange(on);
                        form.setValue('startAt', convertForAllDay(form.getValues('startAt'), on), {
                          shouldDirty: true,
                        });
                        form.setValue('endAt', convertForAllDay(form.getValues('endAt'), on), {
                          shouldDirty: true,
                        });
                      }}
                    />
                  </div>
                )}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  control={form.control}
                  name="startAt"
                  type={dateType}
                  label={type === 'event' ? 'Starts (India time)' : 'Valid from (India time)'}
                  permanence={false}
                />
                <TextField
                  control={form.control}
                  name="endAt"
                  type={dateType}
                  label={type === 'event' ? 'Ends (India time)' : 'Valid until (India time)'}
                  description="Hidden from “now” after this."
                  permanence={false}
                />
              </div>
              <TextField
                control={form.control}
                name="publishAt"
                type="datetime-local"
                label="Show on the website from (India time)"
                description="Optional. Before this time the post is “Scheduled” and not shown."
                permanence={false}
              />
            </div>
          </Card>

          {showVenue ? (
            <Card>
              <CardHeader title="Where" description="Optional." />
              <div className="space-y-4">
                <TextField
                  control={form.control}
                  name="venueName"
                  label="Place name"
                  maxLength={80}
                />
                <TextField
                  control={form.control}
                  name="venueAddress"
                  label="Address"
                  maxLength={200}
                />
                <TextField
                  control={form.control}
                  name="venueMapsUrl"
                  label="Google Maps link"
                  type="url"
                  inputMode="url"
                  placeholder="https://maps.app.goo.gl/…"
                  permanence={false}
                />
              </div>
            </Card>
          ) : null}

          {showOffer ? (
            <Card>
              <CardHeader title="Offer details" />
              <div className="space-y-4">
                <TextField
                  control={form.control}
                  name="discountLabel"
                  label="Highlight"
                  description="e.g. 20% off, 2 for 1"
                  maxLength={30}
                />
                <TextField
                  control={form.control}
                  name="couponCode"
                  label="Coupon code"
                  description="Optional. Letters, numbers and dashes. Customers can copy it."
                  maxLength={20}
                  permanence={false}
                  transform={(v) => v.toUpperCase().replace(/\s/g, '')}
                />
                <TextAreaField
                  control={form.control}
                  name="terms"
                  label="Terms"
                  rows={2}
                  maxLength={500}
                />
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader
              title="Button"
              description="What happens when a customer taps the button."
            />
            <div className="space-y-4">
              <Controller
                control={form.control}
                name="ctaKind"
                render={({ field }) => (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="cta-kind">Button action</Label>
                    <select
                      id="cta-kind"
                      className="h-11 w-full rounded-md border border-input bg-card px-3 text-base shadow-xs"
                      value={field.value}
                      onChange={(e) => {
                        const kind = e.target.value as (typeof CTA_KINDS)[number];
                        field.onChange(kind);
                        const label = form.getValues('ctaLabel');
                        if (!label || Object.values(DEFAULT_CTA_LABEL).includes(label))
                          form.setValue('ctaLabel', DEFAULT_CTA_LABEL[kind], { shouldDirty: true });
                      }}
                    >
                      {CTA_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              />
              {values.ctaKind !== 'none' ? (
                <TextField
                  control={form.control}
                  name="ctaLabel"
                  label="Button text"
                  maxLength={30}
                />
              ) : null}
              {values.ctaKind === 'link' ? (
                <TextField
                  control={form.control}
                  name="ctaHref"
                  label="Link"
                  description="https://… or a page on your site like /kaal"
                  inputMode="url"
                  permanence={false}
                />
              ) : null}
            </div>
          </Card>

          <Card>
            <CardHeader title="Visibility" />
            <div className="space-y-3">
              <SwitchField
                control={form.control}
                name="published"
                label="Published"
                description="Off = draft, not on the website."
              />
              <SwitchField
                control={form.control}
                name="pinned"
                label="Pin to top"
                description="Shown before other posts."
              />
              <SwitchField
                control={form.control}
                name="showInAnnouncementBar"
                label="Show in the announcement bar"
                description="The thin bar at the top of every page (while live)."
              />
              <Notice tone="info" icon={<EyeOff />}>
                Unpublished and scheduled posts are not secret — the website’s content file can be
                read by anyone. Don’t put private information in a draft.
              </Notice>
            </div>
          </Card>

          <SaveBar
            dirty={isDirty}
            saving={isSaving}
            form="post-form"
            saveLabel={post ? 'Save' : 'Create post'}
            onDiscard={() => form.reset()}
          />
        </form>

        <aside className="lg:col-span-2">
          <div className="lg:sticky lg:top-6">
            <h2 className="mb-2 text-sm font-bold tracking-wide text-muted-foreground uppercase">
              Preview
            </h2>
            <PostPreview values={values} settings={settings} now={now} />
          </div>
        </aside>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this post?</AlertDialogTitle>
            <AlertDialogDescription>
              “{post?.title}” will be removed from the website. To keep it for later, turn off
              Published instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void remove()}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

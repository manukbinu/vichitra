import { MessageCircle, Phone, Ticket } from 'lucide-react';
import {
  fillTemplate,
  formatIstRange,
  getPostStatus,
  POST_TYPE_LABEL,
  safeHref,
  telLink,
  waLink,
  type SettingsDoc,
} from '@vichitra/shared';
import { AssetImage } from '@/components/AssetImage';
import { Badge } from '@/components/ui/misc';
import { STATUS_HELP, STATUS_TONE, statusLabel } from './postMeta';
import { fromFormDate, type PostFormValues } from './postForm';

/** Live preview of how the post card reads on the website (approximate styling). */
export function PostPreview({
  values,
  settings,
  now,
}: {
  values: PostFormValues;
  settings: SettingsDoc;
  now: Date;
}) {
  const startAt = fromFormDate(values.startAt ?? '');
  const endAt = fromFormDate(values.endAt ?? '');
  const publishAt = fromFormDate(values.publishAt ?? '');
  const status = getPostStatus(
    {
      published: Boolean(values.published),
      publishAt,
      startAt,
      endAt,
      allDay: Boolean(values.allDay),
      type: values.type,
    },
    now,
  );
  const when = formatIstRange(startAt, endAt, Boolean(values.allDay), now);
  const message = fillTemplate(settings.contact.whatsappTemplates.post, {
    brand: settings.brand.name,
    title: values.title,
  });
  const ctaHref =
    values.ctaKind === 'whatsapp'
      ? waLink(settings.contact.whatsappNumber, message)
      : values.ctaKind === 'call'
        ? telLink(settings.contact.phone)
        : values.ctaKind === 'link'
          ? safeHref(values.ctaHref)
          : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={STATUS_TONE[status]}>{statusLabel(status)}</Badge>
        <span className="text-sm text-muted-foreground">{STATUS_HELP[status]}</span>
      </div>
      <article className="overflow-hidden rounded-xl bg-[#0F0805] text-[#FFF1E4] shadow-lg">
        {values.image ? (
          <div className="aspect-[4/3]">
            <AssetImage
              asset={values.image}
              alt={values.imageAlt ?? ''}
              sizes="360px"
              displayWidth={960}
            />
          </div>
        ) : null}
        <div className="space-y-2 p-4">
          <p className="text-xs font-extrabold tracking-wider text-[#F7941D] uppercase">
            {POST_TYPE_LABEL[values.type]}
            {values.discountLabel ? ` · ${values.discountLabel}` : ''}
          </p>
          <h3 className="text-xl leading-tight font-bold">{values.title || 'Your title'}</h3>
          {when ? <p className="text-sm text-[#FFF1E4]/80">{when}</p> : null}
          {values.venueName ? (
            <p className="text-sm text-[#FFF1E4]/80">{values.venueName}</p>
          ) : null}
          {values.summary ? <p className="text-[15px]">{values.summary}</p> : null}
          {values.body ? (
            <p className="text-sm whitespace-pre-line text-[#FFF1E4]/85">{values.body}</p>
          ) : null}
          {values.couponCode ? (
            <p className="inline-flex items-center gap-2 rounded-md border border-dashed border-[#F7941D] px-3 py-1.5 font-mono text-sm font-bold">
              <Ticket className="size-4" aria-hidden /> {values.couponCode.toUpperCase()}
            </p>
          ) : null}
          {values.terms ? <p className="text-xs text-[#FFF1E4]/70">{values.terms}</p> : null}
          {values.ctaKind !== 'none' && values.ctaLabel ? (
            <a
              href={ctaHref ?? undefined}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[#E8402A] to-[#F7941D] px-4 text-sm font-bold text-[#1A0E08]"
            >
              {values.ctaKind === 'whatsapp' ? (
                <MessageCircle className="size-4" aria-hidden />
              ) : null}
              {values.ctaKind === 'call' ? <Phone className="size-4" aria-hidden /> : null}
              {values.ctaLabel}
            </a>
          ) : null}
        </div>
      </article>
    </div>
  );
}

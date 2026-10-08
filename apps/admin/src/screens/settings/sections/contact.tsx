import { ExternalLink, Plus, Trash } from 'lucide-react';
import { useId } from 'react';
import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';
import {
  CATEGORY_META,
  Contact,
  DAYS,
  fillTemplate,
  formatIstDate,
  formatPhoneDisplay,
  SOCIAL_PLATFORMS,
  Socials,
  waLink,
  type TemplateValues,
} from '@vichitra/shared';
import {
  FieldShell,
  SelectField,
  SwitchField,
  TextAreaField,
  TextField,
} from '@/components/form/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, Notice } from '@/components/ui/misc';
import { Switch } from '@/components/ui/switch';
import { useServices } from '@/data/services';
import { siteLink } from '@/lib/site';
import { SectionForm } from '../SectionForm';
import type { SectionProps } from './basic';

const ContactForm = Contact.pick({
  phone: true,
  phoneDisplay: true,
  whatsappNumber: true,
  whatsappTemplates: true,
  email: true,
});
const CONTACT_KEYS = Object.keys(ContactForm.shape) as Array<keyof typeof ContactForm.shape>;

const HoursForm = Contact.pick({
  hours: true,
  hoursShowOnSite: true,
  hoursNote: true,
  address: true,
  mapsUrl: true,
  mapEmbedUrl: true,
});
const HOURS_KEYS = Object.keys(HoursForm.shape) as Array<keyof typeof HoursForm.shape>;

const TEMPLATES = [
  {
    key: 'general',
    title: 'General enquiry',
    help: 'Used by the main “Book on WhatsApp” buttons.',
  },
  {
    key: 'design',
    title: 'About a design',
    help: 'Used by the WhatsApp button on each gallery design.',
  },
  { key: 'post', title: 'About an event or offer', help: 'Used by WhatsApp buttons on posts.' },
  {
    key: 'custom',
    title: 'Custom design request',
    help: 'Used by “Want something custom?” links.',
  },
] as const;

const PHONE_OK = /^\+[1-9]\d{7,14}$/;

/** Contact numbers, email and the WhatsApp message templates (with a live test link). */
export function ContactSection({ settings }: SectionProps) {
  const { config } = useServices();
  const sample: Record<(typeof TEMPLATES)[number]['key'], TemplateValues> = {
    general: { brand: settings.brand.name },
    design: {
      brand: settings.brand.name,
      code: 'AG-007',
      title: 'Sun mandala',
      category:
        settings.categories.find((c) => c.id === 'agni')?.name ?? CATEGORY_META.agni.defaultName,
      link: siteLink(config.siteUrl, '/agni?d=AG-007'),
    },
    post: {
      brand: settings.brand.name,
      title: 'Diwali offer',
      date: formatIstDate(new Date().toISOString()),
      link: siteLink(config.siteUrl, '/events'),
    },
    custom: { brand: settings.brand.name },
  };
  return (
    <SectionForm
      settings={settings}
      schema={ContactForm}
      pick={(s) => ({
        phone: s.contact.phone,
        phoneDisplay: s.contact.phoneDisplay,
        whatsappNumber: s.contact.whatsappNumber,
        whatsappTemplates: s.contact.whatsappTemplates,
        email: s.contact.email,
      })}
      apply={(d, v) => {
        Object.assign(d.contact, v);
      }}
      sections={CONTACT_KEYS.map((k) => `contact.${k}`)}
      label="Contact & WhatsApp"
      issuePrefix={['contact']}
    >
      {({ form, values }) => (
        <>
          <Card>
            <CardHeader
              title="Phone & WhatsApp"
              description="Use the international format with the country code, e.g. +918921877347."
            />
            <div className="space-y-4">
              <TextField
                control={form.control}
                name="whatsappNumber"
                label="WhatsApp number"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                permanence={false}
              />
              <TextField
                control={form.control}
                name="phone"
                label="Phone number for calls"
                type="tel"
                inputMode="tel"
                permanence={false}
              />
              <TextField
                control={form.control}
                name="phoneDisplay"
                label="Phone number as shown on the website"
                maxLength={30}
                permanence={false}
                description={
                  PHONE_OK.test(values.phone ?? '') &&
                  values.phoneDisplay !== formatPhoneDisplay(values.phone ?? '') ? (
                    <button
                      type="button"
                      className="font-semibold text-link underline underline-offset-2"
                      onClick={() =>
                        form.setValue('phoneDisplay', formatPhoneDisplay(values.phone ?? ''), {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                    >
                      Use “{formatPhoneDisplay(values.phone ?? '')}”
                    </button>
                  ) : undefined
                }
              />
              <TextField
                control={form.control}
                name="email"
                label="Email (optional)"
                type="email"
                inputMode="email"
                permanence={false}
              />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Ready-made WhatsApp messages"
              description="The message a customer’s WhatsApp opens with. You can use {brand}, {code}, {title}, {category}, {link} and {date} — they are filled in automatically."
            />
            <div className="space-y-6">
              {TEMPLATES.map((t) => {
                const filled = fillTemplate(values.whatsappTemplates?.[t.key] ?? '', sample[t.key]);
                const canTest = PHONE_OK.test(values.whatsappNumber ?? '');
                return (
                  <div key={t.key} className="space-y-2">
                    <TextAreaField
                      control={form.control}
                      name={`whatsappTemplates.${t.key}`}
                      label={t.title}
                      description={t.help}
                      rows={3}
                      maxLength={500}
                    />
                    <div
                      className="rounded-lg bg-[#e7ffdb] p-3 text-sm whitespace-pre-wrap text-[#111b21]"
                      aria-label={`${t.title} preview`}
                    >
                      {filled || <span className="text-muted-foreground">(empty message)</span>}
                    </div>
                    {canTest ? (
                      <a
                        href={waLink(values.whatsappNumber ?? '', filled)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-link"
                      >
                        Test on WhatsApp <ExternalLink className="size-4" aria-hidden />
                      </a>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      )}
    </SectionForm>
  );
}

const DAY_LABEL: Record<(typeof DAYS)[number], string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

const ADDRESS_LINES = 4;

/** Opening hours + studio address, each with its own "show on the website" switch. */
export function HoursSection({ settings }: SectionProps) {
  const addressId = useId();
  return (
    <SectionForm
      settings={settings}
      schema={HoursForm}
      pick={(s) => ({
        hours: s.contact.hours,
        hoursShowOnSite: s.contact.hoursShowOnSite,
        hoursNote: s.contact.hoursNote,
        address: s.contact.address,
        mapsUrl: s.contact.mapsUrl,
        mapEmbedUrl: s.contact.mapEmbedUrl,
      })}
      apply={(d, v) => {
        Object.assign(d.contact, v);
        d.contact.address.lines = v.address.lines.filter((l) => l.trim());
      }}
      sections={HOURS_KEYS.map((k) => `contact.${k}`)}
      label="Hours & address"
      issuePrefix={['contact']}
    >
      {({ form, values }) => (
        <>
          <Card>
            <CardHeader title="Opening hours" description="India time." />
            <div className="space-y-4">
              <SwitchField
                control={form.control}
                name="hoursShowOnSite"
                label="Show opening hours on the website"
                description="Keep this off until the hours are correct."
              />
              <ul className="divide-y rounded-lg border">
                {DAYS.map((day, i) => {
                  const closed = Boolean(values.hours?.[i]?.closed);
                  const error =
                    form.formState.errors.hours?.[i]?.close?.message ??
                    form.formState.errors.hours?.[i]?.open?.message;
                  return (
                    <li key={day} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3">
                      <span className="w-24 font-semibold">{DAY_LABEL[day]}</span>
                      <Controller
                        control={form.control}
                        name={`hours.${i}.closed`}
                        render={({ field }) => (
                          <label className="flex items-center gap-2 text-sm">
                            <Switch
                              checked={!field.value}
                              onCheckedChange={(open) => field.onChange(!open)}
                              aria-label={`${DAY_LABEL[day]} open`}
                            />
                            {field.value ? 'Closed' : 'Open'}
                          </label>
                        )}
                      />
                      {!closed ? (
                        <span className="flex items-center gap-1.5">
                          <Controller
                            control={form.control}
                            name={`hours.${i}.open`}
                            render={({ field }) => (
                              <Input
                                type="time"
                                className="h-10 w-28"
                                aria-label={`${DAY_LABEL[day]} opens`}
                                {...field}
                              />
                            )}
                          />
                          <span aria-hidden>–</span>
                          <Controller
                            control={form.control}
                            name={`hours.${i}.close`}
                            render={({ field }) => (
                              <Input
                                type="time"
                                className="h-10 w-28"
                                aria-label={`${DAY_LABEL[day]} closes`}
                                {...field}
                              />
                            )}
                          />
                        </span>
                      ) : null}
                      {error ? (
                        <p role="alert" className="w-full text-sm font-semibold text-destructive">
                          {error}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <TextField
                control={form.control}
                name="hoursNote"
                label="Note under the hours (optional)"
                description="For example “Open late on festival days”."
                maxLength={160}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Studio address" />
            <div className="space-y-4">
              <SwitchField
                control={form.control}
                name="address.showOnSite"
                label="Show the address on the website"
                description="Keep this off until the address is correct."
              />
              <Controller
                control={form.control}
                name="address.lines"
                render={({ field }) => {
                  const lines = Array.from(
                    { length: ADDRESS_LINES },
                    (_, i) => field.value?.[i] ?? '',
                  );
                  return (
                    <FieldShell
                      id={`${addressId}-0`}
                      label="Street address"
                      description="Up to 4 lines."
                    >
                      <div className="space-y-2">
                        {lines.map((line, i) => (
                          <Input
                            key={i}
                            id={`${addressId}-${i}`}
                            aria-label={`Address line ${i + 1}`}
                            value={line}
                            maxLength={120}
                            onChange={(e) =>
                              field.onChange(lines.map((l, j) => (j === i ? e.target.value : l)))
                            }
                            onBlur={field.onBlur}
                          />
                        ))}
                      </div>
                    </FieldShell>
                  );
                }}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  control={form.control}
                  name="address.city"
                  label="City"
                  maxLength={60}
                  permanence={false}
                />
                <TextField
                  control={form.control}
                  name="address.state"
                  label="State"
                  maxLength={60}
                  permanence={false}
                />
                <TextField
                  control={form.control}
                  name="address.postalCode"
                  label="PIN code"
                  inputMode="numeric"
                  maxLength={12}
                  permanence={false}
                />
                <TextField
                  control={form.control}
                  name="address.country"
                  label="Country"
                  maxLength={60}
                  permanence={false}
                />
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Map" description="Optional." />
            <div className="space-y-4">
              <TextField
                control={form.control}
                name="mapsUrl"
                label="Google Maps link"
                description="In Google Maps: Share → Copy link."
                inputMode="url"
                placeholder="https://maps.app.goo.gl/…"
                permanence={false}
              />
              <TextField
                control={form.control}
                name="mapEmbedUrl"
                label="Map to show on the contact page"
                description="In Google Maps: Share → Embed a map → copy only the link inside src=“…”."
                inputMode="url"
                placeholder="https://www.google.com/maps/embed?pb=…"
                permanence={false}
              />
            </div>
          </Card>
        </>
      )}
    </SectionForm>
  );
}

const PLATFORM_LABEL: Record<(typeof SOCIAL_PLATFORMS)[number], string> = {
  facebook: 'Facebook',
  youtube: 'YouTube',
  x: 'X (Twitter)',
  threads: 'Threads',
  pinterest: 'Pinterest',
  google: 'Google Business',
  other: 'Other',
};

const MAX_OTHERS = 8;

export function SocialsSection({ settings }: SectionProps) {
  return (
    <SectionForm
      settings={settings}
      schema={Socials}
      pick={(s) => s.socials}
      apply={(d, v) => {
        d.socials = v;
      }}
      sections={['socials']}
      label="Social media"
      issuePrefix={['socials']}
    >
      {({ form }) => <SocialsFields form={form} />}
    </SectionForm>
  );
}

type SocialsIn = z.input<typeof Socials>;

function SocialsFields({
  form,
}: {
  form: UseFormReturn<SocialsIn, unknown, z.output<typeof Socials>>;
}) {
  const others = useFieldArray({ control: form.control, name: 'others' });
  return (
    <>
      <Card>
        <CardHeader title="Instagram" />
        <div className="space-y-4">
          <TextField
            control={form.control}
            name="instagram.handle"
            label="Account name"
            description="Without the @, e.g. vichitra.ink"
            maxLength={40}
            permanence={false}
            transform={(v) => v.replace(/^@/, '').trim()}
          />
          <TextField
            control={form.control}
            name="instagram.url"
            label="Profile link"
            inputMode="url"
            placeholder="https://www.instagram.com/…"
            permanence={false}
          />
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Other profiles"
          description="Optional. Shown as small links in the footer."
        />
        <div className="space-y-4">
          {others.fields.map((item, i) => (
            <div key={item.id} className="space-y-3 rounded-lg border p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField
                  control={form.control}
                  name={`others.${i}.platform`}
                  label="Platform"
                  options={SOCIAL_PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABEL[p] }))}
                />
                <TextField
                  control={form.control}
                  name={`others.${i}.label`}
                  label="Label (optional)"
                  maxLength={40}
                />
              </div>
              <TextField
                control={form.control}
                name={`others.${i}.url`}
                label="Link"
                inputMode="url"
                permanence={false}
              />
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive"
                onClick={() => others.remove(i)}
              >
                <Trash aria-hidden /> Remove
              </Button>
            </div>
          ))}
          {others.fields.length < MAX_OTHERS ? (
            <Button onClick={() => others.append({ platform: 'facebook', label: '', url: '' })}>
              <Plus aria-hidden /> Add a profile
            </Button>
          ) : (
            <Notice tone="info">You can add up to {MAX_OTHERS} profiles.</Notice>
          )}
        </div>
      </Card>
    </>
  );
}

import { Controller } from 'react-hook-form';
import {
  applicationTimeText,
  Brand,
  CATEGORY_IDS,
  CATEGORY_META,
  dailyTheme,
  Facts,
  Footer,
  longevityText,
  Pages,
  Seo,
  Theme,
  type SettingsDoc,
} from '@vichitra/shared';
import { DEFAULT_LOGO_URL } from '@/components/brand';
import { NumberField, SelectField, TextAreaField, TextField } from '@/components/form/fields';
import { ImageField } from '@/components/form/ImageField';
import { Card, CardHeader, Notice } from '@/components/ui/misc';
import { useServices } from '@/data/services';
import { SectionForm } from '../SectionForm';

export interface SectionProps {
  settings: SettingsDoc;
}

export function BrandSection({ settings }: SectionProps) {
  return (
    <SectionForm
      settings={settings}
      schema={Brand}
      pick={(s) => s.brand}
      apply={(d, v) => {
        d.brand = v;
      }}
      sections={['brand']}
      label="Brand & logo"
      issuePrefix={['brand']}
    >
      {({ form, values, tracker }) => (
        <>
          <Card>
            <CardHeader title="Name" />
            <div className="space-y-4">
              <TextField control={form.control} name="name" label="Studio name" maxLength={60} />
              <TextField
                control={form.control}
                name="tagline"
                label="Tagline"
                description="Short line under the name."
                maxLength={80}
              />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Logo"
              description="Upload a PNG with a transparent background for the best result. Until you do, the website uses the built-in logo."
            />
            <div className="space-y-6">
              <Controller
                control={form.control}
                name="logoFull"
                render={({ field }) => (
                  <ImageField
                    label="Full logo (emblem and name)"
                    value={field.value ?? null}
                    onChange={field.onChange}
                    preset="logo"
                    tracker={tracker}
                    alt={values.logoAlt ?? ''}
                    placeholder={
                      <img src={DEFAULT_LOGO_URL} alt="Built-in logo" className="size-20" />
                    }
                  />
                )}
              />
              <Controller
                control={form.control}
                name="logoMark"
                render={({ field }) => (
                  <ImageField
                    label="Round mark only"
                    description="Used for small spaces such as the browser tab."
                    value={field.value ?? null}
                    onChange={field.onChange}
                    preset="logo"
                    tracker={tracker}
                    alt={values.logoAlt ?? ''}
                    placeholder={
                      <img src={DEFAULT_LOGO_URL} alt="Built-in logo mark" className="size-20" />
                    }
                  />
                )}
              />
              <TextField
                control={form.control}
                name="logoAlt"
                label="Describe the logo (for blind visitors)"
                maxLength={160}
              />
            </div>
          </Card>
        </>
      )}
    </SectionForm>
  );
}

export function FactsSection({ settings }: SectionProps) {
  return (
    <SectionForm
      settings={settings}
      schema={Facts}
      pick={(s) => s.facts}
      apply={(d, v) => {
        d.facts = v;
      }}
      sections={['facts']}
      label="Tattoo facts"
      issuePrefix={['facts']}
    >
      {({ form, values }) => {
        const longevity = {
          minDays: values.longevity?.minDays ?? null,
          maxDays: values.longevity?.maxDays ?? null,
          fallback: values.longevity?.fallback ?? '',
        };
        const application = {
          minMinutes: values.applicationTime?.minMinutes ?? null,
          maxMinutes: values.applicationTime?.maxMinutes ?? null,
          fallback: values.applicationTime?.fallback ?? '',
        };
        return (
          <>
            <Notice tone="info">
              Numbers appear on the website only when both are filled in. Otherwise the “fallback
              text” is shown instead.
            </Notice>
            <Card>
              <CardHeader title="Product name" />
              <TextField
                control={form.control}
                name="productLabel"
                label="What you call the tattoos"
                description="For example “Temporary tattoos”."
                maxLength={60}
              />
            </Card>
            <Card>
              <CardHeader
                title="How long a tattoo lasts"
                description={`Website shows: “${longevityText(longevity)}”`}
              />
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <NumberField
                    control={form.control}
                    name="longevity.minDays"
                    label="From"
                    min={1}
                    max={365}
                    suffix="days"
                  />
                  <NumberField
                    control={form.control}
                    name="longevity.maxDays"
                    label="To"
                    min={1}
                    max={365}
                    suffix="days"
                  />
                </div>
                <TextField
                  control={form.control}
                  name="longevity.fallback"
                  label="Fallback text"
                  maxLength={160}
                />
              </div>
            </Card>
            <Card>
              <CardHeader
                title="How long applying takes"
                description={`Website shows: “${applicationTimeText(application)}”`}
              />
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <NumberField
                    control={form.control}
                    name="applicationTime.minMinutes"
                    label="From"
                    min={1}
                    max={600}
                    suffix="min"
                  />
                  <NumberField
                    control={form.control}
                    name="applicationTime.maxMinutes"
                    label="To"
                    min={1}
                    max={600}
                    suffix="min"
                  />
                </div>
                <TextField
                  control={form.control}
                  name="applicationTime.fallback"
                  label="Fallback text"
                  maxLength={160}
                />
              </div>
            </Card>
          </>
        );
      }}
    </SectionForm>
  );
}

export function PagesSection({ settings }: SectionProps) {
  return (
    <SectionForm
      settings={settings}
      schema={Pages}
      pick={(s) => s.pages}
      apply={(d, v) => {
        d.pages = v;
      }}
      sections={['pages']}
      label="Other page text"
      issuePrefix={['pages']}
    >
      {({ form }) => (
        <>
          <Card>
            <CardHeader title="Gallery pages" />
            <div className="space-y-4">
              <TextAreaField
                control={form.control}
                name="galleryEmpty"
                label="When a gallery has no designs yet"
                description="{category} is replaced with Agni, Chandra or Kaal."
                rows={2}
                maxLength={200}
              />
              <TextAreaField
                control={form.control}
                name="galleryCustomCta"
                label="“Want something custom?” line"
                rows={2}
                maxLength={160}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Events & offers page" />
            <div className="space-y-4">
              <TextAreaField
                control={form.control}
                name="eventsIntro"
                label="Introduction"
                rows={3}
                maxLength={400}
              />
              <TextAreaField
                control={form.control}
                name="eventsEmpty"
                label="When there is nothing on"
                rows={2}
                maxLength={200}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Contact page" />
            <div className="space-y-4">
              <TextField
                control={form.control}
                name="contactHeading"
                label="Heading"
                maxLength={80}
              />
              <TextAreaField
                control={form.control}
                name="contactBody"
                label="Text"
                rows={3}
                maxLength={400}
              />
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Page not found"
              description="Shown when someone opens a broken link."
            />
            <div className="space-y-4">
              <TextField
                control={form.control}
                name="notFoundHeading"
                label="Heading"
                maxLength={80}
              />
              <TextAreaField
                control={form.control}
                name="notFoundBody"
                label="Text"
                rows={2}
                maxLength={240}
              />
            </div>
          </Card>
        </>
      )}
    </SectionForm>
  );
}

export function SeoSection({ settings }: SectionProps) {
  const { config } = useServices();
  return (
    <SectionForm
      settings={settings}
      schema={Seo}
      pick={(s) => s.seo}
      apply={(d, v) => {
        d.seo = v;
      }}
      sections={['seo']}
      label="Search & link previews"
      issuePrefix={['seo']}
    >
      {({ form, values, tracker }) => (
        <>
          <Card>
            <CardHeader title="Google" description="How the website appears in search results." />
            <div className="space-y-4">
              <TextField
                control={form.control}
                name="siteTitle"
                label="Website title"
                maxLength={70}
              />
              <TextField
                control={form.control}
                name="titleTemplate"
                label="Title for other pages"
                description="%s is replaced with the page name, e.g. “Kaal | Vichitra Ink”."
                maxLength={40}
                permanence={false}
              />
              <TextAreaField
                control={form.control}
                name="description"
                label="Description"
                rows={3}
                maxLength={170}
              />
              <div className="rounded-lg border bg-card p-3" aria-label="Search result preview">
                <p className="truncate text-sm text-muted-foreground">{config.siteUrl}</p>
                <p className="truncate text-lg text-[#1a0dab]">
                  {values.siteTitle || 'Website title'}
                </p>
                <p className="line-clamp-2 text-sm text-muted-foreground">{values.description}</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <p className="text-[15px] font-semibold">Website address</p>
                <p className="rounded-md bg-muted px-3 py-2.5 font-mono text-sm break-all">
                  {config.siteUrl}
                </p>
                <p className="text-sm text-muted-foreground">
                  Set by your developer when the website is deployed.
                </p>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Link preview image"
              description="Shown when the website link is shared on WhatsApp, Instagram or Facebook. It is cropped to 1200 × 630."
            />
            <Controller
              control={form.control}
              name="ogImage"
              render={({ field }) => (
                <ImageField
                  label="Preview image"
                  value={field.value ?? null}
                  onChange={field.onChange}
                  preset="og"
                  tracker={tracker}
                  alt="Link preview"
                />
              )}
            />
          </Card>
        </>
      )}
    </SectionForm>
  );
}

export function FooterSection({ settings }: SectionProps) {
  return (
    <SectionForm
      settings={settings}
      schema={Footer}
      pick={(s) => s.footer}
      apply={(d, v) => {
        d.footer = v;
      }}
      sections={['footer']}
      label="Footer"
      issuePrefix={['footer']}
    >
      {({ form }) => (
        <Card>
          <div className="space-y-4">
            <TextAreaField
              control={form.control}
              name="text"
              label="Footer text"
              rows={3}
              maxLength={300}
            />
            <TextAreaField
              control={form.control}
              name="disclaimer"
              label="Disclaimer"
              description="Keep it clear that the tattoos are temporary."
              rows={3}
              maxLength={300}
            />
            <TextField
              control={form.control}
              name="copyrightName"
              label="Copyright name"
              maxLength={60}
            />
          </div>
        </Card>
      )}
    </SectionForm>
  );
}

export function ThemeSection({ settings }: SectionProps) {
  const today = dailyTheme();
  return (
    <SectionForm
      settings={settings}
      schema={Theme}
      pick={(s) => s.theme}
      apply={(d, v) => {
        d.theme = v;
      }}
      sections={['theme']}
      label="Daily theme"
      issuePrefix={['theme']}
    >
      {({ form, values }) => (
        <Card>
          <CardHeader
            title="Colour theme"
            description={`The website changes colour with the day: Agni → Chandra → Kaal. Today’s daily theme is ${CATEGORY_META[today].defaultName}.`}
          />
          <div className="space-y-4">
            <SelectField
              control={form.control}
              name="mode"
              label="Theme"
              options={[
                { value: 'daily', label: 'Change every day (recommended)' },
                { value: 'fixed', label: 'Always the same theme' },
              ]}
            />
            {values.mode === 'fixed' ? (
              <SelectField
                control={form.control}
                name="fixed"
                label="Which theme"
                options={CATEGORY_IDS.map((id) => ({
                  value: id,
                  label:
                    settings.categories.find((c) => c.id === id)?.name ??
                    CATEGORY_META[id].defaultName,
                }))}
              />
            ) : null}
          </div>
        </Card>
      )}
    </SectionForm>
  );
}

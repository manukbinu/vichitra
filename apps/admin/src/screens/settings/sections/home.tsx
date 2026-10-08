import { ArrowDown, ArrowUp, Plus, Trash } from 'lucide-react';
import type { ReactNode } from 'react';
import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';
import { CATEGORY_IDS, CATEGORY_META, Home, STEP_ICONS } from '@vichitra/shared';
import { CategoryChip } from '@/components/brand';
import { SelectField, TextAreaField, TextField } from '@/components/form/fields';
import { ImageField } from '@/components/form/ImageField';
import type { AssetTracker } from '@/components/form/useAssetTracker';
import { Button } from '@/components/ui/button';
import { Card, CardHeader } from '@/components/ui/misc';
import { SectionForm } from '../SectionForm';
import type { SectionProps } from './basic';

type HomeIn = z.input<typeof Home>;
type HomeForm = UseFormReturn<HomeIn, unknown, z.output<typeof Home>>;

const ICON_LABEL: Record<(typeof STEP_ICONS)[number], string> = {
  browse: 'Browse',
  whatsapp: 'WhatsApp',
  sparkle: 'Sparkle',
  refresh: 'Refresh',
  clock: 'Clock',
  calendar: 'Calendar',
};

/** Up / down / remove buttons for one item in an editable list. */
function ItemControls({
  index,
  count,
  onMove,
  onRemove,
  canRemove,
  name,
}: {
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  onRemove: () => void;
  canRemove: boolean;
  name: string;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Move ${name} up`}
        disabled={index === 0}
        onClick={() => onMove(index, index - 1)}
      >
        <ArrowUp aria-hidden />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Move ${name} down`}
        disabled={index === count - 1}
        onClick={() => onMove(index, index + 1)}
      >
        <ArrowDown aria-hidden />
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        className="text-destructive"
        aria-label={`Remove ${name}`}
        disabled={!canRemove}
        onClick={onRemove}
      >
        <Trash aria-hidden />
      </Button>
    </div>
  );
}

function ListItem({
  title,
  controls,
  children,
}: {
  title: ReactNode;
  controls: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold text-muted-foreground">{title}</p>
        {controls}
      </div>
      {children}
    </div>
  );
}

export function HomeSection({ settings }: SectionProps) {
  return (
    <SectionForm
      settings={settings}
      schema={Home}
      pick={(s) => s.home}
      apply={(d, v) => {
        d.home = v;
      }}
      sections={['home']}
      label="Home page text"
      issuePrefix={['home']}
    >
      {({ form, values, tracker }) => <HomeFields form={form} values={values} tracker={tracker} />}
    </SectionForm>
  );
}

function HomeFields({
  form,
  values,
  tracker,
}: {
  form: HomeForm;
  values: HomeIn;
  tracker: AssetTracker;
}) {
  const { control } = form;
  const lines = useFieldArray({ control, name: 'brandMessage.lines' });
  const steps = useFieldArray({ control, name: 'howItWorks.steps' });
  const cards = useFieldArray({ control, name: 'whyTemporary.cards' });
  return (
    <>
      <Card>
        <CardHeader title="Top of the page" />
        <div className="space-y-4">
          <TextField
            control={control}
            name="hero.eyebrow"
            label="Small line above the headline"
            maxLength={60}
          />
          <TextAreaField
            control={control}
            name="hero.subheadline"
            label="Text under the headline"
            rows={2}
            maxLength={240}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              control={control}
              name="hero.primaryCtaLabel"
              label="Main button"
              maxLength={30}
            />
            <TextField
              control={control}
              name="hero.secondaryCtaLabel"
              label="Second button"
              maxLength={30}
            />
          </div>
          <TextField
            control={control}
            name="hero.chooserLabel"
            label="Theme chooser label"
            maxLength={40}
          />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Brand message"
          description="The big lines at the top. The website starts with today’s theme (Today Agni. Tomorrow Chandra…)."
        />
        <div className="space-y-4">
          <TextField
            control={control}
            name="brandMessage.heading"
            label="Heading (optional)"
            maxLength={60}
          />
          {lines.fields.map((item, i) => (
            <ListItem
              key={item.id}
              title={
                values.brandMessage?.lines?.[i]?.category ? (
                  <CategoryChip category={values.brandMessage.lines[i].category} />
                ) : (
                  `Line ${i + 1}`
                )
              }
              controls={
                <ItemControls
                  index={i}
                  count={lines.fields.length}
                  onMove={lines.move}
                  onRemove={() => lines.remove(i)}
                  canRemove={lines.fields.length > 1}
                  name={`line ${i + 1}`}
                />
              }
            >
              <SelectField
                control={control}
                name={`brandMessage.lines.${i}.category`}
                label="Theme"
                options={CATEGORY_IDS.map((id) => ({
                  value: id,
                  label: CATEGORY_META[id].defaultName,
                }))}
              />
              <TextField
                control={control}
                name={`brandMessage.lines.${i}.text`}
                label="Line"
                maxLength={80}
              />
            </ListItem>
          ))}
          {lines.fields.length < 6 ? (
            <Button onClick={() => lines.append({ category: 'agni', text: '' })}>
              <Plus aria-hidden /> Add a line
            </Button>
          ) : null}
          <TextAreaField
            control={control}
            name="brandMessage.closing"
            label="Closing line"
            rows={2}
            maxLength={200}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="Manifesto" />
        <div className="space-y-4">
          <TextField control={control} name="manifesto.heading" label="Heading" maxLength={80} />
          <TextAreaField
            control={control}
            name="manifesto.body"
            label="Text"
            rows={5}
            maxLength={1200}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="About the studio" />
        <div className="space-y-4">
          <TextField control={control} name="about.heading" label="Heading" maxLength={60} />
          <TextAreaField
            control={control}
            name="about.body"
            label="Text"
            rows={6}
            maxLength={2000}
          />
          <Controller
            control={control}
            name="about.image"
            render={({ field }) => (
              <ImageField
                label="Photo (optional)"
                value={field.value ?? null}
                onChange={field.onChange}
                preset="cover"
                tracker={tracker}
                alt={values.about?.imageAlt ?? ''}
              />
            )}
          />
          {values.about?.image ? (
            <TextField
              control={control}
              name="about.imageAlt"
              label="Describe the photo (for blind visitors)"
              maxLength={160}
            />
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader title="How it works" />
        <div className="space-y-4">
          <TextField control={control} name="howItWorks.heading" label="Heading" maxLength={60} />
          {steps.fields.map((item, i) => (
            <ListItem
              key={item.id}
              title={`Step ${i + 1}`}
              controls={
                <ItemControls
                  index={i}
                  count={steps.fields.length}
                  onMove={steps.move}
                  onRemove={() => steps.remove(i)}
                  canRemove={steps.fields.length > 1}
                  name={`step ${i + 1}`}
                />
              }
            >
              <TextField
                control={control}
                name={`howItWorks.steps.${i}.title`}
                label="Title"
                maxLength={60}
              />
              <TextAreaField
                control={control}
                name={`howItWorks.steps.${i}.body`}
                label="Text"
                rows={2}
                maxLength={300}
              />
              <SelectField
                control={control}
                name={`howItWorks.steps.${i}.icon`}
                label="Icon"
                options={STEP_ICONS.map((icon) => ({ value: icon, label: ICON_LABEL[icon] }))}
              />
            </ListItem>
          ))}
          {steps.fields.length < 6 ? (
            <Button onClick={() => steps.append({ title: '', body: '', icon: 'sparkle' })}>
              <Plus aria-hidden /> Add a step
            </Button>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Why temporary"
          description="Benefit cards. Only claim what is true for your products."
        />
        <div className="space-y-4">
          <TextField control={control} name="whyTemporary.heading" label="Heading" maxLength={60} />
          <TextField
            control={control}
            name="whyTemporary.caption"
            label="Caption"
            maxLength={120}
          />
          {cards.fields.map((item, i) => (
            <ListItem
              key={item.id}
              title={`Card ${i + 1}`}
              controls={
                <ItemControls
                  index={i}
                  count={cards.fields.length}
                  onMove={cards.move}
                  onRemove={() => cards.remove(i)}
                  canRemove
                  name={`card ${i + 1}`}
                />
              }
            >
              <TextField
                control={control}
                name={`whyTemporary.cards.${i}.title`}
                label="Title"
                maxLength={60}
              />
              <TextAreaField
                control={control}
                name={`whyTemporary.cards.${i}.body`}
                label="Text"
                rows={2}
                maxLength={300}
              />
            </ListItem>
          ))}
          {cards.fields.length < 6 ? (
            <Button onClick={() => cards.append({ title: '', body: '' })}>
              <Plus aria-hidden /> Add a card
            </Button>
          ) : null}
        </div>
      </Card>

      <Card>
        <CardHeader title="Other home page sections" />
        <div className="space-y-6">
          <fieldset className="space-y-3">
            <legend className="mb-2 font-bold">Featured designs</legend>
            <TextField control={control} name="featured.heading" label="Heading" maxLength={60} />
            <TextAreaField
              control={control}
              name="featured.body"
              label="Text"
              rows={2}
              maxLength={240}
            />
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-2 font-bold">Agni / Chandra / Kaal doors</legend>
            <TextField control={control} name="portals.heading" label="Heading" maxLength={60} />
            <TextAreaField
              control={control}
              name="portals.body"
              label="Text"
              rows={2}
              maxLength={240}
            />
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-2 font-bold">Events strip</legend>
            <TextField
              control={control}
              name="eventsStrip.heading"
              label="Heading"
              maxLength={60}
            />
            <TextField
              control={control}
              name="eventsStrip.linkLabel"
              label="Link text"
              maxLength={40}
            />
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-2 font-bold">Instagram</legend>
            <TextField
              control={control}
              name="instagramCta.heading"
              label="Heading"
              maxLength={60}
            />
            <TextAreaField
              control={control}
              name="instagramCta.body"
              label="Text"
              rows={2}
              maxLength={240}
            />
            <TextField
              control={control}
              name="instagramCta.buttonLabel"
              label="Button"
              maxLength={30}
            />
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-2 font-bold">Questions</legend>
            <TextField
              control={control}
              name="faqHeading"
              label="Heading above the FAQ"
              maxLength={60}
            />
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-2 font-bold">Visit us</legend>
            <TextField control={control} name="visit.heading" label="Heading" maxLength={60} />
            <TextAreaField
              control={control}
              name="visit.body"
              label="Text"
              rows={3}
              maxLength={400}
            />
          </fieldset>
        </div>
      </Card>
    </>
  );
}

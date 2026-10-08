import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { CATEGORY_META, SettingsDoc } from '@vichitra/shared';
import { NumberField, SwitchField, TextAreaField, TextField } from '@/components/form/fields';
import { ImageField } from '@/components/form/ImageField';
import { Card } from '@/components/ui/misc';
import { SectionForm } from '../SectionForm';
import type { SectionProps } from './basic';

const CategoriesForm = z.object({ categories: SettingsDoc.shape.categories });

/** Agni / Chandra / Kaal. Colours, codes and Devanagari names are fixed in code (read-only here). */
export function CategoriesSection({ settings }: SectionProps) {
  return (
    <SectionForm
      settings={settings}
      schema={CategoriesForm}
      pick={(s) => ({ categories: s.categories })}
      apply={(d, v) => {
        d.categories = v.categories;
      }}
      sections={['categories']}
      label="Agni, Chandra & Kaal"
      issuePrefix={[]}
    >
      {({ form, values, tracker }) => (
        <>
          {(values.categories ?? []).map((cat, i) => {
            const meta = CATEGORY_META[cat.id];
            return (
              <Card key={cat.id} aria-labelledby={`cat-${cat.id}`}>
                <div
                  className="-mx-4 -mt-4 mb-4 flex items-center justify-between gap-3 rounded-t-lg px-4 py-3 sm:-mx-5 sm:-mt-5 sm:px-5"
                  style={{ backgroundColor: meta.themeColor, color: meta.accent }}
                >
                  <h2 id={`cat-${cat.id}`} className="text-lg font-extrabold">
                    {cat.name || meta.defaultName} <span lang="hi">{meta.devanagari}</span>
                  </h2>
                  <span className="font-mono text-xs opacity-90">{meta.codePrefix}-001…</span>
                </div>
                <p className="mb-4 text-sm text-muted-foreground">
                  Colours ({meta.themeColor} / {meta.accent}), the Hindi name and design codes are
                  fixed so the website stays readable.
                </p>
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                      control={form.control}
                      name={`categories.${i}.name`}
                      label="Name"
                      maxLength={30}
                    />
                    <TextField
                      control={form.control}
                      name={`categories.${i}.meaning`}
                      label="Meaning"
                      description="e.g. Fire"
                      maxLength={40}
                    />
                  </div>
                  <TextField
                    control={form.control}
                    name={`categories.${i}.tagline`}
                    label="Tagline"
                    maxLength={120}
                  />
                  <TextAreaField
                    control={form.control}
                    name={`categories.${i}.description`}
                    label="Description"
                    rows={4}
                    maxLength={1200}
                  />
                  <Controller
                    control={form.control}
                    name={`categories.${i}.coverImage`}
                    render={({ field }) => (
                      <ImageField
                        label="Cover photo"
                        description="Shown on the home page door and as the big picture on this theme’s days."
                        value={field.value ?? null}
                        onChange={field.onChange}
                        preset="cover"
                        tracker={tracker}
                        alt={cat.coverAlt ?? ''}
                      />
                    )}
                  />
                  <TextField
                    control={form.control}
                    name={`categories.${i}.coverAlt`}
                    label="Describe the cover photo (for blind visitors)"
                    maxLength={160}
                  />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <NumberField
                      control={form.control}
                      name={`categories.${i}.order`}
                      label="Position"
                      description="Lower numbers come first."
                      min={0}
                      max={10}
                    />
                    <SwitchField
                      control={form.control}
                      name={`categories.${i}.visible`}
                      label="Show on the website"
                      description="Hide a whole category without deleting designs."
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </>
      )}
    </SectionForm>
  );
}

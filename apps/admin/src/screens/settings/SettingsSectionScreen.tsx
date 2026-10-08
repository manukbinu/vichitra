import { TriangleAlert } from 'lucide-react';
import type { ComponentType } from 'react';
import { useParams } from 'react-router';
import { DocFallback } from '@/components/DocFallback';
import { PageHeader } from '@/components/layout/PageHeader';
import { Notice } from '@/components/ui/misc';
import { useDocs } from '@/data/hooks';
import { reviewLabel, reviewRoute } from '@/data/needsReview';
import { NotFoundScreen } from '../MoreScreen';
import { settingsPageMeta, type SettingsPage } from './meta';
import {
  BrandSection,
  FactsSection,
  FooterSection,
  PagesSection,
  SeoSection,
  ThemeSection,
  type SectionProps,
} from './sections/basic';
import { CategoriesSection } from './sections/categories';
import { ContactSection, HoursSection, SocialsSection } from './sections/contact';
import { FaqSection } from './sections/faq';
import { HomeSection } from './sections/home';

const SECTION_COMPONENTS: Record<SettingsPage, ComponentType<SectionProps>> = {
  brand: BrandSection,
  contact: ContactSection,
  hours: HoursSection,
  socials: SocialsSection,
  facts: FactsSection,
  home: HomeSection,
  pages: PagesSection,
  categories: CategoriesSection,
  theme: ThemeSection,
  faq: FaqSection,
  seo: SeoSection,
  footer: FooterSection,
};

/** /settings/:section — one form per section; the key remounts the form per section. */
export function SettingsSectionScreen() {
  const { section = '' } = useParams();
  const meta = settingsPageMeta(section);
  const docs = useDocs(['settings'] as const);
  if (!meta) return <NotFoundScreen />;
  if (!docs.ready) return <DocFallback {...docs.state} />;
  const settings = docs.docs.settings.data;
  const Section = SECTION_COMPONENTS[meta.slug];
  const toConfirm = settings.meta.needsReview.filter(
    (key) => reviewRoute(key) === `/settings/${meta.slug}`,
  );
  return (
    <>
      <PageHeader
        back={{ to: '/settings', label: 'All settings' }}
        title={meta.title}
        description={meta.description}
      />
      {toConfirm.length ? (
        <Notice
          tone="warning"
          icon={<TriangleAlert />}
          title="Please check and confirm"
          className="mb-4"
        >
          <ul className="list-disc pl-5">
            {toConfirm.map((key) => (
              <li key={key}>{reviewLabel(key)}</li>
            ))}
          </ul>
          <p className="mt-1">Saving this page marks these as confirmed.</p>
        </Notice>
      ) : null}
      <Section key={meta.slug} settings={settings} />
    </>
  );
}

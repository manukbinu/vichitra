import { useEffect } from 'react';
import { selectSitePosts } from '@vichitra/shared';
import { useActiveTheme } from '@/app/useActiveTheme.ts';
import { Faq } from '@/components/Faq.tsx';
import { Section } from '@/components/Section.tsx';
import { Visit } from '@/components/Visit.tsx';
import { useContent, useNow, useSettings } from '@/content/hooks.ts';
import { fill } from '@/lib/copy.ts';
import { onIdle } from '@/lib/hooks.ts';
import { useMeta } from '@/lib/useMeta.ts';
import { featuredDesigns } from './featured.ts';
import { Hero } from './Hero.tsx';
import {
  EventsStrip,
  FeaturedRail,
  HowItWorks,
  InstagramCard,
  Manifesto,
  Portals,
  WhyTemporary,
} from './Sections.tsx';

type SectionKey = 'manifesto' | 'portals' | 'featured' | 'how' | 'why' | 'events' | 'faq' | 'visit';

/** Landing page. Ships in the entry chunk; the gallery is fetched once the browser is idle. */
export function Home() {
  const settings = useSettings();
  const { posts, gallery, requestGallery } = useContent();
  const now = useNow();
  const active = useActiveTheme();
  useMeta(settings, {});

  useEffect(() => onIdle(requestGallery), [requestGallery]);

  const featured = featuredDesigns(gallery, settings);
  const hasEvents = posts ? selectSitePosts(posts.posts, now).length > 0 : false;
  const hasFaq = settings.faq.some((f) => f.visible);

  // Editorial section numbers ("01", "02"…) follow what is actually shown.
  const shown: SectionKey[] = [
    'manifesto',
    'portals',
    ...(featured.length ? (['featured'] as const) : []),
    'how',
    'why',
    ...(hasEvents ? (['events'] as const) : []),
    ...(hasFaq ? (['faq'] as const) : []),
    'visit',
  ];
  const no = (key: SectionKey) => shown.indexOf(key) + 1;

  return (
    <>
      <Hero settings={settings} active={active} />
      <Manifesto settings={settings} index={no('manifesto')} />
      <Portals settings={settings} index={no('portals')} />
      {featured.length > 0 && (
        <FeaturedRail settings={settings} designs={featured} index={no('featured')} />
      )}
      <HowItWorks settings={settings} index={no('how')} />
      <WhyTemporary settings={settings} index={no('why')} />
      {hasEvents && (
        <EventsStrip settings={settings} posts={posts} now={now} index={no('events')} />
      )}
      <InstagramCard settings={settings} />
      {hasFaq && (
        <Section id="faq" index={no('faq')} heading={fill(settings, settings.home.faqHeading)}>
          <Faq settings={settings} />
        </Section>
      )}
      <Section id="visit" index={no('visit')}>
        <Visit settings={settings} />
      </Section>
    </>
  );
}

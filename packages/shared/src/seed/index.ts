import { parseDoc, type DocMap } from '../schema/index.ts';
import type { GalleryDocInput } from '../schema/gallery.ts';
import type { PostsDocInput } from '../schema/posts.ts';
import type { SettingsDocInput } from '../schema/settings.ts';

/**
 * Production seed — uploaded once by `npm run deploy:seed` (create-only, never
 * overwrites owner edits). Real phone + Instagram; address/hours hidden until the
 * owner confirms them. Every editable string the public site shows lives here.
 * Copy rule: temporary tattoos only — never imply permanence.
 */
export const SEED_UPDATED_AT = '2026-10-08T00:00:00+05:30';

export const SEED_SETTINGS: SettingsDocInput = {
  schemaVersion: 1,
  updatedAt: SEED_UPDATED_AT,
  updatedBy: 'seed',
  meta: {
    needsReview: [
      'brand.name',
      'brand.logo',
      'contact.address',
      'contact.hours',
      'contact.email',
      'socials.instagram',
      'facts.longevity',
      'facts.applicationTime',
      'home.whyTemporary',
      'faq.answers',
      'categories.covers',
      'seo.ogImage',
    ],
  },
  brand: {
    name: 'Vichitra Ink',
    tagline: 'Perfectly Different',
    logoFull: null,
    logoMark: null,
    logoAlt: 'Vichitra Ink logo — a trishul inside a sacred-geometry circle',
  },
  contact: {
    phone: '+918921877347',
    phoneDisplay: '+91 89218 77347',
    whatsappNumber: '+918921877347',
    whatsappTemplates: {
      general: "Hi {brand}! I'd like to book a temporary tattoo.\nPreferred date:",
      design:
        "Hi {brand}! I'd like to book design {code} – {title} ({category}).\n{link}\nPreferred date:",
      post: 'Hi {brand}! I saw "{title}" on your website. Could you tell me more?',
      custom: "Hi {brand}! I have my own design idea – I'll share a reference image here.",
    },
    email: '',
    address: {
      lines: ['Studio address coming soon'],
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '',
      country: 'India',
      showOnSite: false,
    },
    mapsUrl: '',
    mapEmbedUrl: '',
    hours: (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).map((day) => ({
      day,
      closed: false,
      open: '11:00',
      close: '20:00',
    })),
    hoursShowOnSite: false,
    hoursNote: 'By appointment — message us on WhatsApp to book a slot.',
  },
  socials: {
    instagram: { handle: 'thenameisyash', url: 'https://www.instagram.com/thenameisyash/' },
    others: [],
  },
  facts: {
    productLabel: 'Temporary tattoos',
    longevity: {
      minDays: null,
      maxDays: null,
      fallback: 'Lasts several days, depending on your skin and aftercare.',
    },
    applicationTime: {
      minMinutes: null,
      maxMinutes: null,
      fallback: 'Most designs are applied in one short sitting.',
    },
  },
  home: {
    hero: {
      eyebrow: 'Temporary tattoos · Bengaluru',
      subheadline:
        "Wear the mood you're in — then change it. Temporary tattoos designed in Bengaluru for whoever you are this week.",
      primaryCtaLabel: 'Book on WhatsApp',
      secondaryCtaLabel: 'Explore designs',
      chooserLabel: 'Choose your skin',
    },
    brandMessage: {
      heading: 'Freedom to change',
      lines: [
        { category: 'agni', text: 'Today, Agni.' },
        { category: 'chandra', text: 'Tomorrow, Chandra.' },
        { category: 'kaal', text: 'Another day, Kaal.' },
      ],
      closing: 'Your skin, your story — rewritten whenever you want.',
    },
    manifesto: {
      heading: 'Perfectly different. Every day.',
      body: "You're not one story, so why wear just one? {brand} is a temporary tattoo studio for people who love to change. Fire for the party. Moonlight for the wedding. Darkness for the gig. When it fades, choose again.",
    },
    about: {
      heading: 'About {brand}',
      body: '{brand} is a temporary tattoo studio in Bengaluru.\nWe create bold designs inspired by fire, the moon and time — made to be worn, enjoyed and changed.',
      image: null,
      imageAlt: '',
    },
    howItWorks: {
      heading: 'How it works',
      steps: [
        {
          title: 'Pick your mood',
          body: 'Browse Agni, Chandra and Kaal. Every design has a code.',
          icon: 'browse',
        },
        {
          title: 'Message us',
          body: 'Tap Book on WhatsApp — your design code is already typed in.',
          icon: 'whatsapp',
        },
        { title: 'Get inked, for now', body: '{applicationTime}', icon: 'sparkle' },
        {
          title: 'Wear it. Change it.',
          body: '{longevity} When it fades, pick your next story.',
          icon: 'refresh',
        },
      ],
    },
    whyTemporary: {
      heading: 'Why temporary?',
      caption: 'Let it fade. Then choose again.',
      cards: [
        { title: 'Zero commitment', body: 'Try bold ideas with no long-term decision.' },
        {
          title: 'Event-ready',
          body: 'Weddings, sangeet, festivals, concerts and shoots — match the look to the day.',
        },
        { title: 'A new you, any day', body: 'Agni today, Chandra tomorrow, Kaal another day.' },
        { title: 'Kind to skin', body: 'Ask us about what we use, and for a quick patch test.' },
      ],
    },
    featured: { heading: 'Featured designs', body: 'Fresh picks from all three worlds.' },
    portals: {
      heading: 'Three worlds. One you.',
      body: 'Every design belongs to Agni, Chandra or Kaal. Wear the one that matches today.',
    },
    eventsStrip: { heading: 'Happening at {brand}', linkLabel: 'All events & offers' },
    instagramCta: {
      heading: 'See it on real skin',
      body: 'Follow us on Instagram for new designs, events and offers.',
      buttonLabel: 'Follow on Instagram',
    },
    faqHeading: 'Questions, answered',
    visit: {
      heading: 'Visit the studio',
      body: "We're in Bengaluru. Message us on WhatsApp to book a slot — we'll share directions.",
    },
  },
  pages: {
    galleryEmpty: 'New {category} designs are on the way. Ask us on WhatsApp for the latest.',
    galleryCustomCta: "Didn't find it? Send us your own idea on WhatsApp.",
    eventsIntro:
      'Events, announcements and offers from {brand}. Everything here is temporary — just like our tattoos.',
    eventsEmpty: "Nothing on right now. Follow us on Instagram so you don't miss the next one.",
    contactHeading: 'Book your next look',
    contactBody:
      'Bookings by WhatsApp or phone only — no forms, no apps. Tell us the design code and your preferred date.',
    notFoundHeading: 'This page faded away.',
    notFoundBody: "Our tattoos do that too — on purpose. Let's get you back.",
  },
  categories: [
    {
      id: 'agni',
      name: 'Agni',
      meaning: 'Fire',
      tagline: 'Blazing, bold, unapologetic — for days you want to be seen.',
      description: 'Flames, suns and fierce energy. Agni designs burn bright and loud.',
      coverImage: null,
      coverAlt: '',
      order: 0,
      visible: true,
    },
    {
      id: 'chandra',
      name: 'Chandra',
      meaning: 'Moon',
      tagline: 'Calm, luminous, quietly striking — for days you glow softly.',
      description: 'Moons, phases and quiet light. Chandra designs are gentle, fine and luminous.',
      coverImage: null,
      coverAlt: '',
      order: 1,
      visible: true,
    },
    {
      id: 'kaal',
      name: 'Kaal',
      meaning: 'Time',
      tagline: 'Mahakaal energy. Deep, fierce, fearless — for days you go dark.',
      description: 'Darkness, time and the eternal. Kaal designs are bold, ornamental and intense.',
      coverImage: null,
      coverAlt: '',
      order: 2,
      visible: true,
    },
  ],
  theme: { mode: 'daily', fixed: 'agni' },
  faq: [
    {
      id: 'f_permanent1',
      q: 'Are your tattoos permanent?',
      a: "No. We only do temporary tattoos — every design fades on its own. That's the point.",
      visible: true,
    },
    { id: 'f_longevity1', q: 'How long does a design last?', a: '{longevity}', visible: true },
    {
      id: 'f_hurt000001',
      q: 'Does it hurt?',
      a: "Message us on WhatsApp and we'll explain exactly how your design is applied.",
      visible: true,
    },
    {
      id: 'f_skin000001',
      q: 'Is it safe for sensitive skin?',
      a: 'Tell us about any allergies before your session, and ask us for a patch test.',
      visible: true,
    },
    {
      id: 'f_apply00001',
      q: 'How long does application take?',
      a: '{applicationTime}',
      visible: true,
    },
    {
      id: 'f_owndesign1',
      q: 'Can I bring my own design?',
      a: "Yes — send it to us on WhatsApp and we'll tell you what's possible.",
      visible: true,
    },
    {
      id: 'f_events0001',
      q: 'Do you do weddings, groups and events?',
      a: "Yes. Share the date, venue and headcount on WhatsApp and we'll plan it with you.",
      visible: true,
    },
    {
      id: 'f_booking001',
      q: 'How do I book?',
      a: 'Tap Book on WhatsApp or call us. Tell us the design code and your preferred date — no forms, no apps.',
      visible: true,
    },
    {
      id: 'f_care000001',
      q: 'How do I look after it?',
      a: "We'll share simple aftercare tips when you visit.",
      visible: true,
    },
    {
      id: 'f_price00001',
      q: 'How much does it cost?',
      a: 'It depends on size and detail. Send us the design code for a quote.',
      visible: true,
    },
  ],
  seo: {
    siteTitle: 'Vichitra Ink — Temporary Tattoos in Bengaluru',
    titleTemplate: '%s | Vichitra Ink',
    description:
      'Temporary tattoo designs in Bengaluru — Agni, Chandra and Kaal. Wear one today, change it tomorrow. Book on WhatsApp.',
    ogImage: null,
  },
  footer: {
    text: 'Perfectly different. Never permanent.',
    disclaimer: 'We create temporary tattoos only. We do not offer permanent tattoos.',
    copyrightName: 'Vichitra Ink',
  },
};

export const SEED_GALLERY: GalleryDocInput = {
  schemaVersion: 1,
  updatedAt: SEED_UPDATED_AT,
  updatedBy: 'seed',
  counters: { agni: 0, chandra: 0, kaal: 0 },
  designs: [],
};

export const SEED_POSTS: PostsDocInput = {
  schemaVersion: 1,
  updatedAt: SEED_UPDATED_AT,
  updatedBy: 'seed',
  posts: [
    {
      id: 'p_welcome0001',
      type: 'announcement',
      title: 'Now booking in Bengaluru',
      summary: 'Pick a design and message us on WhatsApp.',
      body: 'Choose from Agni, Chandra and Kaal.\nTemporary designs — change them whenever you like.',
      cta: { kind: 'whatsapp', label: 'Book on WhatsApp', href: '' },
      pinned: true,
      published: true,
      createdAt: SEED_UPDATED_AT,
      updatedAt: SEED_UPDATED_AT,
    },
  ],
};

/** Parsed (defaults applied) production seed. */
export function seedDocs(): DocMap {
  return {
    settings: parseDoc('settings', SEED_SETTINGS),
    gallery: parseDoc('gallery', SEED_GALLERY),
    posts: parseDoc('posts', SEED_POSTS),
  };
}

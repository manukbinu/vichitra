import {
  Building2,
  Clock,
  Footprints,
  HelpCircle,
  House,
  AtSign,
  LayoutTemplate,
  type LucideIcon,
  MessageCircle,
  Search,
  Shapes,
  Sparkles,
  SunMoon,
} from 'lucide-react';
import type { SettingsSection } from '@vichitra/shared';

/**
 * Settings pages. One page per settings.json section, except Contact which is split in
 * two ("Contact & WhatsApp" and "Hours & address") so each form stays short on a phone.
 */
export type SettingsPage = SettingsSection | 'hours';

export interface SettingsPageMeta {
  slug: SettingsPage;
  title: string;
  description: string;
  icon: LucideIcon;
}

export const SETTINGS_PAGES: readonly SettingsPageMeta[] = [
  {
    slug: 'brand',
    title: 'Brand & logo',
    description: 'Studio name, tagline and logo files',
    icon: Sparkles,
  },
  {
    slug: 'contact',
    title: 'Contact & WhatsApp',
    description: 'Phone, WhatsApp number and ready-made messages',
    icon: MessageCircle,
  },
  {
    slug: 'hours',
    title: 'Hours & address',
    description: 'Opening hours, studio address and map',
    icon: Clock,
  },
  {
    slug: 'socials',
    title: 'Social media',
    description: 'Instagram and other profiles',
    icon: AtSign,
  },
  {
    slug: 'facts',
    title: 'Tattoo facts',
    description: 'How long tattoos last and how long applying takes',
    icon: Building2,
  },
  {
    slug: 'home',
    title: 'Home page text',
    description: 'Every heading and paragraph on the home page',
    icon: House,
  },
  {
    slug: 'pages',
    title: 'Other page text',
    description: 'Gallery, events, contact and “not found” pages',
    icon: LayoutTemplate,
  },
  {
    slug: 'categories',
    title: 'Agni, Chandra & Kaal',
    description: 'Names, descriptions and cover photos',
    icon: Shapes,
  },
  {
    slug: 'theme',
    title: 'Daily theme',
    description: 'Rotate the colour theme daily or keep one',
    icon: SunMoon,
  },
  {
    slug: 'faq',
    title: 'Questions & answers',
    description: 'The FAQ list on the home page',
    icon: HelpCircle,
  },
  {
    slug: 'seo',
    title: 'Search & link previews',
    description: 'Google title, description and WhatsApp preview image',
    icon: Search,
  },
  {
    slug: 'footer',
    title: 'Footer',
    description: 'Text at the bottom of every page',
    icon: Footprints,
  },
] as const;

export const settingsPageMeta = (slug: string): SettingsPageMeta | undefined =>
  SETTINGS_PAGES.find((p) => p.slug === slug);

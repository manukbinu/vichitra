import { CATEGORY_IDS, CATEGORY_META, designCode, type CategoryId } from '../categories.ts';
import { parseDoc, type DocMap } from '../schema/index.ts';
import type { DesignInput } from '../schema/gallery.ts';
import type { ImageAsset } from '../schema/image.ts';
import type { PostInput } from '../schema/posts.ts';
import { toIstIso } from '../time/ist.ts';
import { SEED_SETTINGS } from './index.ts';

/**
 * DEMO content for local development and e2e tests only (`npm run seed:demo`).
 * Never deployed. Images are generated placeholder PNGs labelled "PLACEHOLDER".
 */

export interface DemoAsset {
  asset: ImageAsset;
  category: CategoryId;
  label: string;
}

const DEMO_TITLES: Record<CategoryId, string[]> = {
  agni: [
    'Rising Flame',
    'Sun Disc',
    'Ember Spiral',
    'Fire Serpent',
    'Agni Mandala',
    'Phoenix Feather',
  ],
  chandra: [
    'Crescent Veil',
    'Moon Phases',
    'Silver Lotus',
    'Night Tide',
    'Star Thread',
    'Chandra Bindu',
  ],
  kaal: [
    'Mahakaal Eye',
    'Time Ring',
    'Damru Pulse',
    'Trishul Shadow',
    'Smoke Script',
    'Eternal Knot',
  ],
};

const DEMO_TAGS: Record<CategoryId, string[][]> = {
  agni: [
    ['flame', 'bold'],
    ['sun', 'mandala'],
    ['spiral', 'minimal'],
    ['serpent', 'bold'],
    ['mandala'],
    ['feather', 'fine-line'],
  ],
  chandra: [
    ['moon', 'minimal'],
    ['moon', 'fine-line'],
    ['lotus', 'floral'],
    ['water', 'minimal'],
    ['stars', 'fine-line'],
    ['moon', 'mandala'],
  ],
  kaal: [
    ['eye', 'bold'],
    ['mandala', 'ornamental'],
    ['damru', 'bold'],
    ['trishul', 'ornamental'],
    ['script', 'minimal'],
    ['knot', 'ornamental'],
  ],
};

const DOMINANT: Record<CategoryId, string> = {
  agni: '#7A2A10',
  chandra: '#2A3358',
  kaal: '#2A1214',
};
const HEIGHTS = [2000, 1600, 2400, 1800, 2000, 1500];
const DEMO_STAMP = '20261001';

function demoAsset(
  kind: 'designs' | 'site',
  id: string,
  category: CategoryId,
  height: number,
): ImageAsset {
  return {
    path: `media/${kind}/${DEMO_STAMP}-${id}`,
    ext: 'png',
    widths: [480, 960, 1600],
    width: 1600,
    height,
    dominant: DOMINANT[category],
    hasAlpha: false,
  };
}

const offsetIso = (now: Date, days: number, hour?: number) => {
  const d = new Date(now.getTime() + days * 86_400_000);
  if (hour === undefined) return toIstIso(d);
  return `${toIstIso(d).slice(0, 10)}T${String(hour).padStart(2, '0')}:00:00+05:30`;
};

/** Demo docs + the placeholder images they reference. Post dates are relative to `now`. */
export function createDemoContent(now: Date = new Date()): DocMap & { assets: DemoAsset[] } {
  const created = offsetIso(now, -30);
  const assets: DemoAsset[] = [];
  const designs: DesignInput[] = [];

  for (const category of CATEGORY_IDS) {
    const prefix = CATEGORY_META[category].codePrefix.toLowerCase();
    DEMO_TITLES[category].forEach((title, i) => {
      const n = i + 1;
      const id = `demo-${prefix}-${String(n).padStart(2, '0')}`; // exactly 10 chars
      const asset = demoAsset('designs', id, category, HEIGHTS[i] ?? 2000);
      const code = designCode(category, n);
      assets.push({
        asset,
        category,
        label: `${CATEGORY_META[category].defaultName} ${String(n).padStart(2, '0')}`,
      });
      designs.push({
        id: `d_demo${prefix}${String(n).padStart(3, '0')}`,
        code,
        category,
        title,
        description: `${title} — a ${CATEGORY_META[category].defaultName} design (demo placeholder).`,
        image: asset,
        alt: `${CATEGORY_META[category].defaultName} temporary tattoo design ${code}: ${title}`,
        tags: DEMO_TAGS[category][i] ?? [],
        note: i % 2 === 0 ? 'Best on forearm · about 10 cm' : '',
        featured: i < 2,
        published: i !== 5,
        order: i,
        createdAt: created,
        updatedAt: created,
      });
    });
  }

  const covers = Object.fromEntries(
    CATEGORY_IDS.map((category) => {
      const prefix = CATEGORY_META[category].codePrefix.toLowerCase();
      const asset = demoAsset('site', `demo-cv-${prefix}`, category, 2000);
      assets.push({ asset, category, label: `${CATEGORY_META[category].defaultName} cover` });
      return [category, asset];
    }),
  ) as Record<CategoryId, ImageAsset>;

  const settings = parseDoc('settings', {
    ...SEED_SETTINGS,
    categories: SEED_SETTINGS.categories.map((c) => ({
      ...c,
      coverImage: covers[c.id],
      coverAlt: `${CATEGORY_META[c.id].defaultName} cover (demo placeholder)`,
    })),
  });

  const base = { createdAt: created, updatedAt: created };
  const posts: PostInput[] = [
    {
      id: 'p_demolive01',
      type: 'event',
      title: 'Sangeet season pop-up',
      summary: 'Walk in, pick a design, wear it to the party.',
      body: 'Our pop-up booth is open all weekend.\nBring your friends — group bookings welcome.',
      startAt: offsetIso(now, -1, 11),
      endAt: offsetIso(now, 2, 21),
      venue: { name: 'Pop-up booth', address: 'Bengaluru', mapsUrl: '' },
      pinned: true,
      published: true,
      ...base,
    },
    {
      id: 'p_demoupcom1',
      type: 'event',
      title: 'Full-moon Chandra night',
      summary: 'A night of moon designs under the full moon.',
      startAt: offsetIso(now, 10, 18),
      endAt: offsetIso(now, 10, 22),
      published: true,
      ...base,
    },
    {
      id: 'p_demooffer1',
      type: 'offer',
      title: 'Weekend combo',
      summary: 'Two designs, one special price.',
      couponCode: 'WEEKEND2',
      discountLabel: '2 for 1',
      terms: 'Valid on Saturdays and Sundays. One coupon per person.',
      cta: { kind: 'whatsapp', label: 'Claim on WhatsApp', href: '' },
      published: true,
      ...base,
    },
    {
      id: 'p_demobar001',
      type: 'announcement',
      title: 'New Kaal designs just dropped',
      summary: 'Six new dark, ornamental designs.',
      endAt: offsetIso(now, 20),
      showInAnnouncementBar: true,
      cta: { kind: 'link', label: 'See Kaal', href: '/kaal' },
      published: true,
      ...base,
    },
    {
      id: 'p_demoexpir1',
      type: 'discount',
      title: 'Diwali discount',
      summary: '20% off all Agni designs.',
      discountLabel: '20% off',
      startAt: offsetIso(now, -20),
      endAt: offsetIso(now, -5),
      published: true,
      ...base,
    },
    {
      id: 'p_demosched1',
      type: 'announcement',
      title: 'Holiday hours (scheduled)',
      summary: 'Appears on the site in three days.',
      publishAt: offsetIso(now, 3),
      published: true,
      ...base,
    },
    {
      id: 'p_demodraft1',
      type: 'offer',
      title: 'Draft offer (not published)',
      summary: 'Only visible in the admin.',
      published: false,
      ...base,
    },
  ];

  return {
    settings,
    gallery: parseDoc('gallery', {
      schemaVersion: 1,
      updatedAt: created,
      updatedBy: 'demo',
      counters: { agni: 6, chandra: 6, kaal: 6 },
      designs,
    }),
    posts: parseDoc('posts', { schemaVersion: 1, updatedAt: created, updatedBy: 'demo', posts }),
    assets,
  };
}

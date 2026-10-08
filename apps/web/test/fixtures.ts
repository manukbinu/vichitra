import {
  parseDoc,
  type Design,
  type Post,
  type PostInput,
  type SettingsDoc,
} from '@vichitra/shared';
import { seedDocs } from '@vichitra/shared/seed';

/** Fresh, parsed production-seed settings (safe to mutate per test). */
export function seedSettings(): SettingsDoc {
  return structuredClone(seedDocs().settings);
}

const STAMP = '2026-10-01T10:00:00+05:30';

export function makeDesign(overrides: Partial<Design> = {}): Design {
  return {
    id: 'd_design0001',
    code: 'AG-012',
    category: 'agni',
    title: 'Ember Spiral',
    description: '',
    image: {
      path: 'media/designs/20261001-abcdefghij',
      ext: 'webp',
      widths: [480, 960],
      width: 960,
      height: 1200,
      dominant: '#331A10',
      hasAlpha: false,
    },
    alt: 'An ember spiral design',
    tags: ['spiral'],
    note: '',
    featured: false,
    published: true,
    order: 0,
    createdAt: STAMP,
    updatedAt: STAMP,
    ...overrides,
  };
}

export function makePost(input: Partial<PostInput> & Pick<PostInput, 'id' | 'title'>): Post {
  const doc = parseDoc('posts', {
    schemaVersion: 1,
    updatedAt: STAMP,
    updatedBy: 'test',
    posts: [
      { type: 'announcement', published: true, createdAt: STAMP, updatedAt: STAMP, ...input },
    ],
  });
  return doc.posts[0] as Post;
}

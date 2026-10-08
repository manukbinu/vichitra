import { describe, expect, it } from 'vitest';
import {
  AdminRuntimeConfig,
  GalleryDoc,
  NewerSchemaError,
  PostsDoc,
  SettingsDoc,
  parseDoc,
  safeParseDoc,
} from '../src/index.ts';
import { SEED_GALLERY, SEED_POSTS, SEED_SETTINGS, seedDocs } from '../src/seed/index.ts';
import { createDemoContent } from '../src/seed/demo.ts';

describe('seed content', () => {
  it('parses the production seed', () => {
    const docs = seedDocs();
    expect(docs.settings.brand.name).toBe('Vichitra Ink');
    expect(docs.settings.contact.whatsappNumber).toBe('+918921877347');
    expect(docs.settings.socials.instagram.url).toBe('https://www.instagram.com/thenameisyash/');
    expect(docs.settings.contact.address.showOnSite).toBe(false);
    expect(docs.gallery.designs).toHaveLength(0);
    expect(docs.posts.posts[0]?.published).toBe(true);
  });

  it('parses the demo seed', () => {
    const demo = createDemoContent(new Date('2026-11-15T12:00:00+05:30'));
    expect(demo.gallery.designs).toHaveLength(18);
    expect(demo.assets).toHaveLength(21);
    expect(demo.settings.categories.every((c) => c.coverImage)).toBe(true);
  });
});

describe('validation', () => {
  const settings = () => structuredClone(SEED_SETTINGS);

  it('rejects javascript: links in post CTAs', () => {
    const posts = structuredClone(SEED_POSTS);
    posts.posts[0]!.cta = { kind: 'link', label: 'x', href: 'javascript:alert(1)' };
    expect(PostsDoc.safeParse(posts).success).toBe(false);
  });

  it('rejects a link CTA without href', () => {
    const posts = structuredClone(SEED_POSTS);
    posts.posts[0]!.cta = { kind: 'link', label: 'x', href: '' };
    expect(PostsDoc.safeParse(posts).success).toBe(false);
  });

  it('rejects non-https social links and bad phones', () => {
    const s = settings();
    s.socials.instagram.url = 'http://instagram.com/x';
    expect(SettingsDoc.safeParse(s).success).toBe(false);
    const t = settings();
    t.contact.phone = '8921877347';
    expect(SettingsDoc.safeParse(t).success).toBe(false);
  });

  it('only accepts Google Maps embed URLs for the map iframe', () => {
    const s = settings();
    s.contact.mapEmbedUrl = 'https://evil.example.com/embed?x';
    expect(SettingsDoc.safeParse(s).success).toBe(false);
    s.contact.mapEmbedUrl = 'https://www.google.com/maps/embed?pb=abc';
    expect(SettingsDoc.safeParse(s).success).toBe(true);
  });

  it('requires all three categories', () => {
    const s = settings();
    s.categories = [s.categories[0]!, s.categories[0]!, s.categories[1]!];
    expect(SettingsDoc.safeParse(s).success).toBe(false);
  });

  it('rejects longevity max < min', () => {
    const s = settings();
    s.facts.longevity = { minDays: 7, maxDays: 3, fallback: 'x' };
    expect(SettingsDoc.safeParse(s).success).toBe(false);
  });

  it('enforces design code/category match, uniqueness and counters', () => {
    const demo = createDemoContent();
    const g = structuredClone(demo.gallery);
    expect(GalleryDoc.safeParse(g).success).toBe(true);
    const wrongPrefix = structuredClone(g);
    wrongPrefix.designs[0]!.code = 'KL-001';
    expect(GalleryDoc.safeParse(wrongPrefix).success).toBe(false);
    const dup = structuredClone(g);
    dup.designs[1]!.code = dup.designs[0]!.code;
    expect(GalleryDoc.safeParse(dup).success).toBe(false);
    const behind = structuredClone(g);
    behind.counters.agni = 1;
    expect(GalleryDoc.safeParse(behind).success).toBe(false);
  });

  it('requires events to have a start, and end after start', () => {
    const posts = structuredClone(SEED_POSTS);
    posts.posts[0]!.type = 'event';
    expect(PostsDoc.safeParse(posts).success).toBe(false);
    posts.posts[0]!.startAt = '2026-10-10T10:00:00+05:30';
    posts.posts[0]!.endAt = '2026-10-09T10:00:00+05:30';
    expect(PostsDoc.safeParse(posts).success).toBe(false);
  });

  it('refuses documents from a newer admin', () => {
    expect(() => parseDoc('gallery', { ...SEED_GALLERY, schemaVersion: 2 })).toThrow(
      NewerSchemaError,
    );
    expect(safeParseDoc('gallery', { ...SEED_GALLERY, schemaVersion: 2 }).success).toBe(false);
  });

  it('validates admin runtime config', () => {
    const local = {
      schemaVersion: 1,
      mode: 'local',
      region: '',
      userPoolId: '',
      userPoolClientId: '',
      identityPoolId: '',
      contentBucket: '',
      siteDistributionId: '',
      siteUrl: 'http://localhost:5173',
    };
    expect(AdminRuntimeConfig.safeParse(local).success).toBe(true);
    expect(AdminRuntimeConfig.safeParse({ ...local, mode: 'aws' }).success).toBe(false);
  });
});

import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DOC_KEYS, parseDoc, type MemoryContentStore } from '@vichitra/shared';
import { ConflictDialog } from '@/components/AppDialogs';
import { resetAppState, useAppState } from '@/data/appState';
import { DocValidationError } from '@/data/docs';
import { useDocMutation } from '@/data/hooks';
import { removeReviewed } from '@/data/needsReview';
import { ServicesContext, type Services } from '@/data/services';
import { seededStore, testServices } from './helpers';

afterEach(() => resetAppState());

async function stored(store: MemoryContentStore) {
  const hit = await store.getJson(DOC_KEYS.settings);
  return parseDoc('settings', hit?.data);
}

/** Simulate another device: load, change, write with a new ETag. */
async function editElsewhere(
  store: MemoryContentStore,
  change: (doc: ReturnType<typeof parseDoc<'settings'>>) => void,
) {
  const doc = await stored(store);
  change(doc);
  await store.externalWrite(DOC_KEYS.settings, doc);
}

function wrapper(services: Services) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <ServicesContext.Provider value={services}>
        <QueryClientProvider client={services.queryClient}>
          {children}
          <ConflictDialog />
        </QueryClientProvider>
      </ServicesContext.Provider>
    );
  };
}

describe('useDocMutation', () => {
  it('saves, stamps updatedAt/updatedBy and confirms needsReview items of the saved section', async () => {
    const store = await seededStore();
    const services = testServices(store);
    const before = await stored(store);
    expect(before.meta.needsReview.some((k) => k.startsWith('contact.'))).toBe(true);

    const { result } = renderHook(() => useDocMutation('settings'), { wrapper: wrapper(services) });
    let outcome: Awaited<ReturnType<typeof result.current.mutate>> | undefined;
    await act(async () => {
      outcome = await result.current.mutate(
        (d) => {
          d.contact.hoursNote = 'Open late on Fridays';
        },
        { section: 'contact', label: 'Contact' },
      );
    });
    expect(outcome?.status).toBe('saved');
    const after = await stored(store);
    expect(after.contact.hoursNote).toBe('Open late on Fridays');
    expect(after.updatedBy).toBe('owner@example.com');
    expect(after.updatedAt).toMatch(/\+05:30$/);
    expect(after.meta.needsReview.some((k) => k.startsWith('contact.'))).toBe(false);
    expect(after.meta.needsReview.length).toBeGreaterThan(0);
  });

  it('re-applies silently when another device changed a different section', async () => {
    const store = await seededStore();
    const services = testServices(store);
    const { result } = renderHook(() => useDocMutation('settings'), { wrapper: wrapper(services) });
    // Load a base, then let another device edit the footer.
    await act(async () => {
      await result.current.mutate((d) => void (d.footer.text = 'mine 1'), {
        section: 'footer',
        label: 'Footer',
      });
    });
    await editElsewhere(store, (doc) => {
      doc.brand.tagline = 'Theirs';
    });
    let status = '';
    await act(async () => {
      status = (
        await result.current.mutate((d) => void (d.footer.text = 'mine 2'), {
          section: 'footer',
          label: 'Footer',
        })
      ).status;
    });
    expect(status).toBe('saved');
    expect(useAppState.getState().conflicts).toHaveLength(0);
    const doc = await stored(store);
    expect(doc.footer.text).toBe('mine 2');
    expect(doc.brand.tagline).toBe('Theirs');
  });

  it('asks "Keep mine / Load theirs" when the same section changed elsewhere', async () => {
    const store = await seededStore();
    const services = testServices(store);
    const { result } = renderHook(() => useDocMutation('settings'), { wrapper: wrapper(services) });
    await act(async () => {
      await result.current.mutate((d) => void (d.footer.text = 'base'), {
        section: 'footer',
        label: 'Footer',
      });
    });
    await editElsewhere(store, (doc) => {
      doc.footer.text = 'theirs';
    });

    let pending!: ReturnType<typeof result.current.mutate>;
    act(() => {
      pending = result.current.mutate((d) => void (d.footer.text = 'mine'), {
        section: 'footer',
        label: 'Footer',
      });
    });
    expect(await screen.findByText('Changed on another device')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    await act(async () => {
      expect((await pending).status).toBe('saved');
    });
    expect((await stored(store)).footer.text).toBe('mine');

    // Same again, choosing "Load theirs": nothing is written.
    await editElsewhere(store, (doc) => {
      doc.footer.text = 'theirs again';
    });
    act(() => {
      pending = result.current.mutate((d) => void (d.footer.text = 'mine again'), {
        section: 'footer',
        label: 'Footer',
      });
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Load theirs' }));
    await act(async () => {
      expect((await pending).status).toBe('discarded');
    });
    expect((await stored(store)).footer.text).toBe('theirs again');
    await waitFor(() =>
      expect(screen.queryByText('Changed on another device')).not.toBeInTheDocument(),
    );
  });

  it('refuses to write an invalid doc (strict parse before PUT)', async () => {
    const store = await seededStore();
    const services = testServices(store);
    const put = vi.spyOn(store, 'putJson');
    const outcome = await services.writer.save('settings', (d) => void (d.brand.name = ''), {
      section: 'brand',
      label: 'Brand',
    });
    expect(outcome.status).toBe('failed');
    expect(outcome.status === 'failed' && outcome.error).toBeInstanceOf(DocValidationError);
    expect(put).not.toHaveBeenCalled();
  });

  it('refuses to save once a newer schema version was seen', async () => {
    const store = await seededStore();
    const services = testServices(store);
    await editElsewhere(store, (doc) => {
      (doc as { schemaVersion: number }).schemaVersion = 99;
    });
    const outcome = await services.writer.save('settings', (d) => void (d.footer.text = 'x'), {
      section: 'footer',
      label: 'Footer',
    });
    expect(outcome.status).toBe('failed');
    expect(useAppState.getState().schemaTooNew).toBe(true);
  });
});

describe('removeReviewed', () => {
  it('removes the section and everything under it, nothing else', () => {
    const list = ['contact.address', 'contact.hours', 'contacts.x', 'brand.logo', 'faq.answers'];
    expect(removeReviewed(list, ['contact'])).toEqual(['contacts.x', 'brand.logo', 'faq.answers']);
    expect(removeReviewed(list, ['contact.hours'])).toEqual([
      'contact.address',
      'contacts.x',
      'brand.logo',
      'faq.answers',
    ]);
    expect(removeReviewed(list, [])).toEqual(list);
  });
});

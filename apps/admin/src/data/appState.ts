import { create } from 'zustand';

export type ConflictChoice = 'mine' | 'theirs';

interface ConflictPrompt {
  id: number;
  label: string;
  resolve: (choice: ConflictChoice) => void;
}

interface AppState {
  /** content was saved by a newer admin build: refuse saves until the page is refreshed. */
  schemaTooNew: boolean;
  /** Pending "Changed on another device" questions (first one is shown). */
  conflicts: ConflictPrompt[];
  /** Blocking "reload the page" message (e.g. a doc was deleted elsewhere). */
  fatal: { title: string; body: string } | null;
  markSchemaTooNew: () => void;
  askConflict: (label: string) => Promise<ConflictChoice>;
  resolveConflict: (id: number, choice: ConflictChoice) => void;
  showFatal: (fatal: { title: string; body: string }) => void;
}

let nextId = 1;

/**
 * App-wide UI state that non-React code (the doc writer) needs to drive.
 * A zustand store so the writer can ask a question and await the owner's answer.
 */
export const useAppState = create<AppState>((set, get) => ({
  schemaTooNew: false,
  conflicts: [],
  fatal: null,
  markSchemaTooNew: () => set({ schemaTooNew: true }),
  askConflict: (label) =>
    new Promise<ConflictChoice>((resolve) => {
      const id = nextId++;
      set({ conflicts: [...get().conflicts, { id, label, resolve }] });
    }),
  resolveConflict: (id, choice) => {
    const prompt = get().conflicts.find((c) => c.id === id);
    set({ conflicts: get().conflicts.filter((c) => c.id !== id) });
    prompt?.resolve(choice);
  },
  showFatal: (fatal) => set({ fatal }),
}));

/** Test helper: clear all state between tests. */
export function resetAppState(): void {
  useAppState.setState({ schemaTooNew: false, conflicts: [], fatal: null });
}

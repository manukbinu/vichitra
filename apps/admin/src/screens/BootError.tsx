import { Settings2 } from 'lucide-react';
import { ZodError } from 'zod';
import { BrandMark } from '@/components/brand';
import { errorMessage } from '@/lib/utils';

/** Shown when /config.json is missing or invalid (e.g. the admin was deployed without config). */
export function BootError({ error }: { error: unknown }) {
  const detail =
    error instanceof ZodError
      ? error.issues.map((i) => `${i.path.join('.') || 'config'}: ${i.message}`).join('; ')
      : errorMessage(error);
  return (
    <main className="grid min-h-dvh place-items-center bg-background p-6">
      <div className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-sm">
        <BrandMark className="mx-auto mb-4 size-14" />
        <Settings2 className="mx-auto mb-2 size-6 text-muted-foreground" aria-hidden />
        <h1 className="text-xl font-extrabold">Admin is not configured</h1>
        <p className="mt-2 text-[15px] text-muted-foreground">
          This admin site could not load its settings, so it can’t sign you in yet. Your website is
          not affected.
        </p>
        <p className="mt-2 text-[15px] text-muted-foreground">
          Developer: run <code className="rounded bg-muted px-1">npm run deploy:admin</code> to
          write <code className="rounded bg-muted px-1">/config.json</code>.
        </p>
        <details className="mt-4 text-left text-sm">
          <summary className="cursor-pointer font-semibold">Technical details</summary>
          <p className="mt-2 break-words text-muted-foreground">{detail}</p>
        </details>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 inline-flex h-11 items-center rounded-md border px-4 font-semibold hover:bg-muted"
        >
          Try again
        </button>
      </div>
    </main>
  );
}

import type { ReactNode } from 'react';
import { BrandMark } from '@/components/brand';
import { useServices } from '@/data/services';

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const { dev } = useServices();
  return (
    <div className="min-h-dvh bg-background">
      {dev ? (
        <div className="bg-amber-300 px-4 py-1.5 text-center text-xs font-extrabold tracking-wide text-black">
          {dev.banner}
        </div>
      ) : null}
      <main className="mx-auto flex w-full max-w-md flex-col px-4 pt-10 pb-16 sm:pt-16">
        <div className="mb-6 flex flex-col items-center text-center">
          <BrandMark className="mb-3 size-16" />
          <p className="text-sm font-bold tracking-wide text-muted-foreground uppercase">
            Vichitra Ink admin
          </p>
          <h1 className="mt-1 text-2xl font-extrabold">{title}</h1>
          {description ? (
            <p className="mt-2 text-[15px] text-muted-foreground">{description}</p>
          ) : null}
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">{children}</div>
      </main>
    </div>
  );
}

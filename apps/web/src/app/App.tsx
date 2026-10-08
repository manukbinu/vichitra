import { useState } from 'react';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { MotionRoot } from '@/components/Motion.tsx';
import { ClockProvider, ContentProvider } from '@/content/ContentProvider.tsx';
import { routes } from './routes.ts';

export function App() {
  const [router] = useState(() => createBrowserRouter(routes));
  return (
    <ContentProvider>
      <ClockProvider>
        <MotionRoot>
          <RouterProvider router={router} />
        </MotionRoot>
      </ClockProvider>
    </ContentProvider>
  );
}

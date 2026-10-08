import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createBrowserRouter, Navigate, RouterProvider, type RouteObject } from 'react-router';
import { Toaster } from 'sonner';
import { AuthProvider } from './auth/AuthProvider';
import { RequireAuth } from './auth/RequireAuth';
import { ConflictDialog, FatalDialog } from './components/AppDialogs';
import { AppShell } from './components/layout/AppShell';
import { TooltipProvider } from './components/ui/misc';
import { ServicesContext, type Services } from './data/services';
import { DashboardScreen } from './screens/DashboardScreen';
import { ForgotPasswordScreen } from './screens/auth/ForgotPasswordScreen';
import { LoginScreen } from './screens/auth/LoginScreen';
import { MoreScreen, NotFoundScreen } from './screens/MoreScreen';
import { PostsScreen } from './screens/posts/PostsScreen';
import { SettingsIndexScreen } from './screens/settings/SettingsIndexScreen';

/** Heavier screens (forms, image pipeline, drag & drop) load on first visit to keep start-up fast. */
const postEditor = async () => ({
  Component: (await import('./screens/posts/PostEditorScreen')).PostEditorRoute,
});

const routes: RouteObject[] = [
  { path: '/login', element: <LoginScreen /> },
  { path: '/forgot-password', element: <ForgotPasswordScreen /> },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardScreen /> },
      { path: 'gallery', element: <Navigate to="/gallery/agni" replace /> },
      {
        path: 'gallery/:category',
        lazy: async () => ({
          Component: (await import('./screens/gallery/GalleryScreen')).GalleryScreen,
        }),
      },
      { path: 'posts', element: <PostsScreen /> },
      { path: 'posts/new', lazy: postEditor },
      { path: 'posts/:id', lazy: postEditor },
      { path: 'settings', element: <SettingsIndexScreen /> },
      {
        path: 'settings/:section',
        lazy: async () => ({
          Component: (await import('./screens/settings/SettingsSectionScreen'))
            .SettingsSectionScreen,
        }),
      },
      {
        path: 'account',
        lazy: async () => ({ Component: (await import('./screens/AccountScreen')).AccountScreen }),
      },
      {
        path: 'maintenance',
        lazy: async () => ({
          Component: (await import('./screens/MaintenanceScreen')).MaintenanceScreen,
        }),
      },
      { path: 'more', element: <MoreScreen /> },
      { path: '*', element: <NotFoundScreen /> },
    ],
  },
];

export function App({ services }: { services: Services }) {
  const [router] = useState(() => createBrowserRouter(routes));
  return (
    <ServicesContext.Provider value={services}>
      <QueryClientProvider client={services.queryClient}>
        <AuthProvider>
          <TooltipProvider delayDuration={300}>
            <RouterProvider router={router} />
            <ConflictDialog />
            <FatalDialog />
            <Toaster position="top-center" richColors closeButton duration={5000} />
          </TooltipProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ServicesContext.Provider>
  );
}

import { lazy, Suspense, type ComponentType } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { AppShell } from '@astryxdesign/core/AppShell';
import { Center } from '@astryxdesign/core/Center';
import { BreadcrumbItem, Breadcrumbs } from '@astryxdesign/core/Breadcrumbs';
import { TopNav } from '@astryxdesign/core/TopNav';
import { MobileNav } from '@astryxdesign/core/MobileNav';
import { SideNav, SideNavHeading, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav';
import { useToast } from '@astryxdesign/core/Toast';
import { VStack } from '@astryxdesign/core/VStack';
import {
  createBrowserRouter, NavLink, Navigate, Outlet, RouterProvider, useLocation, useNavigate, type RouteObject,
} from 'react-router';
import { clearSession, getToken } from './api.ts';
import { PageSkeleton } from './skeletons.tsx';
import { LoginPage } from './pages/Login.tsx';

// Same loaders back route-level lazy and hover/focus prefetch: react-router 8 has no
// router.preloadRoute(), and its prefetch="intent" is framework-mode only.
const loaders: Record<string, () => Promise<{ default: ComponentType }>> = {
  '/': () => import('./pages/Overview.tsx').then((module) => ({ default: module.OverviewPage })),
  '/catalogue': () => import('./pages/Catalogue.tsx').then((module) => ({ default: module.CataloguePage })),
  '/stock': () => import('./pages/Stock.tsx').then((module) => ({ default: module.StockPage })),
  '/history': () => import('./pages/History.tsx').then((module) => ({ default: module.HistoryPage })),
  '/credentials': () => import('./pages/Credentials.tsx').then((module) => ({ default: module.CredentialsPage })),
  '/404': () => import('./pages/NotFound.tsx').then((module) => ({ default: module.NotFoundPage })),
};
const prefetch = (path: string): void => {
  void loaders[path]?.();
};

const navigation = [
  { path: '/', label: 'Overview' },
  { path: '/catalogue', label: 'Catalogue' },
  { path: '/stock', label: 'Stock' },
  { path: '/history', label: 'History' },
  { path: '/credentials', label: 'Worker credentials' },
];

function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  if (!getToken()) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  const signOut = (): void => {
    clearSession();
    toast({ body: 'Signed out successfully.' });
    navigate('/login', { replace: true });
  };
  const items = navigation.map(({ path, label }) => (
    <SideNavItem
      key={path}
      label={label}
      href={path}
      as={NavLink}
      isSelected={location.pathname === path}
      onMouseEnter={() => prefetch(path)}
      onFocus={() => prefetch(path)}
    />
  ));
  const current = navigation.find((item) => item.path === location.pathname)?.label ?? 'Not found';

  return (
    <AppShell
      contentPadding={4}
      topNav={<TopNav label="Café Operations navigation" heading="Café Operations — Owner" />}
      sideNav={
        <SideNav
          header={<SideNavHeading heading="Owner" subheading="Café Operations" />}
          footer={<Button label="Sign out" onClick={signOut} width="100%" />}
        >
          <SideNavSection title="Owner dashboard">{items}</SideNavSection>
        </SideNav>
      }
      mobileNav={{ content: <MobileNav header="Owner">{items}<Button label="Sign out" onClick={signOut} width="100%" /></MobileNav> }}
    >
      {/* DESIGN 6.1: fluid column capped at --breakpoint-xl (1280px), centred. */}
      <Center axis="horizontal" width="100%">
        <VStack gap={4} width="100%" maxWidth="var(--breakpoint-xl)">
          <Breadcrumbs>
            <BreadcrumbItem href="/" as={NavLink}>Overview</BreadcrumbItem>
            {current !== 'Overview' && <BreadcrumbItem isCurrent>{current}</BreadcrumbItem>}
          </Breadcrumbs>
          <Suspense fallback={<PageSkeleton path={location.pathname} />}>
            <Outlet />
          </Suspense>
        </VStack>
      </Center>
    </AppShell>
  );
}

const routes: RouteObject[] = [
  { path: '/login', Component: LoginPage },
  {
    path: '/',
    Component: Shell,
    children: [
      { index: true, Component: lazy(loaders['/']) },
      { path: 'catalogue', Component: lazy(loaders['/catalogue']) },
      { path: 'stock', Component: lazy(loaders['/stock']) },
      { path: 'history', Component: lazy(loaders['/history']) },
      { path: 'credentials', Component: lazy(loaders['/credentials']) },
      { path: '*', Component: lazy(loaders['/404']) },
    ],
  },
];

export const router = createBrowserRouter(routes);

export function App() {
  return <RouterProvider router={router} />;
}

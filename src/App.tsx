import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/store/useAuthStore';
import { supabase, isBackendEnabled } from '@/lib/supabase';
import MfaGate from '@/features/auth/MfaGate';
import SessionGuards from '@/features/auth/SessionGuards';
import { needsMfaCode } from '@/lib/mfa';
import type { Role } from '@/types/auth';
import ErrorBoundary from '@/components/ErrorBoundary';
import Ux2Shell from '@/ux2/shell/Ux2Shell';
import HomePage from '@/ux2/home/HomePage';
import SetupPage from '@/ux2/setup/SetupPage';
import ObligationStart from '@/ux2/runbook/ObligationStart';
import FundsPage from '@/ux2/funds/FundsPage';
import PayPage from '@/ux2/funds/PayPage';
import CommunityModule from '@/ux2/community/CommunityModule';
import MeModule from '@/ux2/me/MeModule';
import { BoardRoomRoute, BuildingRedirect, BuildingRoute, IssuesRoute, RecordsModule, RedirectKeepQuery } from '@/ux2/shell/routes';
import AuthPage from '@/features/auth/AuthPage';
import PlatformAdminPage from '@/features/admin/PlatformAdminPage';
import VotingPage from '@/features/elections/ElectionsPage';
import AIAdvisor from '@/components/AIAdvisor';
import TenantProvider from '@/components/TenantProvider';
import PMProvider from '@/components/PMProvider';
import PortfolioShell from '@/components/layout/PortfolioShell';
import PortfolioDashboardPage from '@/features/portfolio/PortfolioDashboardPage';
import ResetPasswordPage from '@/features/auth/ResetPasswordPage';
import UnsubscribePage from '@/features/auth/UnsubscribePage';
import InvoicePaidPage from '@/features/auth/InvoicePaidPage';
import ConfirmEmailPage from '@/features/auth/ConfirmEmailPage';
import { hasSessionHandoff, isTenantHost } from '@/lib/tenantHost';
import { fetchMemberships, needsBuildingChoice, pickMembership } from '@/lib/tenantMembership';
import { isSignupInProgress } from '@/lib/authFlow';

// Wait for Zustand persist to hydrate auth store from localStorage
function HydrationGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // onFinishHydration fires once the persisted state has been loaded
    const unsub = useAuthStore.persist.onFinishHydration(() => setReady(true));
    // If hydration already happened before this effect ran, set ready immediately
    if (useAuthStore.persist.hasHydrated()) setReady(true);
    return unsub;
  }, []);
  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center bg-mist-50"><div className="animate-pulse text-accent-600 font-display text-lg font-bold">Loading...</div></div>;
  }
  return <>{children}</>;
}

// Global Supabase auth state listener — keeps auth store in sync with session
function AuthListener() {
  const ranRef = useRef(false);
  useEffect(() => {
    if (!isBackendEnabled || !supabase || ranRef.current) return;
    ranRef.current = true;
    const sb = supabase; // narrow for TS inside async callback

    const { data: { subscription } } = sb.auth.onAuthStateChange((event, session) => {
      const { isAuthenticated, clearSession } = useAuthStore.getState();

      if (event === 'SIGNED_OUT' || !session) {
        // The session is already gone; only this tab's state needs clearing.
        // Calling signOut() here would send another sign-out to the server,
        // and it signs out every session: when the event came from another
        // tab, a late one of those revokes the session of whoever has just
        // signed back in ("I had to log in twice").
        if (isAuthenticated) clearSession();
        return;
      }

      // On INITIAL_SESSION / SIGNED_IN / TOKEN_REFRESHED — restore auth if not already set.
      // Deferred to the next tick: supabase-js holds its auth lock while it waits
      // for this callback, and the queries below need that lock to read the
      // session. Awaiting them here hangs the call that fired the event (the
      // setSession of a subdomain handoff never returns, so a new building's
      // owner lands on the login form).
      setTimeout(async () => {
        const { isAuthenticated, login, addMember } = useAuthStore.getState();
        if (isAuthenticated) return;
        // A signup signs the account in to run its checkout; that is not a login
        if (isSignupInProgress()) return;
        try {
          // Password given, authenticator code still owed: the database
          // answers nothing yet, and MfaGate is asking for the code.
          if (await needsMfaCode()) return;
          // Check if platform admin first
          const { data: admin } = await sb
            .from('platform_admins')
            .select('name, role')
            .eq('user_id', session.user.id)
            .maybeSingle();

          if (admin) {
            const m = {
              id: session.user.id,
              name: admin.name || session.user.email?.split('@')[0] || 'Admin',
              email: session.user.email || '',
              phone: '',
              role: 'PLATFORM_ADMIN' as Role,
              unit: '',
              status: 'active' as const,
              joined: new Date().toISOString().split('T')[0],
              boardTitle: null,
            };
            addMember(m);
            login(m);
            return;
          }

          // Check management company user (PM)
          const { data: mcUser } = await sb
            .from('management_company_users')
            .select('name')
            .eq('user_id', session.user.id)
            .eq('status', 'active')
            .maybeSingle();

          if (mcUser) {
            const m = {
              id: session.user.id,
              name: mcUser.name || session.user.email?.split('@')[0] || 'PM User',
              email: session.user.email || '',
              phone: '',
              role: 'PM_COMPANY' as Role,
              unit: '',
              status: 'active' as const,
              joined: new Date().toISOString().split('T')[0],
              boardTitle: null,
            };
            addMember(m);
            login(m);
            return;
          }

          // Check tenant user
          // With several buildings and none implied by the host, the login
          // page asks which one; don't pick for them here.
          const memberships = await fetchMemberships(sb, session.user.id);
          if (needsBuildingChoice(memberships)) return;
          const tu = pickMembership(memberships);

          if (tu) {
            const roleMap: Record<string, Role> = { board_member: 'BOARD_MEMBER', resident: 'RESIDENT', staff: 'STAFF', property_manager: 'PROPERTY_MANAGER' };
            const m = {
              id: session.user.id,
              name: session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'User',
              email: session.user.email || '',
              phone: '',
              role: roleMap[tu.role] || ('BOARD_MEMBER' as Role),
              unit: tu.unit || '',
              status: 'active' as const,
              joined: new Date().toISOString().split('T')[0],
              boardTitle: null,
            };
            addMember(m);
            login(m);
          }
        } catch {
          // Session exists but lookup failed — don't crash
        }
      }, 0);
    });

    return () => subscription.unsubscribe();
  }, []);

  return null;
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return <>{children}</>;
}

function LoginRoute() {
  const { isAuthenticated, currentRole } = useAuthStore();
  const location = useLocation();
  // ?create=1 is signup. A signed-in board member setting up another building
  // must reach it rather than being sent back into the building they are in.
  const addingBuilding = new URLSearchParams(location.search).get('create') === '1'
    && currentRole !== 'PLATFORM_ADMIN' && currentRole !== 'PM_COMPANY';
  // Arriving with a session handed over in the URL (from the root login or
  // another building): the sign-in page has to take it, even if this browser
  // still looks signed in. What it remembers may be an old, dead session, and
  // skipping the handover sent people back to the login form to sign in again.
  const handoff = hasSessionHandoff(window.location.search);
  if (isAuthenticated && !addingBuilding && !handoff) {
    // On tenant subdomains, platform admins should see the tenant dashboard
    const isTenantSubdomain = isTenantHost(window.location.hostname);
    const target = currentRole === 'PM_COMPANY'
      ? '/portfolio'
      : currentRole === 'PLATFORM_ADMIN' && !isTenantSubdomain ? '/admin/console' : '/home';
    return <Navigate to={target} replace />;
  }
  return <AuthPage />;
}

function CatchAll() {
  const { isAuthenticated, currentRole } = useAuthStore();
  if (isAuthenticated) {
    const isTenantSubdomain = isTenantHost(window.location.hostname);
    const target = currentRole === 'PM_COMPANY'
      ? '/portfolio'
      : currentRole === 'PLATFORM_ADMIN' && !isTenantSubdomain ? '/admin/console' : '/home';
    return <Navigate to={target} replace />;
  }
  return <Navigate to="/" replace />;
}

function RequirePM({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, currentRole } = useAuthStore();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (currentRole !== 'PM_COMPANY') {
    return <Navigate to="/home" replace />;
  }
  return <>{children}</>;
}

function AIAdvisorWrapper() {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated) return null;
  return <AIAdvisor />;
}



export default function App() {
  return (
    <ErrorBoundary fallbackLevel="app">
    <HydrationGate>
    <BrowserRouter>
      <AuthListener />
      <MfaGate>
      <SessionGuards />
      <Routes>
        {/* Public */}
        {/* Landing page is served by static index.html via Vite middleware */}
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/unsubscribe" element={<UnsubscribePage />} />
        <Route path="/invoice-paid" element={<InvoicePaidPage />} />
        <Route path="/confirm-email" element={<ConfirmEmailPage />} />

        {/* Admin console — own layout (sidebar nav), outside AppShell */}
        <Route path="/admin/console" element={<RequireAuth><TenantProvider><ErrorBoundary fallbackLevel="page"><PlatformAdminPage /></ErrorBoundary></TenantProvider></RequireAuth>} />

        {/* Portfolio (PM) routes */}
        <Route element={<RequirePM><PMProvider><PortfolioShell /></PMProvider></RequirePM>}>
          <Route path="/portfolio" element={<ErrorBoundary fallbackLevel="page"><PortfolioDashboardPage /></ErrorBoundary>} />
          <Route path="/portfolio/dashboard" element={<ErrorBoundary fallbackLevel="page"><PortfolioDashboardPage /></ErrorBoundary>} />
        </Route>

        {/* Protected app routes: the five modules and Me, with every old path redirecting into the module that absorbed it */}
        <Route element={<RequireAuth><TenantProvider><Ux2Shell /></TenantProvider></RequireAuth>}>
          <Route path="/home" element={<ErrorBoundary fallbackLevel="page"><HomePage /></ErrorBoundary>} />
          <Route path="/setup" element={<ErrorBoundary fallbackLevel="page"><SetupPage /></ErrorBoundary>} />
          <Route path="/obligations/start" element={<ErrorBoundary fallbackLevel="page"><ObligationStart /></ErrorBoundary>} />
          <Route path="/dashboard" element={<RedirectKeepQuery to="/home" />} />
          <Route path="/funds" element={<ErrorBoundary fallbackLevel="page"><FundsPage /></ErrorBoundary>} />
          <Route path="/financial" element={<RedirectKeepQuery to="/funds" />} />
          <Route path="/building" element={<ErrorBoundary fallbackLevel="page"><BuildingRoute /></ErrorBoundary>} />
          <Route path="/records" element={<ErrorBoundary fallbackLevel="page"><RecordsModule /></ErrorBoundary>} />
          <Route path="/archives" element={<BuildingRedirect defaultTab="archives" />} />
          <Route path="/association-team" element={<BuildingRedirect defaultTab="property-log" />} />
          <Route path="/property-log" element={<Navigate to="/community?tab=log" replace />} />
          <Route path="/compliance" element={<Navigate to="/building?tab=obligations" replace />} />
          <Route path="/community" element={<ErrorBoundary fallbackLevel="page"><CommunityModule /></ErrorBoundary>} />
          <Route path="/voting" element={<Navigate to="/community?tab=votes" replace />} />
          <Route path="/boardroom" element={<ErrorBoundary fallbackLevel="page"><BoardRoomRoute /></ErrorBoundary>} />
          <Route path="/board-ops" element={<Navigate to="/boardroom" replace />} />
          <Route path="/issues" element={<ErrorBoundary fallbackLevel="page"><IssuesRoute /></ErrorBoundary>} />
          <Route path="/cases" element={<RedirectKeepQuery to="/issues" />} />
          <Route path="/my-unit" element={<ErrorBoundary fallbackLevel="page"><MeModule tab="unit" /></ErrorBoundary>} />
          <Route path="/my-unit/pay" element={<ErrorBoundary fallbackLevel="page"><PayPage /></ErrorBoundary>} />
          <Route path="/account" element={<ErrorBoundary fallbackLevel="page"><MeModule tab="account" /></ErrorBoundary>} />
          <Route path="/support" element={<ErrorBoundary fallbackLevel="page"><MeModule tab="help" /></ErrorBoundary>} />
          <Route path="/subscription" element={<ErrorBoundary fallbackLevel="page"><MeModule tab="subscription" /></ErrorBoundary>} />
          <Route path="/admin/users" element={<ErrorBoundary fallbackLevel="page"><MeModule tab="users" /></ErrorBoundary>} />
        </Route>

        {/* Catch-all */}
        <Route path="*" element={<CatchAll />} />
      </Routes>
      </MfaGate>
      {/* AI Advisor hidden — revisiting how it fits with workflow context widget */}
      {/* <AIAdvisorWrapper /> */}
    </BrowserRouter>
    </HydrationGate>
    </ErrorBoundary>
  );
}

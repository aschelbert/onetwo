// src/components/TenantProvider.tsx
// Wraps the app. After Supabase Auth login, loads the tenant context
// and overwrites the building store with real data.

import { useEffect, useState, useRef, createContext, useContext, useCallback } from 'react';
import { supabase, isBackendEnabled, setActiveTenantId } from '@/lib/supabase';
import { addressLine, chooseTenant, fetchMemberships, hasEnded, pickMembership, type TenantMembership } from '@/lib/tenantMembership';
import { ROOT_DOMAIN, isEnvironmentHost, tenantLoginUrl } from '@/lib/tenantHost';
import type { Role } from '@/types/auth';
import { useBuildingStore } from '@/store/useBuildingStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useComplianceStore } from '@/store/useComplianceStore';
import { useMeetingsStore } from '@/store/useMeetingsStore';
import { useIssuesStore } from '@/store/useIssuesStore';
import { useElectionStore } from '@/store/useElectionStore';
import { useFinancialStore } from '@/store/useFinancialStore';
import { useArchiveStore } from '@/store/useArchiveStore';
import { usePlatformAdminStore, TIER_FEATURES } from '@/store/usePlatformAdminStore';
import { useVendorTrackerStore } from '@/store/useVendorTrackerStore';
import { useSpendingStore } from '@/store/useSpendingStore';
import { useLetterStore } from '@/store/useLetterStore';
import { usePropertyLogStore } from '@/store/usePropertyLogStore';
import { useBuildingRecordsStore } from '@/store/useBuildingRecordsStore';
import { useRegisterStore } from '@/store/useRegisterStore';
import { useCapitalProjectsStore } from '@/store/useCapitalProjectsStore';
import { useActionRecordsStore } from '@/store/useActionRecordsStore';
import { useReportStore } from '@/store/useReportStore';
import { useScorecardStore } from '@/store/useScorecardStore';
import { usePayrollStore } from '@/store/usePayrollStore';
import { useTaskTrackingStore } from '@/store/useTaskTrackingStore';
import { useFeeScheduleStore } from '@/store/useFeeScheduleStore';
import { useMailStore } from '@/store/useMailStore';
import { useBudgetDraftStore } from '@/store/useBudgetDraftStore';
import { useTaskerStore } from '@/store/useTaskerStore';
import { resetStoresForRealTenant } from '@/store/resetStores';

export interface OnboardingState {
  accountCreated: boolean;
  buildingProfileComplete: boolean;
  unitsConfigured: boolean;
  firstUserInvited: boolean;
  bylawsUploaded: boolean;
  financialSetupDone: boolean;
  goLive: boolean;
}

export interface TenantInfo {
  id: string;
  name: string;
  subdomain: string;
  status: string;
  tier: string;
  /** The Property Manager Seat add-on is on the subscription: Tasks and the Intercom in the Board Room, the PM scorecard in Community. */
  pmSeat: boolean;
  features: Record<string, boolean>;
  address: { street: string; city: string; state: string; zip: string };
  totalUnits: number;
  isDemo: boolean;
  onboarding: OnboardingState;
}

interface TenantContextValue extends TenantInfo {
  updateOnboardingStep: (step: keyof OnboardingState, value: boolean) => Promise<void>;
  /** Every building this account belongs to, newest first. One entry for most people. */
  buildings: TenantMembership[];
  /** Leave this building for another one the account belongs to. Reloads the app. */
  switchBuilding: (tenantId: string) => Promise<void>;
}

const defaultOnboarding: OnboardingState = {
  accountCreated: true, buildingProfileComplete: true, unitsConfigured: true,
  firstUserInvited: true, bylawsUploaded: true, financialSetupDone: true, goLive: true,
};

const defaultTenant: TenantInfo = {
  id: 'demo', name: 'Sunny Acres Condominium', subdomain: 'demo',
  // The demo building has Recess on, so it can be tried: slowing a heated agenda item in a running meeting.
  // It also has disputes on, for the board and for owners, so the whole path can be tried: flag one on an
  // action, confirm what was heard, sign the agreement, and use the coach. Mediation between two owners is
  // on too. It is held in memory there, so the sealing is the screen's alone.
  status: 'active', tier: 'facilities', pmSeat: true, features: { ...TIER_FEATURES.facilities, recess: true, disputes: true, disputesOwner: true, mediation: true },
  address: { street: '1234 Constitution Avenue NW', city: 'Washington', state: 'District of Columbia', zip: '20001' },
  totalUnits: 50, isDemo: true, onboarding: defaultOnboarding,
};

const defaultContextValue: TenantContextValue = {
  ...defaultTenant,
  updateOnboardingStep: async () => {},
  buildings: [],
  switchBuilding: async () => {},
};

const TenantContext = createContext<TenantContextValue>(defaultContextValue);
export const useTenantContext = () => useContext(TenantContext);

/**
 * Load one building's data into every store. Both ways into a building (a
 * board member or manager signing in, a platform admin viewing it) use this
 * one list, so a store added here is loaded on both.
 */
function loadTenantStores(tenantId: string) {
  return Promise.all([
    useComplianceStore.getState().loadFromDb(tenantId),
    useMeetingsStore.getState().loadFromDb(tenantId),
    useIssuesStore.getState().loadFromDb(tenantId),
    useElectionStore.getState().loadFromDb(tenantId),
    useBuildingStore.getState().loadFromDb(tenantId),
    useFinancialStore.getState().loadFromDb(tenantId),
    useArchiveStore.getState().loadFromDb(tenantId),
    useVendorTrackerStore.getState().loadFromDb(tenantId),
    useSpendingStore.getState().loadFromDb(tenantId),
    useLetterStore.getState().loadFromDb(tenantId),
    usePropertyLogStore.getState().loadFromDb(tenantId),
    useBuildingRecordsStore.getState().loadFromDb(tenantId),
    useRegisterStore.getState().loadFromDb(tenantId),
    useCapitalProjectsStore.getState().loadFromDb(tenantId),
    useActionRecordsStore.getState().loadFromDb(tenantId),
    useReportStore.getState().loadFromDb(tenantId),
    useScorecardStore.getState().loadFromDb(tenantId),
    usePayrollStore.getState().loadFromDb(tenantId),
    useTaskTrackingStore.getState().loadFromDb(tenantId),
    useFeeScheduleStore.getState().loadFromDb(tenantId),
    // Next year's budget drafts: the board's and the manager's only, so a resident's load returns none.
    useBudgetDraftStore.getState().load(tenantId),
    // Tasker jobs booked from actions: the board's and the manager's only.
    useTaskerStore.getState().load(tenantId),
    // Whether the building's own LetterStream account is connected (the keys stay server-side).
    useMailStore.getState().loadMailingSettings(tenantId).catch(() => { /* mail stays "not connected" until the function answers */ }),
    // The building's letters and their tracking: the board's and the manager's only.
    useMailStore.getState().loadMailRecords(tenantId).catch(() => { /* keeps what this browser has */ }),
  ]);
}

export default function TenantProvider({ children }: { children: React.ReactNode }) {
  const [tenant, setTenant] = useState<TenantInfo>(defaultTenant);
  const [loaded, setLoaded] = useState(false);
  const [buildings, setBuildings] = useState<TenantMembership[]>([]);
  const { currentUser, isAuthenticated } = useAuthStore();
  const updateName = useBuildingStore(s => s.updateName);
  const updateAddress = useBuildingStore(s => s.updateAddress);
  const updateDetails = useBuildingStore(s => s.updateDetails);
  const hasLoadedDataRef = useRef(false);
  const impersonating = usePlatformAdminStore(s => s.impersonating);

  // Map camelCase step keys to snake_case DB columns
  const stepToColumn: Record<keyof OnboardingState, string> = {
    accountCreated: 'account_created',
    buildingProfileComplete: 'building_profile_complete',
    unitsConfigured: 'units_configured',
    firstUserInvited: 'first_user_invited',
    bylawsUploaded: 'bylaws_uploaded',
    financialSetupDone: 'financial_setup_done',
    goLive: 'go_live',
  };

  /**
   * Record an onboarding step. Going live sets the building's status first and
   * checks that the row really changed (an update RLS filters out returns no
   * error, just no rows); only then is the checklist ticked. A failed go-live
   * throws, so the caller can say so instead of leaving the building half live.
   */
  const updateOnboardingStep = useCallback(async (step: keyof OnboardingState, value: boolean) => {
    if (!supabase || tenant.isDemo) return;
    const goingLive = step === 'goLive' && value;

    if (goingLive) {
      const { data, error: statusError } = await supabase.from('tenants').update({ status: 'active' }).eq('id', tenant.id).select('id');
      if (statusError || !data?.length) {
        console.warn('Failed to set the building live:', statusError ?? 'no row updated');
        throw new Error(statusError ? `The building couldn't be set live: ${statusError.message}` : "The building couldn't be set live: your account isn't allowed to change it.");
      }
    }

    const { error } = await supabase
      .from('onboarding_checklists')
      .update({ [stepToColumn[step]]: value })
      .eq('tenant_id', tenant.id);

    if (error) {
      console.warn('Failed to update onboarding step:', error);
      if (goingLive) throw new Error(`Going live did not finish: ${error.message}`);
      return;
    }

    setTenant(prev => ({ ...prev, ...(goingLive ? { status: 'active' } : {}), onboarding: { ...prev.onboarding, [step]: value } }));
  }, [tenant.id, tenant.isDemo]);

  // Load a specific tenant's data into the context and all stores
  const loadTenantById = useCallback(async (tenantId: string) => {
    // First, try to get tenant info from the platform admin store (already loaded)
    const adminTenant = usePlatformAdminStore.getState().tenants.find(t => t.id === tenantId);

    let tenantInfo: TenantInfo;

    if (adminTenant) {
      // Use data from the platform admin store — already fetched, no extra DB round-trip
      tenantInfo = {
        id: adminTenant.id,
        name: adminTenant.name,
        subdomain: adminTenant.subdomain,
        status: adminTenant.status,
        tier: adminTenant.subscription.tier,
        pmSeat: adminTenant.subscription.pmAddon ?? false,
        features: adminTenant.features as Record<string, boolean>,
        address: adminTenant.address,
        totalUnits: adminTenant.totalUnits,
        isDemo: false,
        onboarding: defaultOnboarding,
      };
    } else if (supabase) {
      // Fallback: query DB directly
      const { data: t } = await supabase
        .from('tenants')
        .select('id, name, subdomain, status, address, total_units')
        .eq('id', tenantId)
        .maybeSingle();

      if (!t) return;

      const { data: sub } = await supabase
        .from('subscriptions')
        .select('tier, pm_addon')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      const [{ data: feat }, { data: onb }] = await Promise.all([
        supabase.from('tenant_features').select('*').eq('tenant_id', tenantId).maybeSingle(),
        supabase.from('onboarding_checklists').select('*').eq('tenant_id', tenantId).maybeSingle(),
      ]);

      const addr = typeof t.address === 'string' ? JSON.parse(t.address) : (t.address || {});

      tenantInfo = {
        id: t.id,
        name: t.name,
        subdomain: t.subdomain,
        status: t.status,
        tier: sub?.tier || 'self_managed',
        pmSeat: !!sub?.pm_addon,
        features: feat ? {
          fiscalLens: feat.fiscal_lens,
          caseOps: feat.case_ops,
          complianceRunbook: feat.compliance_runbook,
          aiAdvisor: feat.ai_advisor,
          documentVault: feat.document_vault,
          paymentProcessing: feat.payment_processing,
          votesResolutions: feat.votes_resolutions,
          communityPortal: feat.community_portal,
          vendorManagement: feat.vendor_management,
          reserveStudyTools: feat.reserve_study_tools,
          // Common Ground. Off unless the building's row says otherwise.
          disputes: feat.disputes === true,
          disputesOwner: feat.disputes_owner === true,
          // Recess. Off unless the building's row says otherwise.
          recess: feat.recess === true,
          // Mediation between two owners (The Table). Off unless the building's row says otherwise.
          mediation: feat.mediation === true,
        } : {},
        address: {
          street: addr.street || '',
          city: addr.city || '',
          state: addr.state || '',
          zip: addr.zip || '',
        },
        totalUnits: t.total_units || 0,
        isDemo: false,
        onboarding: {
          accountCreated: onb?.account_created ?? true,
          buildingProfileComplete: onb?.building_profile_complete ?? false,
          unitsConfigured: onb?.units_configured ?? false,
          firstUserInvited: onb?.first_user_invited ?? false,
          bylawsUploaded: onb?.bylaws_uploaded ?? false,
          financialSetupDone: onb?.financial_setup_done ?? false,
          goLive: onb?.go_live ?? false,
        },
      };
    } else {
      return;
    }

    setTenant(tenantInfo);
    setActiveTenantId(tenantInfo.id);
    resetStoresForRealTenant();

    updateName(tenantInfo.name);
    updateAddress(tenantInfo.address);
    updateDetails({ totalUnits: tenantInfo.totalUnits });

    // Load per-tenant store data from DB if available
    if (supabase) {
      // Probe schema before loading stores
      const { error: schemaProbe } = await supabase
        .from('cases').select('id').limit(0);
      const schemaReady = !schemaProbe || schemaProbe.code !== 'PGRST205';

      if (schemaReady) {
        await loadTenantStores(tenantInfo.id);
      }
    }
  }, [updateName, updateAddress, updateDetails]);

  // When a PLATFORM_ADMIN impersonates a tenant, load that tenant's data.
  // Skip on initial mount — the initial useEffect handles that case after loadFromDb.
  const impersonatingMountedRef = useRef(false);
  useEffect(() => {
    if (!isAuthenticated || !currentUser || currentUser.role !== 'PLATFORM_ADMIN') return;

    // Skip the first run — let the initial useEffect handle loading on mount
    if (!impersonatingMountedRef.current) {
      impersonatingMountedRef.current = true;
      return;
    }

    if (impersonating) {
      // loadTenantById works in both demo and backend mode —
      // it first checks the platform admin store cache before falling back to Supabase
      loadTenantById(impersonating);
    } else {
      // Reset to default when impersonation ends
      setTenant(defaultTenant);
      setActiveTenantId(null);
    }
  }, [impersonating, isAuthenticated, currentUser, loadTenantById]);

  useEffect(() => {
    if (!isAuthenticated || !currentUser) {
      setLoaded(true);
      return;
    }

    // Demo users (from seed data) — keep demo tenant
    if (!isBackendEnabled || !supabase || currentUser.role === 'PLATFORM_ADMIN') {
      // Hydrate platform admin store if backend is available and user is platform admin
      if (isBackendEnabled && supabase && currentUser.role === 'PLATFORM_ADMIN') {
        // Wait for Supabase session to be ready before querying RLS-protected tables
        supabase.auth.getSession().then(({ data: { session } }) => {
          if (session) {
            usePlatformAdminStore.getState().loadFromDb().then(() => {
              // If already impersonating on load, hydrate that tenant
              const impersonatingId = usePlatformAdminStore.getState().impersonating;
              if (impersonatingId) {
                loadTenantById(impersonatingId).then(() => setLoaded(true));
              } else {
                setLoaded(true);
              }
            });
          } else {
            setLoaded(true);
          }
        });
        return;
      }
      setLoaded(true);
      return;
    }

    // Check if this user was authenticated via Supabase (has a UUID-style id)
    const isSupabaseUser = currentUser.id.length === 36 && currentUser.id.includes('-');
    if (!isSupabaseUser) {
      // Demo store user
      setLoaded(true);
      return;
    }

    // Load tenant from Supabase (only once per session — prevents re-runs
    // from wiping in-flight store data via resetStoresForRealTenant)
    if (hasLoadedDataRef.current) return;
    hasLoadedDataRef.current = true;

    (async () => {
      try {
        // Get user's tenant membership
        // A user can belong to several buildings: use this host's, else the
        // one they last chose, else the newest
        const memberships = await fetchMemberships(supabase, currentUser.id);
        const tu = pickMembership(memberships);

        if (!tu?.tenant_id) {
          setLoaded(true);
          return;
        }
        setBuildings(memberships ?? []);
        // From here on every database request is for this building only
        setActiveTenantId(tu.tenant_id);

        // Fetch tenant + subscription + features
        const { data: t } = await supabase
          .from('tenants')
          .select('id, name, subdomain, status, address, total_units')
          .eq('id', tu.tenant_id)
          .maybeSingle();

        if (!t) {
          setLoaded(true);
          return;
        }

        const { data: sub } = await supabase
          .from('subscriptions')
          .select('tier, pm_addon')
          .eq('tenant_id', tu.tenant_id)
          .maybeSingle();

        const [{ data: feat }, { data: onb }] = await Promise.all([
          supabase.from('tenant_features').select('*').eq('tenant_id', tu.tenant_id).maybeSingle(),
          supabase.from('onboarding_checklists').select('*').eq('tenant_id', tu.tenant_id).maybeSingle(),
        ]);

        const addr = typeof t.address === 'string' ? JSON.parse(t.address) : (t.address || {});

        const tenantInfo: TenantInfo = {
          id: t.id,
          name: t.name,
          subdomain: t.subdomain,
          status: t.status,
          tier: sub?.tier || 'self_managed',
        pmSeat: !!sub?.pm_addon,
          features: feat ? {
            fiscalLens: feat.fiscal_lens,
            caseOps: feat.case_ops,
            complianceRunbook: feat.compliance_runbook,
            aiAdvisor: feat.ai_advisor,
            documentVault: feat.document_vault,
            paymentProcessing: feat.payment_processing,
            votesResolutions: feat.votes_resolutions,
            communityPortal: feat.community_portal,
            vendorManagement: feat.vendor_management,
            reserveStudyTools: feat.reserve_study_tools,
            // Common Ground. Off unless the building's row says otherwise.
            disputes: feat.disputes === true,
            disputesOwner: feat.disputes_owner === true,
            // Recess. Off unless the building's row says otherwise.
            recess: feat.recess === true,
            // Mediation between two owners (The Table). Off unless the building's row says otherwise.
            mediation: feat.mediation === true,
          } : {},
          address: {
            street: addr.street || '',
            city: addr.city || '',
            state: addr.state || '',
            zip: addr.zip || '',
          },
          totalUnits: t.total_units || 0,
          isDemo: false,
          onboarding: {
            accountCreated: onb?.account_created ?? true,
            buildingProfileComplete: onb?.building_profile_complete ?? false,
            unitsConfigured: onb?.units_configured ?? false,
            firstUserInvited: onb?.first_user_invited ?? false,
            bylawsUploaded: onb?.bylaws_uploaded ?? false,
            financialSetupDone: onb?.financial_setup_done ?? false,
            goLive: onb?.go_live ?? false,
          },
        };

        setTenant(tenantInfo);
        setActiveTenantId(tenantInfo.id);

        // Clear all seed/demo data before hydrating with real DB data.
        // This ensures new buildings start clean even if the schema probe
        // fails and loadFromDb() calls are skipped.
        resetStoresForRealTenant();

        // Hydrate building store with real tenant data
        updateName(tenantInfo.name);
        updateAddress(tenantInfo.address);
        updateDetails({ totalUnits: tenantInfo.totalUnits });

        // Probe a single table to check if operational schema exists.
        // If PGRST205 (table not found), skip all store hydration — stores
        // keep their seed/localStorage data. Reduces ~30 browser 404s to 1.
        const { error: schemaProbe } = await supabase
          .from('cases').select('id').limit(0);
        const schemaReady = !schemaProbe || schemaProbe.code !== 'PGRST205';

        if (schemaReady) {
          await loadTenantStores(tenantInfo.id);
        }

      } catch (err) {
        console.warn('Failed to load tenant, using demo:', err);
      } finally {
        setLoaded(true);
      }
    })();
  }, [isAuthenticated, currentUser?.id]);

  const switchBuilding = useCallback(async (tenantId: string) => {
    const target = buildings.find(b => b.tenant_id === tenantId);
    if (!target || tenantId === tenant.id || !supabase) return;
    chooseTenant(tenantId);

    // Production: each building has its own host; hand the session over to it.
    const { data } = await supabase.auth.getSession();
    const url = tenantLoginUrl(target.tenant?.subdomain, {
      accessToken: data.session?.access_token || '',
      refreshToken: data.session?.refresh_token || '',
    });
    if (url) { window.location.assign(url); return; }

    // Staging, previews, localhost: same host for every building. The role is
    // per building, so update the signed-in user, then reload so every store
    // starts clean in the other building.
    const roleMap: Record<string, Role> = { board_member: 'BOARD_MEMBER', resident: 'RESIDENT', staff: 'STAFF', property_manager: 'PROPERTY_MANAGER' };
    const { currentUser: me, login } = useAuthStore.getState();
    const member = {
      id: me.id, name: me.name, email: me.email, phone: me.phone || '',
      role: roleMap[target.role] || ('BOARD_MEMBER' as Role),
      unit: target.unit || '', status: 'active' as const,
      joined: new Date().toISOString().split('T')[0],
      boardTitle: target.board_title || null,
    };
    login(member);
    window.location.assign('/home');
  }, [buildings, tenant.id]);

  const contextValue: TenantContextValue = { ...tenant, updateOnboardingStep, buildings, switchBuilding };

  if (!loaded) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-white">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-ink-300 border-t-ink-900 rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-ink-400">Loading your building...</p>
        </div>
      </div>
    );
  }

  // Block access for churned tenants
  // Someone who belongs to other buildings can still get to those from here.
  // Ones that have ended too are left out: they only lead to this notice.
  const otherBuildings = buildings.filter(b => b.tenant_id !== tenant.id && !hasEnded(b));
  if (tenant.status === 'churned' && !tenant.isDemo && currentUser?.role !== 'PLATFORM_ADMIN') {
    return (
      <TenantContext.Provider value={contextValue}>
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-gradient-to-br from-ink-50 via-white to-mist-50">
          <div className="bg-white rounded-2xl shadow-xl border border-ink-100 p-8 max-w-md mx-4 text-center">
            <div className="w-14 h-14 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="font-display text-xl font-bold text-ink-900 mb-2">Account Inactive</h2>
            <p className="text-sm text-ink-500 mb-6">
              Your subscription has ended and access to {tenant.name} is no longer available.
              Please contact support or a board member to reactivate your account.
            </p>
            {otherBuildings.length > 0 && (
              <div className="mb-6 text-left">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400 mb-2">Open another building</p>
                <div className="flex flex-col gap-2">
                  {otherBuildings.map(b => (
                    <button
                      key={b.tenant_id}
                      onClick={() => { void switchBuilding(b.tenant_id); }}
                      className="w-full px-4 py-3 border border-ink-200 rounded-xl text-left hover:border-accent-400 hover:bg-accent-50 transition-all"
                    >
                      <span className="block text-sm font-semibold text-ink-900">{b.tenant?.name || 'Building'}</span>
                      {addressLine(b.tenant?.address) && (
                        <span className="block text-xs text-ink-500">{addressLine(b.tenant?.address)}</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-col gap-3">
              <a
                href="mailto:support@getonetwo.com"
                className="w-full py-3 bg-accent-600 text-white rounded-xl font-semibold text-sm hover:bg-accent-700 transition-all text-center"
              >
                Contact Support
              </a>
              <button
                onClick={async () => {
                  // Finish signing out before leaving the page. Navigating
                  // first cancelled the sign-out, so the next page found the
                  // session still there, signed straight back in and showed
                  // this notice again with no way out.
                  if (supabase) {
                    try {
                      const { error } = await supabase.auth.signOut();
                      if (error) await supabase.auth.signOut({ scope: 'local' });
                    } catch {
                      try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* nothing left to clear */ }
                    }
                  }
                  useAuthStore.getState().clearSession();
                  // Out to the public site; staging, previews and localhost have none
                  window.location.href = isEnvironmentHost(window.location.hostname)
                    ? '/login'
                    : `https://${ROOT_DOMAIN}`;
                }}
                className="w-full py-3 border border-ink-200 text-ink-600 rounded-xl font-semibold text-sm hover:bg-ink-50 transition-all"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </TenantContext.Provider>
    );
  }

  return (
    <TenantContext.Provider value={contextValue}>
      {children}
    </TenantContext.Provider>
  );
}


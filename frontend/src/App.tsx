import { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { Header } from './components/layout/Header';
import { Sidebar } from './components/layout/Sidebar';
import { DemoControlBar } from './components/demo/DemoControlBar';
import { LoadingState } from './components/ui/Primitives';
import { IconShield } from './components/ui/Icons';

const AIAssistantDrawer = lazy(() =>
  import('./components/ai/AIAssistantDrawer').then((m) => ({ default: m.AIAssistantDrawer }))
);
const OnboardingTour = lazy(() =>
  import('./components/ui/OnboardingTour').then((m) => ({ default: m.OnboardingTour }))
);
const LandingPage = lazy(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const Dashboard = lazy(() =>
  import('./pages/Dashboard').then((m) => ({ default: m.Dashboard }))
);
const AuthPages = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.AuthPages }))
);
const AuthProfilePage = lazy(() =>
  import('./pages/AuthPages').then((m) => ({ default: m.AuthProfilePage }))
);

const EquipmentIntelligence = lazy(() =>
  import('./pages/EquipmentIntelligence').then((m) => ({ default: m.EquipmentIntelligence }))
);
const EnergyIntelligence = lazy(() =>
  import('./pages/EnergyIntelligence').then((m) => ({ default: m.EnergyIntelligence }))
);
const HygieneCompliance = lazy(() =>
  import('./pages/HygieneCompliance').then((m) => ({ default: m.HygieneCompliance }))
);
const PackagingWaste = lazy(() =>
  import('./pages/PackagingWaste').then((m) => ({ default: m.PackagingWaste }))
);
const DigitalTwin = lazy(() =>
  import('./pages/DigitalTwin').then((m) => ({ default: m.DigitalTwin }))
);
const WhatIfSimulator = lazy(() =>
  import('./pages/WhatIfSimulator').then((m) => ({ default: m.WhatIfSimulator }))
);
const AIInsights = lazy(() =>
  import('./pages/AIInsights').then((m) => ({ default: m.AIInsights }))
);
const AlertsCenter = lazy(() =>
  import('./pages/AlertsCenter').then((m) => ({ default: m.AlertsCenter }))
);
const ConsumerPortal = lazy(() =>
  import('./pages/ConsumerPortal').then((m) => ({ default: m.ConsumerPortal }))
);
const AnalyticsReports = lazy(() =>
  import('./pages/AnalyticsReports').then((m) => ({ default: m.AnalyticsReports }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const SwarmTwin = lazy(() =>
  import('./pages/SwarmTwin').then((m) => ({ default: m.SwarmTwin }))
);
const PrivacyPolicy = lazy(() =>
  import('./pages/PrivacyPolicy').then((m) => ({ default: m.PrivacyPolicy }))
);
const TermsOfService = lazy(() =>
  import('./pages/TermsOfService').then((m) => ({ default: m.TermsOfService }))
);

import type { AuthConfig, AuthUser, RoleType, DashboardOverview } from './types';
import {
  fetchDashboardOverview,
  fetchEnergyIntelligence,
  fetchHygieneData,
  fetchPackagingWaste,
  fetchAlerts,
  toggleDemoMode,
  triggerPlantIncident,
  resetPlantSimulation,
  triggerSimulatedTick,
} from './services/api';
import {
  fetchAuthConfig,
  fetchAuthenticatedUser,
  getStoredUser,
  isSupabaseClientConfigured,
  signOutCurrentSession,
  subscribeSessionExpired,
} from './services/authClient';
import {
  DEFAULT_TAB_BY_ROLE,
  ROLE_CODE_TO_LABEL,
  canRoleAccessTab,
  getEffectiveViewRole,
  isStaffRole,
  isTabPublic,
} from './utils/rbac';

const PAGE_TITLES: Record<string, string> = {
  landing: 'Platform Overview',
  login: 'Sign In',
  register: 'Create Consumer Account',
  'forgot-password': 'Forgot Password',
  'reset-password': 'Reset Password',
  profile: 'Account & Role Profile',
  dashboard: 'Executive Dashboard',
  equipment: 'Equipment Intelligence',
  energy: 'Energy Intelligence',
  hygiene: 'Hygiene & Compliance',
  waste: 'Packaging & Waste',
  'digital-twin': 'Digital Twin',
  simulator: 'What-If Simulator',
  swarmtwin: 'SwarmTwin AI',
  insights: 'AI Insights',
  alerts: 'Alerts & Incident Management',
  consumer: 'Consumer Portal',
  reports: 'Analytics & Reports',
  settings: 'Settings',
  privacy: 'Privacy Policy (Draft)',
  terms: 'Terms of Service (Draft)',
};

const INTERVAL_STORAGE_KEY = 'dairyguard_refresh_interval_ms';

function resolveInitialTabFromLocation(): string {
  try {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (path && path in PAGE_TITLES) {
      return path;
    }
  } catch {
    // Ignore
  }
  return 'landing';
}

export function App() {
  const [activeTab, setActiveTab] = useState<string>(resolveInitialTabFromLocation);
  const [intendedTab, setIntendedTab] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => getStoredUser());
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authConfig, setAuthConfig] = useState<AuthConfig | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  const [demoRolePreference, setDemoRolePreference] = useState<RoleType>('Plant Manager');
  const [isAIChatOpen, setIsAIChatOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [refreshIntervalMs, setRefreshIntervalMs] = useState<number>(() => {
    const saved = localStorage.getItem(INTERVAL_STORAGE_KEY);
    const parsed = saved ? Number(saved) : 5000;
    return Number.isFinite(parsed) && parsed >= 2000 ? parsed : 5000;
  });

  const [dashboardData, setDashboardData] = useState<DashboardOverview | null>(null);
  const [energyData, setEnergyData] = useState<any>(null);
  const [hygieneData, setHygieneData] = useState<any>(null);
  const [wasteData, setWasteData] = useState<any>(null);
  const [unreadAlertsCount, setUnreadAlertsCount] = useState(0);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const isRefreshingRef = useRef(false);

  const clearOperationalCache = useCallback(() => {
    setDashboardData(null);
    setEnergyData(null);
    setHygieneData(null);
    setWasteData(null);
    setUnreadAlertsCount(0);
    setIsDemoMode(false);
    setIsAIChatOpen(false);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAuthConfig()
      .then((cfg) => {
        if (active) setAuthConfig(cfg);
      })
      .catch(() => {});

    fetchAuthenticatedUser()
      .then((user) => {
        if (!active) return;
        setAuthUser(user);
        if (user) {
          setDemoRolePreference(ROLE_CODE_TO_LABEL[user.role] || 'Consumer');
          setActiveTab((curr) => {
            if (['login', 'register', 'forgot-password', 'reset-password'].includes(curr)) {
              return DEFAULT_TAB_BY_ROLE[user.role];
            }
            if (!isTabPublic(curr) && !canRoleAccessTab(user.role, curr)) {
              return DEFAULT_TAB_BY_ROLE[user.role];
            }
            return curr;
          });
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    const unsub = subscribeSessionExpired((reason) => {
      setSessionNotice(reason);
      setAuthUser(null);
      clearOperationalCache();
      setActiveTab((curr) => {
        if (!isTabPublic(curr)) {
          setIntendedTab(curr);
          return 'login';
        }
        return curr;
      });
    });

    return () => {
      active = false;
      unsub();
    };
  }, [clearOperationalCache]);

  const handleNavigate = useCallback(
    (targetTab: string) => {
      setMobileMenuOpen(false);
      if (!authUser && !isTabPublic(targetTab)) {
        setIntendedTab(targetTab);
        setActiveTab('login');
        return;
      }
      setActiveTab(targetTab);
    },
    [authUser]
  );

  const handleAuthenticated = useCallback(
    (user: AuthUser) => {
      setAuthUser(user);
      setSessionNotice(null);
      setDemoRolePreference(ROLE_CODE_TO_LABEL[user.role] || 'Consumer');

      const roleDefault = DEFAULT_TAB_BY_ROLE[user.role];
      const preferred =
        intendedTab &&
        intendedTab !== 'landing' &&
        canRoleAccessTab(user.role, intendedTab)
          ? intendedTab
          : roleDefault;
      setIntendedTab(null);
      setActiveTab(preferred);
    },
    [intendedTab]
  );

  const handleSignOut = useCallback(async () => {
    await signOutCurrentSession();
    setAuthUser(null);
    clearOperationalCache();
    setIntendedTab(null);
    setSessionNotice('Signed out cleanly.');
    setActiveTab('login');
  }, [clearOperationalCache]);

  const handleIntervalChange = (ms: number) => {
    setRefreshIntervalMs(ms);
    localStorage.setItem(INTERVAL_STORAGE_KEY, String(ms));
  };

  const refreshAllData = useCallback(
    async (force = false) => {
      if (!authUser || !isStaffRole(authUser.role)) return;
      if (isRefreshingRef.current && !force) return;
      isRefreshingRef.current = true;
      try {
        const role = authUser.role;
        const tasks: Promise<void>[] = [];

        if (canRoleAccessTab(role, 'dashboard')) {
          tasks.push(
            fetchDashboardOverview()
              .then((res) => {
                setDashboardData(res);
                setIsDemoMode(Boolean(res.demo_mode));
              })
              .catch(() => {})
          );
        }
        if (canRoleAccessTab(role, 'energy')) {
          tasks.push(
            fetchEnergyIntelligence('daily')
              .then(setEnergyData)
              .catch(() => {})
          );
        }
        if (canRoleAccessTab(role, 'hygiene')) {
          tasks.push(
            fetchHygieneData()
              .then(setHygieneData)
              .catch(() => {})
          );
        }
        if (canRoleAccessTab(role, 'waste')) {
          tasks.push(
            fetchPackagingWaste()
              .then(setWasteData)
              .catch(() => {})
          );
        }
        if (canRoleAccessTab(role, 'alerts')) {
          tasks.push(
            fetchAlerts()
              .then((res) => {
                if (Array.isArray(res)) {
                  setUnreadAlertsCount(
                    res.filter((a: any) => a.status === 'NEW' || a.status === 'OPEN').length
                  );
                }
              })
              .catch(() => {})
          );
        }

        await Promise.allSettled(tasks);
      } finally {
        isRefreshingRef.current = false;
      }
    },
    [authUser]
  );

  useEffect(() => {
    if (!authUser || !isStaffRole(authUser.role)) return;
    refreshAllData(true);
    const timer = setInterval(() => {
      if (isDemoMode && authUser.role === 'plant_manager') {
        triggerSimulatedTick()
          .then(() => refreshAllData(false))
          .catch(() => {});
      } else {
        refreshAllData(false);
      }
    }, refreshIntervalMs);
    return () => clearInterval(timer);
  }, [authUser, isDemoMode, refreshIntervalMs, refreshAllData]);

  const handleToggleDemoMode = async (enabled: boolean) => {
    await toggleDemoMode(enabled);
    setIsDemoMode(enabled);
    await refreshAllData(true);
  };

  const handleTriggerIncident = async (scenario: string = 'general') => {
    await triggerPlantIncident(scenario);
    await refreshAllData(true);
    setActiveTab('alerts');
  };

  const handleResetPlant = async () => {
    await resetPlantSimulation();
    await refreshAllData(true);
  };

  const handleSimulateTick = async () => {
    await triggerSimulatedTick();
    await refreshAllData(true);
  };

  const authConfigMismatch = (() => {
    if (!authConfig) return null;
    const frontendMode = isSupabaseClientConfigured() ? 'SUPABASE_AUTH' : 'LOCAL_DEV_JWT';
    if (frontendMode !== authConfig.provider_mode) {
      return `Authentication mode mismatch: frontend is set to ${frontendMode} while backend is in ${authConfig.provider_mode}. Align VITE_SUPABASE_* and backend SUPABASE_* environment variables.`;
    }
    if ((authConfig.environment === 'production' || authConfig.environment === 'staging') && !authConfig.supabase_configured) {
      return `Backend is in ${authConfig.environment} mode without Supabase Auth configuration. Sign-in is unavailable until SUPABASE_* environment variables are configured.`;
    }
    return null;
  })();

  if (authLoading && !isTabPublic(activeTab)) {
    return (
      <div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-6">
        <LoadingState label="Verifying authenticated session..." />
      </div>
    );
  }

  if (
    activeTab === 'login' ||
    activeTab === 'register' ||
    activeTab === 'forgot-password' ||
    activeTab === 'reset-password'
  ) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-6"><LoadingState label="Loading authentication gateway..." /></div>}>
        <AuthPages
          mode={activeTab}
          authConfig={authConfig}
          sessionNotice={authConfigMismatch || sessionNotice}
          onClearNotice={() => setSessionNotice(null)}
          onAuthenticated={handleAuthenticated}
          onNavigate={handleNavigate}
        />
      </Suspense>
    );
  }

  if (!authUser && !isTabPublic(activeTab)) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-6"><LoadingState label="Loading sign-in gateway..." /></div>}>
        <AuthPages
          mode="login"
          authConfig={authConfig}
          sessionNotice={authConfigMismatch || sessionNotice || 'Please sign in to access protected operational modules.'}
          onClearNotice={() => setSessionNotice(null)}
          onAuthenticated={handleAuthenticated}
          onNavigate={handleNavigate}
        />
      </Suspense>
    );
  }

  if (activeTab === 'landing') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#F5F5F0] flex items-center justify-center p-6"><LoadingState label="Loading DairyGuard 360..." /></div>}>
        <LandingPage
          onNavigate={handleNavigate}
          dashboardData={dashboardData}
          authUser={authUser}
          onSignOut={handleSignOut}
        />
        {authUser && isStaffRole(authUser.role) && (
          <AIAssistantDrawer isOpen={isAIChatOpen} onClose={() => setIsAIChatOpen(false)} />
        )}
      </Suspense>
    );
  }

  const effectiveRole = getEffectiveViewRole(authUser, demoRolePreference);
  const roleAllowedHere = canRoleAccessTab(authUser?.role, activeTab);
  const fallbackTab = authUser ? DEFAULT_TAB_BY_ROLE[authUser.role] : 'landing';

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-[#17231F] flex flex-col">
      <Header
        authUser={authUser}
        currentRole={effectiveRole}
        onRoleChange={setDemoRolePreference}
        onOpenAIChat={() => setIsAIChatOpen(true)}
        onOpenAlerts={() => handleNavigate('alerts')}
        onOpenProfile={() => handleNavigate('profile')}
        onSignOut={handleSignOut}
        onNavigateLanding={() => handleNavigate('landing')}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        pageTitle={PAGE_TITLES[activeTab] || 'Operations'}
        unreadAlertsCount={unreadAlertsCount}
        lastUpdated={dashboardData?.last_updated || '--'}
        plantStatus={dashboardData?.plant_status || 'SYSTEM OPERATIONAL'}
      />

      {authUser?.role === 'plant_manager' && (
        <DemoControlBar
          isDemoMode={isDemoMode}
          demoControlsEnabled={dashboardData?.demo_controls_enabled ?? false}
          onToggleDemoMode={handleToggleDemoMode}
          onTriggerIncident={handleTriggerIncident}
          onResetPlant={handleResetPlant}
          onSimulateTick={handleSimulateTick}
        />
      )}

      <div className="flex-1 flex">
        <Sidebar
          activeTab={activeTab}
          onTabChange={handleNavigate}
          unreadAlertsCount={unreadAlertsCount}
          currentRole={effectiveRole}
          serverRole={authUser?.role || null}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full min-w-0">
          {!roleAllowedHere ? (
            <section className="dg-card p-8 max-w-xl mx-auto my-8 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-[#B63A3A]/10 border border-[#B63A3A]/30 text-xs font-mono font-semibold text-[#B63A3A]">
                <IconShield className="h-4 w-4" />
                <span>403 ACCESS RESTRICTED</span>
              </div>
              <h1 className="text-xl font-bold text-[#17231F]">
                Insufficient Role Permissions
              </h1>
              <p className="text-sm text-[#626C65] leading-relaxed">
                Your server-verified role (<strong>{authUser?.role_label}</strong>) is not authorized to view the{' '}
                <strong className="text-[#17231F]">{PAGE_TITLES[activeTab] || activeTab}</strong> module.
              </p>
              <button
                type="button"
                onClick={() => handleNavigate(fallbackTab)}
                className="px-4 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition"
              >
                Return to Authorized Workspace
              </button>
            </section>
          ) : (
            <Suspense fallback={<LoadingState label="Loading module..." />}>
              {activeTab === 'dashboard' && (
                <Dashboard
                  data={dashboardData}
                  onNavigate={handleNavigate}
                  onOpenAIChat={() => setIsAIChatOpen(true)}
                />
              )}
              {activeTab === 'equipment' && <EquipmentIntelligence />}
              {activeTab === 'energy' && <EnergyIntelligence data={energyData} />}
              {activeTab === 'hygiene' && (
                <HygieneCompliance data={hygieneData} onRefresh={() => refreshAllData(true)} />
              )}
              {activeTab === 'waste' && (
                <PackagingWaste data={wasteData} onNavigateConsumer={() => handleNavigate('consumer')} />
              )}
              {activeTab === 'digital-twin' && <DigitalTwin />}
              {activeTab === 'simulator' && <WhatIfSimulator />}
              {activeTab === 'insights' && <AIInsights />}
              {activeTab === 'swarmtwin' && <SwarmTwin />}
              {activeTab === 'alerts' && <AlertsCenter onTriggerIncident={handleTriggerIncident} />}
              {activeTab === 'consumer' && <ConsumerPortal authUser={authUser} />}
              {activeTab === 'reports' && <AnalyticsReports />}
              {activeTab === 'profile' && authUser && (
                <AuthProfilePage
                  user={authUser}
                  onUserUpdated={setAuthUser}
                  onSignOut={handleSignOut}
                  onNavigate={handleNavigate}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsPage
                  authUser={authUser}
                  currentRole={effectiveRole}
                  onRoleChange={setDemoRolePreference}
                  refreshIntervalMs={refreshIntervalMs}
                  onRefreshIntervalChange={handleIntervalChange}
                  isDemoMode={isDemoMode}
                  onToggleDemoMode={handleToggleDemoMode}
                  onNavigateLegal={(tab) => handleNavigate(tab)}
                />
              )}
              {activeTab === 'privacy' && <PrivacyPolicy onBack={() => handleNavigate(fallbackTab)} />}
              {activeTab === 'terms' && <TermsOfService onBack={() => handleNavigate(fallbackTab)} />}
            </Suspense>
          )}
        </main>
      </div>

      {authUser && isStaffRole(authUser.role) && (
        <Suspense fallback={null}>
          <AIAssistantDrawer isOpen={isAIChatOpen} onClose={() => setIsAIChatOpen(false)} />
          <OnboardingTour onNavigate={handleNavigate} activeTab={activeTab} />
        </Suspense>
      )}
    </div>
  );
}

export default App;

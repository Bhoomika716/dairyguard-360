import React, { useState, useEffect, useCallback } from 'react';
import type {
  AuthUser,
  DashboardOverview,
  EquipmentItem,
  DigitalTwinNode,
  PublicPlatformOverview,
} from '../types';
import {
  fetchPublicPlatformOverview,
  fetchEquipmentIntelligence,
  fetchDigitalTwinTelemetry,
  runSimulation,
} from '../services/api';
import { DEFAULT_TAB_BY_ROLE, canRoleAccessTab } from '../utils/rbac';
import { StatusBadge } from '../components/ui/Primitives';
import {
  IconArrowRight,
  IconMenu,
  IconClose,
  IconCheck,
  IconActivity,
  IconBolt,
  IconShield,
  IconRecycle,
  IconCpu,
  IconUsers,
} from '../components/ui/Icons';

interface LandingPageProps {
  onNavigate: (tabId: string) => void;
  dashboardData?: DashboardOverview | null;
  authUser?: AuthUser | null;
  onSignOut?: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  dashboardData: initialDashboard,
  authUser,
  onSignOut,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [publicOverview, setPublicOverview] = useState<PublicPlatformOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState<boolean>(!initialDashboard);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [twinNodes, setTwinNodes] = useState<DigitalTwinNode[]>([]);
  const [activeStageId, setActiveStageId] = useState<string>('production');

  // Interactive What-If preview state (enabled when authenticated with simulation rights)
  const [prodDelta, setProdDelta] = useState<number>(15);
  const [recoveryDelta, setRecoveryDelta] = useState<number>(10);
  const [simPreview, setSimPreview] = useState<any>(null);
  const [simLoading, setSimLoading] = useState<boolean>(false);

  const canInspectEquipment = canRoleAccessTab(authUser?.role, 'equipment');
  const canInspectTwin = canRoleAccessTab(authUser?.role, 'digital-twin');
  const canRunSim = canRoleAccessTab(authUser?.role, 'simulator');
  const defaultWorkspaceTab = authUser ? DEFAULT_TAB_BY_ROLE[authUser.role] : 'login';

  const loadPreviewTelemetry = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const pub = await fetchPublicPlatformOverview();
      setPublicOverview(pub);
    } catch (err: any) {
      setOverviewError(err?.message || 'Unable to connect to local telemetry API.');
    } finally {
      setOverviewLoading(false);
    }

    if (canInspectEquipment) {
      fetchEquipmentIntelligence().then(setEquipment).catch(() => {});
    } else {
      setEquipment([]);
    }
    if (canInspectTwin) {
      fetchDigitalTwinTelemetry()
        .then((res) => {
          if (res?.nodes) {
            setTwinNodes(res.nodes);
            if (res.nodes.length > 0) setActiveStageId(res.nodes[0].id);
          }
        })
        .catch(() => {});
    } else {
      setTwinNodes([]);
    }
  }, [canInspectEquipment, canInspectTwin]);

  useEffect(() => {
    let active = true;
    fetchPublicPlatformOverview()
      .then((pub) => {
        if (active) {
          setPublicOverview(pub);
          setOverviewError(null);
        }
      })
      .catch((err: any) => {
        if (active) {
          setOverviewError(err?.message || 'Unable to connect to local telemetry API.');
        }
      })
      .finally(() => {
        if (active) setOverviewLoading(false);
      });

    if (canInspectEquipment) {
      fetchEquipmentIntelligence()
        .then((res) => {
          if (active) setEquipment(res);
        })
        .catch(() => {});
    }
    if (canInspectTwin) {
      fetchDigitalTwinTelemetry()
        .then((res) => {
          if (active && res?.nodes) {
            setTwinNodes(res.nodes);
            if (res.nodes.length > 0) setActiveStageId(res.nodes[0].id);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [canInspectEquipment, canInspectTwin]);

  useEffect(() => {
    if (!canRunSim) {
      return;
    }
    let active = true;
    runSimulation({
      production_volume_change_pct: prodDelta,
      cleaning_frequency_change: 0,
      energy_efficiency_change_pct: 0,
      packaging_recovery_change_pct: recoveryDelta,
      recycling_rate_change_pct: 5,
    })
      .then((res) => {
        if (active) setSimPreview(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSimLoading(false);
      });
    return () => {
      active = false;
    };
  }, [prodDelta, recoveryDelta, canRunSim]);

  const visibleEquipment = canInspectEquipment ? equipment : [];
  const visibleTwinNodes = canInspectTwin ? twinNodes : [];
  const visibleSimPreview = canRunSim ? simPreview : null;

  const previewHealth = initialDashboard?.plant_health?.overall_health ?? publicOverview?.metrics?.plant_health;
  const previewEnergyValue =
    initialDashboard?.kpis?.energy_consumption?.value ??
    (publicOverview ? `${publicOverview.metrics.energy_kwh.toFixed(1)} kWh` : null);
  const previewEnergyIntensity =
    initialDashboard?.kpis?.energy_efficiency?.value ??
    (publicOverview ? `${publicOverview.metrics.energy_intensity_kwh_l.toFixed(4)} kWh/L` : '--');
  const previewHygiene =
    initialDashboard?.kpis?.hygiene_compliance?.value ??
    (publicOverview ? `${publicOverview.metrics.hygiene_compliance_pct.toFixed(1)}%` : null);
  const previewRecovery =
    initialDashboard?.kpis?.packaging_recovery?.value ??
    (publicOverview ? `${publicOverview.metrics.packaging_recovery_pct.toFixed(1)}%` : null);
  const previewStatus = initialDashboard?.plant_status ?? publicOverview?.plant_status ?? null;

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const navigatePublicNavTarget = (tabId: string, sectionId: string) => {
    setMobileMenuOpen(false);
    if (authUser && canRoleAccessTab(authUser.role, tabId)) {
      onNavigate(tabId);
      return;
    }
    scrollToSection(sectionId);
  };

  const canShowStaffLandingAction = (tabId: string) =>
    !authUser || canRoleAccessTab(authUser.role, tabId);

  const activeStage = visibleTwinNodes.find((n) => n.id === activeStageId) || visibleTwinNodes[0];

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-[#17231F]">
      {/* Restrained Top Marketing Navigation */}
      <header className="sticky top-0 z-40 bg-[#FAFAF7]/95 backdrop-blur-sm border-b border-[#DCE1DA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-8 w-8 rounded-lg bg-[#176B50] text-white font-heading font-bold text-xs flex items-center justify-center">
              DG
            </div>
            <div>
              <span className="font-heading font-bold text-base tracking-tight text-[#17231F]">
                DairyGuard 360
              </span>
              <span className="hidden sm:inline-block ml-2 font-mono text-[11px] text-[#626C65]">
                PLANT-IND-01
              </span>
            </div>
          </div>

          <nav aria-label="Landing page navigation" className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#626C65]">
            <button type="button" onClick={() => scrollToSection('platform')} className="hover:text-[#17231F] transition">
              Platform
            </button>
            <button type="button" onClick={() => navigatePublicNavTarget('digital-twin', 'digital-twin')} className="hover:text-[#17231F] transition">
              Digital Twin
            </button>
            <button type="button" onClick={() => navigatePublicNavTarget('swarmtwin', 'swarmtwin')} className="hover:text-[#17231F] transition">
              SwarmTwin AI
            </button>
            <button type="button" onClick={() => scrollToSection('sustainability')} className="hover:text-[#17231F] transition">
              Sustainability
            </button>
            <button type="button" onClick={() => onNavigate('consumer')} className="hover:text-[#17231F] transition">
              Consumer Portal
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {authUser ? (
              <>
                <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#DCE1DA] bg-[#ECEEE9] text-xs font-medium text-[#17231F]">
                  <span>{authUser.full_name}</span>
                  <span className="text-[#176B50] font-mono text-[10px]">({authUser.role_label})</span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate(defaultWorkspaceTab)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition"
                >
                  <span>Open Workspace</span>
                  <IconArrowRight className="h-3.5 w-3.5" />
                </button>
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="hidden sm:inline-flex px-3 py-2 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F] transition"
                  >
                    Sign Out
                  </button>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="hidden sm:inline-flex px-3.5 py-2 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F] transition"
                >
                  Consumer Sign Up
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition"
                >
                  <span>Sign In</span>
                  <IconArrowRight className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden p-2 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] text-[#17231F]"
            >
              {mobileMenuOpen ? <IconClose className="h-4 w-4" /> : <IconMenu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#DCE1DA] bg-[#FAFAF7] px-4 py-4 space-y-2">
            <button
              type="button"
              onClick={() => scrollToSection('platform')}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#17231F] hover:bg-[#ECEEE9]"
            >
              Platform
            </button>
            <button
              type="button"
              onClick={() => navigatePublicNavTarget('digital-twin', 'digital-twin')}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#17231F] hover:bg-[#ECEEE9]"
            >
              Digital Twin
            </button>
            <button
              type="button"
              onClick={() => navigatePublicNavTarget('swarmtwin', 'swarmtwin')}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#17231F] hover:bg-[#ECEEE9]"
            >
              SwarmTwin AI
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('sustainability')}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#17231F] hover:bg-[#ECEEE9]"
            >
              Sustainability
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigate('consumer');
              }}
              className="block w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-[#17231F] hover:bg-[#ECEEE9]"
            >
              Consumer Portal
            </button>
            {authUser ? (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate(defaultWorkspaceTab);
                }}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#176B50] text-white text-sm font-semibold"
              >
                <span>Open My Workspace ({authUser.role_label})</span>
                <IconArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('login');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#176B50] text-white text-sm font-semibold"
                >
                  <span>Sign In</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('register');
                  }}
                  className="inline-flex items-center justify-center px-3 py-2.5 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] text-[#17231F] text-sm font-semibold"
                >
                  <span>Register</span>
                </button>
              </div>
            )}
          </div>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-16 lg:pt-20 lg:pb-24 space-y-12">
          <div className="max-w-3xl space-y-5">
            <p className="font-mono text-xs font-medium uppercase tracking-[0.14em] text-[#176B50]">
              INDUSTRIAL INTELLIGENCE FOR DAIRY MANUFACTURING
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-[#17231F] leading-[1.08]">
              The intelligent operating system for sustainable dairy manufacturing.
            </h1>
            <p className="text-base sm:text-lg text-[#626C65] leading-relaxed max-w-2xl">
              Monitor plant operations, detect anomalies, simulate decisions and optimize sustainability through AI-powered intelligence and digital twin technology.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {authUser ? (
                <button
                  type="button"
                  onClick={() => onNavigate(defaultWorkspaceTab)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition"
                >
                  <span>Open {authUser.role_label} Workspace</span>
                  <IconArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('login')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition"
                  >
                    <span>Sign In to Platform</span>
                    <IconArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('register')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-[#17231F] text-sm font-semibold transition"
                  >
                    <span>Create Consumer Account</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => onNavigate(authUser ? 'consumer' : 'digital-twin')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-[#17231F] text-sm font-semibold transition"
              >
                <span>{authUser ? 'Consumer Return Portal' : 'Explore Digital Twin'}</span>
              </button>
            </div>
            <p className="text-xs font-mono text-[#626C65]">
              Intelligent Dairy Operations. Safer Decisions. Sustainable Future.
            </p>
          </div>

          {/* Authentic Live Product Preview */}
          <div className="dg-card overflow-hidden">
            <div className="bg-[#ECEEE9] border-b border-[#DCE1DA] px-5 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold text-[#17231F]">
                  Alpha Dairy Plant, Sector 4 (PLANT-IND-01)
                </span>
                <span className="text-xs text-[#626C65] hidden sm:inline">
                  Bengaluru Industrial Hub, India
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#14241E] text-[#F5F5F0] font-mono text-[10px] uppercase tracking-wider">
                  Demonstration Environment: Simulated Telemetry
                </span>
                {previewStatus && <StatusBadge label={previewStatus} />}
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-6 bg-[#FAFAF7]">
              {overviewError && !publicOverview && !initialDashboard ? (
                <div
                  role="alert"
                  className="p-4 rounded-lg bg-[#B63A3A]/10 border border-[#B63A3A]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-[#B63A3A] uppercase font-mono">
                      Telemetry Backend Unavailable
                    </div>
                    <p className="text-xs text-[#17231F]">{overviewError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={loadPreviewTelemetry}
                    className="shrink-0 px-3.5 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition"
                  >
                    Retry Telemetry Sync
                  </button>
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1.5 min-h-[104px]">
                  <div className="text-xs font-mono uppercase text-[#626C65]">Plant Health Score</div>
                  {typeof previewHealth === 'number' ? (
                    <div className="text-2xl font-bold font-mono text-[#17231F]">
                      {previewHealth}/100
                    </div>
                  ) : overviewLoading ? (
                    <div className="h-8 w-24 rounded bg-[#DCE1DA] animate-pulse" aria-label="Loading plant health score" />
                  ) : (
                    <div className="text-2xl font-bold font-mono text-[#626C65]">Unavailable</div>
                  )}
                  <div className="text-xs text-[#626C65]">Composite index from live simulation DB</div>
                </div>
                <div className="p-4 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1.5 min-h-[104px]">
                  <div className="text-xs font-mono uppercase text-[#626C65]">Energy Consumption</div>
                  {previewEnergyValue ? (
                    <div className="text-2xl font-bold font-mono text-[#17231F]">
                      {previewEnergyValue}
                    </div>
                  ) : overviewLoading ? (
                    <div className="h-8 w-28 rounded bg-[#DCE1DA] animate-pulse" aria-label="Loading energy consumption" />
                  ) : (
                    <div className="text-2xl font-bold font-mono text-[#626C65]">Unavailable</div>
                  )}
                  <div className="text-xs text-[#626C65]">
                    Intensity: {previewEnergyIntensity}
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1.5 min-h-[104px]">
                  <div className="text-xs font-mono uppercase text-[#626C65]">Hygiene Compliance</div>
                  {previewHygiene ? (
                    <div className="text-2xl font-bold font-mono text-[#17231F]">
                      {previewHygiene}
                    </div>
                  ) : overviewLoading ? (
                    <div className="h-8 w-20 rounded bg-[#DCE1DA] animate-pulse" aria-label="Loading hygiene compliance" />
                  ) : (
                    <div className="text-2xl font-bold font-mono text-[#626C65]">Unavailable</div>
                  )}
                  <div className="text-xs text-[#626C65]">Across 5 monitored plant zones</div>
                </div>
                <div className="p-4 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1.5 min-h-[104px]">
                  <div className="text-xs font-mono uppercase text-[#626C65]">Packaging Recovery</div>
                  {previewRecovery ? (
                    <div className="text-2xl font-bold font-mono text-[#17231F]">
                      {previewRecovery}
                    </div>
                  ) : overviewLoading ? (
                    <div className="h-8 w-20 rounded bg-[#DCE1DA] animate-pulse" aria-label="Loading packaging recovery" />
                  ) : (
                    <div className="text-2xl font-bold font-mono text-[#626C65]">Unavailable</div>
                  )}
                  <div className="text-xs text-[#626C65]">Across 4 Bengaluru collection hubs</div>
                </div>
              </div>

              {initialDashboard?.ai_summary ? (
                <div className="p-4 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-h-[82px]">
                  <div className="space-y-1">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#176B50] font-semibold">
                      Live Operational Summary
                    </div>
                    <p className="text-sm text-[#17231F] leading-relaxed">{initialDashboard.ai_summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(authUser ? defaultWorkspaceTab : 'dashboard')}
                    className="shrink-0 px-3.5 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition"
                  >
                    {authUser?.role === 'consumer' ? 'Open Consumer Portal' : 'Open Command Center'}
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-h-[82px]">
                  <div className="space-y-1">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#176B50] font-semibold">
                      Role-Based Operational Intelligence
                    </div>
                    <p className="text-sm text-[#17231F] leading-relaxed">
                      {authUser
                        ? `Authenticated as ${authUser.full_name} (${authUser.role_label}). Open your authorized operational workspace to inspect real-time metrics.`
                        : 'Public aggregate snapshot shown above. Sign in with an authorized plant role to inspect machine telemetry, AI root-cause diagnostics, and alerts, or create a Consumer account for circular packaging tracking.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(authUser ? defaultWorkspaceTab : 'login')}
                    className="shrink-0 px-3.5 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition"
                  >
                    {authUser ? 'Open My Workspace' : 'Sign In'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Section: One plant. Complete visibility. */}
        <section id="platform" className="border-t border-[#DCE1DA] bg-[#ECEEE9]/55 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-[#176B50] font-medium">
                Unified Plant Intelligence
              </p>
              <h2 className="text-3xl font-bold text-[#17231F] tracking-tight">
                One plant. Complete visibility.
              </h2>
              <p className="text-base text-[#626C65] leading-relaxed">
                DairyGuard 360 correlates equipment telemetry, electrical intensity, sanitation audits, production throughput, and packaging recovery into a single operational model so teams can trace cause and effect across departments.
              </p>
            </div>

            <div className="dg-card p-6 sm:p-8">
              <div className="grid lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-7">
                  <svg
                    viewBox="0 0 640 300"
                    className="w-full h-auto"
                    role="img"
                    aria-label="System connection diagram linking equipment, energy, hygiene, production, and waste management into DairyGuard 360"
                  >
                    <rect x="210" y="105" width="220" height="90" rx="10" fill="#14241E" />
                    <text x="320" y="143" textAnchor="middle" fill="#FAFAF7" fontSize="14" fontWeight="700" fontFamily="Manrope, sans-serif">
                      DairyGuard 360 Core
                    </text>
                    <text x="320" y="165" textAnchor="middle" fill="#DCE1DA" fontSize="11" fontFamily="IBM Plex Mono, monospace">
                      Correlated Telemetry Engine
                    </text>

                    {/* Connecting lines */}
                    <line x1="150" y1="55" x2="225" y2="120" stroke="#176B50" strokeWidth="1.5" />
                    <line x1="490" y1="55" x2="415" y2="120" stroke="#176B50" strokeWidth="1.5" />
                    <line x1="150" y1="245" x2="225" y2="180" stroke="#176B50" strokeWidth="1.5" />
                    <line x1="490" y1="245" x2="415" y2="180" stroke="#176B50" strokeWidth="1.5" />
                    <line x1="320" y1="45" x2="320" y2="105" stroke="#176B50" strokeWidth="1.5" />

                    {/* Top Center: Production */}
                    <rect x="240" y="10" width="160" height="42" rx="8" fill="#FAFAF7" stroke="#DCE1DA" />
                    <text x="320" y="36" textAnchor="middle" fill="#17231F" fontSize="12" fontWeight="600">
                      Production (50,000 L/d)
                    </text>

                    {/* Top Left: Equipment */}
                    <rect x="20" y="30" width="150" height="48" rx="8" fill="#FAFAF7" stroke="#DCE1DA" />
                    <text x="95" y="59" textAnchor="middle" fill="#17231F" fontSize="12" fontWeight="600">
                      6 Monitored Machines
                    </text>

                    {/* Top Right: Energy */}
                    <rect x="470" y="30" width="150" height="48" rx="8" fill="#FAFAF7" stroke="#DCE1DA" />
                    <text x="545" y="59" textAnchor="middle" fill="#17231F" fontSize="12" fontWeight="600">
                      Energy &amp; Anomaly ML
                    </text>

                    {/* Bottom Left: Hygiene */}
                    <rect x="20" y="220" width="150" height="48" rx="8" fill="#FAFAF7" stroke="#DCE1DA" />
                    <text x="95" y="249" textAnchor="middle" fill="#17231F" fontSize="12" fontWeight="600">
                      5 Hygiene Zones
                    </text>

                    {/* Bottom Right: Packaging */}
                    <rect x="470" y="220" width="150" height="48" rx="8" fill="#FAFAF7" stroke="#DCE1DA" />
                    <text x="545" y="249" textAnchor="middle" fill="#17231F" fontSize="12" fontWeight="600">
                      4 Recovery Hubs
                    </text>
                  </svg>
                </div>

                <div className="lg:col-span-5 space-y-4">
                  <h3 className="text-lg font-bold text-[#17231F]">
                    Five operational questions answered in one place
                  </h3>
                  <ul className="space-y-2.5 text-sm text-[#626C65]">
                    {[
                      '1. What is happening right now across equipment, energy, hygiene, and waste?',
                      '2. Why did an anomaly or compliance drop occur?',
                      '3. What could happen next under higher throughput or load shedding?',
                      '4. Which corrective action satisfies food safety and equipment limits?',
                      '5. What estimated energy, cost, and carbon impact will that action have?',
                    ].map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <IconCheck className="h-4 w-4 text-[#176B50] shrink-0 mt-0.5" />
                        <span className="text-[#17231F]">{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section: Understand every operation. */}
        <section className="py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="font-mono text-xs uppercase tracking-wider text-[#176B50] font-medium">
                  Equipment &amp; Energy Telemetry
                </p>
                <h2 className="text-3xl font-bold text-[#17231F] tracking-tight">
                  Understand every operation.
                </h2>
                <p className="text-base text-[#626C65]">
                  Compare live power draw against machine baselines and catch multivariate deviations with Isolation Forest anomaly detection.
                </p>
              </div>
              {canShowStaffLandingAction('equipment') && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('equipment')}
                    className="px-4 py-2 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F] transition"
                  >
                    Open Equipment Intelligence
                  </button>
                  {canShowStaffLandingAction('energy') && (
                    <button
                      type="button"
                      onClick={() => onNavigate('energy')}
                      className="px-4 py-2 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F] transition"
                    >
                      Open Energy Intelligence
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="dg-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] text-xs font-mono uppercase text-[#626C65]">
                    <tr>
                      <th className="py-3 px-4">Equipment Unit</th>
                      <th className="py-3 px-4">Zone</th>
                      <th className="py-3 px-4">Current kW</th>
                      <th className="py-3 px-4">Baseline kW</th>
                      <th className="py-3 px-4">Health</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE1DA]">
                    {visibleEquipment.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-sm text-[#626C65]">
                          {canInspectEquipment
                            ? 'Connecting to live plant equipment telemetry...'
                            : 'Sign in as Plant Manager or Maintenance Manager to inspect live equipment power telemetry.'}
                        </td>
                      </tr>
                    ) : (
                      visibleEquipment.map((eq) => (
                        <tr key={eq.id} className="hover:bg-[#ECEEE9]/50 transition">
                          <td className="py-3 px-4 font-semibold text-[#17231F]">
                            {eq.name}{' '}
                            <span className="font-mono text-xs font-normal text-[#626C65]">
                              ({eq.code})
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[#626C65]">{eq.zone}</td>
                          <td className="py-3 px-4 font-mono text-[#17231F]">{eq.current_kw} kW</td>
                          <td className="py-3 px-4 font-mono text-[#626C65]">{eq.normal_kw} kW</td>
                          <td className="py-3 px-4 font-mono text-[#17231F]">{eq.health_score}/100</td>
                          <td className="py-3 px-4">
                            <StatusBadge label={eq.operating_state} />
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* Section: See your plant digitally. */}
        <section id="digital-twin" className="border-t border-[#DCE1DA] bg-[#14241E] text-[#F5F5F0] py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="font-mono text-xs uppercase tracking-wider text-[#95C7B3]">
                  Nine-Stage Industrial Process
                </p>
                <h2 className="text-3xl font-bold text-[#FAFAF7] tracking-tight">
                  See your plant digitally.
                </h2>
                <p className="text-base text-[#C6D1CC]">
                  Inspect every stage from raw milk intake and pasteurization to cold storage, fleet distribution, and polymer recovery.
                </p>
              </div>
              {canShowStaffLandingAction('digital-twin') && (
                <button
                  type="button"
                  onClick={() => onNavigate('digital-twin')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition shrink-0"
                >
                  <IconCpu className="h-4 w-4" />
                  <span>Open Full Digital Twin</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-9 gap-2.5">
              {visibleTwinNodes.map((node, index) => {
                const selected = activeStage?.id === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setActiveStageId(node.id)}
                    className={`p-3 rounded-lg border text-left transition ${
                      selected
                        ? 'bg-[#176B50] border-[#95C7B3] text-white'
                        : 'bg-[#1C3028] border-[#2C473C] text-[#DCE1DA] hover:border-[#4F7867]'
                    }`}
                  >
                    <div className="font-mono text-[10px] opacity-80">0{index + 1}</div>
                    <div className="text-xs font-semibold mt-1 leading-snug">{node.title}</div>
                    <div className="font-mono text-[10px] mt-2 uppercase opacity-90">{node.status}</div>
                  </button>
                );
              })}
            </div>

            {activeStage && (
              <div className="p-5 rounded-xl bg-[#1C3028] border border-[#2C473C] grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-center">
                <div className="lg:col-span-2">
                  <div className="font-mono text-[11px] uppercase text-[#95C7B3]">
                    Selected Pipeline Stage (Simulated Telemetry)
                  </div>
                  <div className="text-lg font-bold text-white mt-0.5">{activeStage.title}</div>
                </div>
                <div className="lg:col-span-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Object.entries(activeStage.telemetry).map(([k, v]) => (
                    <div key={k} className="p-2.5 rounded-lg bg-[#14241E] border border-[#2C473C]">
                      <div className="text-[10px] font-mono uppercase text-[#9CB0A7]">{k}</div>
                      <div className="text-sm font-mono font-semibold text-white mt-0.5">{v}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Section: Make better decisions before taking action. */}
        <section className="py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="font-mono text-xs uppercase tracking-wider text-[#176B50] font-medium">
                What-If Sustainability Simulator
              </p>
              <h2 className="text-3xl font-bold text-[#17231F] tracking-tight">
                Make better decisions before taking action.
              </h2>
              <p className="text-base text-[#626C65] leading-relaxed">
                Test changes to production volume and packaging recovery targets in real time against the simulation model before adjusting factory schedules.
              </p>
              {canShowStaffLandingAction('simulator') && (
                <button
                  type="button"
                  onClick={() => onNavigate('simulator')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-sm font-semibold text-[#17231F] transition"
                >
                  <span>Open Full What-If Simulator</span>
                  <IconArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="lg:col-span-7 dg-card p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[#DCE1DA] pb-3">
                <span className="font-semibold text-sm text-[#17231F]">
                  Interactive Parameter Preview
                </span>
                <span className="px-2 py-0.5 rounded bg-[#ECEEE9] border border-[#DCE1DA] font-mono text-[11px] text-[#626C65]">
                  Simulated Estimate
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="landing-prod-slider" className="font-medium text-[#17231F]">
                      Production Volume Change
                    </label>
                    <span className="font-mono font-semibold text-[#176B50]">
                      {prodDelta >= 0 ? `+${prodDelta}%` : `${prodDelta}%`}
                    </span>
                  </div>
                  <input
                    id="landing-prod-slider"
                    type="range"
                    min={-20}
                    max={40}
                    step={5}
                    value={prodDelta}
                    onChange={(e) => setProdDelta(Number(e.target.value))}
                    className="w-full accent-[#176B50]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <label htmlFor="landing-rec-slider" className="font-medium text-[#17231F]">
                      Packaging Recovery Change
                    </label>
                    <span className="font-mono font-semibold text-[#176B50]">
                      {recoveryDelta >= 0 ? `+${recoveryDelta}%` : `${recoveryDelta}%`}
                    </span>
                  </div>
                  <input
                    id="landing-rec-slider"
                    type="range"
                    min={-15}
                    max={35}
                    step={5}
                    value={recoveryDelta}
                    onChange={(e) => setRecoveryDelta(Number(e.target.value))}
                    className="w-full accent-[#176B50]"
                  />
                </div>
              </div>

              {visibleSimPreview ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                    <div className="text-[11px] font-mono text-[#626C65]">Energy Delta</div>
                    <div className="text-base font-bold font-mono text-[#17231F] mt-0.5">
                      {visibleSimPreview.predicted_energy_kwh_pct > 0 ? `+${visibleSimPreview.predicted_energy_kwh_pct}%` : `${visibleSimPreview.predicted_energy_kwh_pct}%`}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                    <div className="text-[11px] font-mono text-[#626C65]">Recovery Rate</div>
                    <div className="text-base font-bold font-mono text-[#17231F] mt-0.5">
                      {visibleSimPreview.simulated_metrics?.recovery_rate_pct}%
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                    <div className="text-[11px] font-mono text-[#626C65]">Carbon Delta</div>
                    <div className="text-base font-bold font-mono text-[#17231F] mt-0.5">
                      {visibleSimPreview.predicted_carbon_impact_pct > 0 ? `+${visibleSimPreview.predicted_carbon_impact_pct}%` : `${visibleSimPreview.predicted_carbon_impact_pct}%`}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                    <div className="text-[11px] font-mono text-[#626C65]">Score Shift</div>
                    <div className="text-base font-bold font-mono text-[#176B50] mt-0.5">
                      {visibleSimPreview.predicted_sustainability_score_change >= 0
                        ? `+${visibleSimPreview.predicted_sustainability_score_change}`
                        : visibleSimPreview.predicted_sustainability_score_change}{' '}
                      pts
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#626C65]">
                  {simLoading
                    ? 'Calculating simulated estimate...'
                    : 'Sign in as Plant Manager or Sustainability Manager to execute live simulation forecasts against the backend.'}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Section: Four perspectives. One informed decision. */}
        <section id="swarmtwin" className="border-t border-[#DCE1DA] bg-[#ECEEE9]/55 py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                <p className="font-mono text-xs uppercase tracking-wider text-[#176B50] font-medium">
                  SwarmTwin AI Decision Support
                </p>
                <h2 className="text-3xl font-bold text-[#17231F] tracking-tight">
                  Four perspectives. One informed decision.
                </h2>
                <p className="text-base text-[#626C65]">
                  During peak demand or equipment stress, four operational agents propose interventions that are verified deterministically against thermal and food safety constraints before ranking.
                </p>
              </div>
              {canShowStaffLandingAction('swarmtwin') && (
                <button
                  type="button"
                  onClick={() => onNavigate('swarmtwin')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition shrink-0"
                >
                  <IconUsers className="h-4 w-4" />
                  <span>Open SwarmTwin AI</span>
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  role: 'Hygiene Officer',
                  weight: '40% Default Weight',
                  icon: IconShield,
                  desc: 'Enforces raw milk storage limits (up to 4.0 C) and HTST pasteurization hold temperatures (at least 72.0 C).',
                },
                {
                  role: 'Equipment Engineer',
                  weight: '30% Default Weight',
                  icon: IconActivity,
                  desc: 'Prevents compressor head pressure trips and CIP wash pump cavitation during active sanitation.',
                },
                {
                  role: 'Energy Manager',
                  weight: '20% Default Weight',
                  icon: IconBolt,
                  desc: 'Identifies peak demand reduction opportunities across chillers, CIP heaters, and auxiliary lines.',
                },
                {
                  role: 'Sustainability Manager',
                  weight: '10% Default Weight',
                  icon: IconRecycle,
                  desc: 'Balances carbon avoidance estimates, operational continuity, and multi-objective utility.',
                },
              ].map((agent) => {
                const Icon = agent.icon;
                return (
                  <div key={agent.role} className="dg-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="p-2 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] text-[#176B50]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-mono text-[11px] text-[#626C65]">{agent.weight}</span>
                    </div>
                    <h3 className="text-base font-bold text-[#17231F]">{agent.role}</h3>
                    <p className="text-sm text-[#626C65] leading-relaxed">{agent.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section: Sustainability beyond the factory. */}
        <section id="sustainability" className="py-16 lg:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 dg-card p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="max-w-2xl space-y-3">
              <p className="font-mono text-xs uppercase tracking-wider text-[#176B50] font-medium">
                Circular Packaging &amp; Recovery
              </p>
              <h2 className="text-3xl font-bold text-[#17231F] tracking-tight">
                Sustainability beyond the factory.
              </h2>
              <p className="text-base text-[#626C65] leading-relaxed">
                Track LDPE pouch and HDPE bottle recovery across Yelahanka Hub, Hebbal Center, Whitefield Hub, and Malleswaram Station, while allowing consumers to log packaging returns and view estimated CO2e savings.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              {canShowStaffLandingAction('waste') && (
                <button
                  type="button"
                  onClick={() => onNavigate('waste')}
                  className="px-4 py-2.5 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] hover:bg-[#ECEEE9] text-sm font-semibold text-[#17231F] transition"
                >
                  Packaging &amp; Waste
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('consumer')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition"
              >
                <span>Open Consumer Portal</span>
                <IconArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Final CTA Section */}
        <section className="border-t border-[#DCE1DA] bg-[#ECEEE9] py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-5">
            <h2 className="text-3xl sm:text-4xl font-bold text-[#17231F] tracking-tight">
              A smarter plant starts with a clearer picture.
            </h2>
            <p className="text-base text-[#626C65]">
              Explore the operational dashboard, run simulated incident workflows, and inspect physics-verified decision support locally.
            </p>
            <div>
              <button
                type="button"
                onClick={() => onNavigate(authUser ? defaultWorkspaceTab : 'dashboard')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition"
              >
                <span>{authUser?.role === 'consumer' ? 'Open Consumer Portal' : 'Launch Live Dashboard'}</span>
                <IconArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#DCE1DA] bg-[#FAFAF7] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="font-heading font-bold text-base text-[#17231F]">DairyGuard 360</div>
              <p className="text-xs text-[#626C65] mt-0.5">
                Demonstration Plant: Alpha Dairy Plant, Sector 4 (PLANT-IND-01), Bengaluru Industrial Hub, India.
              </p>
            </div>
            <div className="flex flex-wrap gap-5 text-xs font-medium text-[#626C65]">
              <button type="button" onClick={() => scrollToSection('platform')} className="hover:text-[#17231F]">
                Platform
              </button>
              <button type="button" onClick={() => navigatePublicNavTarget('digital-twin', 'digital-twin')} className="hover:text-[#17231F]">
                Digital Twin
              </button>
              <button type="button" onClick={() => navigatePublicNavTarget('swarmtwin', 'swarmtwin')} className="hover:text-[#17231F]">
                SwarmTwin AI
              </button>
              <button type="button" onClick={() => scrollToSection('sustainability')} className="hover:text-[#17231F]">
                Sustainability
              </button>
              <button type="button" onClick={() => onNavigate('consumer')} className="hover:text-[#17231F]">
                Consumer Portal
              </button>
              <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-[#17231F]">
                Privacy Policy
              </button>
              <button type="button" onClick={() => onNavigate('terms')} className="hover:text-[#17231F]">
                Terms of Service
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#DCE1DA] text-xs text-[#626C65] leading-relaxed">
            Demonstration Environment Disclosure: Telemetry, equipment health scores, carbon avoidance figures, and simulation outputs shown in DairyGuard 360 are simulated for operational demonstration and decision-support evaluation. They do not represent certified regulatory audits or control live physical equipment.
          </div>
        </div>
      </footer>
    </div>
  );
};

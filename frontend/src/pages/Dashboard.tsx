import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, AreaChart, Area } from 'recharts';
import type { DashboardOverview, KPICardData, RiskItem, OpportunityItem } from '../types';
import { fetchDashboardOverview, fetchRisksAndOpportunities } from '../services/api';
import { HelpTooltip, StatusLegend } from '../components/ui/Tooltip';
import { PageHeader, StatusBadge, LoadingState, ErrorState } from '../components/ui/Primitives';
import { IconArrowRight, IconClose } from '../components/ui/Icons';

interface DashboardProps {
  data?: DashboardOverview | null;
  onNavigate: (tabId: string) => void;
  onOpenAIChat: () => void;
}

const KPI_META: Record<string, { description: string; nav: string; helpText: string }> = {
  energy_consumption: {
    description: 'Total electricity draw in the latest plant interval.',
    nav: 'energy',
    helpText: 'Measured electrical energy in kWh across plant equipment in the latest simulated reading.',
  },
  energy_efficiency: {
    description: 'Electricity consumed per litre of dairy product.',
    nav: 'energy',
    helpText: 'Energy intensity (kWh/L). Baseline target is 0.0017 kWh/L; lower values indicate higher efficiency.',
  },
  hygiene_compliance: {
    description: 'Sanitation check pass rate across monitored zones.',
    nav: 'hygiene',
    helpText: 'Calculated from recorded sanitation inspections and checklists. Simulated demonstration metric.',
  },
  packaging_recovery: {
    description: 'Share of daily collection target recovered across 4 hubs.',
    nav: 'waste',
    helpText: 'Total packaging collected today divided by total daily collection center targets (target 85%).',
  },
  sustainability_score: {
    description: 'Composite energy, hygiene, and waste index.',
    nav: 'reports',
    helpText: 'Simulated composite score combining energy, hygiene, and circular packaging performance.',
  },
  carbon_impact: {
    description: 'Modeled CO2e footprint from simulated operations.',
    nav: 'reports',
    helpText: 'Simulated estimate derived from operational energy demand; not a verified carbon audit.',
  },
};

export const Dashboard: React.FC<DashboardProps> = ({ data: initialData, onNavigate, onOpenAIChat }) => {
  const [fetchedData, setFetchedData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [selectedRisk, setSelectedRisk] = useState<RiskItem | null>(null);

  const data = initialData ?? fetchedData;

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setError(null);
      const [dash, ro] = await Promise.all([
        fetchDashboardOverview(),
        fetchRisksAndOpportunities().catch(() => ({ top_risks: [], top_opportunities: [] })),
      ]);
      setFetchedData(dash);
      if (ro?.top_risks) setRisks(ro.top_risks);
      if (ro?.top_opportunities) setOpportunities(ro.top_opportunities);
    } catch (err: any) {
      setError(err?.message || 'Could not reach the local DairyGuard backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchRisksAndOpportunities()
      .then((ro) => {
        if (cancelled) return;
        if (ro?.top_risks) setRisks(ro.top_risks);
        if (ro?.top_opportunities) setOpportunities(ro.top_opportunities);
      })
      .catch(() => { });

    if (!initialData) {
      fetchDashboardOverview()
        .then((dash) => {
          if (!cancelled) {
            setFetchedData(dash);
            setError(null);
          }
        })
        .catch((err: any) => {
          if (!cancelled) {
            setError(err?.message || 'Could not reach the local DairyGuard backend.');
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [initialData]);

  useEffect(() => {
    if (!selectedRisk) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRisk(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRisk]);

  if (loading && !data) return <LoadingState label="Loading Executive Dashboard telemetry..." />;
  if (error && !data) {
    return (
      <ErrorState
        title="Executive Dashboard Unavailable"
        message={error}
        onRetry={loadDashboard}
      />
    );
  }
  if (!data) return <LoadingState label="Waiting for dashboard telemetry..." />;

  const kpiList = Object.entries(data.kpis);
  const health = data.plant_health || {
    overall_health: 89,
    energy_health: 82,
    hygiene_health: 94.8,
    production_health: 88,
    waste_health: 78.2,
    alert_health: 85,
  };

  const isIncident = data.plant_status?.includes('INCIDENT');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Operations Dashboard"
        subtitle="Real-time overview of plant health, energy intensity, hygiene compliance, circular packaging recovery, and active incidents."
        badge="SIMULATED TELEMETRY"
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge label={data.plant_status} />
            <button
              type="button"
              onClick={onOpenAIChat}
              className="px-3.5 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition"
            >
              Ask AI Advisor
            </button>
          </div>
        }
      />

      {/* AI Operational Summary Banner */}
      <div
        className={`p-5 rounded-xl border ${isIncident
          ? 'bg-[#B63A3A]/5 border-[#B63A3A]/35'
          : 'bg-[#FAFAF7] border-[#DCE1DA]'
          }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-4xl">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[11px] uppercase tracking-wider font-semibold text-[#176B50]">
                Daily Plant Intelligence
              </span>
              <span className="text-xs font-mono text-[#626C65]">
                Production: {(data.total_production_litres ?? 42500).toLocaleString()} L/day
              </span>
              <span className="text-xs font-mono text-[#626C65]">
                Open Alerts: {data.open_alerts_count ?? 0}
              </span>
            </div>
            <p className="text-sm sm:text-base text-[#17231F] font-medium leading-relaxed">
              {data.ai_summary}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('swarmtwin')}
              className="px-3.5 py-2 rounded-lg border border-[#DCE1DA] bg-[#ECEEE9] hover:bg-[#DCE1DA]/70 text-[#17231F] text-xs font-semibold transition"
            >
              Run SwarmTwin Analysis
            </button>
          </div>
        </div>
      </div>

      {/* Plant Health Score Breakdown */}
      <section className="dg-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#DCE1DA]">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#17231F]">Plant Health Score</h2>
            <HelpTooltip
              content="Composite operational health indicator combining energy stability, hygiene compliance, production throughput, waste recovery, and alert stability."
              side="right"
            />
          </div>
          <div className="flex items-baseline gap-2 font-mono">
            <span className="text-xs text-[#626C65] uppercase">Composite Index:</span>
            <span
              className={`text-2xl font-bold ${health.overall_health >= 85
                ? 'text-[#247A50]'
                : health.overall_health >= 70
                  ? 'text-[#A96B16]'
                  : 'text-[#B63A3A]'
                }`}
            >
              {health.overall_health}/100
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[
            { label: 'Energy Health', value: health.energy_health },
            { label: 'Hygiene Health', value: health.hygiene_health },
            { label: 'Production Health', value: health.production_health },
            { label: 'Waste Health', value: health.waste_health },
            { label: 'Alert Stability', value: health.alert_health },
          ].map((item) => {
            const barColor =
              item.value >= 85 ? 'bg-[#247A50]' : item.value >= 70 ? 'bg-[#A96B16]' : 'bg-[#B63A3A]';
            return (
              <div key={item.label} className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-2">
                <div className="text-[11px] font-mono uppercase text-[#626C65]">{item.label}</div>
                <div className="text-lg font-bold font-mono text-[#17231F]">{item.value}%</div>
                <div className="w-full bg-[#DCE1DA] h-1.5 rounded-full overflow-hidden">
                  <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, item.value)}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        <StatusLegend />
      </section>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiList.map(([key, kpi]: [string, KPICardData]) => {
          const meta = KPI_META[key];
          const chartData = (kpi.trend || []).map((val, idx) => ({ step: idx, val }));
          return (
            <div key={key} className="dg-card p-5 flex flex-col justify-between gap-4 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#626C65] font-medium">
                      {kpi.title}
                    </span>
                    {meta && <HelpTooltip content={meta.helpText} side="top" />}
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#17231F]">{kpi.value}</div>
                  {meta && <p className="text-xs text-[#626C65]">{meta.description}</p>}
                </div>
                <StatusBadge label={kpi.status} className="shrink-0" />
              </div>

              <div className="flex items-end justify-between gap-3 pt-2 border-t border-[#DCE1DA]/70">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-[#626C65]">
                    <span className="font-semibold text-[#17231F]">
                      {kpi.change_pct > 0 ? `+${kpi.change_pct}%` : `${kpi.change_pct}%`}
                    </span>{' '}
                    vs {kpi.previous_value}
                  </div>
                  {meta && (
                    <button
                      type="button"
                      onClick={() => onNavigate(meta.nav)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B50] hover:text-[#11543E]"
                    >
                      <span>Inspect module</span>
                      <IconArrowRight className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="w-24 h-10 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} accessibilityLayer={false}>
                      <Area
                        type="monotone"
                        dataKey="val"
                        stroke="#176B50"
                        strokeWidth={1.75}
                        fill="#176B50"
                        fillOpacity={0.12}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          );
        })}
      </section>

      {/* Top Risks & Opportunities */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="dg-card p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
            <h2 className="text-sm font-bold text-[#17231F] uppercase font-mono tracking-wider">
              Top Operational Risks
            </h2>
            <span className="text-xs text-[#626C65]">Click item for action plan</span>
          </div>

          <div className="space-y-2.5">
            {risks.map((risk) => (
              <button
                key={risk.id}
                type="button"
                onClick={() => setSelectedRisk(risk)}
                className="w-full text-left p-3.5 rounded-lg bg-[#F5F5F0] hover:bg-[#ECEEE9] border border-[#DCE1DA] transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#17231F]">
                    0{risk.id}. {risk.title}
                  </span>
                  <StatusBadge label={risk.severity} />
                </div>
                <p className="text-xs text-[#626C65]">{risk.impact}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="dg-card p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
            <h2 className="text-sm font-bold text-[#17231F] uppercase font-mono tracking-wider">
              Improvement Opportunities
            </h2>
            <span className="text-xs font-mono text-[#626C65]">Simulated Estimates</span>
          </div>

          <div className="space-y-2.5">
            {opportunities.map((opp) => (
              <div
                key={opp.id}
                className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#17231F]">
                    0{opp.id}. {opp.title}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#176B50]">
                    {opp.potential_saving}
                  </span>
                </div>
                <p className="text-xs text-[#626C65]">{opp.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Live Plant Line Status & Quick Shortcuts */}
      <section className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 dg-card p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#17231F]">Production &amp; Utility Line Status</h2>
            <span className="text-xs font-mono text-[#626C65]">
              {data.line_statuses.length} Monitored Systems
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] text-xs font-mono uppercase text-[#626C65]">
                <tr>
                  <th className="py-2.5 px-3">Line / System</th>
                  <th className="py-2.5 px-3">Zone</th>
                  <th className="py-2.5 px-3">Load</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE1DA]">
                {data.line_statuses.map((line, idx) => (
                  <tr key={idx} className="hover:bg-[#ECEEE9]/40">
                    <td className="py-3 px-3 font-semibold text-[#17231F]">{line.name}</td>
                    <td className="py-3 px-3 text-[#626C65]">{line.zone}</td>
                    <td className="py-3 px-3 font-mono text-[#17231F]">{line.load}</td>
                    <td className="py-3 px-3 text-right">
                      <StatusBadge label={line.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 dg-card p-5 space-y-3 min-w-0">
          <h2 className="text-base font-bold text-[#17231F]">Recommended Workflows</h2>
          <div className="space-y-2">
            {[
              { tab: 'digital-twin', title: 'Inspect Digital Twin', desc: '9-stage live process flow' },
              { tab: 'simulator', title: 'What-If Simulator', desc: 'Model production and recovery shifts' },
              { tab: 'swarmtwin', title: 'SwarmTwin AI', desc: 'Multi-agent safety-checked consensus' },
              { tab: 'alerts', title: 'Alerts & Root Cause', desc: 'Acknowledge, assign, and resolve' },
            ].map((item) => (
              <button
                key={item.tab}
                type="button"
                onClick={() => onNavigate(item.tab)}
                className="w-full flex items-center justify-between p-3 rounded-lg bg-[#F5F5F0] hover:bg-[#ECEEE9] border border-[#DCE1DA] text-left transition"
              >
                <div>
                  <div className="text-sm font-semibold text-[#17231F]">{item.title}</div>
                  <div className="text-xs text-[#626C65]">{item.desc}</div>
                </div>
                <IconArrowRight className="h-4 w-4 text-[#176B50] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Risk Detail Dialog */}
      {selectedRisk && (
        <div
          className="fixed inset-0 z-50 bg-[#17231F]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="risk-modal-title"
        >
          <div className="dg-card w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#DCE1DA]">
              <div>
                <div className="font-mono text-[11px] uppercase text-[#626C65]">{selectedRisk.domain}</div>
                <h3 id="risk-modal-title" className="text-base font-bold text-[#17231F]">
                  {selectedRisk.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRisk(null)}
                aria-label="Close risk details"
                className="p-1 rounded-md text-[#626C65] hover:text-[#17231F]"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#626C65]">Severity:</span>
                <StatusBadge label={selectedRisk.severity} />
              </div>
              <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                <div className="text-[11px] font-mono uppercase text-[#626C65] mb-1">Impact</div>
                <p className="text-[#17231F]">{selectedRisk.impact}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#176B50]/10 border border-[#176B50]/25">
                <div className="text-[11px] font-mono uppercase text-[#176B50] mb-1">Recommended Action</div>
                <p className="text-[#17231F] font-medium">{selectedRisk.recommended_action}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedRisk(null)}
              className="w-full py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

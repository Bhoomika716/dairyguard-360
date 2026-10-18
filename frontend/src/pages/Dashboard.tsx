import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  TrendingUp, 
  TrendingDown, 
  Activity, 
  ArrowRight,
  Gauge,
  Clock,
  Zap,
  Recycle,
  AlertTriangle,
  HeartPulse,
  Lightbulb,
  X,
  CheckCircle2,
  Info,
  ShieldCheck,
  Package,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area } from 'recharts';
import type { DashboardOverview, KPICardData, RiskItem, OpportunityItem } from '../types';
import { fetchDashboardOverview, fetchRisksAndOpportunities } from '../services/api';
import { HelpTooltip, StatusLegend } from '../components/ui/Tooltip';

interface DashboardProps {
  data?: DashboardOverview | null;
  onNavigate: (tabId: string) => void;
  onOpenAIChat: () => void;
}

// Derive a plain-English plant status summary from live data
function buildPlantStatusSummary(data: DashboardOverview): { sentence: string; severity: 'ok' | 'warning' | 'critical' } {
  const kpis = data.kpis;
  const lines = data.line_statuses || [];

  const energyStatus = kpis.energy_consumption?.status;
  const hygieneStatus = kpis.hygiene_compliance?.status;
  const hasIncident = data.plant_status?.includes('INCIDENT');

  if (hasIncident) {
    const violatingLine = lines.find(l => l.status === 'VIOLATION');
    const affectedName = violatingLine?.name || 'a plant area';
    return {
      sentence: `⚠️ A plant incident is active. ${affectedName} requires immediate attention. Check the Alerts Center for details.`,
      severity: 'critical'
    };
  }

  const highLoadLine = lines.find(l => l.status === 'HIGH LOAD');
  const attentionLine = lines.find(l => l.status === 'ATTENTION');
  const belowTargetLine = lines.find(l => l.status === 'BELOW TARGET');

  if (energyStatus === 'CRITICAL') {
    return {
      sentence: `Energy consumption is critically high. Inspect refrigeration and packaging equipment immediately to avoid overload costs.`,
      severity: 'critical'
    };
  }
  if (hygieneStatus === 'ATTENTION' || hygieneStatus === 'CRITICAL') {
    return {
      sentence: `Hygiene compliance needs attention. One or more plant areas have missed sanitation checks. Go to Hygiene Compliance for details.`,
      severity: 'warning'
    };
  }
  if (highLoadLine) {
    return {
      sentence: `Your plant is mostly operating normally. ${highLoadLine.name} is running at high load (${highLoadLine.load}). Consider inspecting it.`,
      severity: 'warning'
    };
  }
  if (attentionLine) {
    return {
      sentence: `Your plant is operating normally. ${attentionLine.name} is running at elevated capacity — keep an eye on it.`,
      severity: 'warning'
    };
  }
  if (belowTargetLine) {
    return {
      sentence: `Operations are stable. ${belowTargetLine.name} is below its daily collection target. Review the Packaging & Waste section.`,
      severity: 'warning'
    };
  }

  return {
    sentence: `Your plant is operating normally across all monitored areas. No critical issues detected at this time.`,
    severity: 'ok'
  };
}

// Build "Recommended Next Actions" from real data
function buildNextActions(
  data: DashboardOverview,
  risks: RiskItem[]
): Array<{ icon: React.ElementType; color: string; title: string; why: string; action: string; nav: string; priority: number }> {
  const actions: Array<{ icon: React.ElementType; color: string; title: string; why: string; action: string; nav: string; priority: number }> = [];
  const kpis = data.kpis;

  // Critical hygiene
  const hygieneKpi = kpis.hygiene_compliance;
  if (hygieneKpi && (hygieneKpi.status === 'ATTENTION' || hygieneKpi.status === 'CRITICAL')) {
    actions.push({
      icon: ShieldCheck,
      color: 'text-sky-400',
      title: `Hygiene compliance is at ${hygieneKpi.value}`,
      why: 'Missed hygiene checks can cause product contamination and regulatory non-compliance.',
      action: 'Review Hygiene Compliance',
      nav: 'hygiene',
      priority: 1,
    });
  }

  // High energy
  const energyKpi = kpis.energy_consumption;
  if (energyKpi && (energyKpi.status === 'ATTENTION' || energyKpi.status === 'CRITICAL')) {
    actions.push({
      icon: Zap,
      color: 'text-amber-400',
      title: `Energy consumption is ${energyKpi.value} — above baseline`,
      why: 'Higher than normal energy use increases operating costs and environmental impact.',
      action: 'View Energy Intelligence',
      nav: 'energy',
      priority: 2,
    });
  }

  // Packaging recovery below target
  const pkgKpi = kpis.packaging_recovery;
  if (pkgKpi && pkgKpi.status === 'ATTENTION') {
    actions.push({
      icon: Package,
      color: 'text-purple-400',
      title: `Packaging recovery is at ${pkgKpi.value} — below the 85% target`,
      why: 'Lower packaging recovery means more materials going to landfill instead of being recycled.',
      action: 'View Packaging & Waste',
      nav: 'waste',
      priority: 3,
    });
  }

  // Risks from API
  risks.slice(0, 2).forEach((risk, i) => {
    if (!actions.find(a => a.priority === i + 4)) {
      actions.push({
        icon: AlertTriangle,
        color: risk.severity === 'CRITICAL' ? 'text-rose-400' : 'text-amber-400',
        title: risk.title,
        why: risk.impact,
        action: risk.recommended_action,
        nav: risk.domain.toLowerCase() === 'energy' ? 'energy' : risk.domain.toLowerCase() === 'hygiene' ? 'hygiene' : 'alerts',
        priority: i + 4,
      });
    }
  });

  return actions.sort((a, b) => a.priority - b.priority).slice(0, 4);
}

const KPI_META: Record<string, { description: string; nav: string; helpText: string }> = {
  energy_consumption: {
    description: 'Total electricity used by the plant this period.',
    nav: 'energy',
    helpText: 'Energy Consumption measures the total electrical load (in MWh) across all monitored equipment. A rise signals potential equipment overload or inefficiency.',
  },
  energy_efficiency: {
    description: 'Electricity used per litre of product produced.',
    nav: 'energy',
    helpText: 'Energy Efficiency (kWh/L) shows how much electricity is used to produce each litre of dairy product. Lower is better.',
  },
  hygiene_compliance: {
    description: 'Percentage of sanitation checks that passed.',
    nav: 'hygiene',
    helpText: 'Hygiene Compliance is calculated as: passed checks ÷ total checks this period × 100. It is based on recorded inspection data, not a certified safety rating.',
  },
  packaging_recovery: {
    description: 'Share of packaging collected for recycling today.',
    nav: 'waste',
    helpText: 'Packaging Recovery shows what percentage of daily packaging target has been collected at return points. Higher means more circular and less landfill.',
  },
  sustainability_score: {
    description: 'Combined energy, hygiene, and waste sustainability index.',
    nav: 'reports',
    helpText: 'The Sustainability Score is an internal composite index combining energy, hygiene, and packaging recovery metrics. It is a simulated estimate, not a certified external rating.',
  },
  carbon_impact: {
    description: 'Estimated CO₂ equivalent from simulated plant operations.',
    nav: 'reports',
    helpText: 'Carbon Impact is a SIMULATED ESTIMATE based on energy consumption data. It is not a verified carbon audit figure.',
  },
};

export const Dashboard: React.FC<DashboardProps> = ({ data: initialData, onNavigate, onOpenAIChat }) => {
  const [data, setData] = useState<DashboardOverview | null>(initialData || null);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [risks, setRisks] = useState<RiskItem[]>([]);
  const [opportunities, setOpportunities] = useState<OpportunityItem[]>([]);
  const [selectedRisk, setSelectedRisk] = useState<RiskItem | null>(null);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [dash, ro] = await Promise.all([
        fetchDashboardOverview(),
        fetchRisksAndOpportunities().catch((e) => {
          console.warn('Risks fetch warning:', e);
          return { top_risks: [], top_opportunities: [] };
        })
      ]);
      setData(dash);
      if (ro?.top_risks) setRisks(ro.top_risks);
      if (ro?.top_opportunities) setOpportunities(ro.top_opportunities);
    } catch (err: any) {
      console.error('Failed to load dashboard overview:', err);
      setError(err?.message || 'Failed to connect to DairyGuard backend. Please check your network or backend status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setLoading(false);
      setError(null);
    } else {
      loadDashboardData();
    }
  }, [initialData]);

  if (loading && !data) {
    return (
      <div className="p-12 text-center space-y-3">
        <div className="w-10 h-10 border-4 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin mx-auto"></div>
        <p className="text-slate-400 text-sm font-medium">Loading Executive Dashboard telemetry...</p>
        <p className="text-slate-600 text-xs">Connecting to DairyGuard intelligence backend.</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-8 max-w-xl mx-auto my-8 glass-panel rounded-2xl border border-rose-500/30 bg-rose-950/20 text-center space-y-4 shadow-xl">
        <div className="w-12 h-12 rounded-full bg-rose-500/20 border border-rose-500/30 flex items-center justify-center mx-auto text-rose-400">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-100">Executive Dashboard Telemetry Unavailable</h3>
          <p className="text-xs text-slate-400 leading-relaxed">
            {error}
          </p>
        </div>
        <div className="pt-2">
          <button
            onClick={loadDashboardData}
            className="inline-flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-4 py-2.5 rounded-xl shadow-lg transition"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-12 text-center space-y-3">
        <div className="w-10 h-10 border-4 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin mx-auto"></div>
        <p className="text-slate-400 text-sm">Loading plant telemetry — please wait a moment.</p>
        <p className="text-slate-600 text-xs">If this takes more than 10 seconds, check that the backend is running.</p>
      </div>
    );
  }

  const kpiList = Object.entries(data.kpis);
  const health = data.plant_health || {
    overall_health: 89,
    energy_health: 82,
    hygiene_health: 94.8,
    production_health: 88,
    waste_health: 78.2,
    alert_health: 85
  };

  const plantStatusInfo = buildPlantStatusSummary(data);
  const nextActions = buildNextActions(data, risks);

  const getKpiColor = (title: string) => {
    if (title.includes('Energy')) return { text: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/30', fill: '#F59E0B' };
    if (title.includes('Hygiene')) return { text: 'text-sky-400', bg: 'bg-sky-500/10', border: 'border-sky-500/30', fill: '#38BDF8' };
    if (title.includes('Packaging')) return { text: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/30', fill: '#A78BFA' };
    if (title.includes('Carbon')) return { text: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', fill: '#22C55E' };
    return { text: 'text-teal-400', bg: 'bg-teal-500/10', border: 'border-teal-500/30', fill: '#14B8A6' };
  };

  return (
    <div className="space-y-8">
      {/* ── Daily Plant Intelligence Header ── */}
      <div className="glass-panel p-6 rounded-3xl border border-emerald-500/30 bg-gradient-to-r from-[#0F172A] via-[#0B1220] to-[#07111F] relative overflow-hidden shadow-2xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex items-center space-x-2 text-xs font-mono text-emerald-400">
              <Sparkles className="h-4 w-4 animate-spin-slow" />
              <span className="font-bold tracking-wider uppercase">DAILY PLANT INTELLIGENCE</span>
            </div>
            <p className="text-slate-200 text-sm md:text-base leading-relaxed font-medium">
              "{data.ai_summary}"
            </p>
          </div>

          <button
            onClick={onOpenAIChat}
            className="shrink-0 flex items-center space-x-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs px-4 py-2.5 rounded-xl shadow-lg shadow-emerald-950/40 border border-emerald-400/40 transition"
          >
            <span>View AI Analysis</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* ── PLAIN-ENGLISH PLANT STATUS ── */}
      <div className={`p-5 rounded-2xl border flex items-start gap-4 ${
        plantStatusInfo.severity === 'critical'
          ? 'bg-rose-950/30 border-rose-500/40'
          : plantStatusInfo.severity === 'warning'
          ? 'bg-amber-950/30 border-amber-500/40'
          : 'bg-emerald-950/30 border-emerald-500/30'
      }`}>
        <div className={`mt-0.5 shrink-0 p-2 rounded-xl ${
          plantStatusInfo.severity === 'critical' ? 'bg-rose-500/10' :
          plantStatusInfo.severity === 'warning' ? 'bg-amber-500/10' : 'bg-emerald-500/10'
        }`}>
          {plantStatusInfo.severity === 'critical' ? (
            <AlertTriangle className="h-5 w-5 text-rose-400" />
          ) : plantStatusInfo.severity === 'warning' ? (
            <Info className="h-5 w-5 text-amber-400" />
          ) : (
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
          )}
        </div>
        <div className="space-y-1 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-100">What is happening in your plant?</h3>
            <span className="text-[10px] font-mono text-slate-500 uppercase">Based on current data</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">{plantStatusInfo.sentence}</p>
        </div>
      </div>

      {/* ── PLANT HEALTH INDEX ── */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-800 pb-3 gap-2">
          <div className="flex items-center space-x-3">
            <HeartPulse className="h-5 w-5 text-rose-400 animate-pulse" />
            <h3 className="font-bold text-sm text-slate-100 uppercase font-mono tracking-wider">
              Plant Health Score
            </h3>
            <HelpTooltip
              content="An overall indicator of plant operating conditions. It combines energy, hygiene, production, waste, and alert stability signals. It is not a certified safety rating — it is calculated from the metrics monitored by this application."
              side="right"
            />
          </div>
          <div className="flex items-center space-x-3 font-mono text-xs">
            <span className="text-slate-400">Overall:</span>
            <span className={`text-xl font-black ${
              health.overall_health >= 90 ? 'text-emerald-400' :
              health.overall_health >= 75 ? 'text-amber-400' : 'text-rose-400'
            }`}>{health.overall_health}/100</span>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-1 text-xs">
          {[
            { label: 'Energy Health', value: health.energy_health, color: 'text-amber-400', tip: 'How stable and efficient energy use is across all equipment.' },
            { label: 'Hygiene Health', value: health.hygiene_health, color: 'text-sky-400', tip: 'Based on hygiene compliance scores across all 5 plant areas.' },
            { label: 'Production Health', value: health.production_health, color: 'text-emerald-400', tip: 'Reflects production line stability and throughput.' },
            { label: 'Waste Health', value: health.waste_health, color: 'text-purple-400', tip: 'Packaging recovery rate relative to the daily target.' },
            { label: 'Alert Stability', value: health.alert_health, color: 'text-teal-400', tip: 'Lower unresolved alerts = higher alert stability score.' },
          ].map(item => (
            <div key={item.label} className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1">
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-mono text-slate-400 uppercase">{item.label}</span>
                <HelpTooltip content={item.tip} side="top" showIcon={true} />
              </div>
              <div className={`text-base font-bold font-mono ${item.color}`}>{item.value}%</div>
              <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden">
                <div
                  className={`h-full ${item.value >= 85 ? 'bg-emerald-500' : item.value >= 70 ? 'bg-amber-500' : 'bg-rose-500'}`}
                  style={{ width: `${item.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        <StatusLegend className="pt-1" />
      </div>

      {/* ── KPI CARDS GRID ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {kpiList.map(([key, kpi]: [string, KPICardData]) => {
          const colors = getKpiColor(kpi.title);
          const isPositive = kpi.change_pct >= 0;
          const chartData = kpi.trend.map((val, idx) => ({ step: idx, val }));
          const meta = KPI_META[key];

          return (
            <div
              key={key}
              className="glass-panel glass-panel-hover p-5 rounded-2xl flex flex-col justify-between space-y-4 relative overflow-hidden"
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium text-slate-400 tracking-wide uppercase font-mono">
                      {kpi.title}
                    </span>
                    {meta && (
                      <HelpTooltip content={meta.helpText} side="top" />
                    )}
                  </div>
                  <div className="text-2xl font-extrabold text-white font-mono tracking-tight">
                    {kpi.value}
                  </div>
                  {meta && (
                    <p className="text-[11px] text-slate-500 leading-tight">{meta.description}</p>
                  )}
                </div>

                <span className={`ml-2 shrink-0 px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider ${colors.bg} ${colors.text} ${colors.border} border`}>
                  {kpi.status}
                </span>
              </div>

              <div className="flex items-end justify-between gap-2 pt-2">
                <div className="space-y-1">
                  <div className="flex items-center space-x-1 text-xs">
                    {isPositive ? (
                      <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    <span className={`font-semibold ${isPositive ? 'text-emerald-400' : 'text-slate-300'}`}>
                      {kpi.change_pct > 0 ? `+${kpi.change_pct}%` : `${kpi.change_pct}%`}
                    </span>
                    <span className="text-slate-500 text-[11px]">vs prev ({kpi.previous_value})</span>
                  </div>
                  {meta && (
                    <button
                      onClick={() => onNavigate(meta.nav)}
                      className="flex items-center gap-0.5 text-[10px] text-slate-500 hover:text-emerald-400 transition group"
                    >
                      <span>View details</span>
                      <ChevronRight className="h-3 w-3 group-hover:translate-x-0.5 transition" />
                    </button>
                  )}
                </div>

                <div className="w-24 h-10">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData}>
                      <defs>
                        <linearGradient id={`grad-${key}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={colors.fill} stopOpacity={0.4} />
                          <stop offset="95%" stopColor={colors.fill} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <Area
                        type="monotone"
                        dataKey="val"
                        stroke={colors.fill}
                        strokeWidth={2}
                        fillOpacity={1}
                        fill={`url(#grad-${key})`}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── RECOMMENDED NEXT ACTIONS ── */}
      {nextActions.length > 0 && (
        <div className="glass-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-amber-400" />
              Recommended Next Actions
            </h3>
            <span className="text-[10px] font-mono text-slate-400 uppercase">Derived from current plant data</span>
          </div>

          <div className="grid md:grid-cols-2 gap-3">
            {nextActions.map((action, idx) => {
              const Icon = action.icon;
              return (
                <div
                  key={idx}
                  className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 rounded-lg bg-slate-800 shrink-0 mt-0.5">
                      <Icon className={`h-4 w-4 ${action.color}`} />
                    </div>
                    <div className="space-y-1 flex-1 min-w-0">
                      <p className="text-xs font-bold text-slate-200 leading-tight">{action.title}</p>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        <span className="text-slate-500 font-mono">Why it matters: </span>
                        {action.why}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => onNavigate(action.nav)}
                    className="w-full flex items-center justify-between text-[11px] font-semibold text-emerald-400 hover:text-emerald-300 bg-emerald-950/30 hover:bg-emerald-950/50 border border-emerald-500/20 px-3 py-1.5 rounded-lg transition group"
                  >
                    <span>{action.action}</span>
                    <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── TOP 3 RISKS & OPPORTUNITIES ── */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Top 3 Risks */}
        <div className="glass-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              TOP 3 CURRENT RISKS
            </h3>
            <span className="text-[10px] font-mono text-slate-400 uppercase">Click risk for action</span>
          </div>

          <div className="space-y-3">
            {risks.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No elevated risks detected at this time. Plant is operating within normal parameters.</p>
            )}
            {risks.map((risk) => (
              <button
                key={risk.id}
                onClick={() => setSelectedRisk(risk)}
                className="w-full text-left p-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 transition space-y-1.5 group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-200 group-hover:text-rose-300 transition">
                    0{risk.id}. {risk.title}
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                    risk.severity === 'CRITICAL' || risk.severity === 'HIGH' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30' : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                  }`}>
                    {risk.severity}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-tight">{risk.impact}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Top 3 Opportunities */}
        <div className="glass-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-amber-400" />
              TOP 3 IMPROVEMENT OPPORTUNITIES
            </h3>
            <HelpTooltip
              content="These are simulated estimates of potential improvements based on current plant data. They are not guaranteed savings."
              side="left"
            >
              <span className="text-[10px] font-mono text-slate-400 uppercase">Simulated Estimates</span>
            </HelpTooltip>
          </div>

          <div className="space-y-3">
            {opportunities.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">Loading improvement opportunities...</p>
            )}
            {opportunities.map((opp) => (
              <div
                key={opp.id}
                className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200">0{opp.id}. {opp.title}</span>
                  <span className="font-mono text-emerald-400 font-bold text-[11px]">
                    {opp.potential_saving}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-tight">{opp.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── LIVE PLANT STATUS TABLE & SHORTCUTS ── */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 glass-panel p-6 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-400" />
              Live Plant Operational Status
            </h3>
            <span className="text-[11px] font-mono text-slate-400">
              6 Monitored Lines
            </span>
          </div>

          <StatusLegend />

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-mono text-[11px] uppercase">
                  <th className="py-2.5 px-3">Production / Machine Line</th>
                  <th className="py-2.5 px-3">Zone</th>
                  <th className="py-2.5 px-3">Load</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {data.line_statuses.map((line, idx) => (
                  <tr key={idx} className="hover:bg-slate-900/40 transition">
                    <td className="py-3 px-3 font-semibold text-slate-200">
                      {line.name}
                    </td>
                    <td className="py-3 px-3 text-slate-400 font-mono">
                      {line.zone}
                    </td>
                    <td className="py-3 px-3 text-slate-300 font-mono">
                      {line.load}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                        line.status === 'NORMAL' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' :
                        line.status === 'HIGH LOAD' || line.status === 'ATTENTION' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' :
                        'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                      }`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${
                          line.status === 'NORMAL' ? 'bg-emerald-400' :
                          line.status === 'HIGH LOAD' || line.status === 'ATTENTION' ? 'bg-amber-400' :
                          'bg-rose-400 animate-ping'
                        }`} />
                        {line.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="glass-panel p-6 rounded-2xl space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Gauge className="h-4 w-4 text-cyan-400" />
              Quick Navigation
            </h3>

            <div className="space-y-2">
              <button
                onClick={() => onNavigate('digital-twin')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition group"
              >
                <div className="flex items-center space-x-2.5">
                  <Activity className="h-4 w-4 text-cyan-400" />
                  <div className="text-left">
                    <div>Open Digital Twin</div>
                    <div className="text-[10px] text-slate-500">Simulated live plant view</div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:translate-x-1 transition" />
              </button>

              <button
                onClick={() => onNavigate('simulator')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition group"
              >
                <div className="flex items-center space-x-2.5">
                  <Zap className="h-4 w-4 text-amber-400" />
                  <div className="text-left">
                    <div>What-If Simulator</div>
                    <div className="text-[10px] text-slate-500">Test changes before acting</div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:translate-x-1 transition" />
              </button>

              <button
                onClick={() => onNavigate('consumer')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition group"
              >
                <div className="flex items-center space-x-2.5">
                  <Recycle className="h-4 w-4 text-purple-400" />
                  <div className="text-left">
                    <div>Consumer Returns</div>
                    <div className="text-[10px] text-slate-500">Packaging recycling portal</div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:translate-x-1 transition" />
              </button>

              <button
                onClick={() => onNavigate('alerts')}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 transition group"
              >
                <div className="flex items-center space-x-2.5">
                  <AlertTriangle className="h-4 w-4 text-rose-400" />
                  <div className="text-left">
                    <div>Alerts Center</div>
                    <div className="text-[10px] text-slate-500">View and manage plant alerts</div>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:translate-x-1 transition" />
              </button>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-[11px] text-slate-400 flex items-center gap-2">
            <Clock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>Telemetry refreshes every 2 seconds. All data is <span className="text-emerald-400 font-mono">LIVE SIMULATED DATA</span>.</span>
          </div>
        </div>
      </div>

      {/* ── RISK DETAIL MODAL ── */}
      {selectedRisk && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0B1220] border border-slate-800 w-full max-w-md rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="font-bold text-sm text-slate-100 font-mono">{selectedRisk.title}</h3>
              <button onClick={() => setSelectedRisk(null)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-slate-400">Severity:</span>
                <span className="ml-2 font-bold text-rose-400 font-mono">{selectedRisk.severity}</span>
              </div>
              <div>
                <span className="text-slate-400">Domain:</span>
                <span className="ml-2 font-bold text-slate-200 font-mono">{selectedRisk.domain}</span>
              </div>
              <div>
                <span className="text-slate-400">What happened / impact:</span>
                <p className="mt-1 font-semibold text-slate-200 bg-slate-950 p-2.5 rounded-xl border border-slate-800">{selectedRisk.impact}</p>
              </div>
              <div>
                <span className="text-slate-400">What to do next:</span>
                <p className="mt-1 font-semibold text-emerald-400 bg-emerald-950/20 p-2.5 rounded-xl border border-emerald-500/30">{selectedRisk.recommended_action}</p>
              </div>
            </div>

            <button
              onClick={() => setSelectedRisk(null)}
              className="w-full bg-slate-800 hover:bg-slate-700 text-white font-medium py-2 rounded-xl text-xs"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

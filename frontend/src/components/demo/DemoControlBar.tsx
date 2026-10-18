import React, { useState } from 'react';
import { Play, Pause, AlertOctagon, RefreshCw, RotateCcw, Zap, ShieldAlert, PackageX, ChevronDown, ChevronUp, Info, CheckCircle2 } from 'lucide-react';

interface DemoControlBarProps {
  isDemoMode: boolean;
  onToggleDemoMode: (enabled: boolean) => void;
  onTriggerIncident: (scenario?: string) => void;
  onResetPlant?: () => void;
  onSimulateTick: () => void;
}

interface ScenarioConfig {
  label: string;
  scenario: string;
  icon: React.ElementType;
  color: string;
  borderColor: string;
  what: string;
  affected: string;
  inspect: string;
  howToReset: string;
}

const SCENARIOS: ScenarioConfig[] = [
  {
    label: 'Energy Spike',
    scenario: 'energy_spike',
    icon: Zap,
    color: 'text-amber-300',
    borderColor: 'border-amber-500/40',
    what: 'Simulates Chiller Unit B drawing 40% more electricity than its baseline.',
    affected: 'Chiller Unit B (Refrigeration Zone)',
    inspect: 'Go to Equipment Health → check Chiller Unit B deviation. Go to Energy Intelligence → check total kWh trend.',
    howToReset: 'Click "Reset Plant" to restore all equipment to normal operating state.',
  },
  {
    label: 'Hygiene Breach',
    scenario: 'hygiene_failure',
    icon: ShieldAlert,
    color: 'text-sky-300',
    borderColor: 'border-sky-500/40',
    what: 'Simulates a missed sanitation check on the Packaging Floor.',
    affected: 'Packaging Floor (Hygiene Area)',
    inspect: 'Go to Hygiene Compliance → look for a RED or YELLOW indicator on Packaging Floor. Check the Alerts Center for new hygiene alerts.',
    howToReset: 'Click "Reset Plant" to restore hygiene scores to the compliant baseline.',
  },
  {
    label: 'Waste Surge',
    scenario: 'packaging_surge',
    icon: PackageX,
    color: 'text-purple-300',
    borderColor: 'border-purple-500/40',
    what: 'Simulates a bottleneck in the packaging collection hub — returns drop sharply.',
    affected: 'Waste Collection Network / Consumer Return Centers',
    inspect: 'Go to Packaging & Waste → check daily collection vs. target. Go to Consumer Returns → check center recovery rates.',
    howToReset: 'Click "Reset Plant" to restore packaging recovery to its baseline level.',
  },
];

export const DemoControlBar: React.FC<DemoControlBarProps> = ({
  isDemoMode,
  onToggleDemoMode,
  onTriggerIncident,
  onResetPlant,
  onSimulateTick
}) => {
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleIncident = async (scenario: string = 'general', label?: string) => {
    if (loading) return;
    setLoading(true);
    try {
      await onTriggerIncident(scenario);
      setSuccessMsg(label ? `"${label}" scenario triggered. Check Alerts Center.` : 'Plant incident triggered. Check Alerts Center.');
      setTimeout(() => setSuccessMsg(null), 5000);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    if (loading || !onResetPlant) return;
    setLoading(true);
    try {
      await onResetPlant();
      setSuccessMsg('Plant has been reset to its healthy baseline.');
      setTimeout(() => setSuccessMsg(null), 4000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-r from-slate-900 via-emerald-950/40 to-slate-900 border-b border-emerald-500/30 shadow-inner select-none">
      {/* Main bar */}
      <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center space-x-3">
          <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded font-mono text-[10px] uppercase font-bold tracking-wider">
            DEMO CONTROL
          </span>
          <span className="text-slate-400 hidden xl:inline">
            Simulate plant scenarios to see how DairyGuard 360 responds — no real equipment is affected.
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {/* Auto ticks toggle */}
          <button
            onClick={() => onToggleDemoMode(!isDemoMode)}
            className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg font-medium transition ${
              isDemoMode
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30'
                : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
            }`}
            title={isDemoMode ? 'Stop automatic data ticks' : 'Start automatic data ticks (simulates sensor updates)'}
          >
            {isDemoMode ? <Pause className="h-3.5 w-3.5 text-amber-400" /> : <Play className="h-3.5 w-3.5 text-emerald-400" />}
            <span>{isDemoMode ? 'PAUSE TICKS' : 'AUTO TICKS'}</span>
          </button>

          {/* Manual tick */}
          <button
            onClick={onSimulateTick}
            className="flex items-center space-x-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2 py-1 rounded-lg"
            title="Force one simulated data tick — updates all sensor readings"
          >
            <RefreshCw className="h-3 w-3 text-cyan-400" />
            <span className="hidden sm:inline">Tick</span>
          </button>

          <div className="h-4 w-px bg-slate-800 hidden md:block" />

          {/* Scenario buttons */}
          {SCENARIOS.map(sc => {
            const Icon = sc.icon;
            return (
              <button
                key={sc.scenario}
                onClick={() => handleIncident(sc.scenario, sc.label)}
                disabled={loading}
                className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg font-medium transition border disabled:opacity-50 ${
                  sc.scenario === 'energy_spike' ? 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/40' :
                  sc.scenario === 'hygiene_failure' ? 'bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border-sky-500/40' :
                  'bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border-purple-500/40'
                }`}
                title={sc.what}
              >
                <Icon className={`h-3.5 w-3.5 ${sc.color}`} />
                <span>{sc.label}</span>
              </button>
            );
          })}

          {/* Full plant incident */}
          <button
            onClick={() => handleIncident('general', 'Full Plant Incident')}
            disabled={loading}
            className="flex items-center space-x-1.5 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-semibold px-3 py-1 rounded-lg shadow-lg shadow-rose-950/40 border border-rose-400/40 transition active:scale-95 disabled:opacity-50"
            title="Trigger a full multi-system plant incident affecting energy, hygiene, and equipment"
          >
            <AlertOctagon className="h-3.5 w-3.5 text-white animate-pulse" />
            <span>RUN PLANT INCIDENT</span>
          </button>

          {/* Reset */}
          {onResetPlant && (
            <button
              onClick={handleReset}
              disabled={loading}
              className="flex items-center space-x-1.5 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 px-3 py-1 rounded-lg font-semibold transition active:scale-95 disabled:opacity-50"
              title="Restore the plant to a healthy, normal operating state"
            >
              <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
              <span>Reset Plant</span>
            </button>
          )}

          {/* Expand help */}
          <button
            onClick={() => setExpanded(v => !v)}
            className="flex items-center space-x-1 text-slate-500 hover:text-slate-300 border border-slate-700 px-2 py-1 rounded-lg transition"
            title="Show/hide scenario descriptions"
          >
            <Info className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">What do these do?</span>
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* Success message */}
      {successMsg && (
        <div className="px-4 pb-2">
          <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-lg px-3 py-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
        </div>
      )}

      {/* Expandable scenario descriptions */}
      {expanded && (
        <div className="border-t border-slate-800/60 bg-slate-900/50 px-4 py-4 grid md:grid-cols-3 gap-4 text-xs">
          {SCENARIOS.map(sc => {
            const Icon = sc.icon;
            return (
              <div key={sc.scenario} className={`p-3 rounded-xl border ${sc.borderColor} bg-slate-950/60 space-y-2`}>
                <div className="flex items-center gap-2 font-bold text-slate-200">
                  <Icon className={`h-4 w-4 ${sc.color}`} />
                  <span>{sc.label}</span>
                </div>
                <div className="space-y-1 text-slate-400 leading-snug">
                  <p><span className="text-slate-300 font-semibold">What happens: </span>{sc.what}</p>
                  <p><span className="text-slate-300 font-semibold">Affected: </span>{sc.affected}</p>
                  <p><span className="text-slate-300 font-semibold">What to check: </span>{sc.inspect}</p>
                  <p><span className="text-slate-300 font-semibold">To reset: </span>{sc.howToReset}</p>
                </div>
              </div>
            );
          })}

          <div className="md:col-span-3 mt-1 p-3 rounded-xl border border-rose-500/30 bg-rose-950/20 text-[11px] text-slate-400 leading-relaxed">
            <span className="text-rose-400 font-bold">RUN PLANT INCIDENT</span> triggers a cascading multi-system event: energy overload, hygiene violation, and packaging disruption simultaneously.
            After triggering, follow the MONITOR → DETECT → UNDERSTAND → ACT workflow in the Alerts Center.
            Click <span className="text-emerald-400 font-semibold">Reset Plant</span> when you are finished exploring.
          </div>
        </div>
      )}
    </div>
  );
};

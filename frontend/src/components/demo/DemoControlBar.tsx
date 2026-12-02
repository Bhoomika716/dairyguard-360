import React, { useState } from 'react';
import {
  IconPlay,
  IconPause,
  IconRefresh,
  IconAlert,
  IconChevronDown,
  IconInfo,
  IconCheck,
} from '../ui/Icons';

interface DemoControlBarProps {
  isDemoMode: boolean;
  demoControlsEnabled?: boolean;
  onToggleDemoMode: (enabled: boolean) => void;
  onTriggerIncident: (scenario?: string) => Promise<void> | void;
  onResetPlant?: () => Promise<void> | void;
  onSimulateTick: () => Promise<void> | void;
}

const SCENARIOS = [
  {
    label: 'Energy Spike',
    scenario: 'energy_spike',
    what: 'Simulates Chiller Unit B drawing 64.5 kW vs 42.0 kW normal baseline.',
    inspect: 'Inspect Equipment Intelligence, Energy Intelligence, and Alerts.',
  },
  {
    label: 'Hygiene Breach',
    scenario: 'hygiene_failure',
    what: 'Simulates a missed CIP sanitation cycle and temperature breach on the Packaging Floor.',
    inspect: 'Inspect Hygiene & Compliance heatmap and Alerts.',
  },
  {
    label: 'Waste Surge',
    scenario: 'packaging_surge',
    what: 'Simulates a collection bottleneck lowering Whitefield Hub recovery to 58%.',
    inspect: 'Inspect Packaging & Waste collection centers and Alerts.',
  },
];

export const DemoControlBar: React.FC<DemoControlBarProps> = ({
  isDemoMode,
  demoControlsEnabled = true,
  onToggleDemoMode,
  onTriggerIncident,
  onResetPlant,
  onSimulateTick,
}) => {
  const [loading, setLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const runAction = async (fn: () => Promise<void> | void, message: string) => {
    if (loading || !demoControlsEnabled) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      await fn();
      setStatusMessage(message);
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Demo action failed.');
      setTimeout(() => setErrorMessage(null), 5000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Simulation and demonstration controls"
      className="bg-[#ECEEE9] border-b border-[#DCE1DA] px-4 lg:px-6 py-2 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 rounded bg-[#14241E] text-[#F5F5F0] font-mono text-[10px] font-semibold uppercase tracking-wider">
            Demo Controls
          </span>
          <span className="text-[#626C65] hidden xl:inline">
            Trigger local simulated plant events safely without affecting external systems.
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!demoControlsEnabled && (
            <span className="px-2.5 py-1 rounded-md border border-[#A96B16]/35 bg-[#A96B16]/10 text-[#A96B16] font-mono text-[11px] font-medium">
              Disabled by server policy (ENABLE_DEMO_CONTROLS=false)
            </span>
          )}
          <button
            type="button"
            disabled={!demoControlsEnabled}
            onClick={() => onToggleDemoMode(!isDemoMode)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-medium transition disabled:opacity-50 ${
              isDemoMode
                ? 'bg-[#176B50] text-white border-[#176B50]'
                : 'bg-[#FAFAF7] text-[#17231F] border-[#DCE1DA] hover:bg-white'
            }`}
          >
            {isDemoMode ? <IconPause className="h-3.5 w-3.5" /> : <IconPlay className="h-3.5 w-3.5" />}
            <span>{isDemoMode ? 'Auto Ticks: On' : 'Auto Ticks: Off'}</span>
          </button>

          <button
            type="button"
            disabled={loading || !demoControlsEnabled}
            onClick={() => runAction(onSimulateTick, 'Simulated telemetry tick recorded.')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-white text-[#17231F] font-medium transition disabled:opacity-50"
          >
            <IconRefresh className="h-3.5 w-3.5 text-[#176B50]" />
            <span>Manual Tick</span>
          </button>

          <div className="hidden sm:block h-4 w-px bg-[#DCE1DA] mx-0.5" aria-hidden="true" />

          {SCENARIOS.map((sc) => (
            <button
              key={sc.scenario}
              type="button"
              disabled={loading || !demoControlsEnabled}
              onClick={() =>
                runAction(
                  () => onTriggerIncident(sc.scenario),
                  `${sc.label} scenario triggered. Review Alerts Center.`
                )
              }
              title={sc.what}
              className="px-2.5 py-1 rounded-md border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-white text-[#17231F] font-medium transition disabled:opacity-50"
            >
              {sc.label}
            </button>
          ))}

          <button
            type="button"
            disabled={loading || !demoControlsEnabled}
            onClick={() =>
              runAction(
                () => onTriggerIncident('general'),
                'Cascading plant incident triggered across energy, hygiene, and packaging.'
              )
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#B63A3A] hover:bg-[#992E2E] text-white font-semibold transition disabled:opacity-50"
          >
            <IconAlert className="h-3.5 w-3.5" />
            <span>Trigger Plant Incident</span>
          </button>

          {onResetPlant && (
            <button
              type="button"
              disabled={loading || !demoControlsEnabled}
              onClick={() =>
                runAction(onResetPlant, 'Plant baseline restored and active alerts resolved.')
              }
              className="px-2.5 py-1 rounded-md border border-[#176B50]/35 bg-[#176B50]/10 hover:bg-[#176B50]/15 text-[#176B50] font-semibold transition disabled:opacity-50"
            >
              Reset Plant
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#DCE1DA] bg-[#FAFAF7] text-[#626C65] hover:text-[#17231F] transition"
          >
            <IconInfo className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Guide</span>
            <IconChevronDown
              className={`h-3 w-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#247A50]/10 border border-[#247A50]/25 text-[#176B50] font-medium"
        >
          <IconCheck className="h-3.5 w-3.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#B63A3A]/10 border border-[#B63A3A]/25 text-[#9E2A2A] font-medium"
        >
          <IconAlert className="h-3.5 w-3.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {expanded && (
        <div className="mt-3 pt-3 border-t border-[#DCE1DA] grid md:grid-cols-3 gap-3">
          {SCENARIOS.map((sc) => (
            <div key={sc.scenario} className="dg-card p-3 space-y-1">
              <div className="font-semibold text-[#17231F]">{sc.label}</div>
              <p className="text-[#626C65]">{sc.what}</p>
              <p className="text-[#176B50] font-medium">{sc.inspect}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

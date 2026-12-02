import React, { useState, useEffect } from 'react';
import { runSwarmSimulation, fetchLatestSwarmSimulation, fetchSwarmHistory } from '../services/api';
import type { SwarmSimulationResult, SwarmWeights, SwarmHistoryItem, SwarmAgentProposal } from '../types';
import { PageHeader, StatusBadge, EmptyState } from '../components/ui/Primitives';
import { IconPlay, IconCheck, IconClose } from '../components/ui/Icons';

export const SwarmTwin: React.FC = () => {
  const [scenarioType, setScenarioType] = useState<string>('ENERGY_SPIKE');
  const [peakDurationMinutes, setPeakDurationMinutes] = useState<number>(60);
  const [ambientTempC, setAmbientTempC] = useState<number>(32);
  const [electricityTariff, setElectricityTariff] = useState<number>(9.5);
  const [demandPenaltyRate, setDemandPenaltyRate] = useState<number>(350);
  const [freshnessThresholdHours, setFreshnessThresholdHours] = useState<number>(2.0);
  const [maxMilkTempC, setMaxMilkTempC] = useState<number>(4.0);
  const [minPastTempC, setMinPastTempC] = useState<number>(72.0);

  const [weights, setWeights] = useState<SwarmWeights>({
    hygiene: 0.40,
    equipment_safety: 0.30,
    energy_cost: 0.20,
    sustainability: 0.10,
  });

  const [loading, setLoading] = useState<boolean>(false);
  const [simulationResult, setSimulationResult] = useState<SwarmSimulationResult | null>(null);
  const [history, setHistory] = useState<SwarmHistoryItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showAssumptions, setShowAssumptions] = useState<boolean>(false);

  useEffect(() => {
    fetchLatestSwarmSimulation()
      .then((data) => {
        if (data && data.status === 'COMPLETED') {
          setSimulationResult(data);
        }
      })
      .catch(() => {});

    fetchSwarmHistory().then(setHistory).catch(() => {});
  }, []);

  const handleRunSimulation = async () => {
    if (loading) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await runSwarmSimulation({
        scenario_type: scenarioType,
        peak_duration_minutes: peakDurationMinutes,
        ambient_temp_c: ambientTempC,
        electricity_tariff_inr_kwh: electricityTariff,
        demand_penalty_inr_kw: demandPenaltyRate,
        telemetry_freshness_threshold_hours: freshnessThresholdHours,
        max_allowed_milk_temp_c: maxMilkTempC,
        min_pasteurizer_temp_c: minPastTempC,
        weights,
      });
      setSimulationResult(res);
      fetchSwarmHistory().then(setHistory).catch(() => {});
    } catch (err: any) {
      setErrorMsg(err?.message || 'SwarmTwin simulation execution failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetWeights = () => {
    setWeights({
      hygiene: 0.40,
      equipment_safety: 0.30,
      energy_cost: 0.20,
      sustainability: 0.10,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SwarmTwin AI Multi-Agent Simulator"
        subtitle="Four operational agents evaluate energy-spike interventions against deterministic food safety and equipment constraints before ranking feasible options."
        badge="DECISION SUPPORT ONLY"
        actions={
          <span className="px-3 py-1.5 rounded-lg border border-[#DCE1DA] bg-[#ECEEE9] font-mono text-xs text-[#626C65]">
            No Automated Machinery Actuation
          </span>
        }
      />

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left Controls */}
        <div className="lg:col-span-4 space-y-5 min-w-0">
          <section className="dg-card p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
              <h2 className="text-sm font-bold text-[#17231F]">Scenario &amp; Safety Bounds</h2>
              <span className="font-mono text-[11px] text-[#626C65]">Configurable</span>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="swarm-scenario" className="block font-medium text-[#17231F] mb-1">
                  Scenario Type
                </label>
                <select
                  id="swarm-scenario"
                  value={scenarioType}
                  onChange={(e) => setScenarioType(e.target.value)}
                  className="dg-input w-full px-3 py-2"
                >
                  <option value="ENERGY_SPIKE">Peak Energy Spike (+43.7% Thermal Load)</option>
                  <option value="CHILLER_STRESS">Chiller Unit B Thermal Overload</option>
                  <option value="CIP_OVERLAP">Concurrent CIP &amp; Pasteurizer Peak</option>
                </select>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label htmlFor="swarm-duration" className="font-medium text-[#17231F]">Peak Duration Window</label>
                  <span className="font-mono font-semibold text-[#176B50]">{peakDurationMinutes} mins</span>
                </div>
                <input
                  id="swarm-duration"
                  type="range"
                  min={15}
                  max={180}
                  step={15}
                  value={peakDurationMinutes}
                  onChange={(e) => setPeakDurationMinutes(Number(e.target.value))}
                  className="w-full accent-[#176B50]"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label htmlFor="swarm-ambient" className="font-medium text-[#17231F]">Ambient Temperature</label>
                  <span className="font-mono font-semibold text-[#176B50]">{ambientTempC} C</span>
                </div>
                <input
                  id="swarm-ambient"
                  type="range"
                  min={20}
                  max={45}
                  step={1}
                  value={ambientTempC}
                  onChange={(e) => setAmbientTempC(Number(e.target.value))}
                  className="w-full accent-[#176B50]"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label htmlFor="swarm-tariff" className="font-medium text-[#17231F]">Electricity Tariff</label>
                  <span className="font-mono font-semibold text-[#176B50]">INR {electricityTariff.toFixed(2)}/kWh</span>
                </div>
                <input
                  id="swarm-tariff"
                  type="range"
                  min={5}
                  max={20}
                  step={0.5}
                  value={electricityTariff}
                  onChange={(e) => setElectricityTariff(Number(e.target.value))}
                  className="w-full accent-[#176B50]"
                />
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label htmlFor="swarm-penalty" className="font-medium text-[#17231F]">Demand Penalty Assumption</label>
                  <span className="font-mono font-semibold text-[#176B50]">INR {demandPenaltyRate}/kW</span>
                </div>
                <input
                  id="swarm-penalty"
                  type="range"
                  min={0}
                  max={1000}
                  step={25}
                  value={demandPenaltyRate}
                  onChange={(e) => setDemandPenaltyRate(Number(e.target.value))}
                  className="w-full accent-[#176B50]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="swarm-max-milk" className="block font-medium text-[#17231F] mb-1">
                    Max Milk Temp (C)
                  </label>
                  <input
                    id="swarm-max-milk"
                    type="number"
                    step="0.1"
                    min={1}
                    max={8}
                    value={maxMilkTempC}
                    onChange={(e) => setMaxMilkTempC(Number(e.target.value))}
                    className="dg-input w-full px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="swarm-min-past" className="block font-medium text-[#17231F] mb-1">
                    Min Past. Hold (C)
                  </label>
                  <input
                    id="swarm-min-past"
                    type="number"
                    step="0.5"
                    min={65}
                    max={85}
                    value={minPastTempC}
                    onChange={(e) => setMinPastTempC(Number(e.target.value))}
                    className="dg-input w-full px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1">
                  <label htmlFor="swarm-freshness" className="font-medium text-[#17231F]">Telemetry Freshness Threshold</label>
                  <span className="font-mono font-semibold text-[#176B50]">{freshnessThresholdHours} hrs</span>
                </div>
                <input
                  id="swarm-freshness"
                  type="range"
                  min={0.5}
                  max={12}
                  step={0.5}
                  value={freshnessThresholdHours}
                  onChange={(e) => setFreshnessThresholdHours(Number(e.target.value))}
                  className="w-full accent-[#176B50]"
                />
              </div>
            </div>
          </section>

          <section className="dg-card p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
              <h2 className="text-sm font-bold text-[#17231F]">Agent Utility Weights</h2>
              <button
                type="button"
                onClick={handleResetWeights}
                className="text-xs font-mono text-[#176B50] hover:underline"
              >
                Reset 40/30/20/10
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {[
                { id: 'w-hyg', label: 'Hygiene Officer', val: weights.hygiene, key: 'hygiene' as const },
                { id: 'w-eq', label: 'Equipment Engineer', val: weights.equipment_safety, key: 'equipment_safety' as const },
                { id: 'w-en', label: 'Energy Manager', val: weights.energy_cost, key: 'energy_cost' as const },
                { id: 'w-su', label: 'Sustainability Manager', val: weights.sustainability, key: 'sustainability' as const },
              ].map((w) => (
                <div key={w.id} className="space-y-1">
                  <div className="flex justify-between">
                    <label htmlFor={w.id} className="font-medium text-[#17231F]">{w.label}</label>
                    <span className="font-mono font-semibold text-[#176B50]">{Math.round(w.val * 100)}%</span>
                  </div>
                  <input
                    id={w.id}
                    type="range"
                    min={0.05}
                    max={0.80}
                    step={0.05}
                    value={w.val}
                    onChange={(e) => setWeights({ ...weights, [w.key]: Number(e.target.value) })}
                    className="w-full accent-[#176B50]"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleRunSimulation}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition disabled:opacity-50"
            >
              <IconPlay className="h-3.5 w-3.5" />
              <span>{loading ? 'Running SwarmTwin Deliberation...' : 'Run SwarmTwin Simulation'}</span>
            </button>
          </section>
        </div>

        {/* Right Results */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {errorMsg && (
            <div role="alert" className="p-4 rounded-lg bg-[#B63A3A]/10 border border-[#B63A3A]/30 text-xs text-[#B63A3A]">
              {errorMsg}
            </div>
          )}

          {!simulationResult ? (
            <EmptyState
              title="No SwarmTwin simulation executed yet"
              description="Configure scenario parameters and priority weights, then select Run SwarmTwin Simulation."
            />
          ) : (
            <>
              <section className="dg-card p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#DCE1DA]">
                  <div>
                    <div className="font-mono text-[11px] uppercase text-[#176B50] font-semibold">
                      Rank #1 Feasible Intervention
                    </div>
                    <h2 className="text-lg font-bold text-[#17231F] mt-0.5">
                      {simulationResult.selected_intervention}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      label={
                        simulationResult.telemetry_status === 'FRESH'
                          ? 'FRESH TELEMETRY'
                          : `${simulationResult.telemetry_status} (UNVERIFIED)`
                      }
                    />
                    <span className="px-2 py-0.5 rounded border border-[#DCE1DA] bg-[#ECEEE9] font-mono text-[11px] text-[#626C65]">
                      {simulationResult.reasoning_source}
                    </span>
                    <span className="px-2 py-0.5 rounded border border-[#DCE1DA] bg-[#ECEEE9] font-mono text-[11px] text-[#626C65]">
                      {simulationResult.runtime_ms.toFixed(1)} ms
                    </span>
                  </div>
                </div>

                <p className="text-sm text-[#17231F] leading-relaxed">{simulationResult.executive_summary}</p>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    { label: 'Demand Shed', val: `-${simulationResult.impact_metrics.demand_reduction_kw.toFixed(1)} kW` },
                    { label: 'Est. Savings', val: `INR ${simulationResult.impact_metrics.cost_savings_inr.toLocaleString()}` },
                    { label: 'Est. CO2e Avoided', val: `${simulationResult.impact_metrics.carbon_avoided_kg.toFixed(1)} kg` },
                    { label: 'Final Milk Temp', val: `${simulationResult.impact_metrics.final_milk_temp_c.toFixed(2)} C` },
                    { label: 'Past. Hold Temp', val: `${simulationResult.impact_metrics.pasteurizer_temp_c.toFixed(1)} C` },
                    { label: 'Asset Stress', val: `${simulationResult.impact_metrics.equipment_stress_delta}%` },
                  ].map((m) => (
                    <div key={m.label} className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] text-center">
                      <div className="font-mono text-[10px] uppercase text-[#626C65]">{m.label}</div>
                      <div className="font-mono text-sm font-bold text-[#17231F] mt-1">{m.val}</div>
                    </div>
                  ))}
                </div>
              </section>

              {/* 4-Agent Proposals */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-[#17231F]">
                    Agent Proposals &amp; Constraint Validation
                  </h3>
                  <span className="text-xs font-mono text-[#626C65]">Vetoed proposals receive 0 utility</span>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  {simulationResult.agent_proposals.map((prop: SwarmAgentProposal, idx: number) => {
                    const isVetoed = prop.constraint_status === 'VETOED';
                    return (
                      <div
                        key={idx}
                        className={`dg-card p-5 space-y-3 ${
                          isVetoed
                            ? 'border-[#B63A3A]/45 bg-[#B63A3A]/[0.03]'
                            : prop.rank === 1
                            ? 'border-[#176B50]'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#DCE1DA]">
                          <div>
                            <div className="text-sm font-bold text-[#17231F]">{prop.agent_role}</div>
                            <div className="font-mono text-[11px] text-[#626C65]">
                              Rank #{prop.rank} | Utility: {prop.utility_score.toFixed(1)}/100
                            </div>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-mono text-[11px] font-semibold ${
                              isVetoed
                                ? 'bg-[#B63A3A]/10 text-[#9E2A2A] border-[#B63A3A]/30'
                                : 'bg-[#1B5E3D]/10 text-[#1B5E3D] border-[#1B5E3D]/30'
                            }`}
                          >
                            {isVetoed ? <IconClose className="h-3 w-3" /> : <IconCheck className="h-3 w-3" />}
                            <span>{prop.constraint_status}</span>
                          </span>
                        </div>

                        <h4 className="text-sm font-semibold text-[#17231F]">{prop.proposal_title}</h4>

                        {isVetoed && prop.veto_reason && (
                          <div className="p-2.5 rounded-lg bg-[#B63A3A]/10 border border-[#B63A3A]/30 text-xs text-[#9E2A2A]">
                            <strong>Constraint Violation: </strong>
                            {prop.veto_reason}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] font-mono text-xs">
                          <div>
                            <span className="text-[#626C65]">Chiller Cut: </span>
                            <strong className="text-[#17231F]">
                              {prop.parameter_adjustments?.chiller_reduction_pct ?? 0}%
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#626C65]">CIP Delay: </span>
                            <strong className="text-[#17231F]">
                              +{prop.parameter_adjustments?.cip_delay_minutes ?? 0} min
                            </strong>
                          </div>
                        </div>

                        <div className="space-y-1 text-xs text-[#626C65] leading-relaxed">
                          <p><strong className="text-[#17231F]">Rationale:</strong> {prop.rationale}</p>
                          <p><strong className="text-[#17231F]">Risks:</strong> {prop.risks}</p>
                          <p><strong className="text-[#17231F]">Trade-offs:</strong> {prop.trade_offs}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Assumptions Drawer */}
              <section className="dg-card p-4 text-xs">
                <button
                  type="button"
                  onClick={() => setShowAssumptions((v) => !v)}
                  aria-expanded={showAssumptions}
                  className="w-full flex items-center justify-between font-semibold text-[#17231F]"
                >
                  <span>Physics Engine Assumptions &amp; Telemetry Validity</span>
                  <span className="font-mono text-[#176B50]">
                    {showAssumptions ? 'Hide Details' : 'Show Assumptions'}
                  </span>
                </button>
                {showAssumptions && (
                  <div className="mt-3 pt-3 border-t border-[#DCE1DA] space-y-1.5 font-mono text-[11px] text-[#626C65]">
                    {simulationResult.assumptions.map((item, i) => (
                      <div key={i}>- {item}</div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* Simulation History */}
          {history.length > 0 && (
            <section className="dg-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#17231F]">Recent SwarmTwin Runs</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] text-[#626C65] uppercase">
                    <tr>
                      <th className="py-2 px-3">Time</th>
                      <th className="py-2 px-3">Intervention</th>
                      <th className="py-2 px-3">Telemetry</th>
                      <th className="py-2 px-3">Peak Shed</th>
                      <th className="py-2 px-3">Savings</th>
                      <th className="py-2 px-3">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE1DA]">
                    {history.slice(0, 8).map((item) => (
                      <tr key={item.id}>
                        <td className="py-2 px-3 text-[#626C65]">
                          {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-2 px-3 font-sans font-semibold text-[#17231F]">
                          {item.selected_intervention}
                        </td>
                        <td className="py-2 px-3">
                          <StatusBadge label={item.telemetry_status || 'SIMULATED'} />
                        </td>
                        <td className="py-2 px-3 text-[#17231F]">-{item.demand_reduction_kw.toFixed(1)} kW</td>
                        <td className="py-2 px-3 text-[#176B50]">INR {item.cost_savings_inr.toLocaleString()}</td>
                        <td className="py-2 px-3 text-[#626C65]">{item.reasoning_source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { runSimulation, saveSimulationScenario, fetchSavedScenarios } from '../services/api';
import type { SavedScenario } from '../types';
import { PageHeader, EmptyState } from '../components/ui/Primitives';
import { IconPlay, IconCheck } from '../components/ui/Icons';

export const WhatIfSimulator: React.FC = () => {
  const [params, setParams] = useState({
    production_volume_change_pct: 20,
    cleaning_frequency_change: 1,
    energy_efficiency_change_pct: 5,
    packaging_recovery_change_pct: 10,
    recycling_rate_change_pct: 15,
  });

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>([]);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchSavedScenarios().then(setSavedScenarios).catch(() => {});
  }, []);

  const handleRunSimulation = async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await runSimulation(params);
      setResult(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to run simulation.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveScenario = async () => {
    try {
      await saveSimulationScenario(params);
      setSaveSuccess(true);
      const updated = await fetchSavedScenarios();
      setSavedScenarios(updated);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setError(err?.message || 'Failed to save scenario.');
    }
  };

  const handleReset = () => {
    setParams({
      production_volume_change_pct: 0,
      cleaning_frequency_change: 0,
      energy_efficiency_change_pct: 0,
      packaging_recovery_change_pct: 0,
      recycling_rate_change_pct: 0,
    });
    setResult(null);
  };

  const comparisonData = result
    ? [
        {
          metric: 'Energy (kWh)',
          Current: result.current_metrics.energy_kwh,
          Simulated: result.simulated_metrics.energy_kwh,
        },
        {
          metric: 'Recovery (%)',
          Current: result.current_metrics.recovery_rate_pct,
          Simulated: result.simulated_metrics.recovery_rate_pct,
        },
        {
          metric: 'Hygiene Risk',
          Current: result.current_metrics.hygiene_risk_score,
          Simulated: result.simulated_metrics.hygiene_risk_score,
        },
        {
          metric: 'Sustainability',
          Current: result.current_metrics.sustainability_score,
          Simulated: result.simulated_metrics.sustainability_score,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="What-If Sustainability Simulator"
        subtitle="Test operational adjustments against the simulation model to estimate energy, waste, hygiene risk, carbon, and sustainability outcomes."
        badge="SIMULATED ESTIMATE"
        actions={
          <button
            type="button"
            onClick={handleReset}
            className="px-3.5 py-2 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F]"
          >
            Reset Sliders
          </button>
        }
      />

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-[#B63A3A]/10 border border-[#B63A3A]/30 text-xs text-[#B63A3A]">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Controls */}
        <section className="lg:col-span-5 dg-card p-6 space-y-5 min-w-0">
          <h2 className="text-base font-bold text-[#17231F] pb-3 border-b border-[#DCE1DA]">
            Scenario Parameters
          </h2>

          <div className="space-y-4 text-xs">
            {[
              {
                id: 'sim-prod',
                label: 'Production Volume Change',
                min: -30,
                max: 50,
                step: 5,
                value: params.production_volume_change_pct,
                suffix: '%',
                onChange: (v: number) => setParams({ ...params, production_volume_change_pct: v }),
              },
              {
                id: 'sim-cip',
                label: 'Cleaning Frequency (CIP cycles/day)',
                min: -2,
                max: 4,
                step: 1,
                value: params.cleaning_frequency_change,
                suffix: ' cycle/day',
                onChange: (v: number) => setParams({ ...params, cleaning_frequency_change: v }),
              },
              {
                id: 'sim-eff',
                label: 'Energy Efficiency Gain',
                min: -15,
                max: 30,
                step: 5,
                value: params.energy_efficiency_change_pct,
                suffix: '%',
                onChange: (v: number) => setParams({ ...params, energy_efficiency_change_pct: v }),
              },
              {
                id: 'sim-rec',
                label: 'Packaging Recovery Change',
                min: -20,
                max: 40,
                step: 5,
                value: params.packaging_recovery_change_pct,
                suffix: '%',
                onChange: (v: number) => setParams({ ...params, packaging_recovery_change_pct: v }),
              },
              {
                id: 'sim-recy',
                label: 'Recycling Conversion Rate Change',
                min: 0,
                max: 50,
                step: 5,
                value: params.recycling_rate_change_pct,
                suffix: '%',
                onChange: (v: number) => setParams({ ...params, recycling_rate_change_pct: v }),
              },
            ].map((slider) => (
              <div key={slider.id} className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor={slider.id} className="font-medium text-[#17231F]">
                    {slider.label}
                  </label>
                  <span className="font-mono font-semibold text-[#176B50]">
                    {slider.value > 0 ? `+${slider.value}${slider.suffix}` : `${slider.value}${slider.suffix}`}
                  </span>
                </div>
                <input
                  id={slider.id}
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={slider.step}
                  value={slider.value}
                  onChange={(e) => slider.onChange(Number(e.target.value))}
                  className="w-full accent-[#176B50]"
                />
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={handleRunSimulation}
              disabled={loading}
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition disabled:opacity-50"
            >
              <IconPlay className="h-3.5 w-3.5" />
              <span>{loading ? 'Running Simulation...' : 'Simulate Scenario'}</span>
            </button>
            {result && (
              <button
                type="button"
                onClick={handleSaveScenario}
                className="px-4 py-2.5 rounded-lg border border-[#DCE1DA] bg-[#ECEEE9] hover:bg-[#DCE1DA] text-xs font-semibold text-[#17231F]"
              >
                Save Scenario
              </button>
            )}
          </div>

          {saveSuccess && (
            <div role="status" className="p-2.5 rounded-lg bg-[#247A50]/10 border border-[#247A50]/25 text-xs text-[#247A50] flex items-center gap-1.5">
              <IconCheck className="h-4 w-4" />
              <span>Scenario saved to comparison history.</span>
            </div>
          )}
        </section>

        {/* Results */}
        <section className="lg:col-span-7 dg-card p-6 space-y-5 min-w-0">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
            <h2 className="text-base font-bold text-[#17231F]">Predicted Impact &amp; Comparison</h2>
            <span className="font-mono text-[11px] text-[#626C65]">Predictions are modeled estimates</span>
          </div>

          {!result ? (
            <EmptyState
              title="No simulation executed yet"
              description="Adjust parameters on the left and select Simulate Scenario to view before-and-after metrics."
            />
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  {
                    label: 'Energy Demand',
                    value: `${result.simulated_metrics.energy_kwh} kWh`,
                    delta: `${result.predicted_energy_kwh_pct > 0 ? '+' : ''}${result.predicted_energy_kwh_pct}%`,
                  },
                  {
                    label: 'Packaging Waste',
                    value: `${result.simulated_metrics.packaging_waste_kg} kg`,
                    delta: `${result.predicted_waste_qty_pct > 0 ? '+' : ''}${result.predicted_waste_qty_pct}%`,
                  },
                  {
                    label: 'Recovery Rate',
                    value: `${result.simulated_metrics.recovery_rate_pct}%`,
                    delta: `${result.predicted_recovery_rate_pct > 0 ? '+' : ''}${result.predicted_recovery_rate_pct}%`,
                  },
                  {
                    label: 'Hygiene Risk',
                    value: `${result.simulated_metrics.hygiene_risk_score}/100`,
                    delta: `${result.predicted_hygiene_risk_pct > 0 ? '+' : ''}${result.predicted_hygiene_risk_pct}%`,
                  },
                  {
                    label: 'Carbon Estimate',
                    value: `${result.simulated_metrics.carbon_co2e_tonnes} t CO2e`,
                    delta: `${result.predicted_carbon_impact_pct > 0 ? '+' : ''}${result.predicted_carbon_impact_pct}%`,
                  },
                  {
                    label: 'Sustainability Score',
                    value: `${result.simulated_metrics.sustainability_score}/100`,
                    delta: `${result.predicted_sustainability_score_change > 0 ? '+' : ''}${result.predicted_sustainability_score_change} pts`,
                  },
                ].map((tile) => (
                  <div key={tile.label} className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                    <div className="font-mono text-[11px] uppercase text-[#626C65]">{tile.label}</div>
                    <div className="text-base font-bold font-mono text-[#17231F] mt-0.5">{tile.value}</div>
                    <div className="text-xs font-mono text-[#176B50] mt-0.5">Delta: {tile.delta}</div>
                  </div>
                ))}
              </div>

              <div
                className="h-52 w-full"
                role="region"
                aria-label="Bar chart comparing current plant metrics against simulated scenario projections"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#DCE1DA" />
                    <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#626C65' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#626C65' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FAFAF7',
                        borderColor: '#DCE1DA',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend />
                    <Bar dataKey="Current" fill="#626C65" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Simulated" fill="#176B50" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="p-4 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] text-xs text-[#17231F] leading-relaxed">
                <strong className="text-[#176B50] font-mono uppercase text-[11px] block mb-1">
                  Simulated Model Explanation
                </strong>
                {result.ai_explanation}
              </div>
            </div>
          )}

          {savedScenarios.length > 0 && (
            <div className="pt-4 border-t border-[#DCE1DA] space-y-2">
              <h3 className="text-xs font-mono uppercase text-[#626C65]">
                Saved Comparison Scenarios ({savedScenarios.length})
              </h3>
              <div
                tabIndex={0}
                role="region"
                aria-label="Saved comparison scenarios list"
                className="space-y-1.5 max-h-40 overflow-y-auto pr-1 focus:outline-none focus:ring-2 focus:ring-[#176B50] rounded-lg"
              >
                {savedScenarios.map((s) => (
                  <div
                    key={s.id}
                    className="p-2.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[#17231F]">{s.name}</span>
                      <span className="text-[#626C65] ml-2">({s.created_at})</span>
                    </div>
                    <span className="font-mono font-semibold text-[#176B50]">
                      {s.score_change >= 0 ? `+${s.score_change}` : s.score_change} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

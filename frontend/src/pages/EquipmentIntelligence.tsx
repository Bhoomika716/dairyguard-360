import React, { useState, useEffect } from 'react';
import {
  Activity,
  Zap,
  Wrench,
  AlertTriangle,
  Info,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react';
import type { EquipmentItem } from '../types';
import { fetchEquipmentIntelligence } from '../services/api';
import { HelpTooltip, StatusLegend } from '../components/ui/Tooltip';

interface EquipmentIntelligenceProps {
  data?: EquipmentItem[];
}

// Derive a plain-English status sentence for each machine
function getEquipmentStatusSentence(eq: EquipmentItem): { text: string; color: string } {
  if (eq.deviation_pct > 25) {
    return {
      text: `Consuming ${eq.deviation_pct}% more electricity than normal. Inspect immediately.`,
      color: 'text-rose-400',
    };
  }
  if (eq.deviation_pct > 10) {
    return {
      text: `Slightly above normal consumption (+${eq.deviation_pct}%). Monitor closely.`,
      color: 'text-amber-400',
    };
  }
  if (eq.health_score < 70) {
    return {
      text: `Health score is low (${Math.round(eq.health_score)}/100). Schedule a maintenance check.`,
      color: 'text-rose-400',
    };
  }
  if (eq.health_score < 85) {
    return {
      text: `Operating adequately. Consider routine maintenance soon.`,
      color: 'text-amber-400',
    };
  }
  return {
    text: `Operating normally within expected parameters.`,
    color: 'text-emerald-400',
  };
}

export const EquipmentIntelligence: React.FC<EquipmentIntelligenceProps> = ({ data: initialData }) => {
  const [equipmentList, setEquipmentList] = useState<EquipmentItem[]>(initialData || []);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [selectedMachine, setSelectedMachine] = useState<EquipmentItem | null>(null);

  const loadEquipment = async () => {
    try {
      setLoading(true);
      setError(null);
      const items = await fetchEquipmentIntelligence();
      setEquipmentList(items);
      if (items.length > 0 && !selectedMachine) {
        setSelectedMachine(items[0]);
      }
    } catch (err) {
      setError('Could not load equipment data. Check that the backend is running.');
      console.error('Error fetching equipment:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEquipment();
  }, []);

  const totalKw = equipmentList.reduce((acc, eq) => acc + (eq.current_kw || 0), 0);
  const avgHealth = equipmentList.length > 0
    ? Math.round(equipmentList.reduce((acc, eq) => acc + (eq.health_score || 0), 0) / equipmentList.length)
    : 92;
  const activeAnomalies = equipmentList.filter(eq => eq.anomaly_status === 'ANOMALY' || eq.deviation_pct > 20).length;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[300px] gap-3">
        <div className="w-8 h-8 border-4 border-emerald-500/30 border-t-emerald-400 rounded-full animate-spin" />
        <p className="text-slate-400 text-sm">Loading equipment telemetry...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 text-center space-y-3">
        <AlertTriangle className="h-8 w-8 text-rose-400 mx-auto" />
        <p className="text-slate-300 font-medium">{error}</p>
        <button onClick={loadEquipment} className="text-xs text-emerald-400 hover:text-emerald-300 underline">
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/80 border border-slate-800 p-5 rounded-2xl">
        <div>
          <div className="flex items-center space-x-2">
            <Activity className="h-6 w-6 text-emerald-400" />
            <h2 className="text-xl font-bold text-white tracking-wide">Equipment Health Center</h2>
            <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] px-2 py-0.5 rounded font-mono font-bold uppercase">
              LIVE SIMULATED DATA
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Monitor the 6 core plant machines — Chiller Unit A &amp; B, Pasteurizer 1 &amp; 2, Packaging Line 1 &amp; 2.
            <span className="text-slate-500 ml-1">Green = normal · Amber = attention · Red = act now.</span>
          </p>
        </div>

        <button
          onClick={loadEquipment}
          className="flex items-center space-x-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs px-3.5 py-2 rounded-xl transition"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-xl">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs text-slate-400 font-medium">Avg Equipment Health</span>
              <HelpTooltip content="Average health score across all 6 machines. Calculated from power stability and anomaly history. 100 = fully healthy, 0 = critical failure." side="right" />
            </div>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className={`text-2xl font-bold ${avgHealth >= 85 ? 'text-emerald-400' : avgHealth >= 70 ? 'text-amber-400' : 'text-rose-400'}`}>
              {avgHealth}%
            </span>
            <span className="text-xs text-slate-400 font-mono">
              {avgHealth >= 85 ? 'Healthy' : avgHealth >= 70 ? 'Attention' : 'Critical'}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">Formula: Power stability + anomaly history</p>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-xl">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs text-slate-400 font-medium">Total Power Draw</span>
              <HelpTooltip content="Combined electricity consumption (in kW) across all 6 monitored equipment units at this moment." side="right" />
            </div>
            <Zap className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-white">{totalKw.toFixed(1)} kW</span>
            <span className="text-xs text-slate-400 font-mono">Now</span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">Sum of all 6 equipment units</p>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-xl">
          <div className="flex justify-between items-start">
            <div>
              <span className="text-xs text-slate-400 font-medium">Active Anomalies</span>
              <HelpTooltip content="Count of machines drawing more than 20% above their normal (baseline) kW. Each anomaly should be investigated." side="right" />
            </div>
            <AlertTriangle className={`h-4 w-4 ${activeAnomalies > 0 ? 'text-rose-400 animate-pulse' : 'text-slate-500'}`} />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className={`text-2xl font-bold ${activeAnomalies > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
              {activeAnomalies}
            </span>
            <span className="text-xs text-slate-400 font-mono">
              {activeAnomalies > 0 ? 'Needs attention' : 'All normal'}
            </span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">Threshold: &gt;20% above baseline kW</p>
        </div>

        <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-xl">
          <div className="flex justify-between items-start">
            <span className="text-xs text-slate-400 font-medium">Monitoring</span>
            <Info className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline space-x-2">
            <span className="text-sm font-semibold text-sky-300">6 Machines</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">2 chillers, 2 pasteurizers, 2 packaging lines</p>
        </div>
      </div>

      <StatusLegend />

      {/* Equipment Comparison Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-100 flex items-center space-x-2">
            <span>All Equipment — Operating Overview</span>
          </h3>
          <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded font-mono">UPDATED LIVE</span>
        </div>

        {equipmentList.length === 0 ? (
          <div className="py-12 text-center">
            <CheckCircle2 className="h-8 w-8 text-slate-700 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">No equipment data available yet.</p>
            <p className="text-slate-600 text-xs mt-1">Enable Demo Mode in the control bar above to generate simulated readings.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-950/80 text-slate-400 uppercase font-mono text-[10px] border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Equipment</th>
                  <th className="px-4 py-3">Zone</th>
                  <th className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      Current kW
                      <HelpTooltip content="Electricity being drawn right now by this machine." side="top" />
                    </div>
                  </th>
                  <th className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      Normal kW
                      <HelpTooltip content="Expected (baseline) consumption for this machine under normal conditions." side="top" />
                    </div>
                  </th>
                  <th className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      Deviation
                      <HelpTooltip content="How far current consumption is from the normal baseline. Above +20% is an anomaly." side="top" />
                    </div>
                  </th>
                  <th className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      Health
                      <HelpTooltip content="Equipment health score from 0–100. Below 70 = schedule maintenance. Below 50 = act now." side="top" />
                    </div>
                  </th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">What to do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {equipmentList.map((eq) => {
                  const isHighDev = eq.deviation_pct > 20;
                  const isSelected = selectedMachine?.id === eq.id;
                  const statusInfo = getEquipmentStatusSentence(eq);

                  return (
                    <tr
                      key={eq.id}
                      onClick={() => setSelectedMachine(eq)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-emerald-950/30 text-white font-medium' : 'hover:bg-slate-800/50'
                      }`}
                    >
                      <td className="px-4 py-3.5 font-semibold text-slate-100">
                        <div className="flex items-center space-x-2">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${isHighDev ? 'bg-rose-500 animate-ping' : eq.health_score >= 85 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                          <div>
                            <div>{eq.name}</div>
                            <div className="text-[10px] text-slate-500 font-mono">{eq.code}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-400">{eq.zone}</td>
                      <td className="px-4 py-3 font-mono font-bold text-white">{eq.current_kw.toFixed(1)} kW</td>
                      <td className="px-4 py-3 font-mono text-slate-400">{eq.normal_kw.toFixed(1)} kW</td>
                      <td className="px-4 py-3 font-mono">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          eq.deviation_pct > 20
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : eq.deviation_pct > 5
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-emerald-500/10 text-emerald-400'
                        }`}>
                          {eq.deviation_pct > 0 ? `+${eq.deviation_pct}%` : `${eq.deviation_pct}%`}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <div className="flex items-center space-x-2">
                          <div className="w-16 bg-slate-800 h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${eq.health_score > 85 ? 'bg-emerald-500' : eq.health_score > 70 ? 'bg-amber-500' : 'bg-rose-500'}`}
                              style={{ width: `${eq.health_score}%` }}
                            />
                          </div>
                          <span className={eq.health_score > 85 ? 'text-emerald-400' : eq.health_score > 70 ? 'text-amber-400' : 'text-rose-400'}>
                            {Math.round(eq.health_score)}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold font-mono ${
                          eq.operating_state === 'HIGH LOAD'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        }`}>
                          {eq.operating_state}
                        </span>
                      </td>
                      <td className={`px-4 py-3 text-xs truncate max-w-xs ${statusInfo.color}`}>
                        {eq.recommended_action}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Equipment Cards — detailed view */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {equipmentList.map((eq) => {
          const statusInfo = getEquipmentStatusSentence(eq);
          return (
            <div
              key={eq.id}
              className={`bg-slate-900/90 border rounded-2xl p-5 space-y-4 transition shadow-lg ${
                eq.deviation_pct > 20
                  ? 'border-rose-500/30 hover:border-rose-500/50'
                  : eq.deviation_pct > 10
                  ? 'border-amber-500/20 hover:border-amber-500/40'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex justify-between items-start">
                <div>
                  <span className="text-[10px] font-mono text-emerald-400 uppercase font-bold tracking-wider">{eq.code} · {eq.zone}</span>
                  <h4 className="text-base font-bold text-white mt-0.5">{eq.name}</h4>
                </div>
                <span className={`px-2.5 py-1 rounded text-xs font-mono font-bold ${
                  eq.status === 'ATTENTION' || eq.deviation_pct > 20
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                }`}>
                  {eq.operating_state}
                </span>
              </div>

              {/* Plain-English status */}
              <p className={`text-[11px] leading-snug font-medium ${statusInfo.color}`}>
                {statusInfo.text}
              </p>

              <div className="grid grid-cols-3 gap-2 bg-slate-950/60 p-3 rounded-xl text-center font-mono">
                <div>
                  <span className="text-[10px] text-slate-500 block">Current</span>
                  <span className="text-sm font-bold text-white">{eq.current_kw} kW</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Normal</span>
                  <span className="text-sm font-bold text-slate-400">{eq.normal_kw} kW</span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 block">Temp</span>
                  <span className="text-sm font-bold text-cyan-300">{eq.temperature_c ? `${eq.temperature_c}°C` : 'N/A'}</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-mono text-slate-400 mb-1">
                  <span>Equipment Health</span>
                  <span className={`font-bold ${eq.health_score > 85 ? 'text-emerald-400' : eq.health_score > 70 ? 'text-amber-400' : 'text-rose-400'}`}>
                    {Math.round(eq.health_score)}/100
                  </span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${eq.health_score > 85 ? 'bg-emerald-500' : eq.health_score > 70 ? 'bg-amber-500' : 'bg-rose-500'}`}
                    style={{ width: `${eq.health_score}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-slate-600 mt-0.5 font-mono">
                  <span>0 = Critical</span>
                  <span>100 = Perfect</span>
                </div>
              </div>

              <div className="bg-slate-950/40 border border-slate-800/80 p-3 rounded-xl text-xs space-y-1">
                <div className="flex items-center text-slate-400 text-[11px]">
                  <Wrench className="h-3 w-3 text-amber-400 mr-1.5 shrink-0" />
                  <span>Last maintenance: <span className="text-slate-200 font-mono">{eq.last_maintenance}</span></span>
                </div>
                <p className="text-slate-300 text-[11px] leading-tight pt-1">
                  <span className="text-emerald-400 font-medium">Recommended: </span>{eq.recommended_action}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

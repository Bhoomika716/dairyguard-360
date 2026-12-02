import React, { useState, useEffect } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import type { EquipmentItem } from '../types';
import { fetchEquipmentIntelligence } from '../services/api';
import { PageHeader, StatusBadge, LoadingState, ErrorState, EmptyState } from '../components/ui/Primitives';
import { HelpTooltip, StatusLegend } from '../components/ui/Tooltip';
import { IconRefresh } from '../components/ui/Icons';

interface EquipmentIntelligenceProps {
  data?: EquipmentItem[];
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
      if (items.length > 0) {
        setSelectedMachine((prev) => items.find((i: EquipmentItem) => i.id === prev?.id) || items[0]);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not load equipment telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchEquipmentIntelligence()
      .then((items) => {
        if (cancelled) return;
        setEquipmentList(items);
        setError(null);
        if (items.length > 0) {
          setSelectedMachine((prev) => items.find((i: EquipmentItem) => i.id === prev?.id) || items[0]);
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Could not load equipment telemetry.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && equipmentList.length === 0) {
    return <LoadingState label="Loading equipment telemetry..." />;
  }

  if (error && equipmentList.length === 0) {
    return (
      <ErrorState
        title="Equipment Intelligence Unavailable"
        message={error}
        onRetry={loadEquipment}
      />
    );
  }

  const totalKw = equipmentList.reduce((acc, eq) => acc + (eq.current_kw || 0), 0);
  const avgHealth =
    equipmentList.length > 0
      ? Math.round(equipmentList.reduce((acc, eq) => acc + (eq.health_score || 0), 0) / equipmentList.length)
      : 0;
  const activeAnomalies = equipmentList.filter(
    (eq) => eq.anomaly_status === 'ANOMALY' || eq.deviation_pct > 20
  ).length;

  const selectedChartData = (selectedMachine?.trend || []).map((val, idx) => ({
    interval: `T-${(selectedMachine?.trend.length || 7) - 1 - idx}`,
    kw: val,
    baseline: selectedMachine?.normal_kw || 0,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Equipment Intelligence"
        subtitle="Monitor the six core plant units across refrigeration, pasteurization, and packaging lines."
        badge="6 MONITORED UNITS"
        actions={
          <button
            type="button"
            onClick={loadEquipment}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F] transition"
          >
            <IconRefresh className="h-3.5 w-3.5 text-[#176B50]" />
            <span>Refresh</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="dg-card p-4 space-y-1">
          <div className="flex items-center gap-1 text-xs font-mono uppercase text-[#626C65]">
            <span>Average Health</span>
            <HelpTooltip content="Average health score across all 6 monitored units (0 to 100)." />
          </div>
          <div className="text-2xl font-bold font-mono text-[#17231F]">{avgHealth}%</div>
          <p className="text-xs text-[#626C65]">Power stability and anomaly history</p>
        </div>

        <div className="dg-card p-4 space-y-1">
          <div className="text-xs font-mono uppercase text-[#626C65]">Total Power Draw</div>
          <div className="text-2xl font-bold font-mono text-[#17231F]">{totalKw.toFixed(1)} kW</div>
          <p className="text-xs text-[#626C65]">Combined instantaneous demand</p>
        </div>

        <div className="dg-card p-4 space-y-1">
          <div className="text-xs font-mono uppercase text-[#626C65]">Active Anomalies</div>
          <div
            className={`text-2xl font-bold font-mono ${activeAnomalies > 0 ? 'text-[#B63A3A]' : 'text-[#247A50]'
              }`}
          >
            {activeAnomalies}
          </div>
          <p className="text-xs text-[#626C65]">Threshold: &gt; 20% above baseline kW</p>
        </div>

        <div className="dg-card p-4 space-y-1">
          <div className="text-xs font-mono uppercase text-[#626C65]">Plant Coverage</div>
          <div className="text-2xl font-bold font-mono text-[#17231F]">{equipmentList.length} Units</div>
          <p className="text-xs text-[#626C65]">2 chillers, 2 pasteurizers, 2 packagers</p>
        </div>
      </div>

      <StatusLegend />

      {equipmentList.length === 0 ? (
        <EmptyState
          title="No equipment records found"
          description="Seed the local database or enable Demo Controls to inspect machine telemetry."
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 dg-card overflow-hidden min-w-0">
            <div className="px-5 py-3.5 border-b border-[#DCE1DA] flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#17231F]">Machine Comparison Matrix</h2>
              <span className="text-xs text-[#626C65]">Select a row to inspect trend</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] font-mono uppercase text-[#626C65]">
                  <tr>
                    <th className="py-2.5 px-4">Equipment</th>
                    <th className="py-2.5 px-3">Current</th>
                    <th className="py-2.5 px-3">Normal</th>
                    <th className="py-2.5 px-3">Deviation</th>
                    <th className="py-2.5 px-3">Temp</th>
                    <th className="py-2.5 px-3">Health</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE1DA]">
                  {equipmentList.map((eq) => {
                    const isSelected = selectedMachine?.id === eq.id;
                    return (
                      <tr
                        key={eq.id}
                        tabIndex={0}
                        aria-selected={isSelected}
                        onClick={() => setSelectedMachine(eq)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedMachine(eq);
                          }
                        }}
                        className={`cursor-pointer transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#176B50] ${
                          isSelected ? 'bg-[#176B50]/10' : 'hover:bg-[#ECEEE9]/50'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#17231F]">{eq.name}</div>
                          <div className="font-mono text-[11px] text-[#626C65]">
                            {eq.code} / {eq.zone}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-[#17231F] whitespace-nowrap">
                          {eq.current_kw.toFixed(1)} kW
                        </td>
                        <td className="py-3 px-3 font-mono text-[#626C65] whitespace-nowrap">
                          {eq.normal_kw.toFixed(1)} kW
                        </td>
                        <td
                          className={`py-3 px-3 font-mono font-semibold whitespace-nowrap ${eq.deviation_pct > 20
                            ? 'text-[#9E2A2A]'
                            : eq.deviation_pct > 10
                              ? 'text-[#824F09]'
                              : 'text-[#14533E]'
                            }`}
                        >
                          {eq.deviation_pct > 0 ? `+${eq.deviation_pct}%` : `${eq.deviation_pct}%`}
                        </td>
                        <td className="py-3 px-3 font-mono text-[#17231F] whitespace-nowrap">
                          {eq.temperature_c != null ? `${eq.temperature_c} C` : 'N/A'}
                        </td>
                        <td className="py-3 px-3 font-mono font-semibold text-[#17231F]">
                          {Math.round(eq.health_score)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <StatusBadge label={eq.operating_state} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Equipment Inspector */}
          {selectedMachine && (
            <div className="lg:col-span-5 dg-card p-5 space-y-4 min-w-0">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#DCE1DA]">
                <div>
                  <div className="font-mono text-[11px] uppercase text-[#176B50] font-semibold">
                    {selectedMachine.code} / {selectedMachine.zone}
                  </div>
                  <h3 className="text-lg font-bold text-[#17231F]">{selectedMachine.name}</h3>
                </div>
                <StatusBadge label={selectedMachine.operating_state} />
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                  <div className="text-[11px] font-mono text-[#626C65]">Current</div>
                  <div className="text-base font-bold font-mono text-[#17231F] mt-0.5">
                    {selectedMachine.current_kw} kW
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                  <div className="text-[11px] font-mono text-[#626C65]">Baseline</div>
                  <div className="text-base font-bold font-mono text-[#626C65] mt-0.5">
                    {selectedMachine.normal_kw} kW
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                  <div className="text-[11px] font-mono text-[#626C65]">Temp</div>
                  <div className="text-base font-bold font-mono text-[#17231F] mt-0.5">
                    {selectedMachine.temperature_c != null ? `${selectedMachine.temperature_c} C` : 'N/A'}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-mono uppercase text-[#626C65]">
                  Historical Load Profile (kW)
                </div>
                <div
                  className="h-44 w-full"
                  role="region"
                  aria-label={`Historical electrical load chart in kW for ${selectedMachine.name}`}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={selectedChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE1DA" />
                      <XAxis dataKey="interval" tick={{ fontSize: 11, fill: '#626C65' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#626C65' }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FAFAF7',
                          borderColor: '#DCE1DA',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="kw"
                        stroke="#176B50"
                        strokeWidth={2}
                        fill="#176B50"
                        fillOpacity={0.14}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] space-y-1.5 text-xs">
                <div className="text-[#626C65]">
                  Last Maintenance:{' '}
                  <span className="font-mono font-semibold text-[#17231F]">
                    {selectedMachine.last_maintenance}
                  </span>
                </div>
                <div className="text-[#17231F]">
                  <span className="font-semibold text-[#176B50]">Recommended Action: </span>
                  {selectedMachine.recommended_action}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { fetchEnergyIntelligence } from '../services/api';
import { PageHeader, StatusBadge, LoadingState, ErrorState, EmptyState } from '../components/ui/Primitives';

interface EnergyIntelligenceProps {
  data?: any;
}

export const EnergyIntelligence: React.FC<EnergyIntelligenceProps> = ({ data: initialData }) => {
  const [fetchedData, setFetchedData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<'hourly' | 'daily' | 'weekly'>('daily');

  const energyData = timeframe === 'daily' && !fetchedData ? initialData : fetchedData ?? initialData;

  const loadEnergy = async (tf: 'hourly' | 'daily' | 'weekly') => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchEnergyIntelligence(tf);
      setFetchedData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load energy telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchEnergyIntelligence(timeframe)
      .then((res) => {
        if (!cancelled) {
          setFetchedData(res);
          setError(null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Could not load energy telemetry.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [timeframe]);

  if (loading && !energyData) return <LoadingState label="Loading Energy Intelligence..." />;
  if (error && !energyData) {
    return (
      <ErrorState
        title="Energy Intelligence Offline"
        message={error}
        onRetry={() => loadEnergy(timeframe)}
      />
    );
  }

  const current = energyData || {};
  const readings = current.readings || [];
  const machineBreakdown = current.machine_breakdown || [];
  const anomalyLogs = current.anomaly_logs || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Energy Intelligence"
        subtitle="Electrical intensity per litre, machine load distribution, and Isolation Forest anomaly detection."
        badge="SIMULATED TELEMETRY"
        actions={
          <div className="inline-flex rounded-lg border border-[#DCE1DA] bg-[#ECEEE9] p-1" role="group" aria-label="Timeframe filter">
            {(['hourly', 'daily', 'weekly'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1 rounded-md text-xs font-mono capitalize transition ${timeframe === tf
                  ? 'bg-[#176B50] text-white font-semibold'
                  : 'text-[#626C65] hover:text-[#17231F]'
                  }`}
              >
                {tf}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="dg-card p-5 space-y-1.5">
          <span className="text-xs font-mono uppercase text-[#626C65]">Energy Intensity</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">
            {current.current_efficiency_kwh_l ?? '--'}{' '}
            <span className="text-sm font-normal text-[#626C65]">kWh/L</span>
          </div>
          <div className="text-xs text-[#626C65]">
            Target: <span className="font-mono font-semibold text-[#17231F]">{current.target_efficiency_kwh_l ?? 0.0017} kWh/L</span>{' '}
            ({current.efficiency_deviation_pct > 0 ? `+${current.efficiency_deviation_pct}%` : `${current.efficiency_deviation_pct ?? 0}%`})
          </div>
        </div>

        <div className="dg-card p-5 space-y-1.5">
          <span className="text-xs font-mono uppercase text-[#626C65]">Peak Load &amp; Power Factor</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">
            {current.peak_energy_kw ?? '--'}{' '}
            <span className="text-sm font-normal text-[#626C65]">kW</span>
          </div>
          <div className="text-xs text-[#626C65]">
            Average Power Factor: <span className="font-mono font-semibold text-[#17231F]">{current.avg_power_factor ?? '--'}</span>
          </div>
        </div>

        <div className="dg-card p-5 space-y-1.5">
          <span className="text-xs font-mono uppercase text-[#626C65]">Refrigeration Load Share</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">
            {current.refrigeration_share_pct ?? '--'}%
          </div>
          <div className="text-xs text-[#626C65]">
            Active Plant Demand: <span className="font-mono font-semibold text-[#17231F]">{current.current_plant_kw ?? '--'} kW</span>
          </div>
        </div>
      </div>

      {/* Historical Energy Chart */}
      <div className="dg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#17231F]">Energy Consumption Trend</h2>
            {current.timeframe_note && (
              <p className="text-xs text-[#626C65]">{current.timeframe_note}</p>
            )}
          </div>
          <span className="font-mono text-xs text-[#626C65]">kWh / Interval</span>
        </div>

        {readings.length === 0 ? (
          <EmptyState
            title="No energy readings available for this timeframe"
            description="Trigger simulated ticks from the Demo Control Bar to populate interval telemetry."
          />
        ) : (
          <div
            className="h-72 w-full"
            role="region"
            aria-label={`Area chart of plant energy consumption in kWh for ${timeframe} timeframe`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={readings}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE1DA" />
                <XAxis dataKey="timestamp" tick={{ fontSize: 11, fill: '#626C65' }} />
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
                  dataKey="total_kwh"
                  stroke="#176B50"
                  strokeWidth={2}
                  fill="#176B50"
                  fillOpacity={0.14}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Machine Breakdown */}
        <div className="dg-card p-5 space-y-4 min-w-0">
          <h2 className="text-base font-bold text-[#17231F]">Machine-Wise Power Draw (kW)</h2>
          <div
            className="h-64 w-full"
            role="region"
            aria-label="Bar chart of active electrical power draw in kW across monitored dairy equipment"
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={machineBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DCE1DA" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#626C65' }} interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#626C65' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FAFAF7',
                    borderColor: '#DCE1DA',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="power_kw" fill="#176B50" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* DB-backed Anomaly Log */}
        <div className="dg-card p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#17231F]">Anomaly Detection Log</h2>
            <span className="px-2 py-0.5 rounded border border-[#DCE1DA] bg-[#ECEEE9] font-mono text-[11px] text-[#626C65]">
              IsolationForest + Statistical
            </span>
          </div>

          {anomalyLogs.length === 0 ? (
            <EmptyState
              title="No active energy anomalies recorded"
              description="Energy intensity is operating within the expected threshold relative to production output."
            />
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Anomaly detection log entries"
              className="space-y-3 max-h-64 overflow-y-auto pr-1 focus:outline-none focus:ring-2 focus:ring-[#176B50] rounded-lg"
            >
              {anomalyLogs.map((log: any) => (
                <div key={log.id} className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#626C65]">{log.timestamp}</span>
                    <StatusBadge label={log.severity} />
                  </div>
                  <div className="text-xs font-mono text-[#17231F] flex flex-wrap gap-4">
                    <span>Observed: <strong>{log.observed_kwh} kWh</strong></span>
                    <span>Expected: <strong>{log.expected_kwh} kWh</strong></span>
                    <span className="text-[#B63A3A] font-semibold">
                      Deviation: {log.deviation_pct > 0 ? `+${log.deviation_pct}%` : `${log.deviation_pct}%`}
                    </span>
                  </div>
                  <p className="text-xs text-[#626C65]">
                    {Array.isArray(log.possible_factors) ? log.possible_factors.join(' ') : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

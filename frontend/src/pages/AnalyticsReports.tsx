import React, { useState, useEffect } from 'react';
import { fetchReports } from '../services/api';
import { PageHeader, StatusBadge, LoadingState, ErrorState } from '../components/ui/Primitives';
import { IconDownload } from '../components/ui/Icons';

export const AnalyticsReports: React.FC = () => {
  const [reportType, setReportType] = useState<'daily' | 'weekly' | 'monthly' | 'waste' | 'energy'>('daily');
  const [days, setDays] = useState<number>(7);
  const [reportData, setReportData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = async (type: string, d: number) => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchReports(type, d);
      setReportData(data);
    } catch (err: any) {
      setError(err?.message || 'Could not generate report from backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetchReports(reportType, days)
      .then((data) => {
        if (!cancelled) {
          setReportData(data);
          setError(null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Could not generate report from backend.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reportType, days]);

  const handleExportCSV = () => {
    if (!reportData) return;
    const s = reportData.summary;
    const lines = [
      'Section,Metric,Value',
      `Report,Title,"${reportData.report_title}"`,
      `Report,Period Days,${reportData.period_days}`,
      `Report,Generated At,${reportData.generated_at}`,
      `Summary,Total Production Litres,${s.total_production_litres}`,
      `Summary,Total Energy kWh,${s.total_energy_kwh ?? s.total_energy_mwh}`,
      `Summary,Average Energy kWh,${s.avg_energy_kwh ?? s.avg_energy_mwh}`,
      `Summary,Hygiene Compliance Score %,${s.hygiene_compliance_score}`,
      `Summary,Equipment Health Average,${s.equipment_health_average}`,
      `Summary,Packaging Recovery Rate %,${s.packaging_recovery_rate}`,
      `Summary,Overall Sustainability Score,${s.overall_sustainability_score}`,
      `Summary,Estimated Carbon Avoided Tonnes,${s.carbon_avoided_tonnes}`,
      `Summary,Total Waste Logged kg,${s.total_waste_logged_kg}`,
    ];
    (reportData.equipment_breakdown || []).forEach((eq: any) => {
      lines.push(`Equipment,"${eq.equipment} (${eq.code})","${eq.power_kw} kW / Health ${eq.health} / ${eq.status}"`);
    });

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `DairyGuard_${reportType}_${days}d_Report.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading && !reportData) return <LoadingState label="Compiling database report..." />;
  if (error && !reportData) {
    return (
      <ErrorState
        title="Reports Unavailable"
        message={error}
        onRetry={() => loadReport(reportType, days)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Analytics & Operations Reports"
        subtitle="Database-calculated summaries across production, energy, hygiene, circular packaging, and equipment comparisons."
        badge="SIMULATED DATA EXPORT"
        actions={
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={!reportData}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition disabled:opacity-50"
          >
            <IconDownload className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        }
      />

      <div className="dg-card p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'daily', label: 'Daily Operations' },
            { id: 'weekly', label: 'Weekly Sustainability' },
            { id: 'monthly', label: 'Monthly Compliance' },
            { id: 'waste', label: 'Waste & Recovery' },
            { id: 'energy', label: 'Energy Efficiency' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportType(tab.id as any)}
              className={`px-3 py-1.5 rounded-md font-medium transition ${
                reportType === tab.id
                  ? 'bg-[#176B50] text-white font-semibold'
                  : 'bg-[#ECEEE9] text-[#626C65] hover:text-[#17231F]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="report-days-select" className="font-mono text-[#626C65]">
            Window:
          </label>
          <select
            id="report-days-select"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="dg-input px-2.5 py-1 text-xs font-mono"
          >
            <option value={1}>Last 1 Day</option>
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>
        </div>
      </div>

      {reportData && (
        <div className="space-y-6">
          <section className="dg-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#DCE1DA]">
              <div>
                <h2 className="text-lg font-bold text-[#17231F]">{reportData.report_title}</h2>
                <p className="text-xs text-[#626C65] font-mono">
                  {reportData.plant} | Window: {reportData.period_days} day(s) | Generated: {reportData.generated_at}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded border border-[#DCE1DA] bg-[#ECEEE9] font-mono text-[11px] text-[#626C65]">
                Energy Records: {reportData.record_counts?.energy ?? 0} | Hygiene Records: {reportData.record_counts?.hygiene ?? 0}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Production', val: `${Number(reportData.summary.total_production_litres).toLocaleString()} L` },
                { label: 'Total Energy', val: `${reportData.summary.total_energy_kwh ?? reportData.summary.total_energy_mwh} kWh` },
                { label: 'Hygiene Avg', val: `${reportData.summary.hygiene_compliance_score}%` },
                { label: 'Equipment Health Avg', val: `${reportData.summary.equipment_health_average}/100` },
                { label: 'Packaging Recovery', val: `${reportData.summary.packaging_recovery_rate}%` },
                { label: 'Sustainability Avg', val: `${reportData.summary.overall_sustainability_score}/100` },
                { label: 'Est. CO2e Avoided', val: `${reportData.summary.carbon_avoided_tonnes} t` },
                { label: 'Logged Waste', val: `${reportData.summary.total_waste_logged_kg} kg` },
              ].map((m) => (
                <div key={m.label} className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                  <div className="font-mono text-[11px] uppercase text-[#626C65]">{m.label}</div>
                  <div className="font-mono text-lg font-bold text-[#17231F] mt-1">{m.val}</div>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] text-xs text-[#17231F]">
              <strong className="font-mono uppercase text-[#176B50] block mb-1">Summary Observation</strong>
              {reportData.top_ai_recommendation}
            </div>
          </section>

          <section className="dg-card p-5 space-y-3">
            <h3 className="text-base font-bold text-[#17231F]">Equipment Performance Comparison</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] font-mono uppercase text-[#626C65]">
                  <tr>
                    <th className="py-2.5 px-4">Unit</th>
                    <th className="py-2.5 px-3">Zone</th>
                    <th className="py-2.5 px-3">Current kW</th>
                    <th className="py-2.5 px-3">Baseline kW</th>
                    <th className="py-2.5 px-3">Health</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE1DA]">
                  {(reportData.equipment_breakdown || []).map((eq: any, idx: number) => (
                    <tr key={idx}>
                      <td className="py-2.5 px-4 font-semibold text-[#17231F]">{eq.equipment}</td>
                      <td className="py-2.5 px-3 text-[#626C65]">{eq.zone}</td>
                      <td className="py-2.5 px-3 font-mono text-[#17231F]">{eq.power_kw} kW</td>
                      <td className="py-2.5 px-3 font-mono text-[#626C65]">{eq.normal_kw} kW</td>
                      <td className="py-2.5 px-3 font-mono text-[#17231F]">{eq.health}/100</td>
                      <td className="py-2.5 px-4 text-right"><StatusBadge label={eq.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

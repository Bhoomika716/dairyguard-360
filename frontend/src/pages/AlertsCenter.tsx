import React, { useState, useEffect } from 'react';
import { 
  AlertTriangle, 
  AlertOctagon,
  Filter,
  CheckCircle,
  Info,
  Eye,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { fetchAlerts, acknowledgeAlert, resolveAlert } from '../services/api';
import type { AlertItem } from '../types';
import { HelpTooltip } from '../components/ui/Tooltip';

interface AlertsCenterProps {
  onTriggerIncident: (scenario?: string) => void;
}

export const AlertsCenter: React.FC<AlertsCenterProps> = ({ onTriggerIncident }) => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadAlerts = () => {
    fetchAlerts()
      .then(setAlerts)
      .catch(console.error);
  };

  useEffect(() => {
    loadAlerts();
  }, []);

  const showConfirmation = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 4000);
  };

  const handleAcknowledge = async (id: number, title: string) => {
    try {
      await acknowledgeAlert(id);
      loadAlerts();
      showConfirmation(`✓ Alert acknowledged: "${title}". An operator has seen this alert.`);
    } catch (err) {
      console.error(err);
    }
  };

  const handleResolve = async (id: number, title: string) => {
    try {
      await resolveAlert(id);
      loadAlerts();
      showConfirmation(`✓ Alert resolved: "${title}". Marked as addressed in the system.`);
    } catch (err) {
      console.error(err);
    }
  };

  const categories = ['ALL', 'Energy', 'Hygiene', 'Equipment', 'Packaging', 'Sustainability', 'System'];
  const statuses = ['ALL', 'CRITICAL', 'WARNING', 'INFO', 'RESOLVED'];

  const filteredAlerts = alerts.filter(al => {
    const matchCat = categoryFilter === 'ALL' || al.category.toLowerCase() === categoryFilter.toLowerCase();
    let matchSev = true;
    if (statusFilter === 'CRITICAL') matchSev = al.severity === 'CRITICAL';
    else if (statusFilter === 'WARNING') matchSev = (al.severity as string) === 'HIGH' || (al.severity as string) === 'MEDIUM' || (al.severity as string) === 'WARNING';
    else if (statusFilter === 'INFO') matchSev = al.severity === 'LOW' || al.severity === 'INFO';
    else if (statusFilter === 'RESOLVED') matchSev = al.status === 'RESOLVED';
    return matchCat && matchSev;
  });

  const criticalCount = alerts.filter(a => a.severity === 'CRITICAL' && a.status !== 'RESOLVED').length;
  const openCount = alerts.filter(a => a.status === 'NEW' || a.status === 'OPEN').length;
  const resolvedCount = alerts.filter(a => a.status === 'RESOLVED').length;

  const getSeverityBadge = (sev: string) => {
    switch (sev) {
      case 'CRITICAL': return 'bg-rose-500/20 text-rose-400 border-rose-500/40 animate-pulse';
      case 'HIGH':
      case 'WARNING': return 'bg-amber-500/20 text-amber-400 border-amber-500/40';
      case 'MEDIUM': return 'bg-sky-500/20 text-sky-400 border-sky-500/40';
      default: return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const formatTime = (ts: string) => {
    if (!ts) return '—';
    try {
      const d = new Date(ts);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return ts;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/80 border border-slate-800 p-5 rounded-2xl">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-400" />
            Smart Alert &amp; Incident Center
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            All plant alerts in one place — from live simulation telemetry. Acknowledge when seen, Resolve when fixed.
          </p>
        </div>

        <button
          onClick={() => onTriggerIncident('general')}
          className="flex items-center space-x-2 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-lg shadow-rose-950/40 border border-rose-400/40 transition"
          title="Trigger a simulated multi-system plant incident for demonstration"
        >
          <AlertOctagon className="h-4 w-4 animate-pulse" />
          <span>RUN PLANT INCIDENT</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-3 gap-3 text-xs">
        <div className="bg-slate-900/90 border border-rose-500/30 rounded-xl p-3 text-center space-y-0.5">
          <div className="text-2xl font-black text-rose-400 font-mono">{criticalCount}</div>
          <div className="text-slate-400">Critical / Unresolved</div>
        </div>
        <div className="bg-slate-900/90 border border-amber-500/30 rounded-xl p-3 text-center space-y-0.5">
          <div className="text-2xl font-black text-amber-400 font-mono">{openCount}</div>
          <div className="text-slate-400">Open (needs action)</div>
        </div>
        <div className="bg-slate-900/90 border border-emerald-500/30 rounded-xl p-3 text-center space-y-0.5">
          <div className="text-2xl font-black text-emerald-400 font-mono">{resolvedCount}</div>
          <div className="text-slate-400">Resolved</div>
        </div>
      </div>

      {/* Acknowledge vs Resolve explanation */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-xl px-4 py-3 flex flex-col sm:flex-row gap-4 text-xs">
        <div className="flex items-start gap-2 flex-1">
          <Eye className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
          <div>
            <span className="font-bold text-amber-300">Acknowledge</span>
            <p className="text-slate-400 mt-0.5">Marks that an operator has seen this alert. The issue is still active and requires further action.</p>
          </div>
        </div>
        <div className="hidden sm:block w-px bg-slate-700" />
        <div className="flex items-start gap-2 flex-1">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 mt-0.5 shrink-0" />
          <div>
            <span className="font-bold text-emerald-300">Resolve</span>
            <p className="text-slate-400 mt-0.5">Marks the alert as addressed and no longer active. Only resolve once the issue has actually been fixed.</p>
          </div>
        </div>
        <div className="hidden sm:block w-px bg-slate-700" />
        <div className="flex items-start gap-2">
          <Info className="h-4 w-4 text-sky-400 mt-0.5 shrink-0" />
          <div>
            <span className="font-bold text-sky-300">All data is LIVE SIMULATED</span>
            <p className="text-slate-400 mt-0.5">No real plant systems are connected. Alerts are generated by the simulation engine.</p>
          </div>
        </div>
      </div>

      {/* Confirmation message */}
      {actionMsg && (
        <div className="flex items-center gap-2 bg-emerald-950/40 border border-emerald-500/30 rounded-xl px-4 py-3 text-xs text-emerald-300">
          <CheckCircle className="h-4 w-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Category & Status Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-slate-900/90 border border-slate-800 p-3 rounded-xl text-xs">
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 md:pb-0">
          <Filter className="h-3.5 w-3.5 text-slate-500 mr-1 shrink-0" />
          <span className="text-slate-500 text-[10px] uppercase font-mono mr-1">Category:</span>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-lg font-mono font-medium transition ${
                categoryFilter === cat
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center space-x-1.5 overflow-x-auto pt-1 md:pt-0 border-t md:border-t-0 border-slate-800">
          <span className="text-slate-500 text-[10px] uppercase font-mono mr-1">Severity:</span>
          {statuses.map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-lg font-mono font-medium transition ${
                statusFilter === st
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Alerts Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/80 text-slate-400 font-mono text-[10px] uppercase border-b border-slate-800">
              <tr>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Severity</th>
                <th className="py-3 px-4">
                  <div className="flex items-center gap-1">
                    Alert &amp; What Happened
                    <HelpTooltip content="Each alert shows what occurred and why it matters for your plant." side="right" />
                  </div>
                </th>
                <th className="py-3 px-4">Affected Area</th>
                <th className="py-3 px-4">What to Do</th>
                <th className="py-3 px-4">
                  <div className="flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Time
                  </div>
                </th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filteredAlerts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500/40 mx-auto mb-3" />
                    <p className="text-slate-400 font-medium text-sm">No alerts match the selected filters.</p>
                    <p className="text-slate-600 text-xs mt-1">
                      {categoryFilter === 'ALL' && statusFilter === 'ALL'
                        ? 'No active alerts — your plant is running cleanly. Use the Demo Control Bar to trigger a simulated incident.'
                        : 'Try changing the category or severity filter to see other alerts.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredAlerts.map((al) => (
                  <tr key={al.id} className="hover:bg-slate-800/40 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-200">{al.category}</td>
                    <td className="py-3.5 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${getSeverityBadge(al.severity)}`}>
                        {al.severity}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-bold text-slate-100">{al.title}</div>
                      <p className="text-[11px] text-slate-400 mt-0.5 leading-tight">{al.message}</p>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-300">
                      <span className="bg-slate-800 px-2 py-0.5 rounded border border-slate-700 text-[11px]">
                        {al.affected_target || 'Plant Wide'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-300 max-w-xs text-[11px] leading-tight">
                      {al.recommended_action ? (
                        <span className="text-emerald-400">{al.recommended_action}</span>
                      ) : (
                        <span className="text-slate-500 font-mono">Inspect logs</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-500 text-[10px] whitespace-nowrap">
                      {formatTime(al.timestamp)}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px]">
                      <span className={`px-2 py-0.5 rounded font-bold ${
                        al.status === 'NEW' || al.status === 'OPEN' ? 'text-rose-400 bg-rose-500/10 border border-rose-500/30' :
                        al.status === 'ACKNOWLEDGED' ? 'text-amber-400 bg-amber-500/10 border border-amber-500/30' :
                        'text-emerald-400 bg-emerald-500/10 border border-emerald-500/30'
                      }`}>
                        {al.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {(al.status === 'NEW' || al.status === 'OPEN') && (
                        <button
                          onClick={() => handleAcknowledge(al.id, al.title)}
                          className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-[10px] font-mono font-bold transition"
                          title="I have seen this alert — it still needs attention"
                        >
                          Acknowledge
                        </button>
                      )}
                      {al.status !== 'RESOLVED' && (
                        <button
                          onClick={() => handleResolve(al.id, al.title)}
                          className="px-2.5 py-1 rounded bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono font-bold transition"
                          title="The issue has been fixed — mark as resolved"
                        >
                          Resolve
                        </button>
                      )}
                      {al.status === 'RESOLVED' && (
                        <span className="text-slate-500 text-[10px] font-mono flex items-center justify-end gap-1">
                          <CheckCircle className="h-3 w-3 text-emerald-500" /> Resolved
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

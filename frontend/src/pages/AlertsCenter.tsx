import React, { useState, useEffect } from 'react';
import {
  fetchAlerts,
  acknowledgeAlert,
  resolveAlert,
  postAlertAction,
  fetchIncidentTimeline,
  fetchRootCauseAnalysis,
} from '../services/api';
import type { AlertItem, IncidentStep, RootCauseData } from '../types';
import { PageHeader, StatusBadge, EmptyState } from '../components/ui/Primitives';
import { IconCheck } from '../components/ui/Icons';

interface AlertsCenterProps {
  onTriggerIncident: (scenario?: string) => Promise<void> | void;
}

const ASSIGNEES = [
  'Plant Manager',
  'Quality Manager',
  'Maintenance Lead',
  'Sustainability Manager',
];

export const AlertsCenter: React.FC<AlertsCenterProps> = ({ onTriggerIncident }) => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [timeline, setTimeline] = useState<IncidentStep[]>([]);
  const [rootCause, setRootCause] = useState<RootCauseData | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const loadAll = () => {
    fetchAlerts().then(setAlerts).catch(() => {});
    fetchIncidentTimeline().then(setTimeline).catch(() => {});
    fetchRootCauseAnalysis().then(setRootCause).catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, []);

  const showConfirmation = (msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 4000);
  };

  const handleAcknowledge = async (id: number, title: string) => {
    try {
      await acknowledgeAlert(id);
      loadAll();
      showConfirmation(`Alert acknowledged: "${title}".`);
    } catch (err) {
      console.error(err);
    }
  };

  const handleAssign = async (id: number, assignee: string) => {
    try {
      await postAlertAction(id, 'ASSIGN', assignee);
      loadAll();
      showConfirmation(`Alert #${id} assigned to ${assignee}.`);
    } catch (err) {
      console.error(err);
    }
  };

  const handleResolve = async (id: number, title: string) => {
    try {
      await resolveAlert(id);
      loadAll();
      showConfirmation(`Alert resolved: "${title}".`);
    } catch (err) {
      console.error(err);
    }
  };

  const categories = ['ALL', 'Energy', 'Hygiene', 'Equipment', 'Packaging', 'Sustainability'];
  const severities = ['ALL', 'CRITICAL', 'WARNING', 'INFO', 'RESOLVED'];

  const filteredAlerts = alerts.filter((al) => {
    const matchCat = categoryFilter === 'ALL' || al.category.toLowerCase() === categoryFilter.toLowerCase();
    let matchSev = true;
    if (statusFilter === 'CRITICAL') matchSev = al.severity === 'CRITICAL';
    else if (statusFilter === 'WARNING') matchSev = ['HIGH', 'MEDIUM', 'WARNING'].includes(al.severity);
    else if (statusFilter === 'INFO') matchSev = ['LOW', 'INFO'].includes(al.severity);
    else if (statusFilter === 'RESOLVED') matchSev = al.status === 'RESOLVED';
    return matchCat && matchSev;
  });

  const criticalCount = alerts.filter((a) => a.severity === 'CRITICAL' && a.status !== 'RESOLVED').length;
  const openCount = alerts.filter((a) => a.status === 'NEW' || a.status === 'OPEN').length;
  const resolvedCount = alerts.filter((a) => a.status === 'RESOLVED').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Alerts & Incident Management"
        subtitle="Acknowledge, assign, and resolve plant alerts, inspect incident chronology, and review database-grounded root cause analysis."
        badge="SIMULATED INCIDENT LOG"
        actions={
          <button
            type="button"
            onClick={() => onTriggerIncident('general')}
            className="px-4 py-2 rounded-lg bg-[#B63A3A] hover:bg-[#992E2E] text-white text-xs font-semibold transition"
          >
            Trigger Simulated Incident
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="dg-card p-4">
          <div className="font-mono text-xs uppercase text-[#626C65]">Critical Unresolved</div>
          <div className="text-2xl font-bold font-mono text-[#B63A3A] mt-1">{criticalCount}</div>
        </div>
        <div className="dg-card p-4">
          <div className="font-mono text-xs uppercase text-[#626C65]">Open (Action Needed)</div>
          <div className="text-2xl font-bold font-mono text-[#A96B16] mt-1">{openCount}</div>
        </div>
        <div className="dg-card p-4">
          <div className="font-mono text-xs uppercase text-[#626C65]">Resolved</div>
          <div className="text-2xl font-bold font-mono text-[#247A50] mt-1">{resolvedCount}</div>
        </div>
      </div>

      {actionMsg && (
        <div role="status" className="p-3 rounded-lg bg-[#247A50]/10 border border-[#247A50]/25 text-xs text-[#247A50] font-medium flex items-center gap-2">
          <IconCheck className="h-4 w-4" />
          <span>{actionMsg}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="dg-card p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] uppercase text-[#626C65] mr-1">Category:</span>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-md font-mono transition ${
                categoryFilter === cat
                  ? 'bg-[#176B50] text-white font-semibold'
                  : 'bg-[#ECEEE9] text-[#626C65] hover:text-[#17231F]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] uppercase text-[#626C65] mr-1">Filter:</span>
          {severities.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1 rounded-md font-mono transition ${
                statusFilter === st
                  ? 'bg-[#176B50] text-white font-semibold'
                  : 'bg-[#ECEEE9] text-[#626C65] hover:text-[#17231F]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Alerts Table */}
      <section className="dg-card overflow-hidden">
        {filteredAlerts.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No alerts match the active filters"
              description="Adjust category/severity filters or trigger a simulated incident to test alert management."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] font-mono uppercase text-[#626C65]">
                <tr>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-3">Severity</th>
                  <th className="py-3 px-4">Alert Details</th>
                  <th className="py-3 px-3">Assigned To</th>
                  <th className="py-3 px-3">Time</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE1DA]">
                {filteredAlerts.map((al) => (
                  <tr key={al.id} className="hover:bg-[#ECEEE9]/40">
                    <td className="py-3 px-4 font-mono font-semibold text-[#17231F]">{al.category}</td>
                    <td className="py-3 px-3">
                      <StatusBadge label={al.severity} />
                    </td>
                    <td className="py-3 px-4 max-w-sm">
                      <div className="font-semibold text-[#17231F]">{al.title}</div>
                      <p className="text-[#626C65] mt-0.5">{al.message}</p>
                    </td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Assign alert ${al.title}`}
                        value={al.assigned_to || 'Plant Manager'}
                        disabled={al.status === 'RESOLVED'}
                        onChange={(e) => handleAssign(al.id, e.target.value)}
                        className="dg-input px-2 py-1 text-xs"
                      >
                        {ASSIGNEES.map((person) => (
                          <option key={person} value={person}>
                            {person}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3 font-mono text-[#626C65] whitespace-nowrap">{al.timestamp}</td>
                    <td className="py-3 px-3">
                      <StatusBadge label={al.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {(al.status === 'NEW' || al.status === 'OPEN') && (
                        <button
                          type="button"
                          onClick={() => handleAcknowledge(al.id, al.title)}
                          className="px-2.5 py-1 rounded border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-[#17231F] font-medium"
                        >
                          Acknowledge
                        </button>
                      )}
                      {al.status !== 'RESOLVED' && (
                        <button
                          type="button"
                          onClick={() => handleResolve(al.id, al.title)}
                          className="px-2.5 py-1 rounded bg-[#176B50] hover:bg-[#11543E] text-white font-semibold"
                        >
                          Resolve
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Incident Timeline & Root Cause Analysis */}
      <section className="grid lg:grid-cols-2 gap-6">
        <div className="dg-card p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between pb-2 border-b border-[#DCE1DA]">
            <h2 className="text-base font-bold text-[#17231F]">Cascading Incident Timeline</h2>
            <span className="font-mono text-[11px] text-[#626C65]">Reference Scenario</span>
          </div>
          <div className="space-y-2.5 text-xs">
            {timeline.map((step, i) => (
              <div key={i} className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-[#176B50]">{step.time}</span>
                  <div>
                    <div className="font-semibold text-[#17231F]">{step.event}</div>
                    <div className="text-[#626C65]">{step.domain}</div>
                  </div>
                </div>
                <StatusBadge label={step.severity} />
              </div>
            ))}
          </div>
        </div>

        {rootCause && (
          <div className="dg-card p-5 space-y-4 min-w-0">
            <div className="flex items-center justify-between pb-2 border-b border-[#DCE1DA]">
              <h2 className="text-base font-bold text-[#17231F]">AI Root Cause Analysis</h2>
              <span className="font-mono text-[11px] text-[#626C65]">
                {rootCause.reasoning_source || 'DETERMINISTIC_DB_RULES'}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                <div className="font-mono uppercase text-[10px] text-[#626C65] mb-1">What Happened</div>
                <p className="text-[#17231F] font-medium">{rootCause.what_happened}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                <div className="font-mono uppercase text-[10px] text-[#626C65] mb-1">Contributing Mechanism</div>
                <p className="text-[#17231F]">{rootCause.why_did_it_happen}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA]">
                <div className="font-mono uppercase text-[10px] text-[#176B50] font-semibold mb-1">
                  Recommended Actions
                </div>
                <ul className="space-y-1 text-[#17231F]">
                  {rootCause.recommended_actions.map((a, idx) => (
                    <li key={idx}>{a}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

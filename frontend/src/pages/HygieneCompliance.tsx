import React, { useState, useEffect } from 'react';
import {
  createCorrectiveAction,
  updateCorrectiveAction,
  fetchHygieneData,
} from '../services/api';
import type { HygieneArea, CorrectiveAction } from '../types';
import { PageHeader, StatusBadge, LoadingState, ErrorState, EmptyState } from '../components/ui/Primitives';
import { IconPlus, IconClose, IconCheck } from '../components/ui/Icons';

interface HygieneComplianceProps {
  data?: any;
  onRefresh?: () => void;
}

export const HygieneCompliance: React.FC<HygieneComplianceProps> = ({ data: initialData, onRefresh }) => {
  const [fetchedData, setFetchedData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [error, setError] = useState<string | null>(null);
  const [selectedZone, setSelectedZone] = useState<HygieneArea | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    issue: '',
    area: 'Packaging Floor',
    severity: 'MEDIUM',
    assigned_to: 'Karan Verma (QA Lead)',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const hygieneData = fetchedData ?? initialData;

  const loadHygiene = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchHygieneData();
      setFetchedData(res);
    } catch (err: any) {
      setError(err?.message || 'Could not load hygiene compliance data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialData) return;
    let cancelled = false;
    fetchHygieneData()
      .then((res) => {
        if (!cancelled) {
          setFetchedData(res);
          setError(null);
        }
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err?.message || 'Could not load hygiene compliance data.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialData]);

  useEffect(() => {
    if (!selectedZone && !showModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedZone(null);
        setShowModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedZone, showModal]);

  if (loading && !hygieneData) return <LoadingState label="Loading Hygiene & Compliance..." />;
  if (error && !hygieneData) {
    return (
      <ErrorState
        title="Hygiene Compliance Offline"
        message={error}
        onRetry={loadHygiene}
      />
    );
  }

  const current = hygieneData || {};
  const heatmapAreas: HygieneArea[] = current.heatmap_areas || [];
  const checklists = current.checklists || [];
  const correctiveActions: CorrectiveAction[] = current.corrective_actions || [];
  const inspectionHistory = current.inspection_history || [];
  const openViolations = current.open_violations || [];
  const complianceScore = current.hygiene_compliance_score ?? 0;

  const handleCreateAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createCorrectiveAction({
        issue: form.issue,
        area: form.area,
        severity: form.severity,
        assigned_to: form.assigned_to,
        due_date: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
        status: 'OPEN',
      });
      setShowModal(false);
      setForm({ ...form, issue: '' });
      setFeedback('Corrective action created and saved.');
      setTimeout(() => setFeedback(null), 4000);
      await loadHygiene();
      onRefresh?.();
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to create corrective action.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateActionStatus = async (actionId: number, status: string) => {
    try {
      await updateCorrectiveAction(
        actionId,
        status,
        status === 'RESOLVED' ? 'Verified and closed in compliance log.' : undefined
      );
      await loadHygiene();
      onRefresh?.();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hygiene & Sanitation Compliance"
        subtitle="Zone-level sanitation scores across five monitored plant areas, checklists, violations, and corrective action workflows."
        badge="5 MONITORED ZONES"
        actions={
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition"
          >
            <IconPlus className="h-4 w-4" />
            <span>New Corrective Action</span>
          </button>
        }
      />

      {feedback && (
        <div role="status" className="p-3 rounded-lg bg-[#247A50]/10 border border-[#247A50]/25 text-xs text-[#247A50] font-medium flex items-center gap-2">
          <IconCheck className="h-4 w-4" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="dg-card p-5 space-y-1.5">
          <span className="text-xs font-mono uppercase text-[#626C65]">Compliance Score</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">{complianceScore}%</div>
          <StatusBadge label={complianceScore >= 90 ? 'COMPLIANT' : 'ATTENTION'} />
        </div>

        <div className="dg-card p-5 space-y-1.5">
          <span className="text-xs font-mono uppercase text-[#626C65]">Missed Sanitation Checks</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">
            {current.missed_checks_count ?? 0}
          </div>
          <p className="text-xs text-[#626C65]">Open violations: {openViolations.length}</p>
        </div>

        <div className="dg-card p-5 space-y-1.5">
          <span className="text-xs font-mono uppercase text-[#626C65]">Audit Checklist Pass Rate</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">
            {checklists.filter((c: any) => c.status === 'PASS').length} / {checklists.length}
          </div>
          <p className="text-xs text-[#626C65]">Surface ATP, PPE, and CIP verification</p>
        </div>
      </div>

      {/* Interactive 5-Zone Risk Heatmap */}
      <section className="dg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#17231F]">Zone Risk Heatmap</h2>
          <span className="text-xs text-[#626C65]">Select any zone to inspect zone details</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {heatmapAreas.map((area) => {
            const borderTone =
              area.status === 'RED'
                ? 'border-[#B63A3A]/50 bg-[#B63A3A]/5'
                : area.status === 'YELLOW'
                  ? 'border-[#A96B16]/50 bg-[#A96B16]/5'
                  : 'border-[#DCE1DA] bg-[#F5F5F0]';
            return (
              <button
                key={area.id}
                type="button"
                onClick={() => setSelectedZone(area)}
                className={`p-4 rounded-xl border text-left transition hover:border-[#176B50] space-y-2.5 ${borderTone}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-bold text-[#17231F]">{area.name}</span>
                </div>
                <div className="text-2xl font-bold font-mono text-[#17231F]">{area.score}%</div>
                <StatusBadge label={area.compliance} />
                <p className="text-xs text-[#626C65] truncate">{area.corrective_action}</p>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Checklists */}
        <section className="dg-card p-5 space-y-3 min-w-0">
          <h2 className="text-base font-bold text-[#17231F]">Audit Inspection Checklists</h2>
          <div className="space-y-2">
            {checklists.map((item: any) => (
              <div
                key={item.id}
                className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] flex items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-[#17231F]">{item.item_name}</div>
                  <div className="text-[#626C65]">{item.notes}</div>
                </div>
                <StatusBadge label={item.status} />
              </div>
            ))}
          </div>
        </section>

        {/* Persisted Corrective Actions */}
        <section className="dg-card p-5 space-y-3 min-w-0">
          <h2 className="text-base font-bold text-[#17231F]">Corrective Actions</h2>
          {correctiveActions.length === 0 ? (
            <EmptyState
              title="No corrective actions logged"
              description="Use New Corrective Action above to assign a hygiene remediation task."
            />
          ) : (
            <div
              tabIndex={0}
              role="region"
              aria-label="Corrective actions log"
              className="space-y-2.5 max-h-80 overflow-y-auto pr-1 focus:outline-none focus:ring-2 focus:ring-[#176B50] rounded-lg"
            >
              {correctiveActions.map((act) => (
                <div key={act.id} className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-[#17231F]">{act.issue}</div>
                      <div className="text-[#626C65]">
                        {act.area} | Assigned: {act.assigned_to} | Due: {act.due_date}
                      </div>
                    </div>
                    <StatusBadge label={act.status} />
                  </div>
                  {act.resolution && (
                    <p className="text-[#626C65] bg-[#FAFAF7] p-2 rounded border border-[#DCE1DA]">
                      {act.resolution}
                    </p>
                  )}
                  {act.status !== 'RESOLVED' && (
                    <div className="flex gap-2">
                      {act.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateActionStatus(act.id, 'IN PROGRESS')}
                          className="px-2.5 py-1 rounded border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] font-medium text-[#17231F]"
                        >
                          Mark In Progress
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleUpdateActionStatus(act.id, 'RESOLVED')}
                        className="px-2.5 py-1 rounded bg-[#176B50] hover:bg-[#11543E] text-white font-medium"
                      >
                        Resolve
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Inspection History */}
      {inspectionHistory.length > 0 && (
        <section className="dg-card p-5 space-y-3">
          <h2 className="text-base font-bold text-[#17231F]">Recent Inspection History</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] font-mono uppercase text-[#626C65]">
                <tr>
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Zone</th>
                  <th className="py-2.5 px-3">Inspector</th>
                  <th className="py-2.5 px-3">Score</th>
                  <th className="py-2.5 px-3">Risk</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE1DA]">
                {inspectionHistory.map((row: any) => (
                  <tr key={row.id}>
                    <td className="py-2.5 px-3 font-mono text-[#626C65]">{row.timestamp}</td>
                    <td className="py-2.5 px-3 font-semibold text-[#17231F]">{row.zone}</td>
                    <td className="py-2.5 px-3 text-[#626C65]">{row.inspector_name}</td>
                    <td className="py-2.5 px-3 font-mono text-[#17231F]">{row.overall_score}%</td>
                    <td className="py-2.5 px-3"><StatusBadge label={row.risk_level} /></td>
                    <td className="py-2.5 px-3 text-right"><StatusBadge label={row.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Zone Detail Modal */}
      {selectedZone && (
        <div
          className="fixed inset-0 z-50 bg-[#17231F]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="zone-modal-title"
        >
          <div className="dg-card w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
              <h3 id="zone-modal-title" className="text-base font-bold text-[#17231F]">
                {selectedZone.name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedZone(null)}
                aria-label="Close zone modal"
                className="p-1 text-[#626C65] hover:text-[#17231F]"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-sm text-[#17231F]">
              <p>Score: <span className="font-mono font-bold">{selectedZone.score}%</span></p>
              <p>Risk Level: <StatusBadge label={selectedZone.risk} /></p>
              <p>Missed / Failed Checks: <span className="font-mono font-semibold">{selectedZone.failed_checks ?? selectedZone.missed_checks}</span></p>
              <p>Recommended Action: <span className="text-[#626C65]">{selectedZone.corrective_action}</span></p>
              <p className="text-xs text-[#626C65] pt-2 border-t border-[#DCE1DA]">
                Last Inspected: {selectedZone.last_inspection} ({selectedZone.inspector_name || 'Lead Auditor'})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedZone(null)}
              className="w-full py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Create Corrective Action Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-[#17231F]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-ca-title"
        >
          <form onSubmit={handleCreateAction} className="dg-card w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
              <h3 id="new-ca-title" className="text-base font-bold text-[#17231F]">
                New Corrective Action
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close form"
                className="p-1 text-[#626C65] hover:text-[#17231F]"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label htmlFor="ca-issue" className="block text-xs font-medium text-[#626C65] mb-1">
                  Issue Description
                </label>
                <input
                  id="ca-issue"
                  type="text"
                  required
                  value={form.issue}
                  onChange={(e) => setForm({ ...form, issue: e.target.value })}
                  placeholder="Describe sanitation or CIP compliance issue"
                  className="dg-input w-full px-3 py-2"
                />
              </div>

              <div>
                <label htmlFor="ca-area" className="block text-xs font-medium text-[#626C65] mb-1">
                  Plant Area
                </label>
                <select
                  id="ca-area"
                  value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  className="dg-input w-full px-3 py-2"
                >
                  <option value="Receiving Dock">Receiving Dock</option>
                  <option value="Pasteurization Hall">Pasteurization Hall</option>
                  <option value="Packaging Floor">Packaging Floor</option>
                  <option value="Cold Storage">Cold Storage</option>
                  <option value="Dispatch Bay">Dispatch Bay</option>
                </select>
              </div>

              <div>
                <label htmlFor="ca-severity" className="block text-xs font-medium text-[#626C65] mb-1">
                  Severity
                </label>
                <select
                  id="ca-severity"
                  value={form.severity}
                  onChange={(e) => setForm({ ...form, severity: e.target.value })}
                  className="dg-input w-full px-3 py-2"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>

              <div>
                <label htmlFor="ca-assignee" className="block text-xs font-medium text-[#626C65] mb-1">
                  Assigned Personnel
                </label>
                <input
                  id="ca-assignee"
                  type="text"
                  required
                  value={form.assigned_to}
                  onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}
                  className="dg-input w-full px-3 py-2"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="flex-1 py-2 rounded-lg border border-[#DCE1DA] bg-[#ECEEE9] text-sm font-medium text-[#17231F]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Action'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

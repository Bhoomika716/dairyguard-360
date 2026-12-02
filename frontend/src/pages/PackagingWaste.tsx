import React, { useState, useEffect } from 'react';
import {
  fetchCollectionCenters,
  fetchPackagingWaste,
  fetchWasteLogs,
  logWasteItem,
  fetchCenterExplanation,
} from '../services/api';
import type { CollectionCenter, WasteLogItem } from '../types';
import { PageHeader, StatusBadge, LoadingState, ErrorState, EmptyState } from '../components/ui/Primitives';
import { IconPlus, IconClose, IconCheck, IconArrowRight } from '../components/ui/Icons';

interface PackagingWasteProps {
  data?: any;
  onNavigateConsumer: () => void;
}

export const PackagingWaste: React.FC<PackagingWasteProps> = ({ data: initialData, onNavigateConsumer }) => {
  const [fetchedWaste, setFetchedWaste] = useState<any>(null);
  const [centers, setCenters] = useState<CollectionCenter[]>([]);
  const [wasteLogs, setWasteLogs] = useState<WasteLogItem[]>([]);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [error, setError] = useState<string | null>(null);

  const wasteData = fetchedWaste ?? initialData;

  const [selectedCenterExp, setSelectedCenterExp] = useState<any>(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [logForm, setLogForm] = useState({
    type: 'Plastic Packaging',
    qty: '50',
    unit: 'kg',
    processing_method: 'Mechanical Recycling',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      setLoading(true);
      setError(null);
      const [wRes, cRes, lRes] = await Promise.allSettled([
        fetchPackagingWaste(),
        fetchCollectionCenters(),
        fetchWasteLogs(),
      ]);
      if (wRes.status === 'fulfilled') setFetchedWaste(wRes.value);
      else setError((wRes as PromiseRejectedResult).reason?.message || 'Could not load packaging waste data.');
      if (cRes.status === 'fulfilled') setCenters(cRes.value);
      if (lRes.status === 'fulfilled') setWasteLogs(lRes.value);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      fetchPackagingWaste(),
      fetchCollectionCenters(),
      fetchWasteLogs(),
    ])
      .then(([wRes, cRes, lRes]) => {
        if (cancelled) return;
        if (wRes.status === 'fulfilled') {
          setFetchedWaste(wRes.value);
          setError(null);
        } else if (!initialData) {
          setError((wRes as PromiseRejectedResult).reason?.message || 'Could not load packaging waste data.');
        }
        if (cRes.status === 'fulfilled') setCenters(cRes.value);
        if (lRes.status === 'fulfilled') setWasteLogs(lRes.value);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialData]);

  useEffect(() => {
    if (!showLogModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowLogModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLogModal]);

  const handleInspectCenter = async (centerId: number) => {
    try {
      const exp = await fetchCenterExplanation(centerId);
      setSelectedCenterExp(exp);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateWasteLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Number(logForm.qty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) return;
    setSubmitting(true);
    try {
      const res = await logWasteItem({
        type: logForm.type,
        qty: qtyNum,
        unit: logForm.unit,
        processing_method: logForm.processing_method,
      });
      setShowLogModal(false);
      setFeedback(res.message || 'Waste item logged.');
      setTimeout(() => setFeedback(null), 4000);
      await loadAll();
    } catch (err: any) {
      setFeedback(err?.message || 'Failed to log waste item.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading && !wasteData) return <LoadingState label="Loading Packaging & Waste data..." />;
  if (error && !wasteData) {
    return (
      <ErrorState
        title="Packaging & Waste Offline"
        message={error}
        onRetry={loadAll}
      />
    );
  }

  const current = wasteData || {};
  const recentReturns = current.recent_consumer_returns || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Packaging & Waste Management"
        subtitle="Track packaging produced vs recovered across four Bengaluru collection hubs, log factory waste streams, and review consumer return flows."
        badge="SIMULATED & LOGGED DATA"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowLogModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F]"
            >
              <IconPlus className="h-3.5 w-3.5 text-[#176B50]" />
              <span>Log Waste Stream</span>
            </button>
            <button
              type="button"
              onClick={onNavigateConsumer}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold"
            >
              <span>Consumer Return Portal</span>
              <IconArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />

      {feedback && (
        <div role="status" className="p-3 rounded-lg bg-[#247A50]/10 border border-[#247A50]/25 text-xs text-[#247A50] font-medium flex items-center gap-2">
          <IconCheck className="h-4 w-4" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="dg-card p-5 space-y-1">
          <span className="text-xs font-mono uppercase text-[#626C65]">Recovery Rate</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">{current.recovery_rate_pct ?? 0}%</div>
          <p className="text-xs text-[#626C65]">
            Target: {current.target_rate_pct ?? 85}% (Gap: {current.gap_pct ?? 0}%)
          </p>
        </div>

        <div className="dg-card p-5 space-y-1">
          <span className="text-xs font-mono uppercase text-[#626C65]">Packaging Produced</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">
            {(current.packaging_produced_units || 0).toLocaleString()}
          </div>
          <p className="text-xs text-[#626C65]">LDPE pouches and rHDPE bottles</p>
        </div>

        <div className="dg-card p-5 space-y-1">
          <span className="text-xs font-mono uppercase text-[#626C65]">Packaging Returned</span>
          <div className="text-2xl font-bold font-mono text-[#176B50]">
            {(current.packaging_returned_units || 0).toLocaleString()}
          </div>
          <p className="text-xs text-[#626C65]">Diverted from landfill stream</p>
        </div>

        <div className="dg-card p-5 space-y-1">
          <span className="text-xs font-mono uppercase text-[#626C65]">Est. CO2e Avoided</span>
          <div className="text-2xl font-bold font-mono text-[#17231F]">
            {current.co2e_avoided_tonnes ?? 0} t
          </div>
          <p className="text-xs text-[#626C65]">Modeled estimate, not a verified audit</p>
        </div>
      </div>

      {/* Circular Loop Flow Diagram */}
      <section className="dg-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#17231F]">Circular Packaging Flow</h2>
          <span className="text-xs font-mono text-[#626C65]">4 Collection Hubs Connected</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          {[
            { step: '01', title: 'Dairy Plant Packaging', desc: 'LDPE pouches & HDPE bottles dispatched' },
            { step: '02', title: 'Consumer Return Scan', desc: 'Logged via Consumer Return Portal' },
            { step: '03', title: 'Metro Collection Hubs', desc: 'Yelahanka, Hebbal, Whitefield, Malleswaram' },
            { step: '04', title: 'Polymer Recovery', desc: 'Mechanical recycling & rHDPE pelletization' },
          ].map((node) => (
            <div key={node.step} className="p-3.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] space-y-1">
              <div className="font-mono text-[11px] text-[#176B50] font-semibold">STAGE {node.step}</div>
              <div className="font-semibold text-[#17231F]">{node.title}</div>
              <p className="text-[#626C65]">{node.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Collection Centers */}
      <section className="dg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#17231F]">Collection Center Network</h2>
          <span className="text-xs text-[#626C65]">Select a hub for bottleneck diagnosis</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {centers.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => handleInspectCenter(c.id)}
              className="p-4 rounded-xl bg-[#F5F5F0] hover:bg-[#ECEEE9] border border-[#DCE1DA] text-left space-y-3 transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sm text-[#17231F]">{c.name}</span>
                <StatusBadge label={c.status} />
              </div>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between text-[#626C65]">
                  <span>Daily Target</span>
                  <span className="font-mono text-[#17231F]">{c.daily_target.toLocaleString()}</span>
                </div>
                <div className="flex justify-between text-[#626C65]">
                  <span>Collected Today</span>
                  <span className="font-mono font-semibold text-[#176B50]">
                    {c.collected_today.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-[#626C65]">
                  <span>Recovery</span>
                  <span className="font-mono font-semibold text-[#17231F]">{c.recovery_pct}%</span>
                </div>
              </div>
              <div className="w-full bg-[#DCE1DA] h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full ${c.recovery_pct >= 80 ? 'bg-[#247A50]' : 'bg-[#A96B16]'}`}
                  style={{ width: `${Math.min(100, c.recovery_pct)}%` }}
                />
              </div>
            </button>
          ))}
        </div>

        {selectedCenterExp && (
          <div className="p-4 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <strong className="text-sm text-[#17231F]">
                Hub Analysis: {selectedCenterExp.center_name} ({selectedCenterExp.recovery_percentage}%)
              </strong>
              <button
                type="button"
                onClick={() => setSelectedCenterExp(null)}
                className="text-[#626C65] hover:text-[#17231F]"
              >
                Dismiss
              </button>
            </div>
            <p className="text-[#17231F]">{selectedCenterExp.ai_explanation}</p>
            <ul className="list-disc pl-5 text-[#626C65] space-y-0.5">
              {selectedCenterExp.recommended_actions?.map((act: string, idx: number) => (
                <li key={idx}>{act}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Factory Waste Logs */}
        <section className="dg-card p-5 space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#17231F]">Factory Waste &amp; Recycling Logs</h2>
            <span className="font-mono text-xs text-[#626C65]">{wasteLogs.length} Entries</span>
          </div>

          {wasteLogs.length === 0 ? (
            <EmptyState
              title="No waste logs recorded"
              description="Click Log Waste Stream to record plant waste diverted to recycling."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] font-mono uppercase text-[#626C65]">
                  <tr>
                    <th className="py-2 px-3">Material</th>
                    <th className="py-2 px-3">Quantity</th>
                    <th className="py-2 px-3">Method</th>
                    <th className="py-2 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE1DA]">
                  {wasteLogs.map((w) => (
                    <tr key={w.id}>
                      <td className="py-2.5 px-3 font-semibold text-[#17231F]">{w.type}</td>
                      <td className="py-2.5 px-3 font-mono text-[#17231F]">
                        {w.qty} {w.unit}
                      </td>
                      <td className="py-2.5 px-3 text-[#626C65]">{w.processing_method}</td>
                      <td className="py-2.5 px-3 text-right">
                        <StatusBadge label={w.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Consumer Returns */}
        <section className="dg-card p-5 space-y-3 min-w-0">
          <h2 className="text-base font-bold text-[#17231F]">Recent Consumer Returns</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#ECEEE9] border-b border-[#DCE1DA] font-mono uppercase text-[#626C65]">
                <tr>
                  <th className="py-2 px-3">Consumer</th>
                  <th className="py-2 px-3">Type</th>
                  <th className="py-2 px-3">Qty</th>
                  <th className="py-2 px-3">Hub</th>
                  <th className="py-2 px-3 text-right">Est. CO2e</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE1DA]">
                {recentReturns.map((ret: any) => (
                  <tr key={ret.id}>
                    <td className="py-2.5 px-3 font-semibold text-[#17231F]">{ret.consumer}</td>
                    <td className="py-2.5 px-3 text-[#626C65]">{ret.type}</td>
                    <td className="py-2.5 px-3 font-mono text-[#17231F]">{ret.quantity}</td>
                    <td className="py-2.5 px-3 text-[#626C65]">{ret.center}</td>
                    <td className="py-2.5 px-3 font-mono text-[#176B50] text-right">
                      {ret.co2e_avoided_kg} kg
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Log Waste Modal */}
      {showLogModal && (
        <div
          className="fixed inset-0 z-50 bg-[#17231F]/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="waste-modal-title"
        >
          <form onSubmit={handleCreateWasteLog} className="dg-card w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
              <h3 id="waste-modal-title" className="text-base font-bold text-[#17231F]">
                Log Plant Waste Stream
              </h3>
              <button
                type="button"
                onClick={() => setShowLogModal(false)}
                aria-label="Close waste log form"
                className="p-1 text-[#626C65] hover:text-[#17231F]"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label htmlFor="waste-type" className="block text-xs font-medium text-[#626C65] mb-1">
                  Waste Category
                </label>
                <select
                  id="waste-type"
                  value={logForm.type}
                  onChange={(e) => setLogForm({ ...logForm, type: e.target.value })}
                  className="dg-input w-full px-3 py-2"
                >
                  <option value="Plastic Packaging">Plastic Packaging</option>
                  <option value="Cardboard">Cardboard</option>
                  <option value="Rejected Packaging">Rejected Packaging</option>
                  <option value="Organic Waste">Organic Waste</option>
                  <option value="Recyclable Material">Recyclable Material</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="waste-qty" className="block text-xs font-medium text-[#626C65] mb-1">
                    Quantity
                  </label>
                  <input
                    id="waste-qty"
                    type="number"
                    min="1"
                    step="0.5"
                    required
                    value={logForm.qty}
                    onChange={(e) => setLogForm({ ...logForm, qty: e.target.value })}
                    className="dg-input w-full px-3 py-2"
                  />
                </div>
                <div>
                  <label htmlFor="waste-unit" className="block text-xs font-medium text-[#626C65] mb-1">
                    Unit
                  </label>
                  <select
                    id="waste-unit"
                    value={logForm.unit}
                    onChange={(e) => setLogForm({ ...logForm, unit: e.target.value })}
                    className="dg-input w-full px-3 py-2"
                  >
                    <option value="kg">kg</option>
                    <option value="tonnes">tonnes</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="waste-method" className="block text-xs font-medium text-[#626C65] mb-1">
                  Processing Method
                </label>
                <input
                  id="waste-method"
                  type="text"
                  required
                  value={logForm.processing_method}
                  onChange={(e) => setLogForm({ ...logForm, processing_method: e.target.value })}
                  className="dg-input w-full px-3 py-2"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowLogModal(false)}
                className="flex-1 py-2 rounded-lg border border-[#DCE1DA] bg-[#ECEEE9] text-sm font-medium text-[#17231F]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Save Log'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

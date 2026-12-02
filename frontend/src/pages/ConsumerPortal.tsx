import React, { useState, useEffect, useCallback } from 'react';
import {
  submitConsumerReturn,
  fetchConsumerLeaderboard,
  fetchConsumerCenters,
  fetchConsumerMyReturns,
} from '../services/api';
import type {
  AuthUser,
  ConsumerLeaderboardEntry,
  ConsumerMyReturnsResponse,
} from '../types';
import { PageHeader, EmptyState } from '../components/ui/Primitives';
import { IconCheck } from '../components/ui/Icons';

interface ConsumerPortalProps {
  authUser?: AuthUser | null;
}

export const ConsumerPortal: React.FC<ConsumerPortalProps> = ({ authUser }) => {
  const [nextTagNumber, setNextTagNumber] = useState(4821);
  const [form, setForm] = useState({
    consumer_name: authUser?.full_name || 'Consumer Participant',
    packaging_id: 'PKG-4821',
    packaging_type: 'LDPE Pouch 500ml',
    quantity: 10,
    collection_center: 'Malleswaram Station',
  });

  const [loading, setLoading] = useState(false);
  const [lastReturn, setLastReturn] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<ConsumerLeaderboardEntry[]>([]);
  const [myReturns, setMyReturns] = useState<ConsumerMyReturnsResponse | null>(null);
  const [centers, setCenters] = useState<Array<{ id: number; name: string; recovery_pct: number }>>([]);

  const isLockedConsumerName = authUser?.role === 'consumer';
  const effectiveConsumerName =
    isLockedConsumerName && authUser ? authUser.full_name : form.consumer_name;

  const loadPortalData = useCallback(() => {
    fetchConsumerMyReturns().then(setMyReturns).catch(() => { });
    fetchConsumerLeaderboard().then(setLeaderboard).catch(() => { });
    fetchConsumerCenters().then(setCenters).catch(() => { });
  }, []);

  useEffect(() => {
    loadPortalData();
  }, [loadPortalData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const submitName = isLockedConsumerName && authUser ? authUser.full_name : form.consumer_name.trim();
    if (!submitName || !form.packaging_id.trim()) {
      setErrorMsg('Please enter both a consumer name and a packaging ID.');
      return;
    }
    if (Number(form.quantity) < 1 || Number(form.quantity) > 500) {
      setErrorMsg('Quantity must be between 1 and 500 units.');
      return;
    }

    setLoading(true);
    try {
      const res = await submitConsumerReturn({
        consumer_name: submitName,
        packaging_id: form.packaging_id.trim(),
        packaging_type: form.packaging_type,
        quantity: Number(form.quantity),
        collection_center: form.collection_center,
      });
      setLastReturn(res);
      const updatedNum = nextTagNumber + 1;
      setNextTagNumber(updatedNum);
      setForm((prev) => ({
        ...prev,
        packaging_id: `PKG-${updatedNum}`,
      }));
      loadPortalData();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to register packaging return.');
    } finally {
      setLoading(false);
    }
  };

  const userReturns = myReturns?.total_units ?? 0;
  const userPoints = myReturns?.total_points ?? 0;
  const userCo2 = myReturns?.total_co2e_kg ?? 0;

  const achievements = [
    { title: 'First Return', criteria: 'At least 1 package returned', unlocked: userReturns >= 1 },
    { title: 'Regular Recycler', criteria: '10 or more packages returned', unlocked: userReturns >= 10 },
    { title: 'Circular Contributor', criteria: '50 or more packages returned', unlocked: userReturns >= 50 },
    { title: 'Carbon Reducer', criteria: '1.0 kg+ estimated CO2e avoided', unlocked: userCo2 >= 1.0 },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Consumer Circular Packaging Portal"
        subtitle="Register returned dairy pouches and bottles at local Bengaluru collection hubs and view recorded recycling participation."
        badge="SIMULATED REWARDS & ESTIMATES"
      />

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Return Form */}
        <section className="lg:col-span-7 dg-card p-6 space-y-5 min-w-0">
          <div className="pb-3 border-b border-[#DCE1DA]">
            <h2 className="text-base font-bold text-[#17231F]">Register Packaging Return</h2>
            <p className="text-xs text-[#626C65] mt-0.5">
              Each submitted entry updates the collection hub totals and leaderboard in the local database.
            </p>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-lg bg-[#B63A3A]/10 border border-[#B63A3A]/30 text-xs text-[#B63A3A]">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-sm">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cp-name" className="block text-xs font-medium text-[#626C65] mb-1">
                  Participant Name
                </label>
                <input
                  id="cp-name"
                  type="text"
                  required
                  readOnly={isLockedConsumerName}
                  value={effectiveConsumerName}
                  onChange={(e) => setForm({ ...form, consumer_name: e.target.value })}
                  className={`dg-input w-full px-3 py-2 ${isLockedConsumerName ? 'bg-[#ECEEE9] text-[#626C65]' : ''}`}
                />
                {isLockedConsumerName && (
                  <p className="text-[11px] text-[#626C65] mt-1">
                    Bound to your authenticated consumer profile.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="cp-pkg-id" className="block text-xs font-medium text-[#626C65] mb-1">
                  Packaging Batch / Tag ID
                </label>
                <input
                  id="cp-pkg-id"
                  type="text"
                  required
                  value={form.packaging_id}
                  onChange={(e) => setForm({ ...form, packaging_id: e.target.value })}
                  className="dg-input w-full px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cp-type" className="block text-xs font-medium text-[#626C65] mb-1">
                  Packaging Type
                </label>
                <select
                  id="cp-type"
                  value={form.packaging_type}
                  onChange={(e) => setForm({ ...form, packaging_type: e.target.value })}
                  className="dg-input w-full px-3 py-2"
                >
                  <option value="LDPE Pouch 500ml">LDPE Pouch 500ml</option>
                  <option value="HDPE Bottle 1L">HDPE Bottle 1L</option>
                  <option value="Glass Bottle 500ml">Glass Bottle 500ml</option>
                  <option value="TetraPak 200ml">TetraPak 200ml</option>
                </select>
              </div>

              <div>
                <label htmlFor="cp-qty" className="block text-xs font-medium text-[#626C65] mb-1">
                  Quantity Returned
                </label>
                <input
                  id="cp-qty"
                  type="number"
                  min={1}
                  max={500}
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                  className="dg-input w-full px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cp-hub" className="block text-xs font-medium text-[#626C65] mb-1">
                Collection Center
              </label>
              <select
                id="cp-hub"
                value={form.collection_center}
                onChange={(e) => setForm({ ...form, collection_center: e.target.value })}
                className="dg-input w-full px-3 py-2"
              >
                {(centers.length > 0
                  ? centers
                  : [
                    { id: 1, name: 'Malleswaram Station', recovery_pct: 91 },
                    { id: 2, name: 'Yelahanka Hub', recovery_pct: 82 },
                    { id: 3, name: 'Hebbal Center', recovery_pct: 74 },
                    { id: 4, name: 'Whitefield Hub', recovery_pct: 61 },
                  ]
                ).map((c: any) => (
                  <option key={c.id} value={c.name}>
                    {c.name} ({c.recovery_pct}% current recovery)
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-sm font-semibold transition disabled:opacity-50"
            >
              {loading ? 'Submitting Return...' : 'Submit Packaging Return'}
            </button>
          </form>

          {lastReturn && (
            <div role="status" className="p-4 rounded-lg bg-[#247A50]/10 border border-[#247A50]/25 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[#176B50]">
                <IconCheck className="h-4 w-4" />
                <span>{lastReturn.message}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-[#17231F] pt-1 border-t border-[#247A50]/20">
                <div>Weight: <strong>{lastReturn.weight_diverted_grams} g</strong></div>
                <div>Reward: <strong>+{lastReturn.points_earned} pts</strong></div>
                <div>Est. CO2e: <strong>{lastReturn.co2e_avoided_kg} kg</strong></div>
              </div>
            </div>
          )}
        </section>

        {/* DB-backed Leaderboard, Personal History & Achievements */}
        <div className="lg:col-span-5 space-y-6 min-w-0">
          <section className="dg-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#17231F]">
                My Personal Impact &amp; Milestones
              </h2>
              <span className="font-mono text-xs font-semibold text-[#176B50]">
                {userPoints} pts
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                <div className="font-mono text-[10px] uppercase text-[#626C65]">Units</div>
                <div className="font-mono font-bold text-[#17231F] mt-0.5">{userReturns}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                <div className="font-mono text-[10px] uppercase text-[#626C65]">Points</div>
                <div className="font-mono font-bold text-[#176B50] mt-0.5">{userPoints}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
                <div className="font-mono text-[10px] uppercase text-[#626C65]">Est. CO2e</div>
                <div className="font-mono font-bold text-[#17231F] mt-0.5">{userCo2} kg</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs pt-1">
              {achievements.map((a) => (
                <div
                  key={a.title}
                  className={`p-3 rounded-lg border ${a.unlocked
                    ? 'bg-[#176B50]/10 border-[#176B50]/30 text-[#17231F]'
                    : 'bg-[#F5F5F0] border-[#DCE1DA] text-[#626C65]'
                    }`}
                >
                  <div className="font-semibold">{a.title}</div>
                  <div className="text-[11px] mt-0.5">{a.criteria}</div>
                  <div className="font-mono text-[10px] mt-1.5 uppercase">
                    {a.unlocked ? 'Unlocked' : 'Locked'}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="dg-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#17231F]">My Return History</h2>
              <span className="font-mono text-[11px] text-[#626C65]">Private Scope</span>
            </div>
            {!myReturns || myReturns.returns.length === 0 ? (
              <EmptyState
                title="No personal returns logged yet"
                description="Returns submitted under your account appear exclusively here."
              />
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {myReturns.returns.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA] flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#17231F]">
                        {item.quantity}x {item.packaging_type}
                      </div>
                      <div className="text-[11px] text-[#626C65] font-mono">
                        {item.packaging_id} &middot; {item.collection_center}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-semibold text-[#176B50]">+{item.points} pts</div>
                      <div className="text-[11px] text-[#626C65]">{item.timestamp}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="dg-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#17231F]">Anonymized Hub Leaderboard</h2>
              <span className="font-mono text-[11px] text-[#626C65]">Privacy Masked</span>
            </div>
            {leaderboard.length === 0 ? (
              <EmptyState
                title="No consumer returns recorded yet"
                description="Submit a packaging return on the left to appear in the database leaderboard."
              />
            ) : (
              <div className="space-y-2">
                {leaderboard.map((entry) => (
                  <div
                    key={entry.rank}
                    className={`p-3 rounded-lg border flex items-center justify-between text-xs ${entry.is_current_user
                      ? 'bg-[#176B50]/10 border-[#176B50]/35'
                      : 'bg-[#F5F5F0] border-[#DCE1DA]'
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-[#176B50]">#{entry.rank}</span>
                      <div>
                        <div className="font-semibold text-[#17231F]">
                          {entry.name} {entry.is_current_user ? '(You)' : ''}
                        </div>
                        <div className="text-[11px] text-[#626C65]">{entry.returns} units returned</div>
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-semibold text-[#17231F]">{entry.points} pts</div>
                      <div className="text-[11px] text-[#626C65]">{entry.co2e_kg} kg est. CO2e</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

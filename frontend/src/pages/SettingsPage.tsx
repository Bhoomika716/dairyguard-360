import React, { useState, useEffect } from 'react';
import type { AuthUser, RoleType, AIStatusInfo } from '../types';
import { fetchAIStatus } from '../services/api';
import { PageHeader, StatusBadge } from '../components/ui/Primitives';
import { IconCheck } from '../components/ui/Icons';

interface SettingsPageProps {
  authUser?: AuthUser | null;
  currentRole: RoleType;
  onRoleChange: (role: RoleType) => void;
  refreshIntervalMs: number;
  onRefreshIntervalChange: (ms: number) => void;
  isDemoMode: boolean;
  onToggleDemoMode: (enabled: boolean) => void;
  onNavigateLegal: (tab: 'privacy' | 'terms') => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  authUser,
  currentRole,
  onRoleChange,
  refreshIntervalMs,
  onRefreshIntervalChange,
  isDemoMode,
  onToggleDemoMode,
  onNavigateLegal,
}) => {
  const [aiStatus, setAiStatus] = useState<AIStatusInfo | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchAIStatus().then(setAiStatus).catch(() => { });
  }, []);

  const handleRestartTour = () => {
    localStorage.removeItem('dairyguard_tour_dismissed');
    const btn = document.getElementById('restart-tour-btn');
    btn?.click();
    setSavedNotice('Guided onboarding walkthrough restarted.');
    setTimeout(() => setSavedNotice(null), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="System Settings & Preferences"
        subtitle="Configure active interface role view, telemetry polling rate, simulation mode, and inspect server-side AI integration status."
        badge="LOCAL PREFERENCES"
      />

      {savedNotice && (
        <div role="status" className="p-3 rounded-lg bg-[#247A50]/10 border border-[#247A50]/25 text-xs text-[#176B50] font-medium flex items-center gap-2">
          <IconCheck className="h-4 w-4" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Facility Identification */}
      <section className="dg-card p-6 space-y-4">
        <h2 className="text-base font-bold text-[#17231F] pb-3 border-b border-[#DCE1DA]">
          Demonstration Plant Profile
        </h2>
        <div className="grid sm:grid-cols-2 gap-4 text-xs">
          <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
            <div className="font-mono uppercase text-[#626C65]">Facility Name</div>
            <div className="font-semibold text-[#17231F] mt-1">Alpha Dairy Plant, Sector 4</div>
          </div>
          <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
            <div className="font-mono uppercase text-[#626C65]">Plant Identifier</div>
            <div className="font-mono font-semibold text-[#176B50] mt-1">PLANT-IND-01</div>
          </div>
          <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
            <div className="font-mono uppercase text-[#626C65]">Daily Capacity</div>
            <div className="font-mono font-semibold text-[#17231F] mt-1">50,000 Litres / Day</div>
          </div>
          <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
            <div className="font-mono uppercase text-[#626C65]">Location</div>
            <div className="font-semibold text-[#17231F] mt-1">Bengaluru Industrial Hub, India</div>
          </div>
        </div>
      </section>

      {/* Functional UI & Simulation Preferences */}
      <section className="dg-card p-6 space-y-5">
        <h2 className="text-base font-bold text-[#17231F] pb-3 border-b border-[#DCE1DA]">
          Interface &amp; Simulation Preferences
        </h2>

        <div className="grid sm:grid-cols-2 gap-5 text-sm">
          <div>
            <label htmlFor="settings-role" className="block text-xs font-medium text-[#626C65] mb-1">
              {authUser?.role === 'plant_manager'
                ? 'Plant Manager UI Perspective (Display Preference Only)'
                : 'Server-Verified Role Assignment'}
            </label>
            {authUser?.role === 'plant_manager' ? (
              <select
                id="settings-role"
                value={currentRole}
                onChange={(e) => {
                  onRoleChange(e.target.value as RoleType);
                  setSavedNotice(`Switched interface perspective to ${e.target.value}.`);
                  setTimeout(() => setSavedNotice(null), 3000);
                }}
                className="dg-input w-full px-3 py-2"
              >
                <option value="Plant Manager">Plant Manager</option>
                <option value="Sustainability Manager">Sustainability View</option>
                <option value="Quality Manager">Quality View</option>
                <option value="Maintenance Manager">Maintenance View</option>
                <option value="Consumer">Consumer View</option>
              </select>
            ) : (
              <div
                id="settings-role"
                className="dg-input w-full px-3 py-2 bg-[#ECEEE9] text-[#17231F] font-medium"
              >
                {authUser?.role_label || currentRole} (Enforced by Backend RBAC)
              </div>
            )}
          </div>

          <div>
            <label htmlFor="settings-interval" className="block text-xs font-medium text-[#626C65] mb-1">
              Telemetry Polling Interval
            </label>
            <select
              id="settings-interval"
              value={refreshIntervalMs}
              onChange={(e) => {
                const ms = Number(e.target.value);
                onRefreshIntervalChange(ms);
                setSavedNotice(`Polling interval updated to ${ms / 1000} seconds.`);
                setTimeout(() => setSavedNotice(null), 3000);
              }}
              className="dg-input w-full px-3 py-2 font-mono"
            >
              <option value={2000}>2 Seconds (Fast Demo)</option>
              <option value={5000}>5 Seconds (Default)</option>
              <option value={15000}>15 Seconds</option>
              <option value={30000}>30 Seconds</option>
            </select>
          </div>
        </div>

        {authUser?.role === 'plant_manager' && (
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#DCE1DA]">
            <div>
              <div className="text-sm font-semibold text-[#17231F]">Automatic Simulation Ticks</div>
              <p className="text-xs text-[#626C65]">
                Periodically generate new simulated production, energy, and health score ticks.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleDemoMode(!isDemoMode)}
              className={`px-4 py-2 rounded-lg text-xs font-semibold border transition ${isDemoMode
                ? 'bg-[#176B50] text-white border-[#176B50]'
                : 'bg-[#ECEEE9] text-[#17231F] border-[#DCE1DA]'
                }`}
            >
              {isDemoMode ? 'Auto Ticks Enabled' : 'Auto Ticks Disabled'}
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#DCE1DA]">
          <div>
            <div className="text-sm font-semibold text-[#17231F]">Guided Onboarding Tour</div>
            <p className="text-xs text-[#626C65]">Re-open the 8-step walkthrough of platform modules.</p>
          </div>
          <button
            type="button"
            onClick={handleRestartTour}
            className="px-4 py-2 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-xs font-semibold text-[#17231F]"
          >
            Restart Walkthrough
          </button>
        </div>
      </section>

      {/* Server-Side AI Configuration Status */}
      <section className="dg-card p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#DCE1DA]">
          <h2 className="text-base font-bold text-[#17231F]">Server-Side AI Configuration</h2>
          <StatusBadge label={aiStatus?.llm_configured ? 'ACTIVE' : 'DETERMINISTIC FALLBACK'} />
        </div>
        <p className="text-xs text-[#626C65]">
          Optional NVIDIA Nemotron or OpenAI-compatible credentials are read strictly from server-side environment variables (`NEMOTRON_API_KEY` or `OPENAI_API_KEY`) and are never exposed to the browser.
        </p>
        {aiStatus && (
          <div className="grid sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
              <div className="text-[#626C65]">Provider</div>
              <div className="font-semibold text-[#17231F] mt-0.5">{aiStatus.provider}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
              <div className="text-[#626C65]">SwarmTwin Mode</div>
              <div className="font-semibold text-[#17231F] mt-0.5">{aiStatus.swarm_mode}</div>
            </div>
            <div className="p-3 rounded-lg bg-[#F5F5F0] border border-[#DCE1DA]">
              <div className="text-[#626C65]">Advisor Mode</div>
              <div className="font-semibold text-[#17231F] mt-0.5">{aiStatus.advisor_mode}</div>
            </div>
          </div>
        )}
      </section>

      <div className="flex gap-4 text-xs text-[#626C65]">
        <button type="button" onClick={() => onNavigateLegal('privacy')} className="underline hover:text-[#176B50]">
          Privacy Policy (Draft)
        </button>
        <button type="button" onClick={() => onNavigateLegal('terms')} className="underline hover:text-[#176B50]">
          Terms of Service (Draft)
        </button>
      </div>
    </div>
  );
};

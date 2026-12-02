import React from 'react';
import type { AuthUser, RoleType } from '../../types';
import { isStaffRole } from '../../utils/rbac';
import { IconBell, IconMenu, IconMessage, IconShield } from '../ui/Icons';

interface HeaderProps {
  authUser: AuthUser | null;
  currentRole: RoleType;
  onRoleChange: (role: RoleType) => void;
  onOpenAIChat: () => void;
  onOpenAlerts: () => void;
  onOpenProfile: () => void;
  onSignOut: () => void;
  onNavigateLanding: () => void;
  onToggleMobileMenu: () => void;
  pageTitle: string;
  unreadAlertsCount: number;
  lastUpdated: string;
  plantStatus: string;
}

export const Header: React.FC<HeaderProps> = ({
  authUser,
  currentRole,
  onRoleChange,
  onOpenAIChat,
  onOpenAlerts,
  onOpenProfile,
  onSignOut,
  onNavigateLanding,
  onToggleMobileMenu,
  pageTitle,
  unreadAlertsCount,
  lastUpdated,
  plantStatus,
}) => {
  const isIncident = plantStatus.includes('INCIDENT');
  const staffUser = isStaffRole(authUser?.role);
  const canViewAlerts =
    authUser?.role === 'plant_manager' ||
    authUser?.role === 'quality_manager' ||
    authUser?.role === 'maintenance_manager';
  const isPlantManager = authUser?.role === 'plant_manager';

  return (
    <header className="sticky top-0 z-30 min-h-16 bg-[#FAFAF7]/95 backdrop-blur-sm border-b border-[#DCE1DA] px-3 sm:px-4 lg:px-6 py-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Toggle navigation menu"
          className="lg:hidden p-2 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] text-[#17231F] hover:bg-[#ECEEE9] transition"
        >
          <IconMenu className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onNavigateLanding}
          className="flex items-center gap-2.5 text-left group shrink-0"
        >
          <div className="h-8 w-8 rounded-lg bg-[#176B50] flex items-center justify-center text-white font-heading font-bold text-xs tracking-tight">
            DG
          </div>
          <div className="hidden sm:block">
            <div className="font-heading font-bold text-sm tracking-tight text-[#17231F] leading-none">
              DairyGuard 360
            </div>
            <div className="text-[11px] font-mono text-[#626C65] mt-0.5">
              {authUser?.plant_id ? `PLANT-IND-0${authUser.plant_id}` : 'PUBLIC PORTAL'}
            </div>
          </div>
        </button>

        <div className="hidden md:block h-5 w-px bg-[#DCE1DA]" aria-hidden="true" />

        <div className="hidden md:flex items-center gap-2 min-w-0">
          <span className="text-sm font-semibold text-[#17231F] truncate">{pageTitle}</span>
          <span className="text-xs text-[#626C65] hidden xl:inline truncate">
            Alpha Dairy Plant, Sector 4
          </span>
        </div>
      </div>

      <div className="flex items-center flex-wrap sm:flex-nowrap gap-1.5 sm:gap-2.5 min-w-0">
        {staffUser && (
          <div
            className={`hidden xl:inline-flex items-center gap-2 px-3 py-1 rounded-md border text-xs font-mono ${
              isIncident
                ? 'bg-[#B63A3A]/10 border-[#B63A3A]/30 text-[#B63A3A]'
                : 'bg-[#ECEEE9] border-[#DCE1DA] text-[#17231F]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${isIncident ? 'bg-[#B63A3A]' : 'bg-[#247A50]'}`}
              aria-hidden="true"
            />
            <span className="font-medium">
              {isIncident ? 'SIMULATED INCIDENT' : 'SIMULATED TELEMETRY'}
            </span>
            <span className="text-[#626C65]">{lastUpdated}</span>
          </div>
        )}

        {isPlantManager ? (
          <div className="flex items-center gap-1 min-w-0">
            <label htmlFor="role-view-select" className="sr-only">
              Plant Manager UI Perspective View
            </label>
            <select
              id="role-view-select"
              value={currentRole}
              onChange={(e) => onRoleChange(e.target.value as RoleType)}
              title="Plant Manager UI Perspective Switcher (display preference only; server RBAC remains Plant Manager)"
              className="dg-input px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-medium min-w-[132px]"
            >
              <option value="Plant Manager">Plant Manager</option>
              <option value="Sustainability Manager">Sustainability View</option>
              <option value="Quality Manager">Quality View</option>
              <option value="Maintenance Manager">Maintenance View</option>
              <option value="Consumer">Consumer View</option>
            </select>
          </div>
        ) : (
          authUser && (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#DCE1DA] bg-[#ECEEE9] text-[11px] font-medium text-[#17231F]"
              title="Server-verified role assignment"
            >
              <IconShield className="h-3 w-3 text-[#176B50]" />
              <span>{authUser.role_label}</span>
            </span>
          )
        )}

        {staffUser && (
          <button
            type="button"
            onClick={onOpenAIChat}
            aria-label="Open AI Advisor"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#176B50] hover:bg-[#11543E] text-white text-xs font-semibold transition"
          >
            <IconMessage className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI Advisor</span>
          </button>
        )}

        {canViewAlerts && (
          <button
            type="button"
            onClick={onOpenAlerts}
            aria-label={`Open alerts center (${unreadAlertsCount} active)`}
            className="relative p-2 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] text-[#17231F] hover:bg-[#ECEEE9] transition"
          >
            <IconBell className="h-4 w-4" />
            {unreadAlertsCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B63A3A] text-white font-mono text-[10px] font-semibold flex items-center justify-center">
                {unreadAlertsCount}
              </span>
            )}
          </button>
        )}

        {authUser && (
          <>
            <button
              type="button"
              onClick={onOpenProfile}
              title={`Signed in as ${authUser.email} (${authUser.role})`}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#DCE1DA] bg-[#F5F5F0] hover:bg-[#ECEEE9] text-xs font-medium text-[#17231F] transition max-w-[150px]"
            >
              <span className="truncate">{authUser.full_name}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-2.5 py-1.5 rounded-lg border border-[#DCE1DA] bg-[#FAFAF7] hover:bg-[#ECEEE9] text-[11px] sm:text-xs font-semibold text-[#17231F] transition shrink-0"
            >
              Sign Out
            </button>
          </>
        )}
      </div>
    </header>
  );
};

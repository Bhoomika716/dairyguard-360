import React from 'react';
import type { RoleType, ServerRoleCode } from '../../types';
import { canRoleAccessTab } from '../../utils/rbac';
import {
  IconGrid,
  IconActivity,
  IconBolt,
  IconShield,
  IconPackage,
  IconRecycle,
  IconCpu,
  IconSliders,
  IconUsers,
  IconLayers,
  IconAlert,
  IconChart,
  IconSettings,
  IconChevronLeft,
  IconChevronRight,
  IconGlobe,
} from '../ui/Icons';

interface SidebarProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
  unreadAlertsCount: number;
  currentRole: RoleType;
  serverRole: ServerRoleCode | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  count?: number;
  roleHighlight?: RoleType[];
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  unreadAlertsCount,
  currentRole,
  serverRole,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const navGroups: NavGroup[] = [
    {
      label: 'Overview',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: IconGrid,
          roleHighlight: ['Plant Manager'],
        },
        {
          id: 'landing',
          label: 'Platform Overview',
          icon: IconGlobe,
        },
      ],
    },
    {
      label: 'Operations',
      items: [
        {
          id: 'equipment',
          label: 'Equipment Intelligence',
          icon: IconActivity,
          roleHighlight: ['Maintenance Manager'],
        },
        {
          id: 'energy',
          label: 'Energy Intelligence',
          icon: IconBolt,
          roleHighlight: ['Sustainability Manager', 'Maintenance Manager'],
        },
        {
          id: 'hygiene',
          label: 'Hygiene & Compliance',
          icon: IconShield,
          roleHighlight: ['Quality Manager'],
        },
      ],
    },
    {
      label: 'Sustainability',
      items: [
        {
          id: 'waste',
          label: 'Packaging & Waste',
          icon: IconPackage,
          roleHighlight: ['Sustainability Manager'],
        },
        {
          id: 'consumer',
          label: 'Consumer Portal',
          icon: IconRecycle,
          roleHighlight: ['Consumer'],
        },
      ],
    },
    {
      label: 'Intelligence',
      items: [
        {
          id: 'digital-twin',
          label: 'Digital Twin',
          icon: IconCpu,
        },
        {
          id: 'simulator',
          label: 'What-If Simulator',
          icon: IconSliders,
        },
        {
          id: 'swarmtwin',
          label: 'SwarmTwin AI',
          icon: IconUsers,
        },
        {
          id: 'insights',
          label: 'AI Insights',
          icon: IconLayers,
        },
      ],
    },
    {
      label: 'Administration',
      items: [
        {
          id: 'alerts',
          label: 'Alerts',
          icon: IconAlert,
          count: unreadAlertsCount,
        },
        {
          id: 'reports',
          label: 'Analytics & Reports',
          icon: IconChart,
        },
        {
          id: 'profile',
          label: 'Account & Profile',
          icon: IconShield,
        },
        {
          id: 'settings',
          label: 'Settings',
          icon: IconSettings,
        },
      ],
    },
  ];

  const visibleNavGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canRoleAccessTab(serverRole, item.id)),
    }))
    .filter((group) => group.items.length > 0);

  const handleSelect = (id: string) => {
    onTabChange(id);
    onCloseMobile();
  };

  const renderNavContent = (isMobileDrawer: boolean) => (
    <div className="flex flex-col justify-between h-full">
      <div className="py-3 px-2.5 space-y-4">
        {!isMobileDrawer && (
          <div className="flex items-center justify-between px-2">
            {!collapsed && (
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#626C65]">
                Navigation
              </span>
            )}
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="p-1.5 rounded-md text-[#626C65] hover:text-[#17231F] hover:bg-[#ECEEE9] transition ml-auto"
            >
              {collapsed ? (
                <IconChevronRight className="h-4 w-4" />
              ) : (
                <IconChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>
        )}

        {visibleNavGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {(!collapsed || isMobileDrawer) && (
              <p className="px-2.5 text-[11px] font-mono font-medium uppercase tracking-wider text-[#626C65]">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const isRecommended = item.roleHighlight?.includes(currentRole);
                return (
                  <button
                    key={item.id}
                    id={`nav-${item.id}`}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    title={collapsed && !isMobileDrawer ? item.label : undefined}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-sm transition ${
                      isActive
                        ? 'bg-[#176B50] text-white font-semibold'
                        : isRecommended
                        ? 'bg-[#ECEEE9] text-[#17231F] font-medium hover:bg-[#DCE1DA]/70'
                        : 'text-[#626C65] hover:text-[#17231F] hover:bg-[#ECEEE9]/70 font-medium'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" />
                      {(!collapsed || isMobileDrawer) && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </span>
                    {(!collapsed || isMobileDrawer) && typeof item.count === 'number' && item.count > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[11px] font-semibold ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-[#B63A3A]/15 text-[#B63A3A]'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {(!collapsed || isMobileDrawer) && (
        <div className="p-3 m-2.5 rounded-lg bg-[#ECEEE9] border border-[#DCE1DA] space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#17231F] font-semibold">
            Demonstration Environment
          </div>
          <p className="text-xs text-[#626C65] leading-snug">
            Local simulated plant data. No physical equipment is connected or controlled.
          </p>
          <div className="flex items-center gap-3 pt-1 border-t border-[#DCE1DA] text-[11px]">
            <button
              type="button"
              onClick={() => handleSelect('privacy')}
              className="text-[#626C65] hover:text-[#176B50] underline underline-offset-2"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => handleSelect('terms')}
              className="text-[#626C65] hover:text-[#176B50] underline underline-offset-2"
            >
              Terms
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside
        aria-label="Primary application navigation"
        className={`hidden lg:flex flex-col shrink-0 bg-[#FAFAF7] border-r border-[#DCE1DA] sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto transition-all duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#17231F]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile navigation"
            className="relative z-50 w-72 max-w-[85vw] bg-[#FAFAF7] border-r border-[#DCE1DA] h-full overflow-y-auto"
          >
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};

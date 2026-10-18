import React from 'react';
import {
  LayoutDashboard,
  Zap,
  ShieldCheck,
  Recycle,
  Activity,
  BrainCircuit,
  Sliders,
  AlertTriangle,
  ShoppingBag,
  Settings,
  Globe,
  Cpu,
  BarChart3,
  Package,
  ChevronRight,
} from 'lucide-react';
import type { RoleType } from '../../types';

interface SidebarProps {
  activeTab: string;
  onTabChange: (tabId: string) => void;
  unreadAlertsCount: number;
  currentRole: RoleType;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  description?: string;
  color?: string;
  badge?: string;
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
}) => {
  const navGroups: NavGroup[] = [
    {
      label: 'Overview',
      items: [
        {
          id: 'landing',
          label: 'Platform Overview',
          icon: Globe,
          description: 'About DairyGuard 360',
        },
        {
          id: 'dashboard',
          label: 'Executive Dashboard',
          icon: LayoutDashboard,
          description: 'Plant status at a glance',
          roleHighlight: ['Plant Manager'],
        },
      ],
    },
    {
      label: 'Operations',
      items: [
        {
          id: 'equipment',
          label: 'Equipment Health',
          icon: Activity,
          description: '6 machines monitored',
          color: 'text-emerald-400',
          roleHighlight: ['Maintenance Manager'],
        },
        {
          id: 'energy',
          label: 'Energy Intelligence',
          icon: Zap,
          description: 'Power & consumption',
          color: 'text-amber-400',
          roleHighlight: ['Sustainability Manager'],
        },
        {
          id: 'hygiene',
          label: 'Hygiene Compliance',
          icon: ShieldCheck,
          description: '5 plant areas',
          color: 'text-sky-400',
          roleHighlight: ['Quality Manager'],
        },
        {
          id: 'alerts',
          label: 'Alerts Center',
          icon: AlertTriangle,
          description: 'Issues & incidents',
          color: 'text-rose-400',
          count: unreadAlertsCount,
        },
      ],
    },
    {
      label: 'Sustainability',
      items: [
        {
          id: 'waste',
          label: 'Packaging & Waste',
          icon: Package,
          description: 'Circular recovery',
          color: 'text-purple-400',
          roleHighlight: ['Sustainability Manager'],
        },
        {
          id: 'consumer',
          label: 'Consumer Returns',
          icon: ShoppingBag,
          description: 'Rewards & recycling',
          color: 'text-indigo-400',
          roleHighlight: ['Consumer'],
        },
        {
          id: 'reports',
          label: 'Sustainability Reports',
          icon: BarChart3,
          description: 'Analytics & CSV export',
        },
      ],
    },
    {
      label: 'Intelligence',
      items: [
        {
          id: 'digital-twin',
          label: 'Digital Twin',
          icon: Cpu,
          description: 'Live plant simulation',
          badge: 'Live',
        },
        {
          id: 'simulator',
          label: 'What-If Simulator',
          icon: Sliders,
          description: 'Test changes safely',
          badge: 'Sim',
        },
        {
          id: 'insights',
          label: 'AI Plant Advisor',
          icon: BrainCircuit,
          description: 'AI recommendations',
          badge: 'AI',
        },
      ],
    },
    {
      label: 'Administration',
      items: [
        {
          id: 'settings',
          label: 'Settings',
          icon: Settings,
          description: 'Preferences',
        },
      ],
    },
  ];

  const renderItem = (item: NavItem) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    const isHighlightedRole =
      item.roleHighlight && item.roleHighlight.includes(currentRole);

    return (
      <button
        key={item.id}
        id={`nav-${item.id}`}
        onClick={() => onTabChange(item.id)}
        title={item.description}
        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition-all group ${
          isActive
            ? 'bg-gradient-to-r from-emerald-950/80 to-slate-900 border border-emerald-500/40 text-emerald-300 shadow-md shadow-emerald-950/30'
            : isHighlightedRole
            ? 'bg-slate-900/90 border border-slate-700/60 text-slate-200 hover:bg-slate-800'
            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50 border border-transparent'
        }`}
      >
        <div className="flex items-center space-x-2.5 min-w-0">
          <Icon
            className={`h-4 w-4 shrink-0 transition-transform group-hover:scale-110 ${
              isActive ? 'text-emerald-400' : item.color || 'text-slate-400'
            }`}
          />
          <span className="tracking-wide truncate">{item.label}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {typeof item.count === 'number' && item.count > 0 && (
            <span className="bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
              {item.count}
            </span>
          )}
          {item.badge && !item.count && (
            <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[9px] font-mono px-1.5 py-0.5 rounded">
              {item.badge}
            </span>
          )}
          {isActive && (
            <ChevronRight className="h-3 w-3 text-emerald-400" />
          )}
        </div>
      </button>
    );
  };

  return (
    <aside className="w-64 bg-[#07111F] border-r border-slate-800/80 flex flex-col justify-between shrink-0 h-[calc(100vh-4rem)] sticky top-16 select-none overflow-y-auto">
      <div className="py-3 px-2 space-y-1">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <div className="px-3 pt-3 pb-1.5">
              <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest font-mono">
                {group.label}
              </p>
            </div>
            {group.items.map(renderItem)}
          </div>
        ))}
      </div>

      {/* Bottom info card */}
      <div className="p-3 m-3 bg-gradient-to-br from-slate-900 via-slate-950 to-emerald-950/40 border border-slate-800 rounded-xl space-y-2">
        <div className="flex items-center space-x-2 text-emerald-400 font-medium text-xs">
          <Recycle className="h-3.5 w-3.5" />
          <span>Circular Plant Index</span>
        </div>
        <p className="text-[11px] text-slate-400 leading-snug">
          Monitoring Energy, Hygiene & Packaging Waste across 3 domains.
        </p>
        <div className="text-[10px] text-slate-600 font-mono">
          LIVE SIMULATED DATA
        </div>
      </div>
    </aside>
  );
};

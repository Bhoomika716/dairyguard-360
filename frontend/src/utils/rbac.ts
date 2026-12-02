import type { AuthUser, RoleType, ServerRoleCode } from '../types';

export const PUBLIC_TABS = new Set([
  'landing',
  'login',
  'register',
  'forgot-password',
  'reset-password',
  'privacy',
  'terms',
]);

export const STAFF_ROLES: ServerRoleCode[] = [
  'plant_manager',
  'quality_manager',
  'maintenance_manager',
  'sustainability_manager',
];

export const ROLE_CODE_TO_LABEL: Record<ServerRoleCode, RoleType> = {
  plant_manager: 'Plant Manager',
  quality_manager: 'Quality Manager',
  maintenance_manager: 'Maintenance Manager',
  sustainability_manager: 'Sustainability Manager',
  consumer: 'Consumer',
};

export const ROLE_ALLOWED_TABS: Record<ServerRoleCode, string[]> = {
  plant_manager: [
    'landing',
    'dashboard',
    'equipment',
    'energy',
    'hygiene',
    'waste',
    'digital-twin',
    'simulator',
    'swarmtwin',
    'insights',
    'alerts',
    'consumer',
    'reports',
    'settings',
    'profile',
    'privacy',
    'terms',
  ],
  quality_manager: [
    'landing',
    'hygiene',
    'alerts',
    'reports',
    'settings',
    'profile',
    'privacy',
    'terms',
  ],
  maintenance_manager: [
    'landing',
    'equipment',
    'energy',
    'digital-twin',
    'insights',
    'alerts',
    'settings',
    'profile',
    'privacy',
    'terms',
  ],
  sustainability_manager: [
    'landing',
    'energy',
    'waste',
    'simulator',
    'reports',
    'settings',
    'profile',
    'privacy',
    'terms',
  ],
  consumer: [
    'landing',
    'consumer',
    'profile',
    'privacy',
    'terms',
  ],
};

export const DEFAULT_TAB_BY_ROLE: Record<ServerRoleCode, string> = {
  plant_manager: 'dashboard',
  quality_manager: 'hygiene',
  maintenance_manager: 'equipment',
  sustainability_manager: 'waste',
  consumer: 'consumer',
};

export function isTabPublic(tabId: string): boolean {
  return PUBLIC_TABS.has(tabId);
}

export function canRoleAccessTab(role: ServerRoleCode | undefined | null, tabId: string): boolean {
  if (isTabPublic(tabId)) return true;
  if (!role) return false;
  return (ROLE_ALLOWED_TABS[role] || []).includes(tabId);
}

export function isStaffRole(role: ServerRoleCode | undefined | null): boolean {
  return Boolean(role && STAFF_ROLES.includes(role));
}

export function getEffectiveViewRole(user: AuthUser | null, demoRolePreference: RoleType): RoleType {
  if (!user) return 'Consumer';
  if (user.role === 'plant_manager') {
    return demoRolePreference;
  }
  return ROLE_CODE_TO_LABEL[user.role] || 'Consumer';
}

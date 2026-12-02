import { getActiveBearerToken, notifySessionExpired } from './authClient';

const VITE_API_URL = import.meta.env.VITE_API_URL || '';
export const API_BASE = VITE_API_URL ? `${VITE_API_URL.replace(/\/$/, '')}/api` : '/api';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function parseError(res: Response, fallbackMsg: string): Promise<never> {
  if (res.status === 401) {
    notifySessionExpired('Your session is missing, expired, or revoked. Please sign in to continue.');
  }
  const errData = await res.json().catch(() => null);
  const detail = errData?.detail || fallbackMsg;
  throw new ApiError(typeof detail === 'string' ? detail : fallbackMsg, res.status);
}

async function authFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getActiveBearerToken();
  const headers = new Headers(init.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(`${API_BASE}${path}`, { ...init, headers });
}

export async function fetchPublicPlatformOverview(signal?: AbortSignal) {
  const res = await fetch(`${API_BASE}/public/overview`, { signal });
  if (!res.ok) return parseError(res, 'Failed to fetch platform overview');
  return res.json();
}

export async function fetchDashboardOverview(signal?: AbortSignal) {
  const res = await authFetch('/dashboard', { signal });
  if (!res.ok) return parseError(res, 'Failed to fetch dashboard');
  return res.json();
}

export async function fetchRisksAndOpportunities(signal?: AbortSignal) {
  const res = await authFetch('/risks-and-opportunities', { signal });
  if (!res.ok) return parseError(res, 'Failed to fetch risks and opportunities');
  return res.json();
}

export async function fetchIncidentTimeline() {
  const res = await authFetch('/incident/timeline');
  if (!res.ok) return parseError(res, 'Failed to fetch incident timeline');
  return res.json();
}

export async function fetchRootCauseAnalysis() {
  const res = await authFetch('/incident/root-cause');
  if (!res.ok) return parseError(res, 'Failed to fetch root-cause analysis');
  return res.json();
}

export async function fetchCenterExplanation(centerId: number) {
  const res = await authFetch(`/waste/collection-centers/${centerId}/explanation`);
  if (!res.ok) return parseError(res, 'Failed to fetch collection center explanation');
  return res.json();
}

export async function fetchEnergyIntelligence(timeframe: 'hourly' | 'daily' | 'weekly' = 'daily', signal?: AbortSignal) {
  const res = await authFetch(`/energy?timeframe=${timeframe}`, { signal });
  if (!res.ok) return parseError(res, 'Failed to fetch energy intelligence');
  return res.json();
}

export async function fetchHygieneData(signal?: AbortSignal) {
  const res = await authFetch('/hygiene', { signal });
  if (!res.ok) return parseError(res, 'Failed to fetch hygiene compliance data');
  return res.json();
}

export async function createCorrectiveAction(payload: {
  issue: string;
  area: string;
  severity: string;
  assigned_to: string;
  due_date?: string;
  status?: string;
  resolution?: string;
}) {
  const res = await authFetch('/hygiene/corrective-actions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) return parseError(res, 'Failed to create corrective action');
  return res.json();
}

export async function updateCorrectiveAction(actionId: number, status: string, resolution?: string) {
  const res = await authFetch(`/hygiene/corrective-actions/${actionId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, resolution }),
  });
  if (!res.ok) return parseError(res, 'Failed to update corrective action');
  return res.json();
}

export async function fetchPackagingWaste(signal?: AbortSignal) {
  const res = await authFetch('/waste', { signal });
  if (!res.ok) return parseError(res, 'Failed to fetch packaging waste metrics');
  return res.json();
}

export async function fetchCollectionCenters() {
  const res = await authFetch('/waste/collection-centers');
  if (!res.ok) return parseError(res, 'Failed to fetch collection centers');
  return res.json();
}

export async function fetchConsumerCenters() {
  const res = await authFetch('/consumer/centers');
  if (!res.ok) return parseError(res, 'Failed to fetch drop-off hubs');
  return res.json();
}

export async function fetchConsumerMyReturns(signal?: AbortSignal) {
  const res = await authFetch('/consumer/my-returns', { signal });
  if (!res.ok) return parseError(res, 'Failed to fetch personal return history');
  return res.json();
}

export async function submitConsumerReturn(payload: {
  consumer_name: string;
  packaging_id: string;
  packaging_type: string;
  quantity: number;
  collection_center: string;
}) {
  const res = await authFetch('/consumer/returns', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) return parseError(res, 'Failed to submit consumer return');
  return res.json();
}

export async function fetchConsumerLeaderboard() {
  const res = await authFetch('/consumer/leaderboard');
  if (!res.ok) return parseError(res, 'Failed to fetch consumer leaderboard');
  return res.json();
}

export async function fetchDigitalTwinTelemetry() {
  const res = await authFetch('/digital-twin');
  if (!res.ok) return parseError(res, 'Failed to fetch digital twin telemetry');
  return res.json();
}

export async function runSimulation(params: {
  production_volume_change_pct: number;
  cleaning_frequency_change: number;
  energy_efficiency_change_pct: number;
  packaging_recovery_change_pct: number;
  recycling_rate_change_pct: number;
}) {
  const res = await authFetch('/simulations', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) return parseError(res, 'Failed to run simulation');
  return res.json();
}

export async function saveSimulationScenario(params: {
  production_volume_change_pct: number;
  cleaning_frequency_change: number;
  energy_efficiency_change_pct: number;
  packaging_recovery_change_pct: number;
  recycling_rate_change_pct: number;
}) {
  const res = await authFetch('/simulations/save', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) return parseError(res, 'Failed to save scenario');
  return res.json();
}

export async function fetchSavedScenarios() {
  const res = await authFetch('/simulations/saved');
  if (!res.ok) return parseError(res, 'Failed to fetch saved scenarios');
  return res.json();
}

export async function fetchAIInsights() {
  const res = await authFetch('/insights');
  if (!res.ok) return parseError(res, 'Failed to fetch AI insights');
  return res.json();
}

export async function fetchAIStatus() {
  const res = await authFetch('/ai/status');
  if (!res.ok) return parseError(res, 'Failed to fetch AI configuration status');
  return res.json();
}

export async function fetchAlerts(severity?: string, signal?: AbortSignal) {
  const path = severity ? `/alerts?severity=${severity}` : '/alerts';
  const res = await authFetch(path, { signal });
  if (!res.ok) return parseError(res, 'Failed to fetch alerts');
  return res.json();
}

export async function postAlertAction(alertId: number, action: string, assignedTo?: string) {
  const res = await authFetch('/alerts/action', {
    method: 'POST',
    body: JSON.stringify({ alert_id: alertId, action, assigned_to: assignedTo }),
  });
  if (!res.ok) return parseError(res, 'Failed to update alert');
  return res.json();
}

export async function askAIAdvisor(question: string) {
  const res = await authFetch('/ai/ask', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
  if (!res.ok) return parseError(res, 'Failed to get answer from AI advisor');
  return res.json();
}

export async function fetchEquipmentIntelligence() {
  const res = await authFetch('/equipment');
  if (!res.ok) return parseError(res, 'Failed to fetch equipment intelligence');
  return res.json();
}

export async function fetchWasteLogs() {
  const res = await authFetch('/waste/logs');
  if (!res.ok) return parseError(res, 'Failed to fetch waste logs');
  return res.json();
}

export async function logWasteItem(payload: { type: string; qty: number; unit?: string; processing_method?: string }) {
  const res = await authFetch('/waste', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  if (!res.ok) return parseError(res, 'Failed to log waste item');
  return res.json();
}

export async function acknowledgeAlert(alertId: number) {
  const res = await authFetch(`/alerts/${alertId}/acknowledge`, { method: 'POST' });
  if (!res.ok) return parseError(res, 'Failed to acknowledge alert');
  return res.json();
}

export async function resolveAlert(alertId: number) {
  const res = await authFetch(`/alerts/${alertId}/resolve`, { method: 'POST' });
  if (!res.ok) return parseError(res, 'Failed to resolve alert');
  return res.json();
}

export async function resetPlantSimulation() {
  const res = await authFetch('/demo/reset', { method: 'POST' });
  if (!res.ok) return parseError(res, 'Failed to reset plant simulation');
  return res.json();
}

export async function toggleDemoMode(enabled: boolean) {
  const res = await authFetch(`/demo/mode?enabled=${enabled}`, { method: 'POST' });
  if (!res.ok) return parseError(res, 'Failed to toggle demo mode');
  return res.json();
}

export async function triggerPlantIncident(scenario: string = 'general') {
  const res = await authFetch(`/demo/trigger-incident?scenario=${scenario}`, { method: 'POST' });
  if (!res.ok) return parseError(res, 'Failed to trigger plant incident');
  return res.json();
}

export async function triggerSimulatedTick() {
  const res = await authFetch('/simulation/tick', { method: 'POST' });
  if (!res.ok) return parseError(res, 'Failed to trigger simulation tick');
  return res.json();
}

export async function fetchReports(reportType: string = 'daily', days?: number) {
  const query = days ? `report_type=${reportType}&days=${days}` : `report_type=${reportType}`;
  const res = await authFetch(`/reports?${query}`);
  if (!res.ok) return parseError(res, 'Failed to fetch report summary');
  return res.json();
}

export async function runSwarmSimulation(params: {
  scenario_type?: string;
  peak_duration_minutes?: number;
  ambient_temp_c?: number;
  electricity_tariff_inr_kwh?: number;
  demand_penalty_inr_kw?: number;
  telemetry_freshness_threshold_hours?: number;
  max_allowed_milk_temp_c?: number;
  min_pasteurizer_temp_c?: number;
  weights?: {
    hygiene: number;
    equipment_safety: number;
    energy_cost: number;
    sustainability: number;
  };
}) {
  const res = await authFetch('/swarm/simulations/run', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (!res.ok) return parseError(res, 'Failed to execute SwarmTwin simulation');
  return res.json();
}

export async function fetchLatestSwarmSimulation() {
  const res = await authFetch('/swarm/simulations/latest');
  if (!res.ok) return parseError(res, 'Failed to fetch latest SwarmTwin simulation');
  return res.json();
}

export async function fetchSwarmHistory(limit: number = 10) {
  const res = await authFetch(`/swarm/simulations/history?limit=${limit}`);
  if (!res.ok) return parseError(res, 'Failed to fetch SwarmTwin simulation history');
  return res.json();
}

export type RoleType =
  | 'Plant Manager'
  | 'Sustainability Manager'
  | 'Quality Manager'
  | 'Maintenance Manager'
  | 'Consumer';

export type ServerRoleCode =
  | 'plant_manager'
  | 'sustainability_manager'
  | 'quality_manager'
  | 'maintenance_manager'
  | 'consumer';

export type AuthProviderMode = 'SUPABASE_AUTH' | 'LOCAL_DEV_JWT';

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: ServerRoleCode;
  role_label: RoleType | string;
  plant_id: number | null;
  is_active: boolean;
  assigned_by?: string | null;
  provider_mode?: AuthProviderMode;
}

export interface AuthConfig {
  provider_mode: AuthProviderMode;
  supabase_configured: boolean;
  local_dev_jwt_enabled: boolean;
  valid_roles: ServerRoleCode[];
  environment: string;
}

export interface AuthSessionResponse {
  access_token: string;
  token_type: string;
  expires_at: string;
  provider_mode: AuthProviderMode;
  user: AuthUser;
}

export interface PublicPlatformOverview {
  platform: string;
  plant_name: string;
  plant_status: string;
  is_simulated: boolean;
  auth_mode: AuthProviderMode;
  last_updated: string;
  metrics: {
    plant_health: number;
    energy_intensity_kwh_l: number;
    energy_kwh: number;
    hygiene_compliance_pct: number;
    packaging_recovery_pct: number;
    sustainability_score: number;
    active_collection_hubs: number;
  };
}

export interface ConsumerMyReturnsResponse {
  consumer_user_id: string;
  consumer_name: string;
  total_returns_count: number;
  total_units: number;
  total_points: number;
  total_weight_grams: number;
  total_co2e_kg: number;
  returns: Array<{
    id: number;
    packaging_id: string;
    packaging_type: string;
    quantity: number;
    weight_grams: number;
    collection_center: string;
    points: number;
    co2e_avoided_kg: number;
    timestamp: string;
  }>;
}

export interface KPICardData {
  title: string;
  value: string;
  numeric_value: number;
  unit: string;
  previous_value: string;
  change_pct: number;
  status: 'EXCELLENT' | 'NORMAL' | 'ATTENTION' | 'CRITICAL';
  trend: number[];
}

export interface PlantHealthData {
  overall_health: number;
  energy_health: number;
  hygiene_health: number;
  production_health: number;
  waste_health: number;
  alert_health: number;
}

export interface LineStatusData {
  name: string;
  status: string;
  load: string;
  zone: string;
}

export interface PlantInfo {
  name: string;
  code: string;
  location: string;
  daily_capacity_litres: number;
}

export interface DashboardOverview {
  plant_status: string;
  last_updated: string;
  ai_summary: string;
  kpis: Record<string, KPICardData>;
  plant_health?: PlantHealthData;
  line_statuses: LineStatusData[];
  demo_mode: boolean;
  demo_controls_enabled?: boolean;
  total_production_litres?: number;
  open_alerts_count?: number;
  plant_info?: PlantInfo;
}

export interface RiskItem {
  id: number;
  title: string;
  severity: 'HIGH' | 'MEDIUM' | 'CRITICAL' | 'LOW';
  domain: string;
  impact: string;
  recommended_action: string;
}

export interface OpportunityItem {
  id: number;
  title: string;
  domain: string;
  potential_saving: string;
  description: string;
}

export interface EquipmentItem {
  id: number;
  name: string;
  code: string;
  zone: string;
  current_kw: number;
  normal_kw: number;
  deviation_pct: number;
  health_score: number;
  operating_state: string;
  anomaly_status: string;
  status: string;
  temperature_c?: number | null;
  last_maintenance: string;
  recommended_action: string;
  trend: number[];
}

export interface HygieneArea {
  id: string;
  name: string;
  score: number;
  missed_checks: number;
  failed_checks?: number;
  status: 'GREEN' | 'YELLOW' | 'RED';
  compliance: 'Compliant' | 'Needs attention' | 'Non-compliant';
  risk: 'LOW' | 'MEDIUM' | 'HIGH';
  corrective_action: string;
  last_inspection: string;
  inspector_name?: string;
}

export interface WasteLogItem {
  id: number;
  type: string;
  qty: number;
  unit: string;
  status: string;
  collection_date?: string;
  processing_method?: string;
  recycling_rate_pct?: number;
  created_at?: string;
}

export interface IncidentStep {
  time: string;
  event: string;
  domain: string;
  severity: string;
  status: string;
}

export interface RootCauseData {
  reasoning_source?: string;
  is_llm_generated?: boolean;
  what_happened: string;
  why_did_it_happen: string;
  what_was_affected: string[];
  recommended_actions: string[];
  supporting_metrics: Record<string, string>;
}

export interface EnergyReading {
  id: number;
  timestamp: string;
  total_kwh: number;
  power_factor: number;
  peak_load_kw: number;
  refrigeration_load_kwh: number;
  cleaning_load_kwh: number;
  processing_load_kwh: number;
  energy_per_litre: number;
  is_anomaly: boolean;
}

export interface EnergyAnomalyLog {
  id: number;
  timestamp: string;
  observed_kwh: number;
  expected_kwh: number;
  deviation_pct: number;
  severity: string;
  confidence_score: number;
  possible_factors: string[];
}

export interface MachineBreakdown {
  id?: number;
  name: string;
  code?: string;
  zone: string;
  status: string;
  power_kw: number;
  current_kw?: number;
  normal_kw?: number;
  deviation_pct?: number;
  share_pct: number;
}

export interface CorrectiveAction {
  id: number;
  violation_id?: number | null;
  issue: string;
  area: string;
  severity: string;
  assigned_to: string;
  due_date: string;
  status: string;
  resolution?: string | null;
  created_at?: string;
}

export interface ConsumerReturn {
  id: number;
  consumer: string;
  packaging_id: string;
  type: string;
  quantity: number;
  center: string;
  points: number;
  co2e_avoided_kg: number;
  timestamp: string;
}

export interface ConsumerLeaderboardEntry {
  rank: number;
  name: string;
  is_current_user?: boolean;
  points: number;
  returns: number;
  co2e_kg: number;
  weight_grams: number;
}

export interface CollectionCenter {
  id: number;
  name: string;
  code: string;
  daily_target: number;
  collected_today: number;
  recovery_pct: number;
  consumer_participants: number;
  status: string;
}

export interface DigitalTwinNode {
  id: string;
  title: string;
  status: 'NORMAL' | 'ATTENTION' | 'HIGH LOAD' | 'VIOLATION' | 'BELOW TARGET';
  telemetry: Record<string, string>;
}

export interface AIInsightItem {
  id: number;
  category: string;
  severity: string;
  title: string;
  evidence: string;
  possible_cause: string;
  recommended_action: string;
  confidence_score: number;
  reasoning_source?: string;
  is_llm_generated?: boolean;
  timestamp: string;
}

export interface AIStatusInfo {
  llm_configured: boolean;
  provider: string;
  model_name: string;
  advisor_mode: string;
  swarm_mode: string;
  fallback_supported?: boolean;
  demo_controls_enabled?: boolean;
  key_storage: string;
}

export interface AlertItem {
  id: number;
  category: string;
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'WARNING';
  title: string;
  message: string;
  affected_target?: string;
  observed_value?: string;
  expected_value?: string;
  deviation?: string;
  recommended_action?: string;
  status: 'NEW' | 'OPEN' | 'ACKNOWLEDGED' | 'ASSIGNED' | 'RESOLVED';
  assigned_to?: string;
  timestamp: string;
}

export interface SavedScenario {
  id: number;
  name: string;
  created_at: string;
  prod_change: number;
  recovery_change: number;
  score_change: number;
  ai_explanation: string;
}

export interface SwarmWeights {
  hygiene: number;
  equipment_safety: number;
  energy_cost: number;
  sustainability: number;
}

export interface SwarmAgentProposal {
  agent_role: 'Equipment Engineer' | 'Energy Manager' | 'Hygiene Officer' | 'Sustainability Manager' | string;
  proposal_title: string;
  parameter_adjustments: Record<string, any>;
  rationale: string;
  risks: string;
  trade_offs: string;
  constraint_status: 'PASSED' | 'VETOED' | 'UNVERIFIED';
  veto_reason?: string | null;
  calculated_milk_temp_c?: number | null;
  calculated_demand_reduction_kw?: number | null;
  utility_score: number;
  rank: number;
}

export interface SwarmImpactMetrics {
  demand_reduction_kw: number;
  energy_reduction_pct: number;
  cost_savings_inr: number;
  carbon_avoided_kg: number;
  final_milk_temp_c: number;
  pasteurizer_temp_c: number;
  hygiene_score_final: number;
  equipment_stress_delta: number;
}

export interface SwarmSimulationResult {
  simulation_id: number;
  created_at: string;
  scenario_type: string;
  status: string;
  runtime_ms: number;
  reasoning_source: string;
  is_fallback: boolean;
  telemetry_status: 'FRESH' | 'STALE' | 'MISSING' | 'SIMULATED';
  demand_penalty_rate_used: number;
  selected_intervention: string;
  executive_summary: string;
  is_validated: boolean;
  uncertainty_level: string;
  assumptions: string[];
  impact_metrics: SwarmImpactMetrics;
  agent_proposals: SwarmAgentProposal[];
  weights_used: SwarmWeights;
  telemetry_snapshot?: Record<string, any>;
}

export interface SwarmHistoryItem {
  id: number;
  created_at: string;
  scenario_type: string;
  status: string;
  runtime_ms: number;
  reasoning_source: string;
  is_fallback: boolean;
  has_live_telemetry?: boolean;
  telemetry_status?: string;
  demand_penalty_inr_kw?: number;
  selected_intervention: string;
  demand_reduction_kw: number;
  cost_savings_inr: number;
  carbon_avoided_kg: number;
}

export type Language = 'en' | 'te' | 'hi';
export type UserRole = 'CITIZEN' | 'VOLUNTEER' | 'RESCUE_COORDINATOR' | 'ADMIN';
export type EmergencyCategory =
  | 'FLOOD'
  | 'MEDICAL'
  | 'TRAPPED'
  | 'FIRE'
  | 'LANDSLIDE'
  | 'SHELTER_NEED'
  | 'FOOD_WATER'
  | 'OTHER';
export type UrgencyLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  preferred_language: Language;
  location_consent: boolean;
}

export interface SosReport {
  id: string;
  sender_device_id: string;
  original_language: Language;
  original_message: string;
  category: EmergencyCategory;
  people_affected: number | null;
  injuries_reported: string | null;
  water_level_indicator: string | null;
  structural_danger: boolean;
  latitude: number | null;
  longitude: number | null;
  manual_location: string | null;
  location_quality: 'ACTUAL' | 'STALE' | 'UNAVAILABLE' | 'SIMULATED';
  status: string;
  ai_urgency_level: UrgencyLevel;
  effective_urgency?: UrgencyLevel;
  ai_urgency_score: number;
  ai_explanation: string;
  ai_missing_fields: string[];
  ai_risk_indicators: string[];
  ai_engine_mode: 'GEMINI_CLOUD_ASSISTED' | 'RULE_BASED_OFFLINE';
  coordinator_urgency_override?: UrgencyLevel | null;
  coordinator_override_reason?: string | null;
  hop_count: number;
  max_hops: number;
  ttl_seconds: number;
  expires_at: string;
  payload_sha256: string;
  is_simulated: boolean;
  created_offline_at: string;
  synced_at?: string;
}

export interface OfflineQueueItem {
  id: string;
  sender_device_id: string;
  original_language: Language;
  original_message: string;
  category: EmergencyCategory;
  people_affected: number | null;
  latitude: number | null;
  longitude: number | null;
  manual_location: string;
  location_quality: 'ACTUAL' | 'STALE' | 'UNAVAILABLE';
  local_status: 'PENDING' | 'RETRYING' | 'SYNCHRONIZED' | 'EXPIRED' | 'DUPLICATE_IGNORED';
  retry_count: number;
  hop_count: number;
  max_hops: number;
  ttl_seconds: number;
  expires_at: string;
  payload_sha256: string;
  created_offline_at: string;
  last_error?: string;
}

export interface ShelterItem {
  id: string;
  name: string;
  district: string;
  address: string;
  latitude: number;
  longitude: number;
  capacity: number;
  occupancy: number;
  available_beds: number;
  contact_phone: string | null;
  status: 'OPEN' | 'NEAR_CAPACITY' | 'FULL' | 'CLOSED';
  is_simulated: boolean;
  updated_at: string;
}

export interface ResourceItem {
  id: string;
  shelter_id: string | null;
  shelter_name?: string;
  resource_type: string;
  item_name: string;
  quantity: number;
  unit: string;
  request_status: string;
  is_simulated: boolean;
  updated_at: string;
}

export interface VolunteerItem {
  id: string;
  user_id: string;
  full_name: string;
  skills: string[];
  availability_status: string;
  current_lat: number | null;
  current_lng: number | null;
  location_quality: 'ACTUAL' | 'STALE' | 'UNAVAILABLE' | 'SIMULATED';
  location_updated_at: string | null;
  location_consent: boolean;
  completed_tasks_count: number;
  is_simulated: boolean;
}

export interface RescueTaskItem {
  id: string;
  sos_id: string;
  volunteer_id: string | null;
  volunteer_name?: string | null;
  status: string;
  progress_notes: string | null;
  category: EmergencyCategory;
  original_message: string;
  manual_location: string | null;
  effective_urgency: UrgencyLevel;
  accepted_at: string | null;
  completed_at: string | null;
  is_simulated: boolean;
  created_at: string;
}

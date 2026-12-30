import { RecordStatus } from '../../models/status.enum';

export interface PinDevice {
  tb_tyapp_pin_dev_id: string;
  user_id: string;
  label: string;
  scopes: string[];
  failed_attempts: number;
  locked_at: string | null;
  last_used_at: string | null;
  status: RecordStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  has_filelink_access: boolean;
}

export interface PinDeviceSecretResult {
  device: PinDevice;
  device_key: string;
}

export interface StoredPinSession {
  token: string;
  expiresAt: number;
  deviceLabel: string;
}

export type PinPortalDeviceState = 'ready' | 'locked' | 'unavailable';

export interface PinUnlockResponse {
  ok: boolean;
  session?: StoredPinSession;
  errorCode?: 'invalid_pin' | 'device_locked' | 'device_unavailable' | 'network_error';
  remainingAttempts?: number;
}

export interface PinViewFetchResult<T> {
  ok: boolean;
  data?: T;
  errorCode?: 'session_expired' | 'device_locked' | 'device_unavailable' | 'not_found' | 'fetch_failed';
  deviceLabel?: string;
  expiresAt?: number;
}

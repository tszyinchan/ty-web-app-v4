import { Injectable, NgZone, inject, signal } from '@angular/core';
import { RecordStatus } from '../../models/status.enum';
import { NotificationService } from '../../services/notification.service';
import { SupabaseService } from '../../services/supabase.service';
import { FilelinkItem } from './filelink.model';
import {
  PinDevice,
  PinDeviceSecretResult,
  PinPortalDeviceState,
  PinUnlockResponse,
  PinViewFetchResult,
  StoredPinSession,
} from './filelink-pin.model';

const SESSION_KEY_PREFIX = 'jaxfr-fl-pin-v1:';

interface EdgeErrorBody {
  error?: unknown;
  remaining_attempts?: unknown;
}

async function readEdgeErrorBody(
  error: unknown,
  data: unknown,
): Promise<EdgeErrorBody> {
  if (data && typeof data === 'object' && 'error' in data) {
    return data as EdgeErrorBody;
  }
  if (error && typeof error === 'object' && 'context' in error) {
    const ctx = (error as { context: unknown }).context;
    if (ctx && typeof ctx === 'object' && 'json' in ctx) {
      const json = (ctx as { json: unknown }).json;
      if (typeof json === 'function') {
        try {
          return (await json.call(ctx)) as EdgeErrorBody;
        } catch {
          return {};
        }
      }
    }
  }
  return {};
}

function mapAdminError(code: string): string {
  switch (code) {
    case 'user_no_filelink_access':
      return 'Selected account must be active and have Filelink app access.';
    case 'forbidden':
      return 'You do not have permission to manage this device.';
    case 'invalid_request':
      return 'Please enter a valid device label and a 6-digit numeric PIN.';
    case 'not_found':
      return 'Device not found.';
    case 'unauthorized':
      return 'Please sign in again.';
    default:
      return 'Device action failed. Please try again.';
  }
}

function sessionStorageKey(deviceKey: string): string {
  return `${SESSION_KEY_PREFIX}${deviceKey.slice(0, 16)}`;
}

@Injectable({ providedIn: 'root' })
export class FilelinkPinService {
  private supabase = inject(SupabaseService).client;
  private notification = inject(NotificationService);
  private zone = inject(NgZone);

  devices = signal<PinDevice[]>([]);
  adminLoading = signal(false);

  portalItems = signal<FilelinkItem[]>([]);
  portalLoading = signal(false);
  portalSession = signal<StoredPinSession | null>(null);
  portalDeviceKey = signal<string | null>(null);
  portalExpiredReason = signal<'session_expired' | 'device_locked' | 'device_unavailable' | null>(null);

  async fetchDevices(): Promise<void> {
    this.adminLoading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-admin',
        { body: { action: 'list' } },
      );
      if (error || (data && typeof data === 'object' && 'error' in data)) {
        const body = await readEdgeErrorBody(error, data);
        throw new Error(mapAdminError(String(body.error ?? 'fetch_failed')));
      }
      const list = (data as { devices?: PinDevice[] } | null)?.devices ?? [];
      this.zone.run(() => {
        this.devices.set(list);
        this.adminLoading.set(false);
      });
    } catch (error: unknown) {
      this.notification.handleError('Fetch Devices Failed', error);
      this.zone.run(() => this.adminLoading.set(false));
    }
  }

  async createDevice(input: {
    user_id: string;
    label: string;
    pin: string;
  }): Promise<PinDeviceSecretResult | null> {
    this.adminLoading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-admin',
        {
          body: {
            action: 'create',
            user_id: input.user_id,
            label: input.label,
            pin: input.pin,
          },
        },
      );
      if (error || (data && typeof data === 'object' && 'error' in data)) {
        const body = await readEdgeErrorBody(error, data);
        throw new Error(mapAdminError(String(body.error ?? 'create_failed')));
      }
      const result = data as PinDeviceSecretResult;
      return this.zone.run(() => {
        this.devices.update((list) => [result.device, ...list]);
        this.adminLoading.set(false);
        this.notification.showSuccess('Device link created');
        return result;
      });
    } catch (error: unknown) {
      this.notification.handleError('Create Device Failed', error);
      return this.zone.run(() => {
        this.adminLoading.set(false);
        return null;
      });
    }
  }

  async resetPin(deviceId: string, pin: string): Promise<boolean> {
    return this.runUpdateAction(
      { action: 'reset_pin', device_id: deviceId, pin },
      'PIN reset',
      'Reset PIN Failed',
    );
  }

  async unlockDevice(deviceId: string): Promise<boolean> {
    return this.runUpdateAction(
      { action: 'unlock', device_id: deviceId },
      'Device unlocked',
      'Unlock Failed',
    );
  }

  async setDeviceStatus(
    deviceId: string,
    status: RecordStatus,
  ): Promise<boolean> {
    return this.runUpdateAction(
      { action: 'set_status', device_id: deviceId, status },
      status === RecordStatus.Active ? 'Device enabled' : 'Device disabled',
      'Update Status Failed',
    );
  }

  async rotateDeviceKey(
    deviceId: string,
  ): Promise<PinDeviceSecretResult | null> {
    this.adminLoading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-admin',
        { body: { action: 'rotate_key', device_id: deviceId } },
      );
      if (error || (data && typeof data === 'object' && 'error' in data)) {
        const body = await readEdgeErrorBody(error, data);
        throw new Error(mapAdminError(String(body.error ?? 'update_failed')));
      }
      const result = data as PinDeviceSecretResult;
      return this.zone.run(() => {
        this.devices.update((list) =>
          list.map((d) =>
            d.tb_tyapp_pin_dev_id === result.device.tb_tyapp_pin_dev_id
              ? result.device
              : d,
          ),
        );
        this.adminLoading.set(false);
        this.notification.showSuccess('Device link rotated');
        return result;
      });
    } catch (error: unknown) {
      this.notification.handleError('Rotate Link Failed', error);
      return this.zone.run(() => {
        this.adminLoading.set(false);
        return null;
      });
    }
  }

  async deleteDevice(deviceId: string): Promise<boolean> {
    this.adminLoading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-admin',
        { body: { action: 'delete', device_id: deviceId } },
      );
      if (error || (data && typeof data === 'object' && 'error' in data)) {
        const body = await readEdgeErrorBody(error, data);
        throw new Error(mapAdminError(String(body.error ?? 'update_failed')));
      }
      return this.zone.run(() => {
        this.devices.update((list) =>
          list.filter((d) => d.tb_tyapp_pin_dev_id !== deviceId),
        );
        this.adminLoading.set(false);
        this.notification.showSuccess('Device deleted');
        return true;
      });
    } catch (error: unknown) {
      this.notification.handleError('Delete Device Failed', error);
      return this.zone.run(() => {
        this.adminLoading.set(false);
        return false;
      });
    }
  }

  private async runUpdateAction(
    body: Record<string, unknown>,
    successMsg: string,
    errorTitle: string,
  ): Promise<boolean> {
    this.adminLoading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-admin',
        { body },
      );
      if (error || (data && typeof data === 'object' && 'error' in data)) {
        const errBody = await readEdgeErrorBody(error, data);
        throw new Error(mapAdminError(String(errBody.error ?? 'update_failed')));
      }
      const updated = (data as { device: PinDevice }).device;
      return this.zone.run(() => {
        this.devices.update((list) =>
          list.map((d) =>
            d.tb_tyapp_pin_dev_id === updated.tb_tyapp_pin_dev_id ? updated : d,
          ),
        );
        this.adminLoading.set(false);
        this.notification.showSuccess(successMsg);
        return true;
      });
    } catch (error: unknown) {
      this.notification.handleError(errorTitle, error);
      return this.zone.run(() => {
        this.adminLoading.set(false);
        return false;
      });
    }
  }

  // -------------------------------------------------------------------------
  // Public PIN Portal (filelink.*/d/:deviceKey)
  // -------------------------------------------------------------------------

  restoreSession(deviceKey: string): StoredPinSession | null {
    this.portalDeviceKey.set(deviceKey);
    this.portalExpiredReason.set(null);
    const saved = this.readStoredSession(deviceKey);
    if (!saved) {
      this.portalSession.set(null);
      this.portalItems.set([]);
      return null;
    }
    this.portalSession.set(saved);
    return saved;
  }

  clearSession(
    reason: 'session_expired' | 'device_locked' | 'device_unavailable' | null = null,
  ): void {
    const key = this.portalDeviceKey();
    if (key) {
      this.removeStoredSession(key);
    }
    this.portalSession.set(null);
    this.portalItems.set([]);
    this.portalExpiredReason.set(reason);
  }

  async checkDeviceState(deviceKey: string): Promise<PinPortalDeviceState> {
    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-view',
        { body: { action: 'status', device_key: deviceKey } },
      );
      if (error || !data || typeof data !== 'object') {
        return 'unavailable';
      }
      const state = (data as { state?: unknown }).state;
      if (state === 'ready' || state === 'locked' || state === 'unavailable') {
        return state;
      }
      return 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  async unlockWithPin(
    deviceKey: string,
    pin: string,
  ): Promise<PinUnlockResponse> {
    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-view',
        { body: { action: 'unlock', device_key: deviceKey, pin } },
      );
      if (error || (data && typeof data === 'object' && 'error' in data)) {
        const errBody = await readEdgeErrorBody(error, data);
        const rawCode = String(errBody.error ?? 'invalid_pin');
        const remaining =
          typeof errBody.remaining_attempts === 'number'
            ? errBody.remaining_attempts
            : undefined;
        if (rawCode === 'device_locked') {
          return { ok: false, errorCode: 'device_locked', remainingAttempts: 0 };
        }
        if (rawCode === 'device_unavailable') {
          return { ok: false, errorCode: 'device_unavailable' };
        }
        return {
          ok: false,
          errorCode: 'invalid_pin',
          remainingAttempts: remaining,
        };
      }

      const payload = data as {
        token: string;
        expires_at: number;
        device_label: string;
      };
      const session: StoredPinSession = {
        token: payload.token,
        expiresAt: payload.expires_at,
        deviceLabel: payload.device_label,
      };
      this.writeStoredSession(deviceKey, session);
      this.zone.run(() => {
        this.portalDeviceKey.set(deviceKey);
        this.portalSession.set(session);
        this.portalExpiredReason.set(null);
      });
      return { ok: true, session };
    } catch {
      return { ok: false, errorCode: 'network_error' };
    }
  }

  async fetchPortalItems(force = false): Promise<PinViewFetchResult<FilelinkItem[]>> {
    const session = this.portalSession();
    if (!session || session.expiresAt <= Date.now()) {
      this.zone.run(() => this.clearSession('session_expired'));
      return { ok: false, errorCode: 'session_expired' };
    }
    if (this.portalItems().length > 0 && !force) {
      return { ok: true, data: this.portalItems() };
    }

    this.portalLoading.set(true);
    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-view',
        { body: { action: 'list', token: session.token } },
      );
      if (error || (data && typeof data === 'object' && 'error' in data)) {
        const errBody = await readEdgeErrorBody(error, data);
        const code = this.mapViewErrorCode(String(errBody.error ?? 'fetch_failed'));
        this.zone.run(() => {
          this.portalLoading.set(false);
          if (
            code === 'session_expired' ||
            code === 'device_locked' ||
            code === 'device_unavailable'
          ) {
            this.clearSession(code);
          }
        });
        return { ok: false, errorCode: code };
      }

      const payload = data as {
        items?: FilelinkItem[];
        device_label?: string;
        expires_at?: number;
      };
      const items = payload.items ?? [];
      return this.zone.run(() => {
        this.portalItems.set(items);
        if (payload.device_label && payload.expires_at) {
          const updated: StoredPinSession = {
            token: session.token,
            deviceLabel: payload.device_label,
            expiresAt: payload.expires_at,
          };
          this.portalSession.set(updated);
          const key = this.portalDeviceKey();
          if (key) this.writeStoredSession(key, updated);
        }
        this.portalLoading.set(false);
        return { ok: true, data: items };
      });
    } catch {
      this.zone.run(() => this.portalLoading.set(false));
      return { ok: false, errorCode: 'fetch_failed' };
    }
  }

  async fetchPortalItemById(itemId: string): Promise<FilelinkItem | null> {
    const cached = this.portalItems().find(
      (i) => i.tb_tyapp_fl_item_id === itemId,
    );
    if (cached) return cached;

    const session = this.portalSession();
    if (!session || session.expiresAt <= Date.now()) {
      this.zone.run(() => this.clearSession('session_expired'));
      return null;
    }

    try {
      const { data, error } = await this.supabase.functions.invoke(
        'filelink-pin-view',
        { body: { action: 'item', token: session.token, item_id: itemId } },
      );
      if (error || (data && typeof data === 'object' && 'error' in data)) {
        const errBody = await readEdgeErrorBody(error, data);
        const code = this.mapViewErrorCode(String(errBody.error ?? 'fetch_failed'));
        if (
          code === 'session_expired' ||
          code === 'device_locked' ||
          code === 'device_unavailable'
        ) {
          this.zone.run(() => this.clearSession(code));
        }
        return null;
      }
      return (data as { item?: FilelinkItem | null } | null)?.item ?? null;
    } catch {
      return null;
    }
  }

  private mapViewErrorCode(
    code: string,
  ): 'session_expired' | 'device_locked' | 'device_unavailable' | 'not_found' | 'fetch_failed' {
    if (code === 'session_expired') return 'session_expired';
    if (code === 'device_locked') return 'device_locked';
    if (code === 'device_unavailable') return 'device_unavailable';
    if (code === 'not_found') return 'not_found';
    return 'fetch_failed';
  }

  private readStoredSession(deviceKey: string): StoredPinSession | null {
    try {
      const raw = localStorage.getItem(sessionStorageKey(deviceKey));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<StoredPinSession>;
      if (
        typeof parsed.token !== 'string' ||
        typeof parsed.expiresAt !== 'number' ||
        typeof parsed.deviceLabel !== 'string'
      ) {
        this.removeStoredSession(deviceKey);
        return null;
      }
      if (parsed.expiresAt <= Date.now()) {
        this.removeStoredSession(deviceKey);
        return null;
      }
      return parsed as StoredPinSession;
    } catch {
      return null;
    }
  }

  private writeStoredSession(
    deviceKey: string,
    session: StoredPinSession,
  ): void {
    try {
      localStorage.setItem(
        sessionStorageKey(deviceKey),
        JSON.stringify(session),
      );
    } catch {
      // Storage unavailable (e.g. strict private browsing); keep in-memory session.
    }
  }

  private removeStoredSession(deviceKey: string): void {
    try {
      localStorage.removeItem(sessionStorageKey(deviceKey));
    } catch {
      // Ignore storage removal errors.
    }
  }
}

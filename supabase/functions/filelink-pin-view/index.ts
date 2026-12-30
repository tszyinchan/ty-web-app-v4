import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { createAdminClient, readServiceKey } from '../_shared/admin-client.ts';
import {
  FILELINK_SCOPE,
  MAX_PIN_ATTEMPTS,
  PIN_SESSION_TTL_SECONDS,
  RECORD_ACTIVE,
  asTrimmedString,
  isValidDeviceKey,
  isValidPin,
  readPinSigningSecret,
  sha256Hex,
  signPinToken,
  userHasFilelinkAccess,
  verifyPin,
  verifyPinToken,
} from '../_shared/pin-crypto.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

const SAFE_ITEM_COLUMNS =
  'tb_tyapp_fl_item_id, tb_tyapp_fl_item_seq_no, user_id, title, item_path, url, ref_date, sort_order, metadata, status, created_at, updated_at';

interface Body {
  action?: unknown;
  device_key?: unknown;
  pin?: unknown;
  token?: unknown;
  item_id?: unknown;
}

interface PinDeviceRecord {
  tb_tyapp_pin_dev_id: string;
  user_id: string;
  label: string;
  pin_hash: string;
  scopes: string[];
  failed_attempts: number;
  locked_at: string | null;
  token_version: number;
  status: number;
  deleted_at: string | null;
}

interface RawFilelinkItem {
  tb_tyapp_fl_item_id: string;
  tb_tyapp_fl_item_seq_no?: number;
  user_id: string;
  title?: string | null;
  item_path: string[];
  url?: string | null;
  ref_date?: string | null;
  sort_order: number;
  allowed_users?: string[] | null;
  metadata?: Record<string, unknown> | null;
  status: number;
  created_at?: string;
  updated_at?: string;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stripPrivateItemFields(item: RawFilelinkItem) {
  return {
    tb_tyapp_fl_item_id: item.tb_tyapp_fl_item_id,
    tb_tyapp_fl_item_seq_no: item.tb_tyapp_fl_item_seq_no,
    user_id: item.user_id,
    title: item.title ?? null,
    item_path: item.item_path ?? [],
    url: item.url ?? null,
    ref_date: item.ref_date ?? null,
    sort_order: item.sort_order ?? 0,
    allowed_users: [],
    metadata: item.metadata ?? null,
    status: item.status,
    created_at: item.created_at,
    updated_at: item.updated_at,
  };
}

async function fetchActiveOwnerIds(
  supabase: SupabaseClient,
  ownerIds: string[],
): Promise<Set<string>> {
  const result = new Set<string>();
  const uniqueIds = Array.from(new Set(ownerIds.filter(Boolean)));
  if (uniqueIds.length === 0) return result;

  const { data } = await supabase
    .from('tyapp_user')
    .select('user_id, status, deleted_at')
    .in('user_id', uniqueIds);

  for (const row of data ?? []) {
    if (!row.deleted_at && row.status === RECORD_ACTIVE) {
      result.add(row.user_id);
    }
  }
  return result;
}

async function validateSessionToken(
  supabase: SupabaseClient,
  token: string,
  signingSecret: string,
): Promise<{
  device: PinDeviceRecord;
  expiresAtMs: number;
} | { error: string; status: number }> {
  const verified = await verifyPinToken(token, signingSecret);
  if (!verified || verified.scp !== FILELINK_SCOPE) {
    return { error: 'session_expired', status: 401 };
  }

  const { data: device, error } = await supabase
    .from('tyapp_pin_device')
    .select(
      'tb_tyapp_pin_dev_id, user_id, label, pin_hash, scopes, failed_attempts, locked_at, token_version, status, deleted_at',
    )
    .eq('tb_tyapp_pin_dev_id', verified.did)
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !device) {
    return { error: 'device_unavailable', status: 403 };
  }

  const row = device as PinDeviceRecord;
  if (row.locked_at) {
    return { error: 'device_locked', status: 403 };
  }
  if (
    row.status !== RECORD_ACTIVE ||
    !Array.isArray(row.scopes) ||
    !row.scopes.includes(FILELINK_SCOPE) ||
    row.token_version !== verified.ver ||
    row.user_id !== verified.uid
  ) {
    return { error: 'session_expired', status: 401 };
  }

  const accessOk = await userHasFilelinkAccess(supabase, row.user_id);
  if (!accessOk) {
    return { error: 'device_unavailable', status: 403 };
  }

  return { device: row, expiresAtMs: verified.exp * 1000 };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'invalid_request' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = readServiceKey();
  if (!supabaseUrl || !serviceKey) {
    return jsonResponse({ error: 'server_error' }, 500);
  }

  let payload: Body;
  try {
    payload = (await req.json()) as Body;
  } catch {
    return jsonResponse({ error: 'invalid_request' }, 400);
  }

  const action = asTrimmedString(payload.action);
  const supabase = createAdminClient(supabaseUrl, serviceKey);
  const signingSecret = readPinSigningSecret(serviceKey);

  if (action === 'status') {
    const deviceKey = asTrimmedString(payload.device_key);
    if (!isValidDeviceKey(deviceKey)) {
      return jsonResponse({ state: 'unavailable' });
    }
    const keyHash = await sha256Hex(deviceKey);
    const { data: device } = await supabase
      .from('tyapp_pin_device')
      .select('user_id, scopes, locked_at, status, deleted_at')
      .eq('device_key_hash', keyHash)
      .is('deleted_at', null)
      .maybeSingle();

    if (
      !device ||
      device.status !== RECORD_ACTIVE ||
      !Array.isArray(device.scopes) ||
      !device.scopes.includes(FILELINK_SCOPE)
    ) {
      return jsonResponse({ state: 'unavailable' });
    }
    if (device.locked_at) {
      return jsonResponse({ state: 'locked' });
    }
    const accessOk = await userHasFilelinkAccess(supabase, device.user_id);
    if (!accessOk) {
      return jsonResponse({ state: 'unavailable' });
    }
    return jsonResponse({ state: 'ready' });
  }

  if (action === 'unlock') {
    const deviceKey = asTrimmedString(payload.device_key);
    const pin = typeof payload.pin === 'string' ? payload.pin.trim() : '';
    if (!isValidDeviceKey(deviceKey) || !isValidPin(pin)) {
      await sleep(300);
      return jsonResponse({ error: 'invalid_pin' }, 400);
    }

    const keyHash = await sha256Hex(deviceKey);
    const { data: device } = await supabase
      .from('tyapp_pin_device')
      .select(
        'tb_tyapp_pin_dev_id, user_id, label, pin_hash, scopes, failed_attempts, locked_at, token_version, status, deleted_at',
      )
      .eq('device_key_hash', keyHash)
      .is('deleted_at', null)
      .maybeSingle();

    if (
      !device ||
      device.status !== RECORD_ACTIVE ||
      !Array.isArray(device.scopes) ||
      !device.scopes.includes(FILELINK_SCOPE)
    ) {
      await sleep(300);
      return jsonResponse({ error: 'device_unavailable' }, 403);
    }

    const row = device as PinDeviceRecord;
    if (row.locked_at) {
      await sleep(300);
      return jsonResponse({ error: 'device_locked', remaining_attempts: 0 }, 403);
    }

    const accessOk = await userHasFilelinkAccess(supabase, row.user_id);
    if (!accessOk) {
      await sleep(300);
      return jsonResponse({ error: 'device_unavailable' }, 403);
    }

    const matches = await verifyPin(pin, row.pin_hash);
    if (!matches) {
      const { data: failRows, error: failError } = await supabase.rpc(
        'tyapp_pin_device_record_failure',
        {
          p_device_id: row.tb_tyapp_pin_dev_id,
          p_max_attempts: MAX_PIN_ATTEMPTS,
        },
      );
      await sleep(350);

      if (failError) {
        console.error('filelink-pin-view record_failure', failError);
        return jsonResponse({ error: 'invalid_pin' }, 401);
      }

      const failResult = Array.isArray(failRows) ? failRows[0] : failRows;
      const attempts = Number(failResult?.failed_attempts ?? row.failed_attempts + 1);
      const locked = Boolean(failResult?.locked_at);
      const remaining = Math.max(0, MAX_PIN_ATTEMPTS - attempts);

      if (locked || remaining === 0) {
        return jsonResponse({ error: 'device_locked', remaining_attempts: 0 }, 403);
      }
      return jsonResponse({ error: 'invalid_pin', remaining_attempts: remaining }, 401);
    }

    await supabase
      .from('tyapp_pin_device')
      .update({
        failed_attempts: 0,
        last_used_at: new Date().toISOString(),
      })
      .eq('tb_tyapp_pin_dev_id', row.tb_tyapp_pin_dev_id);

    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = nowSec + PIN_SESSION_TTL_SECONDS;
    const token = await signPinToken(
      {
        did: row.tb_tyapp_pin_dev_id,
        uid: row.user_id,
        ver: row.token_version,
        scp: FILELINK_SCOPE,
        iat: nowSec,
        exp: expSec,
      },
      signingSecret,
    );

    return jsonResponse({
      token,
      expires_at: expSec * 1000,
      device_label: row.label,
    });
  }

  if (action === 'list') {
    const token = asTrimmedString(payload.token);
    const session = await validateSessionToken(supabase, token, signingSecret);
    if ('error' in session) {
      return jsonResponse({ error: session.error }, session.status);
    }

    const uid = session.device.user_id;
    const { data, error } = await supabase
      .from('tyapp_filelink_item')
      .select(SAFE_ITEM_COLUMNS)
      .is('deleted_at', null)
      .eq('status', RECORD_ACTIVE)
      .or(`user_id.eq.${uid},allowed_users.cs.{${uid}}`)
      .order('sort_order', { ascending: true })
      .order('tb_tyapp_fl_item_seq_no', { ascending: false });

    if (error) {
      console.error('filelink-pin-view list', error);
      return jsonResponse({ error: 'fetch_failed' }, 500);
    }

    const rows = (data ?? []) as RawFilelinkItem[];
    const activeOwners = await fetchActiveOwnerIds(
      supabase,
      rows.map((r) => r.user_id),
    );
    const items = rows
      .filter((r) => activeOwners.has(r.user_id))
      .map(stripPrivateItemFields);

    return jsonResponse({
      items,
      device_label: session.device.label,
      expires_at: session.expiresAtMs,
    });
  }

  if (action === 'item') {
    const token = asTrimmedString(payload.token);
    const itemId = asTrimmedString(payload.item_id);
    if (!itemId) {
      return jsonResponse({ error: 'invalid_request' }, 400);
    }

    const session = await validateSessionToken(supabase, token, signingSecret);
    if ('error' in session) {
      return jsonResponse({ error: session.error }, session.status);
    }

    const uid = session.device.user_id;
    const { data, error } = await supabase
      .from('tyapp_filelink_item')
      .select(`${SAFE_ITEM_COLUMNS}, allowed_users`)
      .eq('tb_tyapp_fl_item_id', itemId)
      .is('deleted_at', null)
      .eq('status', RECORD_ACTIVE)
      .maybeSingle();

    if (error || !data) {
      return jsonResponse({ error: 'not_found' }, 404);
    }

    const row = data as RawFilelinkItem;
    const allowedUsers = Array.isArray(row.allowed_users) ? row.allowed_users : [];
    if (row.user_id !== uid && !allowedUsers.includes(uid)) {
      return jsonResponse({ error: 'not_found' }, 404);
    }

    const activeOwners = await fetchActiveOwnerIds(supabase, [row.user_id]);
    if (!activeOwners.has(row.user_id)) {
      return jsonResponse({ error: 'not_found' }, 404);
    }

    return jsonResponse({ item: stripPrivateItemFields(row) });
  }

  return jsonResponse({ error: 'invalid_request' }, 400);
});

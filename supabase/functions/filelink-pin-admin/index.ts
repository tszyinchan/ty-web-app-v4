import { createAdminClient, readServiceKey } from '../_shared/admin-client.ts';
import {
  ADMIN_ROLE,
  FILELINK_SCOPE,
  RECORD_ACTIVE,
  SUPER_ADMIN_ROLE,
  asTrimmedString,
  bearerToken,
  canManageTarget,
  generateDeviceKey,
  hashPin,
  isValidPin,
  resolveActiveFilelinkAppId,
  sha256Hex,
  userHasFilelinkAccess,
} from '../_shared/pin-crypto.ts';

const MAX_LABEL_LENGTH = 60;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
};

const SAFE_DEVICE_COLUMNS =
  'tb_tyapp_pin_dev_id, user_id, label, scopes, failed_attempts, locked_at, last_used_at, status, created_by, created_at, updated_at';

interface Body {
  action?: unknown;
  device_id?: unknown;
  user_id?: unknown;
  label?: unknown;
  pin?: unknown;
  status?: unknown;
}

interface DeviceRow {
  tb_tyapp_pin_dev_id: string;
  user_id: string;
  label: string;
  scopes: string[];
  failed_attempts: number;
  locked_at: string | null;
  last_used_at: string | null;
  token_version?: number;
  status: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function sanitizeDevice(row: DeviceRow, hasFilelinkAccess: boolean) {
  return {
    tb_tyapp_pin_dev_id: row.tb_tyapp_pin_dev_id,
    user_id: row.user_id,
    label: row.label,
    scopes: row.scopes,
    failed_attempts: row.failed_attempts,
    locked_at: row.locked_at,
    last_used_at: row.last_used_at,
    status: row.status,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    has_filelink_access: hasFilelinkAccess,
  };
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

  const jwt = bearerToken(req.headers.get('Authorization'));
  if (!jwt || jwt.startsWith('sb_')) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  let payload: Body;
  try {
    payload = (await req.json()) as Body;
  } catch {
    return jsonResponse({ error: 'invalid_request' }, 400);
  }

  const action = asTrimmedString(payload.action);
  const supabase = createAdminClient(supabaseUrl, serviceKey);

  const { data: authData, error: authError } = await supabase.auth.getUser(jwt);
  if (authError || !authData.user) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  const { data: actor, error: actorError } = await supabase
    .from('tyapp_user')
    .select('user_id, role, status, deleted_at')
    .eq('user_id', authData.user.id)
    .maybeSingle();

  if (actorError || !actor || actor.deleted_at || actor.status !== RECORD_ACTIVE) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  const canActOnUser = async (targetUserId: string): Promise<boolean> => {
    if (targetUserId === actor.user_id) return true;
    if (actor.role < ADMIN_ROLE) return false;
    const { data: target } = await supabase
      .from('tyapp_user')
      .select('user_id, role, deleted_at')
      .eq('user_id', targetUserId)
      .maybeSingle();
    if (!target || target.deleted_at) return false;
    return canManageTarget(actor.role, target.role);
  };

  if (action === 'list') {
    const query = supabase
      .from('tyapp_pin_device')
      .select(SAFE_DEVICE_COLUMNS)
      .is('deleted_at', null)
      .contains('scopes', [FILELINK_SCOPE])
      .order('created_at', { ascending: false });

    const { data: rows, error: listError } =
      actor.role >= ADMIN_ROLE ? await query : await query.eq('user_id', actor.user_id);

    if (listError) {
      console.error('filelink-pin-admin list', listError);
      return jsonResponse({ error: 'fetch_failed' }, 500);
    }

    const devices = (rows ?? []) as DeviceRow[];
    const userIds = Array.from(new Set(devices.map((d) => d.user_id)));

    const manageableIds = new Set<string>([actor.user_id]);
    const activeIds = new Set<string>();
    const superAdminIds = new Set<string>();

    if (userIds.length > 0) {
      const { data: users } = await supabase
        .from('tyapp_user')
        .select('user_id, role, status, deleted_at')
        .in('user_id', userIds);

      for (const u of users ?? []) {
        if (actor.role >= SUPER_ADMIN_ROLE || u.role < SUPER_ADMIN_ROLE || u.user_id === actor.user_id) {
          manageableIds.add(u.user_id);
        }
        if (!u.deleted_at && u.status === RECORD_ACTIVE) {
          activeIds.add(u.user_id);
          if (u.role >= SUPER_ADMIN_ROLE) {
            superAdminIds.add(u.user_id);
          }
        }
      }
    }

    const filelinkAppId = await resolveActiveFilelinkAppId(supabase);
    const grantedIds = new Set<string>();
    if (filelinkAppId && userIds.length > 0) {
      const { data: grants } = await supabase
        .from('tyapp_user_app_access')
        .select('user_id')
        .eq('app_id', filelinkAppId)
        .in('user_id', userIds);

      for (const g of grants ?? []) {
        grantedIds.add(g.user_id);
      }
    }

    const visible = devices
      .filter((d) => manageableIds.has(d.user_id))
      .map((d) =>
        sanitizeDevice(
          d,
          activeIds.has(d.user_id) &&
            (superAdminIds.has(d.user_id) || grantedIds.has(d.user_id)),
        ),
      );

    return jsonResponse({ devices: visible });
  }

  if (action === 'create') {
    const targetUserId = asTrimmedString(payload.user_id) || actor.user_id;
    const label = asTrimmedString(payload.label);
    const pin = typeof payload.pin === 'string' ? payload.pin.trim() : '';

    if (!label || label.length > MAX_LABEL_LENGTH || !isValidPin(pin)) {
      return jsonResponse({ error: 'invalid_request' }, 400);
    }

    const allowed = await canActOnUser(targetUserId);
    if (!allowed) {
      return jsonResponse({ error: 'forbidden' }, 403);
    }

    const targetHasAccess = await userHasFilelinkAccess(supabase, targetUserId);
    if (!targetHasAccess) {
      return jsonResponse({ error: 'user_no_filelink_access' }, 400);
    }

    const deviceKey = generateDeviceKey();
    const deviceKeyHash = await sha256Hex(deviceKey);
    const pinHash = await hashPin(pin);

    const { data: created, error: insertError } = await supabase
      .from('tyapp_pin_device')
      .insert({
        user_id: targetUserId,
        label,
        device_key_hash: deviceKeyHash,
        pin_hash: pinHash,
        scopes: [FILELINK_SCOPE],
        status: RECORD_ACTIVE,
        created_by: actor.user_id,
      })
      .select(SAFE_DEVICE_COLUMNS)
      .single();

    if (insertError || !created) {
      console.error('filelink-pin-admin create', insertError);
      return jsonResponse({ error: 'create_failed' }, 500);
    }

    return jsonResponse({
      device: sanitizeDevice(created as DeviceRow, true),
      device_key: deviceKey,
    });
  }

  const deviceId = asTrimmedString(payload.device_id);
  if (!deviceId) {
    return jsonResponse({ error: 'invalid_request' }, 400);
  }

  const { data: existing, error: fetchError } = await supabase
    .from('tyapp_pin_device')
    .select(`${SAFE_DEVICE_COLUMNS}, token_version, deleted_at`)
    .eq('tb_tyapp_pin_dev_id', deviceId)
    .is('deleted_at', null)
    .maybeSingle();

  if (fetchError || !existing) {
    return jsonResponse({ error: 'not_found' }, 404);
  }

  const deviceRow = existing as DeviceRow;
  const allowed = await canActOnUser(deviceRow.user_id);
  if (!allowed) {
    return jsonResponse({ error: 'forbidden' }, 403);
  }

  const nextTokenVersion = (deviceRow.token_version ?? 1) + 1;

  if (action === 'reset_pin') {
    const pin = typeof payload.pin === 'string' ? payload.pin.trim() : '';
    if (!isValidPin(pin)) {
      return jsonResponse({ error: 'invalid_request' }, 400);
    }
    const pinHash = await hashPin(pin);
    const { data: updated, error: updateError } = await supabase
      .from('tyapp_pin_device')
      .update({
        pin_hash: pinHash,
        failed_attempts: 0,
        locked_at: null,
        token_version: nextTokenVersion,
      })
      .eq('tb_tyapp_pin_dev_id', deviceId)
      .select(SAFE_DEVICE_COLUMNS)
      .single();

    if (updateError || !updated) {
      console.error('filelink-pin-admin reset_pin', updateError);
      return jsonResponse({ error: 'update_failed' }, 500);
    }

    const accessOk = await userHasFilelinkAccess(supabase, deviceRow.user_id);
    return jsonResponse({ device: sanitizeDevice(updated as DeviceRow, accessOk) });
  }

  if (action === 'unlock') {
    const { data: updated, error: updateError } = await supabase
      .from('tyapp_pin_device')
      .update({ failed_attempts: 0, locked_at: null })
      .eq('tb_tyapp_pin_dev_id', deviceId)
      .select(SAFE_DEVICE_COLUMNS)
      .single();

    if (updateError || !updated) {
      console.error('filelink-pin-admin unlock', updateError);
      return jsonResponse({ error: 'update_failed' }, 500);
    }

    const accessOk = await userHasFilelinkAccess(supabase, deviceRow.user_id);
    return jsonResponse({ device: sanitizeDevice(updated as DeviceRow, accessOk) });
  }

  if (action === 'rotate_key') {
    const deviceKey = generateDeviceKey();
    const deviceKeyHash = await sha256Hex(deviceKey);

    const { data: updated, error: updateError } = await supabase
      .from('tyapp_pin_device')
      .update({
        device_key_hash: deviceKeyHash,
        failed_attempts: 0,
        locked_at: null,
        token_version: nextTokenVersion,
      })
      .eq('tb_tyapp_pin_dev_id', deviceId)
      .select(SAFE_DEVICE_COLUMNS)
      .single();

    if (updateError || !updated) {
      console.error('filelink-pin-admin rotate_key', updateError);
      return jsonResponse({ error: 'update_failed' }, 500);
    }

    const accessOk = await userHasFilelinkAccess(supabase, deviceRow.user_id);
    return jsonResponse({
      device: sanitizeDevice(updated as DeviceRow, accessOk),
      device_key: deviceKey,
    });
  }

  if (action === 'set_status') {
    const status = payload.status;
    if (status !== 0 && status !== 1) {
      return jsonResponse({ error: 'invalid_request' }, 400);
    }

    const patch: Record<string, unknown> = { status };
    if (status === 0) {
      patch['token_version'] = nextTokenVersion;
    }

    const { data: updated, error: updateError } = await supabase
      .from('tyapp_pin_device')
      .update(patch)
      .eq('tb_tyapp_pin_dev_id', deviceId)
      .select(SAFE_DEVICE_COLUMNS)
      .single();

    if (updateError || !updated) {
      console.error('filelink-pin-admin set_status', updateError);
      return jsonResponse({ error: 'update_failed' }, 500);
    }

    const accessOk = await userHasFilelinkAccess(supabase, deviceRow.user_id);
    return jsonResponse({ device: sanitizeDevice(updated as DeviceRow, accessOk) });
  }

  if (action === 'delete') {
    const { error: deleteError } = await supabase
      .from('tyapp_pin_device')
      .update({
        deleted_at: new Date().toISOString(),
        status: 0,
        token_version: nextTokenVersion,
      })
      .eq('tb_tyapp_pin_dev_id', deviceId);

    if (deleteError) {
      console.error('filelink-pin-admin delete', deleteError);
      return jsonResponse({ error: 'update_failed' }, 500);
    }

    return jsonResponse({ ok: true });
  }

  return jsonResponse({ error: 'invalid_request' }, 400);
});

-- Whitelisted read-only PIN devices (currently scoped to Filelink portal).
-- Paste into the Supabase SQL editor (safe to re-run).
--
-- All reads/writes go through Edge Functions using the service role so
-- device_key_hash and pin_hash never leave the server.

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.tyapp_pin_device (
  tb_tyapp_pin_dev_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.tyapp_user (user_id),
  label text NOT NULL,
  device_key_hash text NOT NULL UNIQUE,
  pin_hash text NOT NULL,
  scopes text[] NOT NULL DEFAULT ARRAY['filelink']::text[],
  failed_attempts integer NOT NULL DEFAULT 0,
  locked_at timestamptz,
  last_used_at timestamptz,
  token_version integer NOT NULL DEFAULT 1,
  status integer NOT NULL DEFAULT 1,
  created_by uuid REFERENCES public.tyapp_user (user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT tyapp_pin_device_label_nonempty CHECK (char_length(trim(label)) > 0),
  CONSTRAINT tyapp_pin_device_status_check CHECK (status IN (0, 1)),
  CONSTRAINT tyapp_pin_device_failed_nonneg CHECK (failed_attempts >= 0),
  CONSTRAINT tyapp_pin_device_token_ver_pos CHECK (token_version >= 1)
);

CREATE INDEX IF NOT EXISTS tyapp_pin_device_user_idx
  ON public.tyapp_pin_device (user_id)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS tyapp_pin_device_set_updated_at ON public.tyapp_pin_device;
CREATE TRIGGER tyapp_pin_device_set_updated_at
  BEFORE INSERT OR UPDATE ON public.tyapp_pin_device
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.tyapp_pin_device ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tyapp_pin_device FROM PUBLIC, anon, authenticated;

-- Atomic failed-attempt counter so parallel PIN guesses cannot bypass lockout.
CREATE OR REPLACE FUNCTION public.tyapp_pin_device_record_failure(
  p_device_id uuid,
  p_max_attempts integer DEFAULT 5
)
RETURNS TABLE (
  failed_attempts integer,
  locked_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.tyapp_pin_device AS d
  SET
    failed_attempts = d.failed_attempts + 1,
    locked_at = CASE
      WHEN d.failed_attempts + 1 >= p_max_attempts THEN now()
      ELSE d.locked_at
    END,
    token_version = CASE
      WHEN d.failed_attempts + 1 >= p_max_attempts THEN d.token_version + 1
      ELSE d.token_version
    END
  WHERE d.tb_tyapp_pin_dev_id = p_device_id
    AND d.deleted_at IS NULL
    AND d.locked_at IS NULL
  RETURNING d.failed_attempts, d.locked_at;
END;
$$;

REVOKE ALL ON FUNCTION public.tyapp_pin_device_record_failure(uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tyapp_pin_device_record_failure(uuid, integer)
  TO service_role;

NOTIFY pgrst, 'reload schema';

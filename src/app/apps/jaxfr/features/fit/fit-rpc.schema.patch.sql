-- Fit transactional RPCs & one-time cleanup for active sessions' soft-deleted children.
-- Keeps all 3 tables (tyapp_fit_session, tyapp_fit_entry, tyapp_fit_entry_set):
--   - tyapp_fit_session: soft-deleted via deleted_at
--   - tyapp_fit_entry / tyapp_fit_entry_set: hard-deleted & re-inserted atomically on save
-- Paste into the Supabase SQL Editor. Safe to re-run.

-- 1. Save (create or update) a fit session with its entries & sets in a single transaction
CREATE OR REPLACE FUNCTION public.tyapp_fit_save_session(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_session_id uuid;
  v_entry jsonb;
  v_entry_ord integer := 0;
  v_entry_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  v_session_id := NULLIF(btrim(COALESCE(p_payload->>'id', '')), '')::uuid;

  IF v_session_id IS NULL THEN
    INSERT INTO public.tyapp_fit_session (
      user_id,
      session_date,
      session_title,
      location,
      remarks,
      is_pattern,
      status
    )
    VALUES (
      v_uid,
      (p_payload->>'session_date')::date,
      NULLIF(btrim(COALESCE(p_payload->>'session_title', '')), ''),
      NULLIF(btrim(COALESCE(p_payload->>'location', '')), ''),
      NULLIF(btrim(COALESCE(p_payload->>'remarks', '')), ''),
      COALESCE((p_payload->>'is_pattern')::boolean, false),
      COALESCE((p_payload->>'status')::smallint, 1)
    )
    RETURNING tb_tyapp_fit_ssn_id INTO v_session_id;
  ELSE
    UPDATE public.tyapp_fit_session
    SET
      session_date = (p_payload->>'session_date')::date,
      session_title = NULLIF(btrim(COALESCE(p_payload->>'session_title', '')), ''),
      location = NULLIF(btrim(COALESCE(p_payload->>'location', '')), ''),
      remarks = NULLIF(btrim(COALESCE(p_payload->>'remarks', '')), ''),
      is_pattern = COALESCE((p_payload->>'is_pattern')::boolean, false),
      status = COALESCE((p_payload->>'status')::smallint, 1),
      updated_at = now()
    WHERE tb_tyapp_fit_ssn_id = v_session_id
      AND user_id = v_uid
      AND deleted_at IS NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Fit session not found or access denied';
    END IF;

    -- Hard-delete all existing child rows (sets first due to ON DELETE NO ACTION)
    DELETE FROM public.tyapp_fit_entry_set
    WHERE fit_entry_id IN (
      SELECT tb_tyapp_fit_ntry_id
      FROM public.tyapp_fit_entry
      WHERE fit_session_id = v_session_id
    );

    DELETE FROM public.tyapp_fit_entry
    WHERE fit_session_id = v_session_id;
  END IF;

  -- Insert entries & sets sequentially with clean 1-based sort_order / set_no
  FOR v_entry IN
    SELECT elem
    FROM jsonb_array_elements(COALESCE(p_payload->'entries', '[]'::jsonb)) AS elem
  LOOP
    v_entry_ord := v_entry_ord + 1;

    INSERT INTO public.tyapp_fit_entry (
      fit_session_id,
      sort_order,
      entry_type,
      exercise_name,
      source_url,
      remarks,
      status
    )
    VALUES (
      v_session_id,
      v_entry_ord,
      v_entry->>'entry_type',
      COALESCE(NULLIF(btrim(COALESCE(v_entry->>'exercise_name', '')), ''), ''),
      NULLIF(btrim(COALESCE(v_entry->>'source_url', '')), ''),
      NULLIF(btrim(COALESCE(v_entry->>'remarks', '')), ''),
      COALESCE(NULLIF(v_entry->>'status', '')::smallint, 1)
    )
    RETURNING tb_tyapp_fit_ntry_id INTO v_entry_id;

    INSERT INTO public.tyapp_fit_entry_set (
      fit_entry_id,
      set_no,
      weight_value,
      weight_unit,
      reps_value,
      duration_sec,
      calories_value,
      distance_value,
      distance_unit,
      incline_value,
      level_text,
      side_code,
      remarks,
      status
    )
    SELECT
      v_entry_id,
      s.ord::integer,
      NULLIF(s.val->>'weight_value', '')::numeric,
      NULLIF(btrim(COALESCE(s.val->>'weight_unit', '')), ''),
      NULLIF(s.val->>'reps_value', '')::integer,
      NULLIF(s.val->>'duration_sec', '')::integer,
      NULLIF(s.val->>'calories_value', '')::numeric,
      NULLIF(s.val->>'distance_value', '')::numeric,
      NULLIF(btrim(COALESCE(s.val->>'distance_unit', '')), ''),
      NULLIF(s.val->>'incline_value', '')::numeric,
      NULLIF(btrim(COALESCE(s.val->>'level_text', '')), ''),
      NULLIF(btrim(COALESCE(s.val->>'side_code', '')), ''),
      NULLIF(btrim(COALESCE(s.val->>'remarks', '')), ''),
      COALESCE(NULLIF(s.val->>'status', '')::smallint, 1)
    FROM jsonb_array_elements(COALESCE(v_entry->'sets', '[]'::jsonb)) WITH ORDINALITY AS s(val, ord);
  END LOOP;

  RETURN v_session_id;
END;
$$;

REVOKE ALL ON FUNCTION public.tyapp_fit_save_session(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tyapp_fit_save_session(jsonb) TO authenticated;

-- 2. Soft-delete a fit session (and mark its children deleted_at in one transaction)
CREATE OR REPLACE FUNCTION public.tyapp_fit_soft_delete_session(p_session_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_now timestamptz := now();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.tyapp_fit_session
    WHERE tb_tyapp_fit_ssn_id = p_session_id
      AND user_id = v_uid
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Fit session not found or access denied';
  END IF;

  UPDATE public.tyapp_fit_entry_set
  SET deleted_at = v_now, updated_at = v_now
  WHERE fit_entry_id IN (
    SELECT tb_tyapp_fit_ntry_id
    FROM public.tyapp_fit_entry
    WHERE fit_session_id = p_session_id
      AND deleted_at IS NULL
  )
    AND deleted_at IS NULL;

  UPDATE public.tyapp_fit_entry
  SET deleted_at = v_now, updated_at = v_now
  WHERE fit_session_id = p_session_id
    AND deleted_at IS NULL;

  UPDATE public.tyapp_fit_session
  SET deleted_at = v_now, updated_at = v_now
  WHERE tb_tyapp_fit_ssn_id = p_session_id
    AND user_id = v_uid
    AND deleted_at IS NULL;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.tyapp_fit_soft_delete_session(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tyapp_fit_soft_delete_session(uuid) TO authenticated;

-- 3. Fetch distinct exercise names with latest entry_type for autocomplete (scoped to current user)
CREATE OR REPLACE FUNCTION public.tyapp_fit_unique_exercise_names()
RETURNS TABLE (
  exercise_name text,
  entry_type text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH latest AS (
    SELECT DISTINCT ON (lower(btrim(e.exercise_name)))
      btrim(e.exercise_name) AS exercise_name,
      e.entry_type
    FROM public.tyapp_fit_entry e
    JOIN public.tyapp_fit_session s
      ON s.tb_tyapp_fit_ssn_id = e.fit_session_id
    WHERE s.user_id = auth.uid()
      AND s.deleted_at IS NULL
      AND e.deleted_at IS NULL
      AND btrim(COALESCE(e.exercise_name, '')) <> ''
    ORDER BY
      lower(btrim(e.exercise_name)),
      e.updated_at DESC,
      e.tb_tyapp_fit_ntry_seq_no DESC
  )
  SELECT l.exercise_name, l.entry_type
  FROM latest l
  ORDER BY l.exercise_name ASC;
$$;

REVOKE ALL ON FUNCTION public.tyapp_fit_unique_exercise_names() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tyapp_fit_unique_exercise_names() TO authenticated;

-- 4. One-time safe cleanup: hard-delete previously soft-deleted sets/entries belonging to ACTIVE sessions.
--    (Preserves children of soft-deleted sessions in case a session is ever restored.)
DELETE FROM public.tyapp_fit_entry_set s
USING public.tyapp_fit_entry e, public.tyapp_fit_session ssn
WHERE s.fit_entry_id = e.tb_tyapp_fit_ntry_id
  AND e.fit_session_id = ssn.tb_tyapp_fit_ssn_id
  AND ssn.deleted_at IS NULL
  AND (s.deleted_at IS NOT NULL OR e.deleted_at IS NOT NULL);

DELETE FROM public.tyapp_fit_entry e
USING public.tyapp_fit_session ssn
WHERE e.fit_session_id = ssn.tb_tyapp_fit_ssn_id
  AND ssn.deleted_at IS NULL
  AND e.deleted_at IS NOT NULL;

NOTIFY pgrst, 'reload schema';

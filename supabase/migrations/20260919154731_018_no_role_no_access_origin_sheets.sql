-- Record of a policy that is already live. Do not treat it as pending.
--
-- Applied to production on 2026-09-19 as ledger version 20260919154731
-- (018_no_role_no_access, written in rhino-product-code-description and
-- recorded in rhino-catalog's copy of the shared migration ledger). This repo
-- never received it, so its migrations still showed the older rule from
-- 20260209_update_origin_sheets_rls.sql, under which every signed-in account,
-- including a self-signup with no role, could read every origin sheet.
--
-- Live rule: reading origin sheets needs an assigned role (hierarchy level
-- >= 10, viewer and above). Checked 2026-12-08 against production: a
-- self-signed-up account (current_user_hierarchy_level() = 0) gets 0 rows.
--
-- Same version as the ledger, so `supabase db push` skips it. Re-running it by
-- hand is harmless.

DROP POLICY IF EXISTS "Authenticated users can view all origin sheets" ON public.origin_sheets;
DROP POLICY IF EXISTS "Users with a role can view all origin sheets" ON public.origin_sheets;
CREATE POLICY "Users with a role can view all origin sheets"
  ON public.origin_sheets
  FOR SELECT
  TO authenticated
  USING ((SELECT public.current_user_hierarchy_level()) >= 10);

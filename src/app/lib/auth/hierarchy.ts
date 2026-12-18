import type { createClient } from '@/app/lib/supabase/server'

/** Editor and above: the level origin_sheets RLS requires to create and edit. */
export const EDITOR_LEVEL = 60

/** Admin and above: RLS lets them see and delete every design file. */
export const ADMIN_LEVEL = 80

/**
 * The signed-in user's role level from the database (0 without a role), via
 * public.current_user_hierarchy_level(). Any error counts as 0, so callers
 * fail closed.
 */
export async function getHierarchyLevel(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<number> {
  const { data, error } = await supabase.rpc('current_user_hierarchy_level')
  if (error || typeof data !== 'number') return 0
  return data
}

'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/app/lib/supabase/client';
import { UserRole, RolePermissions } from '@/lib/rbac/types';
import { getPermissions } from '@/lib/rbac/permissions';

interface RoleContextType {
  user: User | null;
  role: UserRole | null;
  permissions: RolePermissions | null;
  /**
   * Signed in, and the user_roles lookup succeeded but found no row: a
   * self-signed-up account, or one whose access was removed in Rhino Access.
   * Such users get no access (the database lets them read no sheets either).
   */
  noRole: boolean;
  isLoading: boolean;
  refreshRole: () => Promise<void>;
}

const RoleContext = createContext<RoleContextType>({
  user: null,
  role: null,
  permissions: null,
  noRole: false,
  isLoading: true,
  refreshRole: async () => {},
});

interface RoleState {
  user: User | null;
  role: UserRole | null;
  permissions: RolePermissions | null;
  noRole: boolean;
}

const SIGNED_OUT: RoleState = { user: null, role: null, permissions: null, noRole: false };

// 'none' when the lookup succeeded and the user has no role; null when the
// lookup itself failed (the UI then stays permissive and RLS decides).
async function fetchUserRole(
  supabase: SupabaseClient,
  userId: string
): Promise<UserRole | 'none' | null> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role_id, roles(name)')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.warn('[RoleProvider] Error fetching role:', error.message);
    return null;
  }

  // The embedded relation comes back as an object (many-to-one), typed
  // loosely without generated database types.
  const roles = data?.roles as { name?: string } | { name?: string }[] | null | undefined;
  const name = Array.isArray(roles) ? roles[0]?.name : roles?.name;
  return name ? (name as UserRole) : 'none';
}

async function resolveRoleState(supabase: SupabaseClient): Promise<RoleState> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return SIGNED_OUT;

  const userRole = await fetchUserRole(supabase, user.id);
  if (userRole && userRole !== 'none') {
    return { user, role: userRole, permissions: getPermissions(userRole), noRole: false };
  }
  // 'none': no role, no access. null (lookup failed): leave permissions null
  // so the UI stays permissive; RLS still decides.
  return { user, role: null, permissions: null, noRole: userRole === 'none' };
}

export function RoleProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RoleState>(SIGNED_OUT);
  const [isLoading, setIsLoading] = useState(true);
  const [supabase] = useState(createClient);

  // State is only set when the lookup settles, never synchronously.
  const load = useCallback(
    () =>
      resolveRoleState(supabase)
        .then(setState)
        .catch((error) => console.error('Error fetching role:', error))
        .finally(() => setIsLoading(false)),
    [supabase]
  );

  const refreshRole = useCallback(async () => {
    setIsLoading(true);
    await load();
  }, [load]);

  useEffect(() => {
    load();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        refreshRole();
      } else {
        setState(SIGNED_OUT);
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, load, refreshRole]);

  return (
    <RoleContext.Provider value={{ ...state, isLoading, refreshRole }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  return useContext(RoleContext);
}

'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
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

// 'none' means no role. A failed lookup returns null and must not open a draft.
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
  // Keep lookup errors separate from a confirmed missing role.
  return { user, role: null, permissions: null, noRole: userRole === 'none' };
}

export function RoleProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<RoleState>(SIGNED_OUT);
  const [isLoading, setIsLoading] = useState(true);
  const [supabase] = useState(createClient);

  // A slower request for a previous account must never reopen its draft.
  const generation = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    try {
      const next = await resolveRoleState(supabase);
      if (request === generation.current) setState(next);
    } catch (error) {
      console.error('Error fetching role:', error);
    } finally {
      if (request === generation.current) setIsLoading(false);
    }
  }, [supabase]);

  const refreshRole = useCallback(async () => {
    setIsLoading(true);
    await load();
  }, [load]);

  useEffect(() => {
    // INITIAL_SESSION handles the first lookup as well as later sign-ins.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setState((previous) => previous.user?.id === session.user.id ? previous : SIGNED_OUT);
        refreshRole();
      } else {
        generation.current++;
        setState(SIGNED_OUT);
        setIsLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [supabase, refreshRole]);

  return (
    <RoleContext.Provider value={{ ...state, isLoading, refreshRole }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  return useContext(RoleContext);
}

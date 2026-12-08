'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '@supabase/supabase-js';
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

export function RoleProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [permissions, setPermissions] = useState<RolePermissions | null>(null);
  const [noRole, setNoRole] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const supabase = createClient();

  // 'none' when the lookup succeeded and the user has no role; null when the
  // lookup itself failed (the UI then stays permissive and RLS decides).
  const fetchUserRole = async (userId: string): Promise<UserRole | 'none' | null> => {
    const { data, error } = await supabase
      .from('user_roles')
      .select('role_id, roles(name)')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      console.warn('[RoleProvider] Error fetching role:', error.message);
      return null;
    }

    if (!data || !data.roles) {
      return 'none';
    }

    return (data.roles as any).name as UserRole;
  };

  const refreshRole = async () => {
    setIsLoading(true);
    try {
      const {
        data: { user: currentUser },
      } = await supabase.auth.getUser();

      if (currentUser) {
        setUser(currentUser);
        const userRole = await fetchUserRole(currentUser.id);
        if (userRole && userRole !== 'none') {
          setRole(userRole);
          setPermissions(getPermissions(userRole));
          setNoRole(false);
        } else {
          // 'none': no role, no access. null (lookup failed): leave
          // permissions null so the UI stays permissive; RLS still decides.
          setRole(null);
          setPermissions(null);
          setNoRole(userRole === 'none');
        }
      } else {
        setUser(null);
        setRole(null);
        setPermissions(null);
        setNoRole(false);
      }
    } catch (error) {
      console.error('Error fetching role:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshRole();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        refreshRole();
      } else {
        setUser(null);
        setRole(null);
        setPermissions(null);
        setNoRole(false);
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <RoleContext.Provider
      value={{ user, role, permissions, noRole, isLoading, refreshRole }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  return useContext(RoleContext);
}

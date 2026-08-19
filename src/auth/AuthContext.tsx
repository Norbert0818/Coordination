import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import type { Session } from "@supabase/supabase-js";

import { supabase } from "../lib/supabase";
import type { UserRole } from "../lib/auth";

type Profile = {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  must_change_password: boolean;
};

type AuthContextType = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext =
  createContext<AuthContextType | undefined>(undefined);

type AuthProviderProps = {
  children: ReactNode;
};

export function AuthProvider({
  children,
}: AuthProviderProps) {
  const [session, setSession] =
    useState<Session | null>(null);

  const [profile, setProfile] =
    useState<Profile | null>(null);

  const [loading, setLoading] =
    useState(true);

  async function loadProfile(userId: string) {
    const { data, error } = await supabase
      .from("profiles")
      .select(
        `
          id,
          username,
          full_name,
          role,
          is_active,
          must_change_password
        `,
      )
      .eq("id", userId)
      .single();

    if (error) {
      console.error(
        "Could not load profile:",
        error,
      );

      setProfile(null);
      return;
    }

    setProfile(data as Profile);
  }

  useEffect(() => {
    let mounted = true;

    async function initializeAuth() {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!mounted) {
        return;
      }

      setSession(session);

      if (session) {
        await loadProfile(session.user.id);
      }

      if (mounted) {
        setLoading(false);
      }
    }

    void initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        if (!mounted) {
          return;
        }

        setSession(newSession);

        if (!newSession) {
          setProfile(null);
          setLoading(false);
          return;
        }

        setLoading(true);

        setTimeout(() => {
          void loadProfile(newSession.user.id).finally(
            () => {
              if (mounted) {
                setLoading(false);
              }
            },
          );
        }, 0);
      },
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function refreshProfile() {
  if (!session?.user?.id) {
    setProfile(null);
    return;
  }

  await loadProfile(
    session.user.id,
  );
}

  async function signOut() {
    await supabase.auth.signOut();

    setSession(null);
    setProfile(null);
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        loading,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider",
    );
  }

  return context;
}
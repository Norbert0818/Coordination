import type { ReactNode } from "react";

import {
  Navigate,
} from "react-router";

import { useAuth } from "../auth/AuthContext";
import { getRoleHome } from "../lib/auth";

type PasswordChangeRouteProps = {
  children: ReactNode;
};

function PasswordChangeRoute({
  children,
}: PasswordChangeRouteProps) {
  const {
    session,
    profile,
    loading,
  } = useAuth();

  if (loading) {
    return (
      <div className="auth-loading">
        Loading...
      </div>
    );
  }

  if (!session || !profile) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  if (!profile.is_active) {
    return (
      <Navigate
        to="/login"
        replace
      />
    );
  }

  // Already changed password.
  if (!profile.must_change_password) {
    return (
      <Navigate
        to={getRoleHome(profile.role)}
        replace
      />
    );
  }

  return children;
}

export default PasswordChangeRoute;
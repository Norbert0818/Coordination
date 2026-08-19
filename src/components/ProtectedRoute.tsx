import type { ReactNode } from "react";
import { Navigate } from "react-router";

import { useAuth } from "../auth/AuthContext";
import {
  getRoleHome,
  type UserRole,
} from "../lib/auth";

type ProtectedRouteProps = {
  allowedRoles: UserRole[];
  children: ReactNode;
};

function ProtectedRoute({
  allowedRoles,
  children,
}: ProtectedRouteProps) {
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

if (!session) {
  return (
    <Navigate
      to="/login"
      replace
    />
  );
}

if (!profile) {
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

// IMPORTANT
if (profile.must_change_password) {
  return (
    <Navigate
      to="/change-password"
      replace
    />
  );
}

if (
  !allowedRoles.includes(
    profile.role,
  )
) {
  return (
    <Navigate
      to={getRoleHome(profile.role)}
      replace
    />
  );
}

return children;
}

export default ProtectedRoute;
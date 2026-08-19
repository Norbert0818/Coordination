import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router";

import { useAuth } from "../../auth/AuthContext";
import DashboardLayout from "../../layouts/DashboardLayout";
import type { UserRole } from "../../lib/auth";
import { supabase } from "../../lib/supabase";

type Profile = {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  contact_email: string | null;
  is_active: boolean;
  must_change_password: boolean;
  created_at: string;
};

type ManageUserAction =
  | "deactivate"
  | "reactivate"
  | "reset_password";

type ResetCredentials = {
  full_name: string;
  username: string;
  temporary_password: string;
};

type ManageUserResponse = {
  success?: boolean;
  action?: ManageUserAction;

  full_name?: string;
  username?: string;
  temporary_password?: string;

  error?: string;
};

function AdminPage() {
  const {
    profile: currentProfile,
  } = useAuth();

  const [users, setUsers] =
    useState<Profile[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    actionLoading,
    setActionLoading,
  ] = useState<string | null>(null);

  const [
    actionError,
    setActionError,
  ] = useState("");

  const [
    resetCredentials,
    setResetCredentials,
  ] =
    useState<ResetCredentials | null>(
      null,
    );

  async function loadUsers() {
    setLoading(true);
    setErrorMessage("");

    const {
      data,
      error,
    } = await supabase
      .from("profiles")
      .select(`
        id,
        username,
        full_name,
        role,
        phone,
        contact_email,
        is_active,
        must_change_password,
        created_at
      `)
      .order(
        "created_at",
        {
          ascending: false,
        },
      );

    if (error) {
      console.error(
        "Load users error:",
        error,
      );

      setErrorMessage(
        "Could not load users.",
      );

      setLoading(false);

      return;
    }

    setUsers(
      (data ?? []) as Profile[],
    );

    setLoading(false);
  }

  async function manageUser(
    userId: string,
    action: ManageUserAction,
  ) {
    setActionError("");
    setActionLoading(userId);

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          "manage-user",
          {
            body: {
              user_id: userId,
              action,
            },
          },
        );

      if (error) {
        console.error(
          "Manage user function error:",
          error,
        );

        setActionError(
          "Could not update user.",
        );

        return;
      }

      const response =
        data as ManageUserResponse;

      if (response.error) {
        setActionError(
          response.error,
        );

        return;
      }

      if (
        action ===
          "reset_password" &&
        response.username &&
        response.full_name &&
        response.temporary_password
      ) {
        setResetCredentials({
          full_name:
            response.full_name,

          username:
            response.username,

          temporary_password:
            response.temporary_password,
        });
      }

      await loadUsers();
    } catch (error) {
      console.error(
        "Manage user error:",
        error,
      );

      setActionError(
        "An unexpected error occurred.",
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function copyResetCredentials() {
    if (!resetCredentials) {
      return;
    }

    const text = [
      "Transport Control",
      "",
      "Your password has been reset.",
      "",
      `Username: ${resetCredentials.username}`,
      `Temporary password: ${resetCredentials.temporary_password}`,
      "",
      "Please change your password after your next login.",
    ].join("\n");

    try {
      await navigator.clipboard.writeText(
        text,
      );
    } catch (error) {
      console.error(
        "Clipboard error:",
        error,
      );

      setActionError(
        "Could not copy credentials.",
      );
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  const stats = useMemo(() => {
    return {
      total:
        users.length,

      drivers:
        users.filter(
          (user) =>
            user.role === "driver" &&
            user.is_active,
        ).length,

      angels:
        users.filter(
          (user) =>
            user.role === "angel" &&
            user.is_active,
        ).length,

      coordinators:
        users.filter(
          (user) =>
            user.role ===
              "coordinator" &&
            user.is_active,
        ).length,
    };
  }, [users]);

  return (
    <DashboardLayout
      role="Admin"
      title="Admin Dashboard"
    >
      {/* STATISTICS */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">
            Total Users
          </div>

          <div className="stat-value">
            {stats.total}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Drivers
          </div>

          <div className="stat-value">
            {stats.drivers}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Angels
          </div>

          <div className="stat-value">
            {stats.angels}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Coordinators
          </div>

          <div className="stat-value">
            {stats.coordinators}
          </div>
        </div>
      </div>

      {/* RESET PASSWORD RESULT */}

      {resetCredentials && (
        <div className="card">
          <div className="card-header">
            <h2>
              Temporary Password Created
            </h2>

            <button
              type="button"
              className="secondary-button"
              onClick={() =>
                setResetCredentials(
                  null,
                )
              }
            >
              Close
            </button>
          </div>

          <p>
            Password reset for{" "}
            <strong>
              {
                resetCredentials.full_name
              }
            </strong>
          </p>

          <div className="credential-result">
            <div>
              <strong>
                Username
              </strong>

              <div className="credential-value">
                {
                  resetCredentials.username
                }
              </div>
            </div>

            <div>
              <strong>
                Temporary Password
              </strong>

              <div className="credential-value">
                {
                  resetCredentials.temporary_password
                }
              </div>
            </div>
          </div>

          <div className="credential-warning">
            Save or send these
            credentials now. The
            temporary password will not
            be shown again after this
            window is closed. The user
            must change it after the next
            login.
          </div>

          <div
            className="credential-actions"
          >
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                void copyResetCredentials();
              }}
            >
              Copy Credentials
            </button>
          </div>
        </div>
      )}

      {/* USERS */}

      <div className="card">
        <div className="card-header">
          <h2>Users</h2>

          <Link
            to="/admin/users/new"
            className="primary-button"
          >
            + Create User
          </Link>
        </div>

        {errorMessage && (
          <div className="login-error">
            {errorMessage}
          </div>
        )}

        {actionError && (
          <div className="login-error">
            {actionError}
          </div>
        )}

        {loading ? (
          <div>
            Loading users...
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Username</th>
                  <th>Role</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Password</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {users.map(
                  (user) => {
                    const isCurrentUser =
                      currentProfile?.id ===
                      user.id;

                    const isWorking =
                      actionLoading ===
                      user.id;

                    return (
                      <tr
                        key={user.id}
                      >
                        <td>
                          <strong>
                            {
                              user.full_name
                            }
                          </strong>

                          {isCurrentUser && (
                            <span
                              style={{
                                marginLeft:
                                  "8px",
                                color:
                                  "#6b7280",
                                fontSize:
                                  "12px",
                              }}
                            >
                              (You)
                            </span>
                          )}
                        </td>

                        <td>
                          <code>
                            {
                              user.username
                            }
                          </code>
                        </td>

                        <td>
                          {user.role}
                        </td>

                        <td>
                          {user.phone ??
                            "-"}
                        </td>

                        <td>
                          {user.contact_email ??
                            "-"}
                        </td>

                        <td>
                          {user.must_change_password ? (
                            <span className="status status-pending">
                              Change
                              required
                            </span>
                          ) : (
                            <span className="status status-ready">
                              Changed
                            </span>
                          )}
                        </td>

                        <td>
                          {user.is_active ? (
                            <span className="status status-ready">
                              Active
                            </span>
                          ) : (
                            <span className="status status-declined">
                              Inactive
                            </span>
                          )}
                        </td>

                        <td>
                          <div className="user-actions">
                            {user.is_active ? (
                              <button
                                type="button"
                                className="danger-button"
                                disabled={
                                  isWorking ||
                                  isCurrentUser
                                }
                                title={
                                  isCurrentUser
                                    ? "You cannot deactivate your own account."
                                    : undefined
                                }
                                onClick={() => {
                                  const confirmed =
                                    window.confirm(
                                      `Deactivate ${user.full_name}?`,
                                    );

                                  if (
                                    confirmed
                                  ) {
                                    void manageUser(
                                      user.id,
                                      "deactivate",
                                    );
                                  }
                                }}
                              >
                                {isWorking
                                  ? "Working..."
                                  : "Deactivate"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="success-button"
                                disabled={
                                  isWorking
                                }
                                onClick={() => {
                                  void manageUser(
                                    user.id,
                                    "reactivate",
                                  );
                                }}
                              >
                                {isWorking
                                  ? "Working..."
                                  : "Reactivate"}
                              </button>
                            )}

                            <button
                              type="button"
                              className="secondary-button"
                              disabled={
                                isWorking
                              }
                              onClick={() => {
                                const confirmed =
                                  window.confirm(
                                    `Reset password for ${user.full_name}?`,
                                  );

                                if (
                                  confirmed
                                ) {
                                  void manageUser(
                                    user.id,
                                    "reset_password",
                                  );
                                }
                              }}
                            >
                              Reset Password
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  },
                )}

                {users.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      style={{
                        textAlign:
                          "center",
                      }}
                    >
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default AdminPage;
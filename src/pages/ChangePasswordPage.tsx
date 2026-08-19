import {
  useState,
  type FormEvent,
} from "react";

import { useNavigate } from "react-router";

import { useAuth } from "../auth/AuthContext";
import { getRoleHome } from "../lib/auth";
import { supabase } from "../lib/supabase";

function ChangePasswordPage() {
  const navigate = useNavigate();

  const {
    profile,
    refreshProfile,
    signOut,
  } = useAuth();

  const [newPassword, setNewPassword] =
    useState("");

  const [
    confirmPassword,
    setConfirmPassword,
  ] = useState("");

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [loading, setLoading] =
    useState(false);

  const [success, setSuccess] =
    useState(false);

  async function handleLogout() {
    try {
      await signOut();

      navigate("/login", {
        replace: true,
      });
    } catch (error) {
      console.error(
        "Logout error:",
        error,
      );
    }
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setErrorMessage("");

    if (!profile) {
      setErrorMessage(
        "Account profile could not be loaded.",
      );
      return;
    }

    if (!newPassword) {
      setErrorMessage(
        "Please enter a new password.",
      );
      return;
    }

    if (newPassword.length < 10) {
      setErrorMessage(
        "Password must be at least 10 characters.",
      );
      return;
    }

    if (!confirmPassword) {
      setErrorMessage(
        "Please confirm your new password.",
      );
      return;
    }

    if (
      newPassword !== confirmPassword
    ) {
      setErrorMessage(
        "Passwords do not match.",
      );
      return;
    }

    setLoading(true);

    try {
      // -----------------------------------------
      // 1. Change password in Supabase Auth
      // -----------------------------------------

      const {
        error: passwordError,
      } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (passwordError) {
        console.error(
          "Password update error:",
          passwordError,
        );

        setErrorMessage(
          passwordError.message,
        );

        return;
      }

      // -----------------------------------------
      // 2. Mark mandatory password change done
      // -----------------------------------------

      const {
        error: profileError,
      } = await supabase
        .from("profiles")
        .update({
          must_change_password: false,
        })
        .eq("id", profile.id);

      if (profileError) {
        console.error(
          "Profile update error:",
          profileError,
        );

        setErrorMessage(
          "Password was changed, but the account status could not be updated.",
        );

        return;
      }

      // -----------------------------------------
      // 3. Reload profile in AuthContext
      // -----------------------------------------

      await refreshProfile();

      setSuccess(true);

      // -----------------------------------------
      // 4. Send user to correct dashboard
      // -----------------------------------------

      setTimeout(() => {
        navigate(
          getRoleHome(profile.role),
          {
            replace: true,
          },
        );
      }, 1000);
    } catch (error) {
      console.error(
        "Change password error:",
        error,
      );

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setLoading(false);
    }
  }

  if (!profile) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="auth-loading">
            Loading account...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <h1>Change Password</h1>

          <p>
            You must create a new password
            before continuing.
          </p>
        </div>

        {/* CURRENT USER */}
        <div className="password-user-info">
          <div>
            <strong>
              {profile.full_name}
            </strong>
          </div>

          <div className="password-username">
            {profile.username}
          </div>

          <div className="password-role">
            {profile.role}
          </div>
        </div>

        {success ? (
          <div className="password-success">
            Password changed successfully.
            Redirecting...
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label htmlFor="new-password">
                New Password
              </label>

              <input
                id="new-password"
                className="form-control"
                type="password"
                value={newPassword}
                onChange={(event) =>
                  setNewPassword(
                    event.target.value,
                  )
                }
                placeholder="Enter new password"
                autoComplete="new-password"
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirm-password">
                Confirm Password
              </label>

              <input
                id="confirm-password"
                className="form-control"
                type="password"
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(
                    event.target.value,
                  )
                }
                placeholder="Repeat new password"
                autoComplete="new-password"
                disabled={loading}
              />
            </div>

            <div className="password-info">
              Password must contain at least
              10 characters.
            </div>

            {errorMessage && (
              <div className="login-error">
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              className="primary-button full-width"
              disabled={loading}
            >
              {loading
                ? "Changing Password..."
                : "Change Password"}
            </button>

            <button
              type="button"
              className="logout-link-button"
              onClick={() => {
                void handleLogout();
              }}
              disabled={loading}
            >
              Not you? Logout
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default ChangePasswordPage;
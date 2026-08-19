import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import { useNavigate } from "react-router";

import { useAuth } from "../auth/AuthContext";
import {
  getRoleHome,
  type UserRole,
} from "../lib/auth";
import { supabase } from "../lib/supabase";

type LoginFunctionResponse = {
  access_token?: string;
  refresh_token?: string;
};

function LoginPage() {
  const navigate = useNavigate();

  const {
    session,
    profile,
    loading: authLoading,
  } = useAuth();

  const [username, setUsername] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [errorMessage, setErrorMessage] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  useEffect(() => {
    if (
      !authLoading &&
      session &&
      profile
    ) {
      if (
        profile.must_change_password
      ) {
        navigate(
          "/change-password",
          {
            replace: true,
          },
        );

        return;
      }

      navigate(
        getRoleHome(profile.role),
        {
          replace: true,
        },
      );
    }
  }, [
    authLoading,
    session,
    profile,
    navigate,
  ]);

  async function handleLogin(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setErrorMessage("");

    const cleanUsername =
      username.trim().toUpperCase();

    if (!cleanUsername) {
      setErrorMessage(
        "Please enter your username.",
      );
      return;
    }

    if (!password) {
      setErrorMessage(
        "Please enter your password.",
      );
      return;
    }

    setLoading(true);

    try {
      // Send ONLY username + password.
      const {
        data,
        error: functionError,
      } = await supabase.functions.invoke(
        "username-login",
        {
          body: {
            username: cleanUsername,
            password,
          },
        },
      );

      if (functionError) {
        console.error(
          "Login function error:",
          functionError,
        );

        setErrorMessage(
          "Invalid username or password.",
        );
        return;
      }

      const loginData =
        data as LoginFunctionResponse;

      if (
        !loginData?.access_token ||
        !loginData?.refresh_token
      ) {
        setErrorMessage(
          "Invalid username or password.",
        );
        return;
      }

      // Save the Supabase session in the browser.
      const {
        data: sessionData,
        error: sessionError,
      } = await supabase.auth.setSession({
        access_token:
          loginData.access_token,

        refresh_token:
          loginData.refresh_token,
      });

      if (
        sessionError ||
        !sessionData.user
      ) {
        console.error(
          "Session error:",
          sessionError,
        );

        setErrorMessage(
          "Could not create session.",
        );
        return;
      }

      // Now RLS knows who the logged-in user is.
      const {
        data: userProfile,
        error: profileError,
      } = await supabase
        .from("profiles")
        .select(
          `
            role,
            is_active,
            must_change_password
          `,
        )
        .eq(
          "id",
          sessionData.user.id,
        )
        .single();

      if (
        profileError ||
        !userProfile
      ) {
        console.error(
          "Profile error:",
          profileError,
        );

        await supabase.auth.signOut();

        setErrorMessage(
          "Account profile could not be loaded.",
        );
        return;
      }

      if (!userProfile.is_active) {
        await supabase.auth.signOut();

        setErrorMessage(
          "This account is inactive.",
        );
        return;
      }

      const role =
        userProfile.role as UserRole;

      if (
        userProfile.must_change_password
      ) {
        navigate(
          "/change-password",
          {
            replace: true,
          },
        );

        return;
      }

      navigate(
        getRoleHome(role),
        {
          replace: true,
        },
      );
    } catch (error) {
      console.error(error);

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-brand">
          <h1>Transport Control</h1>

          <p>
            Artist transport management
          </p>
        </div>

        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label htmlFor="username">
              Username
            </label>

            <input
              id="username"
              className="form-control"
              type="text"
              value={username}
              onChange={(event) =>
                setUsername(
                  event.target.value.toUpperCase(),
                )
              }
              placeholder="MS9Z7V"
              maxLength={6}
              autoComplete="username"
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">
              Password
            </label>

            <input
              id="password"
              className="form-control"
              type="password"
              value={password}
              onChange={(event) =>
                setPassword(
                  event.target.value,
                )
              }
              placeholder="Enter password"
              autoComplete="current-password"
              disabled={loading}
            />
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
              ? "Signing in..."
              : "Login"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default LoginPage;
import {
  useState,
  type FormEvent,
} from "react";

import {
  Link,
  useNavigate,
} from "react-router";

import DashboardLayout from "../../layouts/DashboardLayout";
import { supabase } from "../../lib/supabase";
import type { UserRole } from "../../lib/auth";

type CreatedUser = {
  id: string;
  username: string;
  temporary_password: string;
  full_name: string;
  role: UserRole;
  phone: string | null;
  contact_email: string | null;
  password_expires_at: string;
};

type CreateUserResponse = {
  user?: CreatedUser;
  error?: string;
};

function CreateUserPage() {
  const navigate = useNavigate();

  const [fullName, setFullName] =
    useState("");

  const [role, setRole] =
    useState<UserRole>("driver");

  const [phone, setPhone] =
    useState("");

  const [contactEmail, setContactEmail] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [errorMessage, setErrorMessage] =
    useState("");

  const [createdUser, setCreatedUser] =
    useState<CreatedUser | null>(null);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setErrorMessage("");
    setCreatedUser(null);

    if (!fullName.trim()) {
      setErrorMessage(
        "Full name is required.",
      );

      return;
    }

    if (
      role === "driver" &&
      !phone.trim()
    ) {
      setErrorMessage(
        "Phone number is required for drivers.",
      );

      return;
    }

    setLoading(true);

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          "create-user",
          {
            body: {
              full_name:
                fullName.trim(),

              role,

              phone:
                phone.trim(),

              contact_email:
                contactEmail.trim(),
            },
          },
        );

      if (error) {
        console.error(
          "Create user function error:",
          error,
        );

        setErrorMessage(
          "Could not create user.",
        );

        return;
      }

      const response =
        data as CreateUserResponse;

      if (!response.user) {
        setErrorMessage(
          response.error ??
            "Could not create user.",
        );

        return;
      }

      setCreatedUser(
        response.user,
      );
    } catch (error) {
      console.error(error);

      setErrorMessage(
        "Unexpected error.",
      );
    } finally {
      setLoading(false);
    }
  }

  function credentialsMessage() {
    if (!createdUser) {
      return "";
    }

    return [
      "Transport Control",
      "",
      "Your account has been created.",
      "",
      `Username: ${createdUser.username}`,
      `Temporary password: ${createdUser.temporary_password}`,
      "",
      "Please change your password after your first login.",
    ].join("\n");
  }

  async function copyCredentials() {
    await navigator.clipboard.writeText(
      credentialsMessage(),
    );
  }

  function openWhatsApp() {
    if (
      !createdUser?.phone
    ) {
      return;
    }

    const phoneNumber =
      createdUser.phone.replace(
        /\D/g,
        "",
      );

    const url =
      `https://wa.me/${phoneNumber}` +
      `?text=${encodeURIComponent(
        credentialsMessage(),
      )}`;

    window.open(
      url,
      "_blank",
      "noopener,noreferrer",
    );
  }

  function openEmail() {
    if (
      !createdUser?.contact_email
    ) {
      return;
    }

    const subject =
      encodeURIComponent(
        "Transport Control account",
      );

    const body =
      encodeURIComponent(
        credentialsMessage(),
      );

    window.location.href =
      `mailto:${createdUser.contact_email}` +
      `?subject=${subject}` +
      `&body=${body}`;
  }

  function openSMS() {
    if (
      !createdUser?.phone
    ) {
      return;
    }

    const body =
      encodeURIComponent(
        credentialsMessage(),
      );

    window.location.href =
      `sms:${createdUser.phone}` +
      `?body=${body}`;
  }

  if (createdUser) {
    return (
      <DashboardLayout
        role="Admin"
        title="User Created"
      >
        <div className="card">
          <div className="card-header">
            <h2>
              Account created successfully
            </h2>
          </div>

          <div className="credential-result">
            <div>
              <strong>Name</strong>
              <p>
                {createdUser.full_name}
              </p>
            </div>

            <div>
              <strong>Role</strong>
              <p>
                {createdUser.role}
              </p>
            </div>

            <div>
              <strong>Username</strong>

              <div className="credential-value">
                {createdUser.username}
              </div>
            </div>

            <div>
              <strong>
                Temporary Password
              </strong>

              <div className="credential-value">
                {
                  createdUser.temporary_password
                }
              </div>
            </div>
          </div>

          <p className="credential-warning">
            Save or send these credentials now.
            The temporary password is not stored
            in plaintext and will not be shown
            again.
          </p>

          <div className="credential-actions">
            <button
              className="primary-button"
              onClick={
                copyCredentials
              }
            >
              Copy Credentials
            </button>

            {createdUser.phone && (
              <>
                <button
                  className="secondary-button"
                  onClick={
                    openWhatsApp
                  }
                >
                  WhatsApp
                </button>

                <button
                  className="secondary-button"
                  onClick={
                    openSMS
                  }
                >
                  SMS
                </button>
              </>
            )}

            {createdUser.contact_email && (
              <button
                className="secondary-button"
                onClick={
                  openEmail
                }
              >
                Email
              </button>
            )}
          </div>

          <div
            style={{
              marginTop: "24px",
              display: "flex",
              gap: "10px",
            }}
          >
            <button
              className="primary-button"
              onClick={() => {
                setCreatedUser(null);
                setFullName("");
                setPhone("");
                setContactEmail("");
              }}
            >
              Create Another User
            </button>

            <button
              className="secondary-button"
              onClick={() =>
                navigate("/admin")
              }
            >
              Back to Admin
            </button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      role="Admin"
      title="Create User"
    >
      <div className="page-heading">
        <h2>New Account</h2>

        <Link
          to="/admin"
          className="secondary-button"
        >
          Back
        </Link>
      </div>

      <div className="card">
        <form
          onSubmit={handleSubmit}
        >
          <div className="form-grid">
            <div className="form-group">
              <label>
                Full Name
              </label>

              <input
                className="form-control"
                value={fullName}
                onChange={(event) =>
                  setFullName(
                    event.target.value,
                  )
                }
                placeholder="Alex Popescu"
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label>
                Role
              </label>

              <select
                className="form-control"
                value={role}
                onChange={(event) =>
                  setRole(
                    event.target
                      .value as UserRole,
                  )
                }
                disabled={loading}
              >
                <option value="driver">
                  Driver
                </option>

                <option value="angel">
                  Angel
                </option>

                <option value="coordinator">
                  Coordinator
                </option>

                <option value="staff">
                  Staff
                </option>

                <option value="admin">
                  Admin
                </option>
              </select>
            </div>

            <div className="form-group">
              <label>
                Phone Number
              </label>

              <input
                className="form-control"
                type="tel"
                value={phone}
                onChange={(event) =>
                  setPhone(
                    event.target.value,
                  )
                }
                placeholder="+40 700 000 000"
                disabled={loading}
              />
            </div>

            <div className="form-group">
              <label>
                Contact Email
              </label>

              <input
                className="form-control"
                type="email"
                value={contactEmail}
                onChange={(event) =>
                  setContactEmail(
                    event.target.value,
                  )
                }
                placeholder="Optional"
                disabled={loading}
              />
            </div>

            {errorMessage && (
              <div
                className="login-error full-row"
              >
                {errorMessage}
              </div>
            )}

            <div className="full-row">
              <button
                type="submit"
                className="primary-button"
                disabled={loading}
              >
                {loading
                  ? "Creating..."
                  : "Create User"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}

export default CreateUserPage;
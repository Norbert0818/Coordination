import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router";

import { useAuth } from "../../auth/AuthContext";
import DashboardLayout from "../../layouts/DashboardLayout";
import { supabase } from "../../lib/supabase";

type RequestStatus =
  | "draft"
  | "submitted"
  | "accepted"
  | "awaiting_drivers"
  | "ready"
  | "in_progress"
  | "completed"
  | "declined"
  | "cancelled";

type TransportRequest = {
  id: string;
  request_number: number;

  artist_name: string;

  transport_type:
    | "internal"
    | "external";

  passenger_count: number;

  pickup_at: string;
  timezone: string;

  pickup_location: string;
  destination_location: string;

  angel_contact_name: string;
  angel_contact_phone: string;

  required_driver_count:
    | number
    | null;

  notes: string | null;

  status: RequestStatus;

  coordinator_id:
    | string
    | null;

  coordinator_decision_note:
    | string
    | null;

  coordinator_decided_at:
    | string
    | null;

  created_at: string;
};

function getStatusLabel(
  status: RequestStatus,
) {
  switch (status) {
    case "draft":
      return "Draft";

    case "submitted":
      return "Pending";

    case "accepted":
      return "Accepted";

    case "awaiting_drivers":
      return "Waiting Drivers";

    case "ready":
      return "Ready";

    case "in_progress":
      return "In Progress";

    case "completed":
      return "Completed";

    case "declined":
      return "Declined";

    case "cancelled":
      return "Cancelled";
  }
}

function getStatusClass(
  status: RequestStatus,
) {
  switch (status) {
    case "submitted":
    case "awaiting_drivers":
      return "status status-pending";

    case "accepted":
    case "in_progress":
      return "status status-progress";

    case "ready":
    case "completed":
      return "status status-ready";

    case "declined":
    case "cancelled":
      return "status status-declined";

    default:
      return "status status-pending";
  }
}

function formatPickup(
  pickupAt: string,
  timeZone: string,
) {
  try {
    return new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone,
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      },
    ).format(
      new Date(pickupAt),
    );
  } catch {
    return new Date(
      pickupAt,
    ).toLocaleString();
  }
}

function CoordinatorPage() {
  const {
    profile,
  } = useAuth();

  const [
    requests,
    setRequests,
  ] =
    useState<
      TransportRequest[]
    >([]);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    actionError,
    setActionError,
  ] = useState("");

  const [
    actionLoading,
    setActionLoading,
  ] =
    useState<
      string | null
    >(null);

  async function loadRequests() {
    setLoading(true);
    setErrorMessage("");

    const {
      data,
      error,
    } = await supabase
      .from(
        "transport_requests",
      )
      .select(`
        id,
        request_number,
        artist_name,
        transport_type,
        passenger_count,
        pickup_at,
        timezone,
        pickup_location,
        destination_location,
        angel_contact_name,
        angel_contact_phone,
        required_driver_count,
        notes,
        status,
        coordinator_id,
        coordinator_decision_note,
        coordinator_decided_at,
        created_at
      `)
      .neq(
        "status",
        "draft",
      )
      .order(
        "pickup_at",
        {
          ascending: true,
        },
      );

    if (error) {
      console.error(
        "Load coordinator requests error:",
        error,
      );

      setErrorMessage(
        `Could not load requests: ${error.message}`,
      );

      setLoading(false);

      return;
    }

    setRequests(
      (data ??
        []) as TransportRequest[],
    );

    setLoading(false);
  }

  useEffect(() => {
    void loadRequests();
  }, []);

  async function handleDecision(
    request: TransportRequest,
    decision:
      | "accept"
      | "decline",
  ) {
    setActionError("");

    if (!profile) {
      setActionError(
        "Coordinator profile could not be loaded.",
      );

      return;
    }

    let decisionNote:
      | string
      | null = null;

    if (
      decision === "accept"
    ) {
      const confirmed =
        window.confirm(
          `Accept Request #${request.request_number} for ${request.artist_name}?`,
        );

      if (!confirmed) {
        return;
      }
    }

    if (
      decision === "decline"
    ) {
      const enteredNote =
        window.prompt(
          `Reason for declining Request #${request.request_number}:`,
          "",
        );

      if (
        enteredNote === null
      ) {
        return;
      }

      decisionNote =
        enteredNote.trim() ||
        null;
    }

    setActionLoading(
      request.id,
    );

    try {
      const newStatus:
        RequestStatus =
        decision === "accept"
          ? "accepted"
          : "declined";

      const {
        data,
        error,
      } = await supabase
        .from(
          "transport_requests",
        )
        .update({
          status:
            newStatus,

          coordinator_id:
            profile.id,

          coordinator_decision_note:
            decisionNote,

          coordinator_decided_at:
            new Date()
              .toISOString(),
        })
        .eq(
          "id",
          request.id,
        )
        .eq(
          "status",
          "submitted",
        )
        .select(
          "id",
        )
        .maybeSingle();

      if (error) {
        console.error(
          "Coordinator decision error:",
          error,
        );

        setActionError(
          `Could not update request: ${error.message}`,
        );

        return;
      }

      if (!data) {
        setActionError(
          "This request was already handled by another coordinator.",
        );

        await loadRequests();

        return;
      }

      await loadRequests();
    } catch (error) {
      console.error(
        "Coordinator decision error:",
        error,
      );

      setActionError(
        "An unexpected error occurred.",
      );
    } finally {
      setActionLoading(null);
    }
  }

  const stats =
    useMemo(() => {
      return {
        pending:
          requests.filter(
            (request) =>
              request.status ===
              "submitted",
          ).length,

        accepted:
          requests.filter(
            (request) =>
              request.status ===
                "accepted",
          ).length,

        waitingDrivers:
          requests.filter(
            (request) =>
              request.status ===
                "awaiting_drivers",
          ).length,

        ready:
          requests.filter(
            (request) =>
              request.status ===
              "ready",
          ).length,
      };
    }, [requests]);

  return (
    <DashboardLayout
      role="Coordinator"
      title="Transport Requests"
    >
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">
            Pending
          </div>

          <div className="stat-value">
            {stats.pending}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Accepted
          </div>

          <div className="stat-value">
            {stats.accepted}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Waiting Drivers
          </div>

          <div className="stat-value">
            {
              stats.waitingDrivers
            }
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Ready
          </div>

          <div className="stat-value">
            {stats.ready}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>
            Transport Requests
          </h2>

          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              void loadRequests();
            }}
            disabled={loading}
          >
            Refresh
          </button>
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
            Loading requests...
          </div>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>
                    Request
                  </th>

                  <th>
                    Pickup
                  </th>

                  <th>
                    Artist
                  </th>

                  <th>
                    Type
                  </th>

                  <th>
                    Members
                  </th>

                  <th>
                    Route
                  </th>

                  <th>
                    Drivers
                  </th>

                  <th>
                    Angel
                  </th>

                  <th>
                    Notes
                  </th>

                  <th>
                    Status
                  </th>

                  <th>
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {requests.map(
                  (request) => {
                    const isWorking =
                      actionLoading ===
                      request.id;

                    return (
                      <tr
                        key={
                          request.id
                        }
                      >
                        <td>
                          <strong>
                            #
                            {
                              request.request_number
                            }
                          </strong>
                        </td>

                        <td>
                          {formatPickup(
                            request.pickup_at,
                            request.timezone,
                          )}
                        </td>

                        <td>
                          <strong>
                            {
                              request.artist_name
                            }
                          </strong>
                        </td>

                        <td
                          style={{
                            textTransform:
                              "capitalize",
                          }}
                        >
                          {
                            request.transport_type
                          }
                        </td>

                        <td>
                          {
                            request.passenger_count
                          }
                        </td>

                        <td>
                          <span className="request-route">
                            {
                              request.pickup_location
                            }
                            {" → "}
                            {
                              request.destination_location
                            }
                          </span>
                        </td>

                        <td>
                          {
                            request.required_driver_count ??
                            "-"
                          }
                        </td>

                        <td>
                          <strong>
                            {
                              request.angel_contact_name
                            }
                          </strong>

                          <br />

                          <span
                            style={{
                              color:
                                "#6b7280",
                              fontSize:
                                "12px",
                            }}
                          >
                            {
                              request.angel_contact_phone
                            }
                          </span>
                        </td>

                        <td>
                          {request.notes ??
                            "-"}
                        </td>

                        <td>
                          <span
                            className={getStatusClass(
                              request.status,
                            )}
                          >
                            {getStatusLabel(
                              request.status,
                            )}
                          </span>
                        </td>

                        <td>
                          {request.status ===
                          "submitted" ? (
                            <div className="user-actions">
                              <button
                                type="button"
                                className="success-button"
                                disabled={
                                  isWorking
                                }
                                onClick={() => {
                                  void handleDecision(
                                    request,
                                    "accept",
                                  );
                                }}
                              >
                                {isWorking
                                  ? "Working..."
                                  : "Accept"}
                              </button>

                              <button
                                type="button"
                                className="danger-button"
                                disabled={
                                  isWorking
                                }
                                onClick={() => {
                                  void handleDecision(
                                    request,
                                    "decline",
                                  );
                                }}
                              >
                                Decline
                              </button>
                            </div>
                          ) : request.status ===
                            "accepted" ? (
                            <Link
                              to={`/coordinator/requests/${request.id}/drivers`}
                              className="primary-button"
                            >
                              Assign Drivers
                            </Link>
                          ) : request.status ===
                            "awaiting_drivers" ? (
                            <Link
                              to={`/coordinator/requests/${request.id}/drivers`}
                              className="secondary-button"
                            >
                              View Drivers
                            </Link>
                          ) : (
                            <span
                              style={{
                                color:
                                  "#6b7280",
                              }}
                            >
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  },
                )}

                {requests.length ===
                  0 && (
                  <tr>
                    <td
                      colSpan={11}
                      style={{
                        textAlign:
                          "center",
                      }}
                    >
                      No transport
                      requests found.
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

export default CoordinatorPage;
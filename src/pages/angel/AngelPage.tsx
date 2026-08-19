import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { Link } from "react-router";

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
  required_driver_count:
    | number
    | null;
  notes: string | null;
  status: RequestStatus;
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

function AngelPage() {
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
        required_driver_count,
        notes,
        status,
        created_at
      `)
      .order(
        "pickup_at",
        {
          ascending: true,
        },
      );

    if (error) {
      console.error(
        "Load Angel requests error:",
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
                "accepted" ||
              request.status ===
                "awaiting_drivers",
          ).length,

        ready:
          requests.filter(
            (request) =>
              request.status ===
              "ready",
          ).length,

        total:
          requests.length,
      };
    }, [requests]);

  return (
    <DashboardLayout
      role="Angel"
      title="My Transport Requests"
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
            Ready
          </div>

          <div className="stat-value">
            {stats.ready}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Total
          </div>

          <div className="stat-value">
            {stats.total}
          </div>
        </div>
      </div>

      <div className="page-heading">
        <h2>
          Requests
        </h2>

        <div
          style={{
            display: "flex",
            gap: "10px",
          }}
        >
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

          <Link
            to="/angel/new-request"
            className="primary-button"
          >
            + New Request
          </Link>
        </div>
      </div>

      <div className="card">
        {errorMessage && (
          <div className="login-error">
            {errorMessage}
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
                    Status
                  </th>
                </tr>
              </thead>

              <tbody>
                {requests.map(
                  (request) => (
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
                    </tr>
                  ),
                )}

                {requests.length ===
                  0 && (
                  <tr>
                    <td
                      colSpan={8}
                      style={{
                        textAlign:
                          "center",
                      }}
                    >
                      No transport
                      requests yet.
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

export default AngelPage;
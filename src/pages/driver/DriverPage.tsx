import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Link,
} from "react-router";

import { useAuth } from "../../auth/AuthContext";
import DashboardLayout from "../../layouts/DashboardLayout";
import { supabase } from "../../lib/supabase";

type AssignmentStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "removed"
  | "completed";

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

type AvailabilityStatus =
  | "available"
  | "garage";

type Driver = {
  id: string;
  profile_id: string | null;
  full_name: string;
  phone: string | null;
  is_internal: boolean;
  is_active: boolean;

  availability_status:
    AvailabilityStatus;

  availability_changed_at:
    string;
};

type Vehicle = {
  id: string;

  driver_id: string;

  registration_number: string;

  brand_model:
    | string
    | null;

  vehicle_type:
    | string
    | null;

  seats:
    | number
    | null;

  color:
    | string
    | null;

  is_active: boolean;

  is_default: boolean;
};

type Assignment = {
  id: string;

  request_id: string;

  driver_id: string;

  assignment_order: number;

  status: AssignmentStatus;

  assigned_at: string;

  responded_at:
    | string
    | null;

  response_note:
    | string
    | null;
};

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

  notes:
    | string
    | null;

  status: RequestStatus;
};

type DriverResponseResult = {
  success?: boolean;

  assignment_status?:
    AssignmentStatus;

  request_status?:
    RequestStatus;

  error?: string;
};

type AvailabilityResponse = {
  success?: boolean;

  availability_status?:
    AvailabilityStatus;

  availability_changed_at?:
    string;

  error?: string;
};

function formatPickup(
  pickupAt: string,
  timeZone: string,
) {
  try {
    return new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone,
        weekday: "short",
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

function getAssignmentStatusClass(
  status: AssignmentStatus,
) {
  switch (status) {
    case "accepted":
    case "completed":
      return "status status-ready";

    case "declined":
    case "removed":
      return "status status-declined";

    default:
      return "status status-pending";
  }
}

function getRequestStatusClass(
  status: RequestStatus,
) {
  switch (status) {
    case "ready":
    case "completed":
      return "status status-ready";

    case "declined":
    case "cancelled":
      return "status status-declined";

    case "accepted":
    case "in_progress":
      return "status status-progress";

    default:
      return "status status-pending";
  }
}

function DriverPage() {
  const {
    profile,
  } = useAuth();

  const [
    driver,
    setDriver,
  ] =
    useState<
      Driver | null
    >(null);

  const [
    vehicle,
    setVehicle,
  ] =
    useState<
      Vehicle | null
    >(null);

  const [
    assignments,
    setAssignments,
  ] =
    useState<
      Assignment[]
    >([]);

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
    actionLoading,
    setActionLoading,
  ] =
    useState<
      string | null
    >(null);

  const [
    availabilityLoading,
    setAvailabilityLoading,
  ] = useState(false);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  async function loadAssignments() {
    if (!profile?.id) {
      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      // =====================================
      // DRIVER
      // =====================================

      const {
        data: driverData,
        error: driverError,
      } = await supabase
        .from("drivers")
        .select(`
          id,
          profile_id,
          full_name,
          phone,
          is_internal,
          is_active,
          availability_status,
          availability_changed_at
        `)
        .eq(
          "profile_id",
          profile.id,
        )
        .single();

      if (
        driverError ||
        !driverData
      ) {
        console.error(
          "Load driver profile error:",
          driverError,
        );

        setErrorMessage(
          "Driver profile could not be loaded.",
        );

        return;
      }

      const loadedDriver =
        driverData as Driver;

      setDriver(
        loadedDriver,
      );

      // =====================================
      // VEHICLE
      // =====================================

      const {
        data: vehicleData,
        error: vehicleError,
      } = await supabase
        .from("vehicles")
        .select(`
          id,
          driver_id,
          registration_number,
          brand_model,
          vehicle_type,
          seats,
          color,
          is_active,
          is_default
        `)
        .eq(
          "driver_id",
          loadedDriver.id,
        )
        .eq(
          "is_default",
          true,
        )
        .maybeSingle();

      if (vehicleError) {
        console.error(
          "Load vehicle error:",
          vehicleError,
        );

        setErrorMessage(
          `Vehicle could not be loaded: ${vehicleError.message}`,
        );

        return;
      }

      setVehicle(
        vehicleData
          ? vehicleData as Vehicle
          : null,
      );

      // =====================================
      // ASSIGNMENTS
      // =====================================

      const {
        data: assignmentData,
        error: assignmentError,
      } = await supabase
        .from(
          "request_driver_assignments",
        )
        .select(`
          id,
          request_id,
          driver_id,
          assignment_order,
          status,
          assigned_at,
          responded_at,
          response_note
        `)
        .eq(
          "driver_id",
          loadedDriver.id,
        )
        .neq(
          "status",
          "removed",
        )
        .order(
          "assigned_at",
          {
            ascending: false,
          },
        );

      if (assignmentError) {
        console.error(
          "Load assignments error:",
          assignmentError,
        );

        setErrorMessage(
          `Could not load assignments: ${assignmentError.message}`,
        );

        return;
      }

      const loadedAssignments =
        (assignmentData ??
          []) as Assignment[];

      setAssignments(
        loadedAssignments,
      );

      const requestIds =
        Array.from(
          new Set(
            loadedAssignments.map(
              (assignment) =>
                assignment.request_id,
            ),
          ),
        );

      if (
        requestIds.length === 0
      ) {
        setRequests([]);

        return;
      }

      // =====================================
      // TRANSPORT REQUESTS
      // =====================================

      const {
        data: requestData,
        error: requestError,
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
          status
        `)
        .in(
          "id",
          requestIds,
        )
        .order(
          "pickup_at",
          {
            ascending: true,
          },
        );

      if (requestError) {
        console.error(
          "Load requests error:",
          requestError,
        );

        setErrorMessage(
          `Could not load transport requests: ${requestError.message}`,
        );

        return;
      }

      setRequests(
        (requestData ??
          []) as TransportRequest[],
      );
    } catch (error) {
      console.error(
        "Driver dashboard error:",
        error,
      );

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAssignments();
  }, [profile?.id]);

  const requestById =
    useMemo(() => {
      return new Map(
        requests.map(
          (request) => [
            request.id,
            request,
          ],
        ),
      );
    }, [requests]);

  const stats =
    useMemo(() => {
      return {
        pending:
          assignments.filter(
            (assignment) =>
              assignment.status ===
              "pending",
          ).length,

        accepted:
          assignments.filter(
            (assignment) =>
              assignment.status ===
              "accepted",
          ).length,

        declined:
          assignments.filter(
            (assignment) =>
              assignment.status ===
              "declined",
          ).length,

        completed:
          assignments.filter(
            (assignment) =>
              assignment.status ===
              "completed",
          ).length,
      };
    }, [assignments]);

  // ==========================================
  // GARAGE / AVAILABLE
  // ==========================================

  async function changeAvailability(
    status: AvailabilityStatus,
  ) {
    if (!driver) {
      return;
    }

    setErrorMessage("");
    setSuccessMessage("");

    const message =
      status === "garage"
        ? "Go to Garage? You will not be available for new transport assignments."
        : "Go Available? Coordinators will be able to assign new transports to you.";

    const confirmed =
      window.confirm(
        message,
      );

    if (!confirmed) {
      return;
    }

    setAvailabilityLoading(
      true,
    );

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          "driver-availability",
          {
            body: {
              status,
            },
          },
        );

      if (error) {
        console.error(
          "Availability function error:",
          error,
        );

        setErrorMessage(
          "Could not change availability status.",
        );

        return;
      }

      const response =
        data as AvailabilityResponse;

      if (response.error) {
        setErrorMessage(
          response.error,
        );

        return;
      }

      if (
        !response.success ||
        !response.availability_status
      ) {
        setErrorMessage(
          "Could not change availability status.",
        );

        return;
      }

      setDriver(
        (current) => {
          if (!current) {
            return current;
          }

          return {
            ...current,

            availability_status:
              response.availability_status!,

            availability_changed_at:
              response.availability_changed_at ??
              new Date().toISOString(),
          };
        },
      );

      if (
        response.availability_status ===
        "garage"
      ) {
        setSuccessMessage(
          "You are now in GARAGE. You will not receive new transport assignments.",
        );
      } else {
        setSuccessMessage(
          "You are now AVAILABLE for new transport assignments.",
        );
      }
    } catch (error) {
      console.error(
        "Availability change error:",
        error,
      );

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setAvailabilityLoading(
        false,
      );
    }
  }

  // ==========================================
  // TRANSPORT RESPONSE
  // ==========================================

  async function respondToAssignment(
    assignment: Assignment,
    action:
      | "accept"
      | "decline",
  ) {
    setErrorMessage("");
    setSuccessMessage("");

    let responseNote = "";

    if (
      action === "accept"
    ) {
      const request =
        requestById.get(
          assignment.request_id,
        );

      const confirmed =
        window.confirm(
          request
            ? `Accept Request #${request.request_number} for ${request.artist_name}?`
            : "Accept this transport request?",
        );

      if (!confirmed) {
        return;
      }
    }

    if (
      action === "decline"
    ) {
      const enteredNote =
        window.prompt(
          "Why are you declining this transport? You can leave this empty.",
          "",
        );

      if (
        enteredNote === null
      ) {
        return;
      }

      responseNote =
        enteredNote.trim();
    }

    setActionLoading(
      assignment.id,
    );

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          "driver-response",
          {
            body: {
              assignment_id:
                assignment.id,

              action,

              response_note:
                responseNote,
            },
          },
        );

      if (error) {
        console.error(
          "Driver response function error:",
          error,
        );

        setErrorMessage(
          "Could not save your response.",
        );

        return;
      }

      const response =
        data as DriverResponseResult;

      if (response.error) {
        setErrorMessage(
          response.error,
        );

        return;
      }

      if (!response.success) {
        setErrorMessage(
          "Driver response failed.",
        );

        return;
      }

      if (
        response.request_status ===
        "ready"
      ) {
        setSuccessMessage(
          "Accepted. All required drivers have accepted. This transport is now READY.",
        );
      } else if (
        action === "accept"
      ) {
        setSuccessMessage(
          "Transport accepted successfully.",
        );
      } else {
        setSuccessMessage(
          "Transport declined. The coordinator can assign another driver.",
        );
      }

      await loadAssignments();
    } catch (error) {
      console.error(
        "Driver response error:",
        error,
      );

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <DashboardLayout
      role="Driver"
      title="My Transports"
    >
      {/* =====================================
          DRIVER + AVAILABILITY
      ===================================== */}

      <div className="card">
        <div className="card-header">
          <div>
            <h2>
              {driver?.full_name ??
                profile?.full_name}
            </h2>

            {driver?.phone && (
              <div
                style={{
                  color: "#6b7280",
                  marginTop: "4px",
                }}
              >
                {driver.phone}
              </div>
            )}
          </div>

          <Link
            to="/driver/vehicle"
            className="secondary-button"
          >
            My Vehicle
          </Link>
        </div>

        <div
          style={{
            marginTop: "20px",
            padding: "18px",
            border: "1px solid #e5e7eb",
            borderRadius: "10px",
          }}
        >
          <div className="detail-label">
            Current Status
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              flexWrap: "wrap",
              marginTop: "10px",
            }}
          >
            {driver?.availability_status ===
            "garage" ? (
              <span className="status status-declined">
                GARAGE
              </span>
            ) : (
              <span className="status status-ready">
                AVAILABLE
              </span>
            )}

            {driver?.availability_status ===
            "garage" ? (
              <button
                type="button"
                className="success-button"
                disabled={
                  availabilityLoading
                }
                onClick={() => {
                  void changeAvailability(
                    "available",
                  );
                }}
              >
                {availabilityLoading
                  ? "Changing..."
                  : "Go Available"}
              </button>
            ) : (
              <button
                type="button"
                className="danger-button"
                disabled={
                  availabilityLoading
                }
                onClick={() => {
                  void changeAvailability(
                    "garage",
                  );
                }}
              >
                {availabilityLoading
                  ? "Changing..."
                  : "Go to Garage"}
              </button>
            )}
          </div>

          <div
            style={{
              marginTop: "12px",
              color: "#6b7280",
              fontSize: "13px",
            }}
          >
            {driver?.availability_status ===
            "garage"
              ? "You are not available for new transport assignments."
              : "Coordinators can currently assign new transports to you."}
          </div>

          <div
            style={{
              marginTop: "6px",
              color: "#9ca3af",
              fontSize: "12px",
            }}
          >
            Garage does not cancel transports
            that have already been assigned
            to you.
          </div>
        </div>

        {/* VEHICLE */}

        {vehicle ? (
          <div
            style={{
              marginTop: "18px",
            }}
          >
            <div className="detail-label">
              Vehicle
            </div>

            <div
              style={{
                marginTop: "6px",
                fontSize: "18px",
                fontWeight: 700,
              }}
            >
              {vehicle.brand_model ??
                "Vehicle"}
              {" | "}
              {vehicle.seats ?? "-"}{" "}
              passenger seats
            </div>

            <div
              style={{
                marginTop: "5px",
                color: "#6b7280",
              }}
            >
              {vehicle.vehicle_type
                ? `${vehicle.vehicle_type.toUpperCase()} · `
                : ""}

              {
                vehicle.registration_number
              }

              {vehicle.color
                ? ` · ${vehicle.color}`
                : ""}
            </div>
          </div>
        ) : (
          <div
            className="credential-warning"
            style={{
              marginTop: "18px",
            }}
          >
            You have not added your
            vehicle yet. Add your vehicle
            information so coordinators
            can assign you.
          </div>
        )}
      </div>

      {/* =====================================
          STATS
      ===================================== */}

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
            Declined
          </div>

          <div className="stat-value">
            {stats.declined}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Completed
          </div>

          <div className="stat-value">
            {stats.completed}
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="login-error">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="password-success">
          {successMessage}
        </div>
      )}

      {/* =====================================
          TRANSPORTS
      ===================================== */}

      <div className="page-heading">
        <h2>
          Assigned Transports
        </h2>

        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            void loadAssignments();
          }}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="card">
          Loading transports...
        </div>
      ) : assignments.length ===
        0 ? (
        <div className="card">
          You currently have no
          transport assignments.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gap: "18px",
          }}
        >
          {assignments.map(
            (assignment) => {
              const request =
                requestById.get(
                  assignment.request_id,
                );

              if (!request) {
                return null;
              }

              const isWorking =
                actionLoading ===
                assignment.id;

              return (
                <div
                  className="card"
                  key={
                    assignment.id
                  }
                >
                  <div className="card-header">
                    <div>
                      <h2>
                        #
                        {
                          request.request_number
                        }{" "}
                        {
                          request.artist_name
                        }
                      </h2>

                      <div
                        style={{
                          color:
                            "#6b7280",
                        }}
                      >
                        Driver{" "}
                        {
                          assignment.assignment_order
                        }
                      </div>
                    </div>

                    <div
                      style={{
                        display:
                          "flex",
                        gap: "8px",
                        flexWrap:
                          "wrap",
                      }}
                    >
                      <span
                        className={getAssignmentStatusClass(
                          assignment.status,
                        )}
                      >
                        {
                          assignment.status
                        }
                      </span>

                      <span
                        className={getRequestStatusClass(
                          request.status,
                        )}
                      >
                        {
                          request.status
                        }
                      </span>
                    </div>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fit, minmax(180px, 1fr))",
                      gap: "18px",
                      marginTop:
                        "18px",
                    }}
                  >
                    <div>
                      <div className="detail-label">
                        Pickup
                      </div>

                      <strong>
                        {formatPickup(
                          request.pickup_at,
                          request.timezone,
                        )}
                      </strong>
                    </div>

                    <div>
                      <div className="detail-label">
                        Members
                      </div>

                      <strong>
                        {
                          request.passenger_count
                        }
                      </strong>
                    </div>

                    <div>
                      <div className="detail-label">
                        From
                      </div>

                      <strong>
                        {
                          request.pickup_location
                        }
                      </strong>
                    </div>

                    <div>
                      <div className="detail-label">
                        To
                      </div>

                      <strong>
                        {
                          request.destination_location
                        }
                      </strong>
                    </div>

                    <div>
                      <div className="detail-label">
                        Angel
                      </div>

                      <strong>
                        {
                          request.angel_contact_name
                        }
                      </strong>

                      <div>
                        {
                          request.angel_contact_phone
                        }
                      </div>
                    </div>
                  </div>

                  {request.notes && (
                    <div
                      style={{
                        marginTop:
                          "18px",
                      }}
                    >
                      <div className="detail-label">
                        Notes
                      </div>

                      <div>
                        {request.notes}
                      </div>
                    </div>
                  )}

                  {assignment.response_note && (
                    <div
                      style={{
                        marginTop:
                          "18px",
                      }}
                    >
                      <div className="detail-label">
                        Your Response Note
                      </div>

                      <div>
                        {
                          assignment.response_note
                        }
                      </div>
                    </div>
                  )}

                  {assignment.status ===
                    "pending" && (
                    <div
                      style={{
                        display:
                          "flex",
                        gap: "10px",
                        flexWrap:
                          "wrap",
                        marginTop:
                          "22px",
                      }}
                    >
                      <button
                        type="button"
                        className="success-button"
                        disabled={
                          isWorking
                        }
                        onClick={() => {
                          void respondToAssignment(
                            assignment,
                            "accept",
                          );
                        }}
                      >
                        {isWorking
                          ? "Working..."
                          : "Accept Transport"}
                      </button>

                      <button
                        type="button"
                        className="danger-button"
                        disabled={
                          isWorking
                        }
                        onClick={() => {
                          void respondToAssignment(
                            assignment,
                            "decline",
                          );
                        }}
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              );
            },
          )}
        </div>
      )}
    </DashboardLayout>
  );
}

export default DriverPage;
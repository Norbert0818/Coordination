import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  Link,
  useParams,
} from "react-router";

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

type AssignmentStatus =
  | "pending"
  | "accepted"
  | "declined"
  | "removed"
  | "completed";

type AvailabilityStatus =
  | "available"
  | "garage";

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

  required_driver_count: number;

  notes: string | null;

  status: RequestStatus;
};

type Driver = {
  id: string;

  profile_id:
    | string
    | null;

  full_name: string;

  phone:
    | string
    | null;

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

type DriverAssignment = {
  id: string;

  driver_id: string;

  vehicle_id:
    | string
    | null;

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

type FunctionResponse = {
  success?: boolean;

  error?: string;

  total_capacity?: number;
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

    case "pending":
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

function CoordinatorAssignDriversPage() {
  const {
    requestId,
  } =
    useParams<{
      requestId: string;
    }>();

  const [
    request,
    setRequest,
  ] =
    useState<
      TransportRequest | null
    >(null);

  const [
    drivers,
    setDrivers,
  ] =
    useState<Driver[]>([]);

  const [
    vehicles,
    setVehicles,
  ] =
    useState<Vehicle[]>([]);

  const [
    assignments,
    setAssignments,
  ] =
    useState<
      DriverAssignment[]
    >([]);

  const [
    selectedDrivers,
    setSelectedDrivers,
  ] =
    useState<string[]>([]);

  const [
    replacementSelections,
    setReplacementSelections,
  ] =
    useState<
      Record<string, string>
    >({});

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    assigning,
    setAssigning,
  ] = useState(false);

  const [
    replacingAssignment,
    setReplacingAssignment,
  ] =
    useState<
      string | null
    >(null);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  async function loadPage() {
    if (!requestId) {
      setErrorMessage(
        "Invalid request.",
      );

      setLoading(false);

      return;
    }

    setLoading(true);
    setErrorMessage("");

    try {
      // ========================================
      // REQUEST
      // ========================================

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
        .eq(
          "id",
          requestId,
        )
        .single();

      if (
        requestError ||
        !requestData
      ) {
        console.error(
          "Load request error:",
          requestError,
        );

        setErrorMessage(
          `Could not load request: ${
            requestError?.message ??
            "Not found"
          }`,
        );

        return;
      }

      const loadedRequest =
        requestData as TransportRequest;

      setRequest(
        loadedRequest,
      );

      // ========================================
      // DRIVERS
      // ========================================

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
          "is_active",
          true,
        )
        .order(
          "full_name",
          {
            ascending: true,
          },
        );

      if (driverError) {
        console.error(
          "Load drivers error:",
          driverError,
        );

        setErrorMessage(
          `Could not load drivers: ${driverError.message}`,
        );

        return;
      }

      const loadedDrivers =
        (driverData ??
          []) as Driver[];

      setDrivers(
        loadedDrivers,
      );

      // ========================================
      // VEHICLES
      // ========================================

      const driverIds =
        loadedDrivers.map(
          (driver) =>
            driver.id,
        );

      let loadedVehicles:
        Vehicle[] = [];

      if (
        driverIds.length > 0
      ) {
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
          .in(
            "driver_id",
            driverIds,
          )
          .eq(
            "is_active",
            true,
          )
          .eq(
            "is_default",
            true,
          );

        if (vehicleError) {
          console.error(
            "Load vehicles error:",
            vehicleError,
          );

          setErrorMessage(
            `Could not load vehicles: ${vehicleError.message}`,
          );

          return;
        }

        loadedVehicles =
          (vehicleData ??
            []) as Vehicle[];
      }

      setVehicles(
        loadedVehicles,
      );

      // ========================================
      // ASSIGNMENTS
      // ========================================

      const {
        data: assignmentData,
        error: assignmentError,
      } = await supabase
        .from(
          "request_driver_assignments",
        )
        .select(`
          id,
          driver_id,
          vehicle_id,
          assignment_order,
          status,
          assigned_at,
          responded_at,
          response_note
        `)
        .eq(
          "request_id",
          requestId,
        )
        .neq(
          "status",
          "removed",
        )
        .order(
          "assignment_order",
          {
            ascending: true,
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
          []) as DriverAssignment[];

      setAssignments(
        loadedAssignments,
      );

      setReplacementSelections(
        {},
      );

      if (
        loadedAssignments.length ===
          0 &&
        loadedRequest.status ===
          "accepted"
      ) {
        const count =
          Number(
            loadedRequest
              .required_driver_count,
          );

        setSelectedDrivers(
          Array.from(
            {
              length:
                Math.max(
                  1,
                  count,
                ),
            },
            () => "",
          ),
        );
      } else {
        setSelectedDrivers(
          [],
        );
      }
    } catch (error) {
      console.error(
        "Load assignment page error:",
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
    void loadPage();
  }, [requestId]);

  // ==========================================
  // LOOKUP MAPS
  // ==========================================

  const driverById =
    useMemo(() => {
      return new Map(
        drivers.map(
          (driver) => [
            driver.id,
            driver,
          ],
        ),
      );
    }, [drivers]);

  const vehicleByDriverId =
    useMemo(() => {
      return new Map(
        vehicles.map(
          (vehicle) => [
            vehicle.driver_id,
            vehicle,
          ],
        ),
      );
    }, [vehicles]);

  const vehicleById =
    useMemo(() => {
      return new Map(
        vehicles.map(
          (vehicle) => [
            vehicle.id,
            vehicle,
          ],
        ),
      );
    }, [vehicles]);

  const assignedDriverIds =
    useMemo(() => {
      return new Set(
        assignments.map(
          (assignment) =>
            assignment.driver_id,
        ),
      );
    }, [assignments]);

  const selectedDriverIds =
    useMemo(() => {
      return new Set(
        selectedDrivers.filter(
          Boolean,
        ),
      );
    }, [selectedDrivers]);

  // ==========================================
  // AVAILABILITY
  // ==========================================

  const availableDrivers =
    useMemo(() => {
      return drivers.filter(
        (driver) =>
          driver.availability_status ===
          "available",
      );
    }, [drivers]);

  const garageDrivers =
    useMemo(() => {
      return drivers.filter(
        (driver) =>
          driver.availability_status ===
          "garage",
      );
    }, [drivers]);

  const availableDriversWithVehicle =
    useMemo(() => {
      return availableDrivers.filter(
        (driver) => {
          const vehicle =
            vehicleByDriverId.get(
              driver.id,
            );

          return (
            !!vehicle &&
            Number(
              vehicle.seats ??
                0,
            ) > 0
          );
        },
      );
    }, [
      availableDrivers,
      vehicleByDriverId,
    ]);

  // ==========================================
  // CAPACITY
  // ==========================================

  const selectedCapacity =
    useMemo(() => {
      return selectedDrivers.reduce(
        (
          total,
          driverId,
        ) => {
          if (!driverId) {
            return total;
          }

          const vehicle =
            vehicleByDriverId.get(
              driverId,
            );

          return (
            total +
            Number(
              vehicle?.seats ??
                0,
            )
          );
        },
        0,
      );
    }, [
      selectedDrivers,
      vehicleByDriverId,
    ]);

  const selectedCount =
    selectedDrivers.filter(
      Boolean,
    ).length;

  const capacityMissing =
    request
      ? Math.max(
          0,
          request.passenger_count -
            selectedCapacity,
        )
      : 0;

  const enoughCapacity =
    request
      ? selectedCapacity >=
        request.passenger_count
      : false;

  // ==========================================
  // HELPERS
  // ==========================================

  function getDriverLabel(
    driver: Driver,
  ) {
    const vehicle =
      vehicleByDriverId.get(
        driver.id,
      );

    let label =
      driver.full_name;

    if (vehicle) {
      label +=
        ` | ${
          vehicle.brand_model ??
          "Vehicle"
        }`;

      label +=
        ` | ${
          vehicle.seats ??
          "-"
        }`;
    } else {
      label +=
        " | No vehicle set";
    }

    if (
      driver.availability_status ===
      "garage"
    ) {
      label +=
        " | GARAGE";
    }

    return label;
  }

  function changeDriver(
    index: number,
    driverId: string,
  ) {
    setSelectedDrivers(
      (current) => {
        const next =
          [...current];

        next[index] =
          driverId;

        return next;
      },
    );
  }

  // ==========================================
  // INITIAL ASSIGNMENT
  // ==========================================

  async function handleAssign(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    if (!request) {
      setErrorMessage(
        "Request could not be loaded.",
      );

      return;
    }

    if (
      selectedDrivers.some(
        (driverId) =>
          !driverId,
      )
    ) {
      setErrorMessage(
        "Please select every required driver.",
      );

      return;
    }

    if (
      new Set(
        selectedDrivers,
      ).size !==
      selectedDrivers.length
    ) {
      setErrorMessage(
        "The same driver cannot be selected more than once.",
      );

      return;
    }

    for (
      const driverId of
        selectedDrivers
    ) {
      const driver =
        driverById.get(
          driverId,
        );

      if (!driver) {
        setErrorMessage(
          "Selected driver could not be found.",
        );

        return;
      }

      if (
        driver.availability_status !==
        "available"
      ) {
        setErrorMessage(
          `${driver.full_name} is currently in GARAGE.`,
        );

        return;
      }

      const vehicle =
        vehicleByDriverId.get(
          driverId,
        );

      if (!vehicle) {
        setErrorMessage(
          `${driver.full_name} has no vehicle configured.`,
        );

        return;
      }

      if (
        Number(
          vehicle.seats ??
            0,
        ) < 1
      ) {
        setErrorMessage(
          `${driver.full_name} has invalid passenger capacity.`,
        );

        return;
      }
    }

    let confirmationMessage =
      `Assign ${selectedDrivers.length} driver(s) to Request #${request.request_number}?`;

    if (!enoughCapacity) {
      confirmationMessage +=
        `\n\nWARNING`;

      confirmationMessage +=
        `\nArtist members: ${request.passenger_count}`;

      confirmationMessage +=
        `\nSelected passenger capacity: ${selectedCapacity}`;

      confirmationMessage +=
        `\nMissing: ${capacityMissing} seat(s).`;

      confirmationMessage +=
        "\n\nContinue anyway?";
    }

    const confirmed =
      window.confirm(
        confirmationMessage,
      );

    if (!confirmed) {
      return;
    }

    setAssigning(
      true,
    );

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          "assign-drivers",
          {
            body: {
              request_id:
                request.id,

              driver_ids:
                selectedDrivers,
            },
          },
        );

      if (error) {
        console.error(
          "Assign drivers function error:",
          error,
        );

        setErrorMessage(
          "Could not assign drivers.",
        );

        return;
      }

      const response =
        data as FunctionResponse;

      if (response.error) {
        setErrorMessage(
          response.error,
        );

        return;
      }

      if (!response.success) {
        setErrorMessage(
          "Driver assignment failed.",
        );

        return;
      }

      setSuccessMessage(
        `Drivers assigned successfully. Total passenger capacity: ${
          response.total_capacity ??
          selectedCapacity
        }.`,
      );

      await loadPage();
    } catch (error) {
      console.error(
        "Assign drivers error:",
        error,
      );

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setAssigning(
        false,
      );
    }
  }

  // ==========================================
  // REPLACE DRIVER
  // ==========================================

  async function handleReplace(
    assignment: DriverAssignment,
  ) {
    setErrorMessage("");
    setSuccessMessage("");

    const newDriverId =
      replacementSelections[
        assignment.id
      ];

    if (!newDriverId) {
      setErrorMessage(
        "Select a replacement driver.",
      );

      return;
    }

    const driver =
      driverById.get(
        newDriverId,
      );

    if (!driver) {
      setErrorMessage(
        "Replacement driver could not be found.",
      );

      return;
    }

    if (
      driver.availability_status !==
      "available"
    ) {
      setErrorMessage(
        `${driver.full_name} is currently in GARAGE.`,
      );

      return;
    }

    const vehicle =
      vehicleByDriverId.get(
        newDriverId,
      );

    if (!vehicle) {
      setErrorMessage(
        `${driver.full_name} has no vehicle configured.`,
      );

      return;
    }

    const confirmed =
      window.confirm(
        `Replace Driver ${assignment.assignment_order} with:\n\n` +
          `${driver.full_name}\n` +
          `${vehicle.brand_model ?? "Vehicle"}\n` +
          `${vehicle.seats ?? "-"} passenger seats?`,
      );

    if (!confirmed) {
      return;
    }

    setReplacingAssignment(
      assignment.id,
    );

    try {
      const {
        data,
        error,
      } =
        await supabase.functions.invoke(
          "replace-driver",
          {
            body: {
              assignment_id:
                assignment.id,

              new_driver_id:
                newDriverId,
            },
          },
        );

      if (error) {
        console.error(
          "Replace driver function error:",
          error,
        );

        setErrorMessage(
          "Could not replace driver.",
        );

        return;
      }

      const response =
        data as FunctionResponse;

      if (response.error) {
        setErrorMessage(
          response.error,
        );

        return;
      }

      if (!response.success) {
        setErrorMessage(
          "Replacement failed.",
        );

        return;
      }

      setSuccessMessage(
        "Replacement driver assigned successfully.",
      );

      await loadPage();
    } catch (error) {
      console.error(
        "Replace driver error:",
        error,
      );

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setReplacingAssignment(
        null,
      );
    }
  }

  // ==========================================
  // LOADING
  // ==========================================

  if (loading) {
    return (
      <DashboardLayout
        role="Coordinator"
        title="Driver Assignment"
      >
        <div className="card">
          Loading request...
        </div>
      </DashboardLayout>
    );
  }

  if (!request) {
    return (
      <DashboardLayout
        role="Coordinator"
        title="Driver Assignment"
      >
        <div className="card">
          {errorMessage ||
            "Request not found."}

          <div
            style={{
              marginTop:
                "20px",
            }}
          >
            <Link
              to="/coordinator"
              className="secondary-button"
            >
              Back
            </Link>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  // ==========================================
  // UI
  // ==========================================

  return (
    <DashboardLayout
      role="Coordinator"
      title={`Request #${request.request_number}`}
    >
      <div className="page-heading">
        <div>
          <h2>
            Driver Assignment
          </h2>

          <p
            style={{
              color: "#6b7280",
              marginTop: "4px",
            }}
          >
            {request.artist_name}
          </p>
        </div>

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
              void loadPage();
            }}
          >
            Refresh
          </button>

          <Link
            to="/coordinator"
            className="secondary-button"
          >
            Back
          </Link>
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

      {/* ====================================
          TRANSPORT DETAILS
      ==================================== */}

      <div className="card">
        <div className="card-header">
          <h2>
            Transport Details
          </h2>

          <span
            className={getRequestStatusClass(
              request.status,
            )}
          >
            {request.status}
          </span>
        </div>

        <div className="request-detail-grid">
          <div>
            <span className="detail-label">
              Artist
            </span>

            <strong>
              {request.artist_name}
            </strong>
          </div>

          <div>
            <span className="detail-label">
              Pickup
            </span>

            <strong>
              {formatPickup(
                request.pickup_at,
                request.timezone,
              )}
            </strong>
          </div>

          <div>
            <span className="detail-label">
              Members
            </span>

            <strong>
              {
                request.passenger_count
              }
            </strong>
          </div>

          <div>
            <span className="detail-label">
              Required Drivers
            </span>

            <strong>
              {
                request.required_driver_count
              }
            </strong>
          </div>

          <div>
            <span className="detail-label">
              From
            </span>

            <strong>
              {
                request.pickup_location
              }
            </strong>
          </div>

          <div>
            <span className="detail-label">
              To
            </span>

            <strong>
              {
                request.destination_location
              }
            </strong>
          </div>

          <div>
            <span className="detail-label">
              Angel
            </span>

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

          <div>
            <span className="detail-label">
              Transport Type
            </span>

            <strong
              style={{
                textTransform:
                  "capitalize",
              }}
            >
              {
                request.transport_type
              }
            </strong>
          </div>
        </div>

        {request.notes && (
          <div
            style={{
              marginTop:
                "20px",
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
      </div>

      {/* ====================================
          DRIVER STATUS SUMMARY
      ==================================== */}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">
            Available Drivers
          </div>

          <div className="stat-value">
            {
              availableDrivers.length
            }
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Garage
          </div>

          <div className="stat-value">
            {
              garageDrivers.length
            }
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">
            Available + Vehicle
          </div>

          <div className="stat-value">
            {
              availableDriversWithVehicle.length
            }
          </div>
        </div>
      </div>

      {/* ====================================
          EXISTING ASSIGNMENTS
      ==================================== */}

      {assignments.length >
        0 && (
        <div className="card">
          <div className="card-header">
            <h2>
              Assigned Drivers
            </h2>
          </div>

          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>
                    Position
                  </th>

                  <th>
                    Driver
                  </th>

                  <th>
                    Availability
                  </th>

                  <th>
                    Vehicle
                  </th>

                  <th>
                    Seats
                  </th>

                  <th>
                    Plate
                  </th>

                  <th>
                    Assignment
                  </th>

                  <th>
                    Response
                  </th>

                  <th>
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {assignments.map(
                  (
                    assignment,
                  ) => {
                    const driver =
                      driverById.get(
                        assignment.driver_id,
                      );

                    const vehicle =
                      assignment.vehicle_id
                        ? vehicleById.get(
                            assignment.vehicle_id,
                          )
                        : vehicleByDriverId.get(
                            assignment.driver_id,
                          );

                    const availableReplacements =
                      availableDriversWithVehicle.filter(
                        (
                          candidate,
                        ) =>
                          candidate.id !==
                            assignment.driver_id &&
                          !assignedDriverIds.has(
                            candidate.id,
                          ),
                      );

                    const isReplacing =
                      replacingAssignment ===
                      assignment.id;

                    return (
                      <tr
                        key={
                          assignment.id
                        }
                      >
                        <td>
                          Driver{" "}
                          {
                            assignment.assignment_order
                          }
                        </td>

                        <td>
                          <strong>
                            {driver
                              ?.full_name ??
                              "Unknown"}
                          </strong>

                          {driver?.phone && (
                            <>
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
                                  driver.phone
                                }
                              </span>
                            </>
                          )}
                        </td>

                        <td>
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
                        </td>

                        <td>
                          <strong>
                            {vehicle
                              ?.brand_model ??
                              "No vehicle"}
                          </strong>
                        </td>

                        <td>
                          {vehicle
                            ?.seats ??
                            "-"}
                        </td>

                        <td>
                          {vehicle
                            ?.registration_number ??
                            "-"}
                        </td>

                        <td>
                          <span
                            className={getAssignmentStatusClass(
                              assignment.status,
                            )}
                          >
                            {
                              assignment.status
                            }
                          </span>
                        </td>

                        <td>
                          {
                            assignment.response_note ??
                            "-"
                          }
                        </td>

                        <td>
                          {assignment.status ===
                          "declined" ? (
                            <div
                              style={{
                                display:
                                  "flex",
                                flexDirection:
                                  "column",
                                gap:
                                  "8px",
                                minWidth:
                                  "280px",
                              }}
                            >
                              <select
                                className="form-control"
                                value={
                                  replacementSelections[
                                    assignment.id
                                  ] ??
                                  ""
                                }
                                onChange={(
                                  event,
                                ) => {
                                  setReplacementSelections(
                                    (
                                      current,
                                    ) => ({
                                      ...current,

                                      [assignment.id]:
                                        event
                                          .target
                                          .value,
                                    }),
                                  );
                                }}
                                disabled={
                                  isReplacing
                                }
                              >
                                <option value="">
                                  Select replacement
                                </option>

                                {availableReplacements.map(
                                  (
                                    candidate,
                                  ) => (
                                    <option
                                      key={
                                        candidate.id
                                      }
                                      value={
                                        candidate.id
                                      }
                                    >
                                      {getDriverLabel(
                                        candidate,
                                      )}
                                    </option>
                                  ),
                                )}
                              </select>

                              <button
                                type="button"
                                className="primary-button"
                                disabled={
                                  isReplacing ||
                                  !replacementSelections[
                                    assignment.id
                                  ]
                                }
                                onClick={() => {
                                  void handleReplace(
                                    assignment,
                                  );
                                }}
                              >
                                {isReplacing
                                  ? "Replacing..."
                                  : "Replace Driver"}
                              </button>
                            </div>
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
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ====================================
          INITIAL DRIVER SELECTION
      ==================================== */}

      {request.status ===
        "accepted" &&
        assignments.length ===
          0 && (
          <>
            <div className="card">
              <div className="card-header">
                <h2>
                  Select Drivers
                </h2>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fit, minmax(180px, 1fr))",
                  gap: "14px",
                  marginBottom:
                    "24px",
                }}
              >
                <div className="stat-card">
                  <div className="stat-label">
                    Artist Members
                  </div>

                  <div className="stat-value">
                    {
                      request.passenger_count
                    }
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-label">
                    Drivers Selected
                  </div>

                  <div className="stat-value">
                    {selectedCount}
                    {" / "}
                    {
                      request.required_driver_count
                    }
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-label">
                    Passenger Capacity
                  </div>

                  <div className="stat-value">
                    {
                      selectedCapacity
                    }
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-label">
                    Capacity Status
                  </div>

                  <div
                    style={{
                      marginTop:
                        "8px",
                    }}
                  >
                    {enoughCapacity ? (
                      <span className="status status-ready">
                        Enough
                      </span>
                    ) : (
                      <span className="status status-declined">
                        Missing{" "}
                        {
                          capacityMissing
                        }
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {availableDriversWithVehicle.length <
                request.required_driver_count && (
                <div className="login-error">
                  This request requires{" "}
                  {
                    request.required_driver_count
                  }{" "}
                  drivers, but only{" "}
                  {
                    availableDriversWithVehicle.length
                  }{" "}
                  drivers are AVAILABLE
                  and have valid vehicle
                  information.
                </div>
              )}

              <form
                onSubmit={
                  handleAssign
                }
              >
                <div className="driver-selection-grid">
                  {selectedDrivers.map(
                    (
                      selectedDriverId,
                      index,
                    ) => (
                      <div
                        className="form-group"
                        key={index}
                      >
                        <label>
                          Driver{" "}
                          {index + 1}
                        </label>

                        <select
                          className="form-control"
                          value={
                            selectedDriverId
                          }
                          onChange={(
                            event,
                          ) =>
                            changeDriver(
                              index,
                              event
                                .target
                                .value,
                            )
                          }
                          disabled={
                            assigning
                          }
                          required
                        >
                          <option value="">
                            Select a driver
                          </option>

                          {drivers.map(
                            (
                              driver,
                            ) => {
                              const vehicle =
                                vehicleByDriverId.get(
                                  driver.id,
                                );

                              const hasVehicle =
                                !!vehicle &&
                                Number(
                                  vehicle.seats ??
                                    0,
                                ) >
                                  0;

                              const isGarage =
                                driver.availability_status ===
                                "garage";

                              const selectedElsewhere =
                                selectedDriverIds.has(
                                  driver.id,
                                ) &&
                                selectedDriverId !==
                                  driver.id;

                              return (
                                <option
                                  key={
                                    driver.id
                                  }
                                  value={
                                    driver.id
                                  }
                                  disabled={
                                    !hasVehicle ||
                                    isGarage ||
                                    selectedElsewhere
                                  }
                                >
                                  {getDriverLabel(
                                    driver,
                                  )}
                                </option>
                              );
                            },
                          )}
                        </select>

                        {selectedDriverId &&
                          (() => {
                            const selectedDriver =
                              driverById.get(
                                selectedDriverId,
                              );

                            const selectedVehicle =
                              vehicleByDriverId.get(
                                selectedDriverId,
                              );

                            if (
                              !selectedDriver ||
                              !selectedVehicle
                            ) {
                              return null;
                            }

                            return (
                              <div
                                style={{
                                  marginTop:
                                    "8px",
                                  color:
                                    "#6b7280",
                                  fontSize:
                                    "13px",
                                }}
                              >
                                {
                                  selectedVehicle.vehicle_type
                                    ?.toUpperCase() ??
                                  "VEHICLE"
                                }

                                {" · "}

                                {
                                  selectedVehicle.registration_number
                                }

                                {selectedVehicle.color
                                  ? ` · ${selectedVehicle.color}`
                                  : ""}

                                {" · "}

                                <strong>
                                  AVAILABLE
                                </strong>
                              </div>
                            );
                          })()}
                      </div>
                    ),
                  )}
                </div>

                {!enoughCapacity &&
                  selectedCount ===
                    request.required_driver_count && (
                    <div
                      className="credential-warning"
                      style={{
                        marginTop:
                          "20px",
                      }}
                    >
                      Passenger capacity is
                      lower than the number
                      of artist members.

                      {" "}

                      Required:{" "}
                      {
                        request.passenger_count
                      }.

                      {" "}

                      Selected capacity:{" "}
                      {
                        selectedCapacity
                      }.

                      {" "}

                      Missing:{" "}
                      {
                        capacityMissing
                      }{" "}
                      seat(s).
                    </div>
                  )}

                <div
                  style={{
                    marginTop:
                      "20px",
                  }}
                >
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={
                      assigning ||
                      availableDriversWithVehicle.length <
                        selectedDrivers.length
                    }
                  >
                    {assigning
                      ? "Assigning..."
                      : `Assign ${selectedDrivers.length} Drivers`}
                  </button>
                </div>
              </form>
            </div>

            {/* ====================================
                GARAGE DRIVERS
            ==================================== */}

            {garageDrivers.length >
              0 && (
              <div className="card">
                <div className="card-header">
                  <h2>
                    Garage Drivers
                  </h2>

                  <span className="status status-declined">
                    {
                      garageDrivers.length
                    }{" "}
                    GARAGE
                  </span>
                </div>

                <div
                  style={{
                    display:
                      "grid",
                    gap: "12px",
                  }}
                >
                  {garageDrivers.map(
                    (driver) => {
                      const vehicle =
                        vehicleByDriverId.get(
                          driver.id,
                        );

                      return (
                        <div
                          key={
                            driver.id
                          }
                          style={{
                            display:
                              "flex",
                            justifyContent:
                              "space-between",
                            alignItems:
                              "center",
                            gap:
                              "15px",
                            padding:
                              "12px 0",
                            borderBottom:
                              "1px solid #e5e7eb",
                          }}
                        >
                          <div>
                            <strong>
                              {
                                driver.full_name
                              }
                            </strong>

                            <div
                              style={{
                                marginTop:
                                  "4px",
                                color:
                                  "#6b7280",
                              }}
                            >
                              {vehicle
                                ? `${
                                    vehicle.brand_model ??
                                    "Vehicle"
                                  } | ${
                                    vehicle.seats ??
                                    "-"
                                  } passenger seats | ${
                                    vehicle.registration_number
                                  }`
                                : "No vehicle configured"}
                            </div>
                          </div>

                          <span className="status status-declined">
                            GARAGE
                          </span>
                        </div>
                      );
                    },
                  )}
                </div>

                <div
                  style={{
                    marginTop:
                      "16px",
                    color:
                      "#6b7280",
                    fontSize:
                      "13px",
                  }}
                >
                  Drivers in Garage cannot
                  receive new transport
                  assignments. Existing
                  assignments are not
                  affected.
                </div>
              </div>
            )}

            {/* ====================================
                DRIVERS WITHOUT VEHICLE
            ==================================== */}

            {availableDrivers.some(
              (driver) =>
                !vehicleByDriverId.has(
                  driver.id,
                ),
            ) && (
              <div className="card">
                <div className="card-header">
                  <h2>
                    Drivers Missing Vehicle Information
                  </h2>
                </div>

                <div
                  style={{
                    display:
                      "grid",
                    gap: "10px",
                  }}
                >
                  {availableDrivers
                    .filter(
                      (driver) =>
                        !vehicleByDriverId.has(
                          driver.id,
                        ),
                    )
                    .map(
                      (driver) => (
                        <div
                          key={
                            driver.id
                          }
                        >
                          <strong>
                            {
                              driver.full_name
                            }
                          </strong>

                          {" — "}

                          AVAILABLE, but no
                          vehicle configured
                        </div>
                      ),
                    )}
                </div>
              </div>
            )}
          </>
        )}
    </DashboardLayout>
  );
}

export default CoordinatorAssignDriversPage;
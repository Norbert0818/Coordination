import {
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  Link,
} from "react-router";

import { useAuth } from "../../auth/AuthContext";
import DashboardLayout from "../../layouts/DashboardLayout";
import { supabase } from "../../lib/supabase";

type VehicleType =
  | "car"
  | "suv"
  | "van"
  | "minibus"
  | "other";

type Driver = {
  id: string;
  profile_id: string | null;
  full_name: string;
  phone: string | null;
  is_active: boolean;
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

  notes:
    | string
    | null;
};

function MyVehiclePage() {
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
    vehicleType,
    setVehicleType,
  ] =
    useState<VehicleType>(
      "van",
    );

  const [
    model,
    setModel,
  ] = useState("");

  const [
    seats,
    setSeats,
  ] = useState("");

  const [
    registrationNumber,
    setRegistrationNumber,
  ] = useState("");

  const [
    color,
    setColor,
  ] = useState("");

  const [
    notes,
    setNotes,
  ] = useState("");

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  async function loadVehicle() {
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
          is_active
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
          "Load driver error:",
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
      // DEFAULT VEHICLE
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
          is_default,
          notes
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

      if (!vehicleData) {
        setVehicle(null);

        return;
      }

      const loadedVehicle =
        vehicleData as Vehicle;

      setVehicle(
        loadedVehicle,
      );

      setModel(
        loadedVehicle.brand_model ??
          "",
      );

      const loadedType =
        loadedVehicle.vehicle_type;

      if (
        loadedType === "car" ||
        loadedType === "suv" ||
        loadedType === "van" ||
        loadedType === "minibus" ||
        loadedType === "other"
      ) {
        setVehicleType(
          loadedType,
        );
      } else {
        setVehicleType(
          "other",
        );
      }

      setSeats(
        loadedVehicle.seats
          ? String(
              loadedVehicle.seats,
            )
          : "",
      );

      setRegistrationNumber(
        loadedVehicle.registration_number ??
          "",
      );

      setColor(
        loadedVehicle.color ??
          "",
      );

      setNotes(
        loadedVehicle.notes ??
          "",
      );
    } catch (error) {
      console.error(
        "Load My Vehicle error:",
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
    void loadVehicle();
  }, [profile?.id]);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    if (!driver) {
      setErrorMessage(
        "Driver profile could not be loaded.",
      );

      return;
    }

    if (!model.trim()) {
      setErrorMessage(
        "Vehicle model is required.",
      );

      return;
    }

    const passengerSeats =
      Number(seats);

    if (
      !Number.isInteger(
        passengerSeats,
      ) ||
      passengerSeats < 1
    ) {
      setErrorMessage(
        "Passenger seats must be at least 1.",
      );

      return;
    }

    if (
      !registrationNumber.trim()
    ) {
      setErrorMessage(
        "License plate is required.",
      );

      return;
    }

    const cleanRegistration =
      registrationNumber
        .trim()
        .toUpperCase();

    setSaving(true);

    try {
      if (vehicle) {
        // =====================================
        // UPDATE
        // =====================================

        const {
          data,
          error,
        } = await supabase
          .from("vehicles")
          .update({
            vehicle_type:
              vehicleType,

            brand_model:
              model.trim(),

            seats:
              passengerSeats,

            registration_number:
              cleanRegistration,

            color:
              color.trim() ||
              null,

            notes:
              notes.trim() ||
              null,

            is_active:
              true,

            is_default:
              true,
          })
          .eq(
            "id",
            vehicle.id,
          )
          .select(`
            id,
            driver_id,
            registration_number,
            brand_model,
            vehicle_type,
            seats,
            color,
            is_active,
            is_default,
            notes
          `)
          .single();

        if (error) {
          console.error(
            "Update vehicle error:",
            error,
          );

          setErrorMessage(
            `Could not save vehicle: ${error.message}`,
          );

          return;
        }

        setVehicle(
          data as Vehicle,
        );
      } else {
        // =====================================
        // CREATE
        // =====================================

        const {
          data,
          error,
        } = await supabase
          .from("vehicles")
          .insert({
            driver_id:
              driver.id,

            vehicle_type:
              vehicleType,

            brand_model:
              model.trim(),

            seats:
              passengerSeats,

            registration_number:
              cleanRegistration,

            color:
              color.trim() ||
              null,

            notes:
              notes.trim() ||
              null,

            is_active:
              true,

            is_default:
              true,
          })
          .select(`
            id,
            driver_id,
            registration_number,
            brand_model,
            vehicle_type,
            seats,
            color,
            is_active,
            is_default,
            notes
          `)
          .single();

        if (error) {
          console.error(
            "Create vehicle error:",
            error,
          );

          setErrorMessage(
            `Could not create vehicle: ${error.message}`,
          );

          return;
        }

        setVehicle(
          data as Vehicle,
        );
      }

      setRegistrationNumber(
        cleanRegistration,
      );

      setSuccessMessage(
        "Vehicle information saved successfully.",
      );
    } catch (error) {
      console.error(
        "Save vehicle error:",
        error,
      );

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <DashboardLayout
        role="Driver"
        title="My Vehicle"
      >
        <div className="card">
          Loading vehicle...
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      role="Driver"
      title="My Vehicle"
    >
      <div className="page-heading">
        <div>
          <h2>
            My Vehicle
          </h2>

          <p
            style={{
              color: "#6b7280",
              marginTop: "4px",
            }}
          >
            This information will be
            visible to coordinators
            when they assign drivers.
          </p>
        </div>

        <Link
          to="/driver"
          className="secondary-button"
        >
          Back
        </Link>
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

      {/* PREVIEW */}

      <div className="card">
        <div className="card-header">
          <h2>
            Coordinator Preview
          </h2>
        </div>

        <div
          style={{
            fontSize: "20px",
            fontWeight: 700,
          }}
        >
          {driver?.full_name ??
            profile?.full_name}
          {" | "}
          {model.trim() ||
            "Vehicle"}
          {" | "}
          {seats || "-"}
        </div>

        <div
          style={{
            marginTop: "8px",
            color: "#6b7280",
          }}
        >
          This is approximately how
          your vehicle will appear
          when a coordinator selects
          a driver.
        </div>
      </div>

      {/* FORM */}

      <div className="card">
        <div className="card-header">
          <h2>
            Vehicle Information
          </h2>
        </div>

        <form
          onSubmit={
            handleSubmit
          }
        >
          <div className="form-grid">
            <div className="form-group">
              <label>
                Vehicle Category
              </label>

              <select
                className="form-control"
                value={
                  vehicleType
                }
                onChange={(event) =>
                  setVehicleType(
                    event.target
                      .value as VehicleType,
                  )
                }
                disabled={saving}
              >
                <option value="car">
                  Car
                </option>

                <option value="suv">
                  SUV
                </option>

                <option value="van">
                  Van
                </option>

                <option value="minibus">
                  Minibus
                </option>

                <option value="other">
                  Other
                </option>
              </select>
            </div>

            <div className="form-group">
              <label>
                Vehicle Model
              </label>

              <input
                className="form-control"
                value={model}
                onChange={(event) =>
                  setModel(
                    event.target
                      .value,
                  )
                }
                placeholder="V-Class, Vito, Transit, XC90..."
                disabled={saving}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Passenger Seats
              </label>

              <input
                className="form-control"
                type="number"
                min="1"
                step="1"
                value={seats}
                onChange={(event) =>
                  setSeats(
                    event.target
                      .value,
                  )
                }
                placeholder="6"
                disabled={saving}
                required
              />

              <div
                style={{
                  marginTop: "6px",
                  color: "#6b7280",
                  fontSize: "12px",
                }}
              >
                Do not count the
                driver. Enter only
                passenger capacity.
              </div>
            </div>

            <div className="form-group">
              <label>
                License Plate
              </label>

              <input
                className="form-control"
                value={
                  registrationNumber
                }
                onChange={(event) =>
                  setRegistrationNumber(
                    event.target
                      .value
                      .toUpperCase(),
                  )
                }
                placeholder="B 187 EWA"
                disabled={saving}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Color
              </label>

              <input
                className="form-control"
                value={color}
                onChange={(event) =>
                  setColor(
                    event.target
                      .value,
                  )
                }
                placeholder="Black"
                disabled={saving}
              />
            </div>

            <div className="form-group full-row">
              <label>
                Vehicle Notes
              </label>

              <textarea
                className="form-control"
                value={notes}
                onChange={(event) =>
                  setNotes(
                    event.target
                      .value,
                  )
                }
                placeholder="Large luggage space, child seat available, etc."
                disabled={saving}
              />
            </div>

            <div className="full-row">
              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : vehicle
                    ? "Save Changes"
                    : "Save Vehicle"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}

export default MyVehiclePage;
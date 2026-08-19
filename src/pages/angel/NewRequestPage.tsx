import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import { useNavigate } from "react-router";

import { useAuth } from "../../auth/AuthContext";
import DashboardLayout from "../../layouts/DashboardLayout";
import { supabase } from "../../lib/supabase";

type TransportType =
  | "internal"
  | "external";

type AngelContact = {
  full_name: string;
  phone: string | null;
};

const COMMON_TIME_ZONES = [
  "Europe/Bucharest",
  "Europe/Budapest",
  "Europe/Zagreb",
  "Europe/London",
  "Europe/Paris",
  "UTC",
];

function getDayName(
  date: string,
): string {
  if (!date) {
    return "";
  }

  return new Intl.DateTimeFormat(
    "en-US",
    {
      weekday: "long",
      timeZone: "UTC",
    },
  ).format(
    new Date(`${date}T00:00:00Z`),
  );
}

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function getZonedParts(
  date: Date,
  timeZone: string,
): ZonedParts {
  const formatter =
    new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      },
    );

  const parts =
    formatter.formatToParts(date);

  function value(
    type: Intl.DateTimeFormatPartTypes,
  ) {
    const part = parts.find(
      (item) =>
        item.type === type,
    );

    return Number(
      part?.value ?? 0,
    );
  }

  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  };
}

function localDateTimeToIso(
  dateString: string,
  timeString: string,
  timeZone: string,
): string {
  const [
    year,
    month,
    day,
  ] = dateString
    .split("-")
    .map(Number);

  const [
    hour,
    minute,
  ] = timeString
    .split(":")
    .map(Number);

  if (
    !year ||
    !month ||
    !day ||
    Number.isNaN(hour) ||
    Number.isNaN(minute)
  ) {
    throw new Error(
      "Invalid date or time.",
    );
  }

  const desiredAsUtc =
    Date.UTC(
      year,
      month - 1,
      day,
      hour,
      minute,
      0,
    );

  let candidate =
    desiredAsUtc;

  for (
    let attempt = 0;
    attempt < 3;
    attempt++
  ) {
    const zoned =
      getZonedParts(
        new Date(candidate),
        timeZone,
      );

    const representedAsUtc =
      Date.UTC(
        zoned.year,
        zoned.month - 1,
        zoned.day,
        zoned.hour,
        zoned.minute,
        zoned.second,
      );

    const difference =
      representedAsUtc -
      desiredAsUtc;

    if (difference === 0) {
      break;
    }

    candidate -= difference;
  }

  const finalParts =
    getZonedParts(
      new Date(candidate),
      timeZone,
    );

  if (
    finalParts.year !== year ||
    finalParts.month !== month ||
    finalParts.day !== day ||
    finalParts.hour !== hour ||
    finalParts.minute !== minute
  ) {
    throw new Error(
      "This time does not exist in the selected timezone.",
    );
  }

  return new Date(
    candidate,
  ).toISOString();
}

function NewRequestPage() {
  const navigate =
    useNavigate();

  const {
    profile,
  } = useAuth();

  const browserTimeZone =
    useMemo(
      () =>
        Intl.DateTimeFormat()
          .resolvedOptions()
          .timeZone ||
        "Europe/Bucharest",
      [],
    );

  const [
    date,
    setDate,
  ] = useState("");

  const [
    pickupTime,
    setPickupTime,
  ] = useState("");

  const [
    artistName,
    setArtistName,
  ] = useState("");

  const [
    transportType,
    setTransportType,
  ] =
    useState<TransportType>(
      "internal",
    );

  const [
    passengerCount,
    setPassengerCount,
  ] = useState("1");

  const [
    pickupLocation,
    setPickupLocation,
  ] = useState("");

  const [
    destinationLocation,
    setDestinationLocation,
  ] = useState("");

  const [
    requiredDrivers,
    setRequiredDrivers,
  ] = useState("3");

  const [
    angelName,
    setAngelName,
  ] = useState("");

  const [
    angelPhone,
    setAngelPhone,
  ] = useState("");

  const [
    externalProviderName,
    setExternalProviderName,
  ] = useState("");

  const [
    externalProviderPhone,
    setExternalProviderPhone,
  ] = useState("");

  const [
    notes,
    setNotes,
  ] = useState("");

  const [
    timeZone,
    setTimeZone,
  ] = useState(
    browserTimeZone,
  );

  const [
    loading,
    setLoading,
  ] = useState(false);

  const [
    errorMessage,
    setErrorMessage,
  ] = useState("");

  const [
    successMessage,
    setSuccessMessage,
  ] = useState("");

  const timeZoneOptions =
    useMemo(
      () =>
        Array.from(
          new Set([
            browserTimeZone,
            ...COMMON_TIME_ZONES,
          ]),
        ),
      [browserTimeZone],
    );

  useEffect(() => {
    if (!profile?.id) {
      return;
    }

    async function loadAngelContact() {
      const {
        data,
        error,
      } = await supabase
        .from("profiles")
        .select(
          `
            full_name,
            phone
          `,
        )
        .eq(
          "id",
          profile!.id,
        )
        .single();

      if (error) {
        console.error(
          "Load Angel contact error:",
          error,
        );

        return;
      }

      const contact =
        data as AngelContact;

      setAngelName(
        contact.full_name,
      );

      setAngelPhone(
        contact.phone ?? "",
      );
    }

    void loadAngelContact();
  }, [profile?.id]);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setErrorMessage("");
    setSuccessMessage("");

    if (!profile) {
      setErrorMessage(
        "Account profile could not be loaded.",
      );

      return;
    }

    if (!date) {
      setErrorMessage(
        "Date is required.",
      );

      return;
    }

    if (!pickupTime) {
      setErrorMessage(
        "Pickup time is required.",
      );

      return;
    }

    if (!artistName.trim()) {
      setErrorMessage(
        "Artist name is required.",
      );

      return;
    }

    const passengers =
      Number(passengerCount);

    if (
      !Number.isInteger(
        passengers,
      ) ||
      passengers < 1
    ) {
      setErrorMessage(
        "Number of members must be at least 1.",
      );

      return;
    }

    const driverCount =
      Number(requiredDrivers);

    if (
      !Number.isInteger(
        driverCount,
      ) ||
      driverCount < 1
    ) {
      setErrorMessage(
        "Required drivers must be at least 1.",
      );

      return;
    }

    if (!pickupLocation.trim()) {
      setErrorMessage(
        "Pickup location is required.",
      );

      return;
    }

    if (
      !destinationLocation.trim()
    ) {
      setErrorMessage(
        "Destination is required.",
      );

      return;
    }

    if (!angelName.trim()) {
      setErrorMessage(
        "Angel contact name is required.",
      );

      return;
    }

    if (!angelPhone.trim()) {
      setErrorMessage(
        "Angel phone number is required.",
      );

      return;
    }

    let pickupAt: string;

    try {
      pickupAt =
        localDateTimeToIso(
          date,
          pickupTime,
          timeZone,
        );
    } catch (error) {
      console.error(
        "Date conversion error:",
        error,
      );

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Invalid pickup date.",
      );

      return;
    }

    setLoading(true);

    try {
      const {
        data,
        error,
      } = await supabase
        .from(
          "transport_requests",
        )
        .insert({
          artist_name:
            artistName.trim(),

          transport_type:
            transportType,

          passenger_count:
            passengers,

          pickup_at:
            pickupAt,

          timezone:
            timeZone,

          pickup_location:
            pickupLocation.trim(),

          destination_location:
            destinationLocation.trim(),

          angel_id:
            profile.id,

          angel_contact_name:
            angelName.trim(),

          angel_contact_phone:
            angelPhone.trim(),

          required_driver_count:
            driverCount,

          external_provider_name:
            transportType ===
              "external" &&
            externalProviderName.trim()
              ? externalProviderName.trim()
              : null,

          external_provider_phone:
            transportType ===
              "external" &&
            externalProviderPhone.trim()
              ? externalProviderPhone.trim()
              : null,

          notes:
            notes.trim() ||
            null,

          status:
            "submitted",

          created_by:
            profile.id,
        })
        .select(
          "request_number",
        )
        .single();

      if (error) {
        console.error(
          "Create request error:",
          error,
        );

        setErrorMessage(
          `Could not send request: ${error.message}`,
        );

        return;
      }

      setSuccessMessage(
        `Request #${data.request_number} sent successfully.`,
      );

      setTimeout(() => {
        navigate(
          "/angel",
          {
            replace: true,
          },
        );
      }, 900);
    } catch (error) {
      console.error(
        "Create request error:",
        error,
      );

      setErrorMessage(
        "An unexpected error occurred.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <DashboardLayout
      role="Angel"
      title="New Transport Request"
    >
      <div className="card">
        <div className="card-header">
          <h2>
            Transport Information
          </h2>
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

        <form
          onSubmit={
            handleSubmit
          }
        >
          <div className="form-grid">
            <div className="form-group">
              <label>
                Date
              </label>

              <input
                className="form-control"
                type="date"
                value={date}
                onChange={(event) =>
                  setDate(
                    event.target
                      .value,
                  )
                }
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Day
              </label>

              <input
                className="form-control"
                value={
                  getDayName(date)
                }
                disabled
                placeholder="Automatically calculated"
              />
            </div>

            <div className="form-group">
              <label>
                Artist Name
              </label>

              <input
                className="form-control"
                value={artistName}
                onChange={(event) =>
                  setArtistName(
                    event.target
                      .value,
                  )
                }
                placeholder="Artist name"
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Transport Type
              </label>

              <select
                className="form-control"
                value={
                  transportType
                }
                onChange={(event) =>
                  setTransportType(
                    event.target
                      .value as TransportType,
                  )
                }
                disabled={loading}
              >
                <option value="internal">
                  Internal
                </option>

                <option value="external">
                  External
                </option>
              </select>
            </div>

            <div className="form-group">
              <label>
                Number of Members
              </label>

              <input
                className="form-control"
                type="number"
                min="1"
                step="1"
                value={
                  passengerCount
                }
                onChange={(event) =>
                  setPassengerCount(
                    event.target
                      .value,
                  )
                }
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Required Drivers
              </label>

              <input
                className="form-control"
                type="number"
                min="1"
                step="1"
                value={
                  requiredDrivers
                }
                onChange={(event) =>
                  setRequiredDrivers(
                    event.target
                      .value,
                  )
                }
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Pickup Time
              </label>

              <input
                className="form-control"
                type="time"
                value={
                  pickupTime
                }
                onChange={(event) =>
                  setPickupTime(
                    event.target
                      .value,
                  )
                }
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Local Time Zone
              </label>

              <select
                className="form-control"
                value={
                  timeZone
                }
                onChange={(event) =>
                  setTimeZone(
                    event.target
                      .value,
                  )
                }
                disabled={loading}
              >
                {timeZoneOptions.map(
                  (zone) => (
                    <option
                      key={zone}
                      value={zone}
                    >
                      {zone}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div className="form-group">
              <label>
                From
              </label>

              <input
                className="form-control"
                value={
                  pickupLocation
                }
                onChange={(event) =>
                  setPickupLocation(
                    event.target
                      .value,
                  )
                }
                placeholder="Pickup location"
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label>
                To
              </label>

              <input
                className="form-control"
                value={
                  destinationLocation
                }
                onChange={(event) =>
                  setDestinationLocation(
                    event.target
                      .value,
                  )
                }
                placeholder="Destination"
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Angel Contact
              </label>

              <input
                className="form-control"
                value={
                  angelName
                }
                onChange={(event) =>
                  setAngelName(
                    event.target
                      .value,
                  )
                }
                placeholder="Contact name"
                disabled={loading}
                required
              />
            </div>

            <div className="form-group">
              <label>
                Angel Phone
              </label>

              <input
                className="form-control"
                type="tel"
                value={
                  angelPhone
                }
                onChange={(event) =>
                  setAngelPhone(
                    event.target
                      .value,
                  )
                }
                placeholder="+40..."
                disabled={loading}
                required
              />
            </div>

            {transportType ===
              "external" && (
              <>
                <div className="form-group">
                  <label>
                    External Provider
                  </label>

                  <input
                    className="form-control"
                    value={
                      externalProviderName
                    }
                    onChange={(event) =>
                      setExternalProviderName(
                        event.target
                          .value,
                      )
                    }
                    placeholder="Optional company/provider"
                    disabled={
                      loading
                    }
                  />
                </div>

                <div className="form-group">
                  <label>
                    Provider Phone
                  </label>

                  <input
                    className="form-control"
                    type="tel"
                    value={
                      externalProviderPhone
                    }
                    onChange={(event) =>
                      setExternalProviderPhone(
                        event.target
                          .value,
                      )
                    }
                    placeholder="Optional"
                    disabled={
                      loading
                    }
                  />
                </div>
              </>
            )}

            <div className="form-group full-row">
              <label>
                Notes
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
                placeholder="Luggage, vehicle requirements, special instructions..."
                disabled={loading}
              />
            </div>

            <div className="full-row">
              <button
                type="submit"
                className="primary-button"
                disabled={loading}
              >
                {loading
                  ? "Sending..."
                  : "Send Request"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}

export default NewRequestPage;
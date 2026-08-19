import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl =
  Deno.env.get("SUPABASE_URL")!;

const anonKey =
  Deno.env.get("SUPABASE_ANON_KEY")!;

const serviceRoleKey =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function jsonResponse(
  body: unknown,
  status = 200,
) {
  return new Response(
    JSON.stringify(body),
    {
      status,
      headers: {
        ...corsHeaders,
        "Content-Type":
          "application/json",
      },
    },
  );
}

Deno.serve(async (req) => {
  // ==========================================
  // CORS
  // ==========================================

  if (req.method === "OPTIONS") {
    return new Response(
      "ok",
      {
        headers: corsHeaders,
      },
    );
  }

  if (req.method !== "POST") {
    return jsonResponse(
      {
        error:
          "Method not allowed",
      },
      405,
    );
  }

  try {
    // ==========================================
    // AUTH HEADER
    // ==========================================

    const authHeader =
      req.headers.get(
        "Authorization",
      );

    if (
      !authHeader ||
      !authHeader.startsWith(
        "Bearer ",
      )
    ) {
      return jsonResponse(
        {
          error:
            "Unauthorized",
        },
        401,
      );
    }

    const token =
      authHeader.replace(
        "Bearer ",
        "",
      );

    // ==========================================
    // VERIFY LOGGED-IN USER
    // ==========================================

    const authClient =
      createClient(
        supabaseUrl,
        anonKey,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        },
      );

    const {
      data: userData,
      error: userError,
    } =
      await authClient.auth.getUser(
        token,
      );

    if (
      userError ||
      !userData.user
    ) {
      console.error(
        "ASSIGN DRIVERS AUTH ERROR:",
        userError,
      );

      return jsonResponse(
        {
          error:
            "Unauthorized",
        },
        401,
      );
    }

    // ==========================================
    // SERVICE ROLE CLIENT
    // ==========================================

    const adminClient =
      createClient(
        supabaseUrl,
        serviceRoleKey,
        {
          auth: {
            persistSession: false,
            autoRefreshToken: false,
          },
        },
      );

    // ==========================================
    // VERIFY COORDINATOR
    // ==========================================

    const {
      data: profile,
      error: profileError,
    } = await adminClient
      .from("profiles")
      .select(`
        id,
        role,
        is_active,
        must_change_password
      `)
      .eq(
        "id",
        userData.user.id,
      )
      .single();

    if (
      profileError ||
      !profile ||
      profile.role !==
        "coordinator" ||
      !profile.is_active ||
      profile.must_change_password
    ) {
      console.error(
        "ASSIGN DRIVERS COORDINATOR ERROR:",
        profileError,
      );

      return jsonResponse(
        {
          error:
            "Coordinator access required",
        },
        403,
      );
    }

    // ==========================================
    // INPUT
    // ==========================================

    const body =
      await req.json();

    const requestId =
      String(
        body.request_id ?? "",
      ).trim();

    const driverIds =
      Array.isArray(
        body.driver_ids,
      )
        ? body.driver_ids.map(
            (value: unknown) =>
              String(
                value,
              ).trim(),
          )
        : [];

    if (!requestId) {
      return jsonResponse(
        {
          error:
            "Request ID is required",
        },
        400,
      );
    }

    if (
      driverIds.length === 0
    ) {
      return jsonResponse(
        {
          error:
            "At least one driver is required",
        },
        400,
      );
    }

    if (
      driverIds.some(
        (driverId: string) =>
          !driverId,
      )
    ) {
      return jsonResponse(
        {
          error:
            "Invalid driver selection",
        },
        400,
      );
    }

    // ==========================================
    // NO DUPLICATE DRIVERS
    // ==========================================

    const uniqueDriverIds =
      [...new Set(driverIds)];

    if (
      uniqueDriverIds.length !==
      driverIds.length
    ) {
      return jsonResponse(
        {
          error:
            "The same driver cannot be assigned more than once",
        },
        400,
      );
    }

    // ==========================================
    // LOAD REQUEST
    // ==========================================

    const {
      data: transportRequest,
      error: requestError,
    } = await adminClient
      .from(
        "transport_requests",
      )
      .select(`
        id,
        request_number,
        artist_name,
        passenger_count,
        required_driver_count,
        status
      `)
      .eq(
        "id",
        requestId,
      )
      .single();

    if (
      requestError ||
      !transportRequest
    ) {
      console.error(
        "ASSIGN DRIVERS REQUEST ERROR:",
        requestError,
      );

      return jsonResponse(
        {
          error:
            "Transport request not found",
        },
        404,
      );
    }

    // Drivers may only be assigned
    // after Coordinator accepted the request.

    if (
      transportRequest.status !==
      "accepted"
    ) {
      return jsonResponse(
        {
          error:
            "Drivers can only be assigned to an accepted request",
        },
        409,
      );
    }

    const requiredDriverCount =
      Number(
        transportRequest
          .required_driver_count ??
          0,
      );

    if (
      !Number.isInteger(
        requiredDriverCount,
      ) ||
      requiredDriverCount < 1
    ) {
      return jsonResponse(
        {
          error:
            "Invalid required driver count",
        },
        400,
      );
    }

    if (
      driverIds.length !==
      requiredDriverCount
    ) {
      return jsonResponse(
        {
          error:
            `This request requires exactly ${requiredDriverCount} driver(s)`,
        },
        400,
      );
    }

    // ==========================================
    // CHECK EXISTING ASSIGNMENTS
    // ==========================================

    const {
      data: existingAssignments,
      error: existingError,
    } = await adminClient
      .from(
        "request_driver_assignments",
      )
      .select(`
        id
      `)
      .eq(
        "request_id",
        requestId,
      )
      .neq(
        "status",
        "removed",
      );

    if (existingError) {
      console.error(
        "ASSIGN DRIVERS EXISTING ERROR:",
        existingError,
      );

      return jsonResponse(
        {
          error:
            "Could not check existing assignments",
        },
        500,
      );
    }

    if (
      existingAssignments &&
      existingAssignments.length >
        0
    ) {
      return jsonResponse(
        {
          error:
            "Drivers have already been assigned to this request",
        },
        409,
      );
    }

    // ==========================================
    // LOAD DRIVERS
    // ==========================================

    const {
      data: drivers,
      error: driversError,
    } = await adminClient
      .from("drivers")
      .select(`
        id,
        full_name,
        is_active,
        availability_status
      `)
      .in(
        "id",
        driverIds,
      );

    if (driversError) {
      console.error(
        "ASSIGN DRIVERS LOAD DRIVERS ERROR:",
        driversError,
      );

      return jsonResponse(
        {
          error:
            "Could not validate drivers",
        },
        500,
      );
    }

    if (
      !drivers ||
      drivers.length !==
        driverIds.length
    ) {
      return jsonResponse(
        {
          error:
            "One or more selected drivers do not exist",
        },
        400,
      );
    }

    // ==========================================
    // VALIDATE DRIVERS
    // ==========================================

    for (
      const driver of drivers
    ) {
      if (!driver.is_active) {
        return jsonResponse(
          {
            error:
              `${driver.full_name} is inactive`,
          },
          400,
        );
      }

      // IMPORTANT:
      // GARAGE drivers cannot receive
      // new assignments.

      if (
        driver.availability_status !==
        "available"
      ) {
        return jsonResponse(
          {
            error:
              `${driver.full_name} is currently in GARAGE`,
          },
          409,
        );
      }
    }

    // ==========================================
    // LOAD DEFAULT VEHICLES
    // ==========================================

    const {
      data: vehicles,
      error: vehicleError,
    } = await adminClient
      .from("vehicles")
      .select(`
        id,
        driver_id,
        brand_model,
        vehicle_type,
        seats,
        registration_number,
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
        "ASSIGN DRIVERS VEHICLE ERROR:",
        vehicleError,
      );

      return jsonResponse(
        {
          error:
            "Could not validate driver vehicles",
        },
        500,
      );
    }

    type VehicleRecord = {
      id: string;

      driver_id: string;

      brand_model:
        | string
        | null;

      vehicle_type:
        | string
        | null;

      seats:
        | number
        | null;

      registration_number:
        string;

      color:
        | string
        | null;
    };

    const vehicleByDriver =
      new Map<
        string,
        VehicleRecord
      >();

    for (
      const vehicle of
        vehicles ?? []
    ) {
      vehicleByDriver.set(
        vehicle.driver_id,
        vehicle as VehicleRecord,
      );
    }

    // ==========================================
    // VALIDATE VEHICLES
    // ==========================================

    for (
      const driver of drivers
    ) {
      const vehicle =
        vehicleByDriver.get(
          driver.id,
        );

      if (!vehicle) {
        return jsonResponse(
          {
            error:
              `${driver.full_name} has no active vehicle configured`,
          },
          400,
        );
      }

      const vehicleSeats =
        Number(
          vehicle.seats ?? 0,
        );

      if (
        !Number.isInteger(
          vehicleSeats,
        ) ||
        vehicleSeats < 1
      ) {
        return jsonResponse(
          {
            error:
              `${driver.full_name} has invalid passenger capacity`,
          },
          400,
        );
      }
    }

    // ==========================================
    // CAPACITY
    // ==========================================

    const totalCapacity =
      driverIds.reduce(
        (
          total: number,
          driverId: string,
        ) => {
          const vehicle =
            vehicleByDriver.get(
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

    const passengerCount =
      Number(
        transportRequest
          .passenger_count ??
          0,
      );

    const capacityEnough =
      totalCapacity >=
      passengerCount;

    const missingSeats =
      Math.max(
        0,
        passengerCount -
          totalCapacity,
      );

    // We deliberately don't block
    // low-capacity assignments.
    //
    // The frontend shows a warning
    // and Coordinator may continue
    // for special cases.

    // ==========================================
    // FINAL AVAILABILITY CHECK
    //
    // Important because a driver could press
    // "Go to Garage" between page load and
    // clicking Assign.
    // ==========================================

    const {
      data: finalDrivers,
      error:
        finalDriversError,
    } = await adminClient
      .from("drivers")
      .select(`
        id,
        full_name,
        is_active,
        availability_status
      `)
      .in(
        "id",
        driverIds,
      );

    if (
      finalDriversError ||
      !finalDrivers
    ) {
      console.error(
        "ASSIGN DRIVERS FINAL DRIVER CHECK ERROR:",
        finalDriversError,
      );

      return jsonResponse(
        {
          error:
            "Could not confirm driver availability",
        },
        500,
      );
    }

    for (
      const driver of
        finalDrivers
    ) {
      if (
        !driver.is_active
      ) {
        return jsonResponse(
          {
            error:
              `${driver.full_name} became inactive before assignment`,
          },
          409,
        );
      }

      if (
        driver.availability_status !==
        "available"
      ) {
        return jsonResponse(
          {
            error:
              `${driver.full_name} went to GARAGE before assignment was completed`,
          },
          409,
        );
      }
    }

    // ==========================================
    // CREATE ASSIGNMENTS
    // ==========================================

    const assignments =
      driverIds.map(
        (
          driverId: string,
          index: number,
        ) => {
          const vehicle =
            vehicleByDriver.get(
              driverId,
            )!;

          return {
            request_id:
              requestId,

            driver_id:
              driverId,

            // Snapshot which vehicle
            // was assigned at this time.
            vehicle_id:
              vehicle.id,

            assignment_order:
              index + 1,

            status:
              "pending",

            assigned_by:
              userData.user.id,
          };
        },
      );

    const {
      data:
        createdAssignments,
      error:
        assignmentError,
    } = await adminClient
      .from(
        "request_driver_assignments",
      )
      .insert(
        assignments,
      )
      .select(`
        id,
        request_id,
        driver_id,
        vehicle_id,
        assignment_order,
        status
      `);

    if (assignmentError) {
      console.error(
        "ASSIGN DRIVERS INSERT ERROR:",
        assignmentError,
      );

      return jsonResponse(
        {
          error:
            "Could not create driver assignments",
        },
        500,
      );
    }

    // ==========================================
    // UPDATE REQUEST STATUS
    // ==========================================

    const {
      data: updatedRequest,
      error: statusError,
    } = await adminClient
      .from(
        "transport_requests",
      )
      .update({
        status:
          "awaiting_drivers",

        coordinator_id:
          userData.user.id,
      })
      .eq(
        "id",
        requestId,
      )
      .eq(
        "status",
        "accepted",
      )
      .select(`
        id,
        status
      `)
      .maybeSingle();

    if (
      statusError ||
      !updatedRequest
    ) {
      console.error(
        "ASSIGN DRIVERS REQUEST UPDATE ERROR:",
        statusError,
      );

      // Cleanup assignments if request
      // could not be moved to
      // awaiting_drivers.

      const assignmentIds =
        (
          createdAssignments ??
          []
        ).map(
          (assignment) =>
            assignment.id,
        );

      if (
        assignmentIds.length >
        0
      ) {
        const {
          error:
            cleanupError,
        } = await adminClient
          .from(
            "request_driver_assignments",
          )
          .delete()
          .in(
            "id",
            assignmentIds,
          );

        if (cleanupError) {
          console.error(
            "ASSIGN DRIVERS CLEANUP ERROR:",
            cleanupError,
          );
        }
      }

      return jsonResponse(
        {
          error:
            "Request changed before drivers could be assigned",
        },
        409,
      );
    }

    // ==========================================
    // SUCCESS
    // ==========================================

    console.log(
      "ASSIGN DRIVERS SUCCESS",
      {
        requestId,

        requestNumber:
          transportRequest
            .request_number,

        artist:
          transportRequest
            .artist_name,

        driverCount:
          driverIds.length,

        passengerCount,

        totalCapacity,

        capacityEnough,

        missingSeats,
      },
    );

    return jsonResponse({
      success: true,

      request_id:
        requestId,

      request_number:
        transportRequest
          .request_number,

      status:
        "awaiting_drivers",

      passenger_count:
        passengerCount,

      total_capacity:
        totalCapacity,

      capacity_enough:
        capacityEnough,

      missing_seats:
        missingSeats,

      assignments:
        createdAssignments,
    });
  } catch (error) {
    console.error(
      "ASSIGN DRIVERS CRASH:",
      error,
    );

    return jsonResponse(
      {
        error:
          "Unexpected server error",
      },
      500,
    );
  }
});
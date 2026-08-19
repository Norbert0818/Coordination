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
      return jsonResponse(
        {
          error:
            "Unauthorized",
        },
        401,
      );
    }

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
    // COORDINATOR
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

    const assignmentId =
      String(
        body.assignment_id ??
          "",
      ).trim();

    const newDriverId =
      String(
        body.new_driver_id ??
          "",
      ).trim();

    if (
      !assignmentId ||
      !newDriverId
    ) {
      return jsonResponse(
        {
          error:
            "Assignment and replacement driver are required",
        },
        400,
      );
    }

    // ==========================================
    // ASSIGNMENT
    // ==========================================

    const {
      data: assignment,
      error: assignmentError,
    } = await adminClient
      .from(
        "request_driver_assignments",
      )
      .select(`
        id,
        request_id,
        driver_id,
        vehicle_id,
        assignment_order,
        status
      `)
      .eq(
        "id",
        assignmentId,
      )
      .single();

    if (
      assignmentError ||
      !assignment
    ) {
      return jsonResponse(
        {
          error:
            "Assignment not found",
        },
        404,
      );
    }

    if (
      assignment.status !==
      "declined"
    ) {
      return jsonResponse(
        {
          error:
            "Only a declined driver can be replaced",
        },
        400,
      );
    }

    if (
      assignment.driver_id ===
      newDriverId
    ) {
      return jsonResponse(
        {
          error:
            "Select a different driver",
        },
        400,
      );
    }

    // ==========================================
    // REQUEST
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
        status
      `)
      .eq(
        "id",
        assignment.request_id,
      )
      .single();

    if (
      requestError ||
      !transportRequest
    ) {
      return jsonResponse(
        {
          error:
            "Transport request not found",
        },
        404,
      );
    }

    if (
      transportRequest.status !==
      "awaiting_drivers"
    ) {
      return jsonResponse(
        {
          error:
            "Request is not waiting for drivers",
        },
        409,
      );
    }

    // ==========================================
    // REPLACEMENT DRIVER
    // ==========================================

    const {
      data: newDriver,
      error: driverError,
    } = await adminClient
      .from("drivers")
      .select(`
        id,
        full_name,
        is_active,
        availability_status
      `)
      .eq(
        "id",
        newDriverId,
      )
      .single();

    if (
      driverError ||
      !newDriver
    ) {
      return jsonResponse(
        {
          error:
            "Replacement driver not found",
        },
        404,
      );
    }

    if (!newDriver.is_active) {
      return jsonResponse(
        {
          error:
            `${newDriver.full_name} is inactive`,
        },
        400,
      );
    }

    if (
      newDriver.availability_status !==
      "available"
    ) {
      return jsonResponse(
        {
          error:
            `${newDriver.full_name} is currently in GARAGE`,
        },
        409,
      );
    }

    // ==========================================
    // VEHICLE
    // ==========================================

    const {
      data: vehicle,
      error: vehicleError,
    } = await adminClient
      .from("vehicles")
      .select(`
        id,
        driver_id,
        brand_model,
        seats,
        registration_number,
        is_active,
        is_default
      `)
      .eq(
        "driver_id",
        newDriverId,
      )
      .eq(
        "is_active",
        true,
      )
      .eq(
        "is_default",
        true,
      )
      .maybeSingle();

    if (vehicleError) {
      return jsonResponse(
        {
          error:
            "Could not load replacement vehicle",
        },
        500,
      );
    }

    if (!vehicle) {
      return jsonResponse(
        {
          error:
            `${newDriver.full_name} has no active vehicle`,
        },
        400,
      );
    }

    const seats =
      Number(
        vehicle.seats ?? 0,
      );

    if (
      !Number.isInteger(seats) ||
      seats < 1
    ) {
      return jsonResponse(
        {
          error:
            `${newDriver.full_name} has invalid passenger capacity`,
        },
        400,
      );
    }

    // ==========================================
    // DUPLICATE DRIVER
    // ==========================================

    const {
      data: otherAssignments,
      error: duplicateError,
    } = await adminClient
      .from(
        "request_driver_assignments",
      )
      .select(`
        id,
        driver_id
      `)
      .eq(
        "request_id",
        assignment.request_id,
      )
      .neq(
        "id",
        assignment.id,
      )
      .neq(
        "status",
        "removed",
      );

    if (duplicateError) {
      return jsonResponse(
        {
          error:
            "Could not validate replacement driver",
        },
        500,
      );
    }

    if (
      (
        otherAssignments ??
        []
      ).some(
        (item) =>
          item.driver_id ===
          newDriverId,
      )
    ) {
      return jsonResponse(
        {
          error:
            "This driver is already assigned",
        },
        400,
      );
    }

    // ==========================================
    // REPLACE
    // ==========================================

    const {
      data: updated,
      error: updateError,
    } = await adminClient
      .from(
        "request_driver_assignments",
      )
      .update({
        driver_id:
          newDriverId,

        vehicle_id:
          vehicle.id,

        status:
          "pending",

        assigned_by:
          userData.user.id,

        assigned_at:
          new Date().toISOString(),

        responded_at:
          null,

        response_note:
          null,
      })
      .eq(
        "id",
        assignment.id,
      )
      .eq(
        "status",
        "declined",
      )
      .select(`
        id,
        request_id,
        driver_id,
        vehicle_id,
        assignment_order,
        status
      `)
      .maybeSingle();

    if (
      updateError ||
      !updated
    ) {
      console.error(
        "Replace error:",
        updateError,
      );

      return jsonResponse(
        {
          error:
            "Could not replace driver",
        },
        409,
      );
    }

    return jsonResponse({
      success: true,

      assignment:
        updated,

      driver: {
        id:
          newDriver.id,

        full_name:
          newDriver.full_name,
      },

      vehicle: {
        id:
          vehicle.id,

        model:
          vehicle.brand_model,

        seats:
          vehicle.seats,
      },
    });
  } catch (error) {
    console.error(
      "REPLACE DRIVER CRASH:",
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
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

type DriverAction =
  | "accept"
  | "decline";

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
        "Content-Type": "application/json",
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
        error: "Method not allowed",
      },
      405,
    );
  }

  try {
    // =====================================================
    // 1. AUTHORIZATION HEADER
    // =====================================================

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
          error: "Unauthorized",
        },
        401,
      );
    }

    const token =
      authHeader.replace(
        "Bearer ",
        "",
      );

    // =====================================================
    // 2. VERIFY USER JWT
    // =====================================================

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
        "DRIVER RESPONSE AUTH:",
        userError,
      );

      return jsonResponse(
        {
          error: "Unauthorized",
        },
        401,
      );
    }

    // =====================================================
    // 3. SERVICE ROLE CLIENT
    // =====================================================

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

    // =====================================================
    // 4. VERIFY DRIVER PROFILE
    // =====================================================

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
      profile.role !== "driver" ||
      !profile.is_active ||
      profile.must_change_password
    ) {
      console.error(
        "DRIVER RESPONSE PROFILE:",
        profileError,
      );

      return jsonResponse(
        {
          error:
            "Driver access required",
        },
        403,
      );
    }

    // =====================================================
    // 5. GET DRIVER RECORD
    // =====================================================

    const {
      data: driver,
      error: driverError,
    } = await adminClient
      .from("drivers")
      .select(`
        id,
        full_name,
        is_active
      `)
      .eq(
        "profile_id",
        userData.user.id,
      )
      .single();

    if (
      driverError ||
      !driver ||
      !driver.is_active
    ) {
      console.error(
        "DRIVER RESPONSE DRIVER:",
        driverError,
      );

      return jsonResponse(
        {
          error:
            "Active driver profile not found",
        },
        403,
      );
    }

    // =====================================================
    // 6. INPUT
    // =====================================================

    const body =
      await req.json();

    const assignmentId =
      String(
        body.assignment_id ?? "",
      ).trim();

    const action =
      String(
        body.action ?? "",
      ) as DriverAction;

    const responseNote =
      String(
        body.response_note ?? "",
      ).trim();

    if (!assignmentId) {
      return jsonResponse(
        {
          error:
            "Assignment ID is required",
        },
        400,
      );
    }

    if (
      action !== "accept" &&
      action !== "decline"
    ) {
      return jsonResponse(
        {
          error:
            "Invalid driver action",
        },
        400,
      );
    }

    // =====================================================
    // 7. LOAD ASSIGNMENT
    // =====================================================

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

    // Driver may ONLY respond
    // to their own assignment.

    if (
      assignment.driver_id !==
      driver.id
    ) {
      return jsonResponse(
        {
          error:
            "This assignment does not belong to you",
        },
        403,
      );
    }

    if (
      assignment.status !==
      "pending"
    ) {
      return jsonResponse(
        {
          error:
            "This assignment has already been answered",
        },
        409,
      );
    }

    // =====================================================
    // 8. LOAD TRANSPORT REQUEST
    // =====================================================

    const {
      data: transportRequest,
      error: requestError,
    } = await adminClient
      .from("transport_requests")
      .select(`
        id,
        request_number,
        artist_name,
        required_driver_count,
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
            "This transport request is not waiting for driver responses",
        },
        409,
      );
    }

    // =====================================================
    // 9. UPDATE ASSIGNMENT
    // =====================================================

    const newStatus =
      action === "accept"
        ? "accepted"
        : "declined";

    const {
      data: updatedAssignment,
      error: updateError,
    } = await adminClient
      .from(
        "request_driver_assignments",
      )
      .update({
        status:
          newStatus,

        responded_at:
          new Date().toISOString(),

        response_note:
          responseNote || null,
      })
      .eq(
        "id",
        assignmentId,
      )
      .eq(
        "status",
        "pending",
      )
      .select(`
        id,
        status
      `)
      .maybeSingle();

    if (updateError) {
      console.error(
        "DRIVER RESPONSE UPDATE:",
        updateError,
      );

      return jsonResponse(
        {
          error:
            "Could not save driver response",
        },
        500,
      );
    }

    if (!updatedAssignment) {
      return jsonResponse(
        {
          error:
            "Assignment was already answered",
        },
        409,
      );
    }

    // =====================================================
    // 10. DECLINED
    //
    // Keep request in awaiting_drivers.
    // Coordinator will replace this driver.
    // =====================================================

    if (
      action === "decline"
    ) {
      console.log(
        "DRIVER DECLINED",
        {
          assignmentId,
          requestId:
            transportRequest.id,
          driverId:
            driver.id,
        },
      );

      return jsonResponse({
        success: true,

        assignment_status:
          "declined",

        request_status:
          "awaiting_drivers",
      });
    }

    // =====================================================
    // 11. DRIVER ACCEPTED
    //
    // Check all current assignment slots.
    // =====================================================

    const {
      data: allAssignments,
      error: allAssignmentsError,
    } = await adminClient
      .from(
        "request_driver_assignments",
      )
      .select(`
        id,
        status
      `)
      .eq(
        "request_id",
        transportRequest.id,
      )
      .neq(
        "status",
        "removed",
      );

    if (allAssignmentsError) {
      console.error(
        "DRIVER RESPONSE CHECK ALL:",
        allAssignmentsError,
      );

      return jsonResponse(
        {
          error:
            "Response saved, but request status could not be checked",
        },
        500,
      );
    }

    const requiredDriverCount =
      Number(
        transportRequest.required_driver_count ??
          0,
      );

    const currentAssignments =
      allAssignments ?? [];

    const allAccepted =
      requiredDriverCount > 0 &&
      currentAssignments.length ===
        requiredDriverCount &&
      currentAssignments.every(
        (item) =>
          item.status ===
          "accepted",
      );

    // =====================================================
    // 12. ALL DRIVERS ACCEPTED -> READY
    // =====================================================

    if (allAccepted) {
      const {
        error: readyError,
      } = await adminClient
        .from(
          "transport_requests",
        )
        .update({
          status: "ready",
        })
        .eq(
          "id",
          transportRequest.id,
        )
        .eq(
          "status",
          "awaiting_drivers",
        );

      if (readyError) {
        console.error(
          "DRIVER RESPONSE READY:",
          readyError,
        );

        return jsonResponse(
          {
            error:
              "Driver response saved, but request could not be marked ready",
          },
          500,
        );
      }

      console.log(
        "TRANSPORT READY",
        {
          requestId:
            transportRequest.id,
          requestNumber:
            transportRequest.request_number,
        },
      );

      return jsonResponse({
        success: true,

        assignment_status:
          "accepted",

        request_status:
          "ready",
      });
    }

    return jsonResponse({
      success: true,

      assignment_status:
        "accepted",

      request_status:
        "awaiting_drivers",
    });
  } catch (error) {
    console.error(
      "DRIVER RESPONSE CRASH:",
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
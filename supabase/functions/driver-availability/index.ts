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

type AvailabilityStatus =
  | "available"
  | "garage";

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

    // ==========================================
    // VERIFY AUTH USER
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
        "AVAILABILITY AUTH ERROR:",
        userError,
      );

      return jsonResponse(
        {
          error: "Unauthorized",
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
    // VERIFY DRIVER USER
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
      profile.role !== "driver" ||
      !profile.is_active ||
      profile.must_change_password
    ) {
      console.error(
        "AVAILABILITY PROFILE ERROR:",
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

    // ==========================================
    // INPUT
    // ==========================================

    const body =
      await req.json();

    const status =
      String(
        body.status ?? "",
      ) as AvailabilityStatus;

    if (
      status !== "available" &&
      status !== "garage"
    ) {
      return jsonResponse(
        {
          error:
            "Invalid availability status",
        },
        400,
      );
    }

    // ==========================================
    // DRIVER RECORD
    // ==========================================

    const {
      data: driver,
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
        "profile_id",
        userData.user.id,
      )
      .single();

    if (
      driverError ||
      !driver
    ) {
      console.error(
        "AVAILABILITY DRIVER ERROR:",
        driverError,
      );

      return jsonResponse(
        {
          error:
            "Driver profile not found",
        },
        404,
      );
    }

    if (!driver.is_active) {
      return jsonResponse(
        {
          error:
            "Driver account is inactive",
        },
        403,
      );
    }

    // ==========================================
    // UPDATE STATUS
    // ==========================================

    const changedAt =
      new Date().toISOString();

    const {
      data: updatedDriver,
      error: updateError,
    } = await adminClient
      .from("drivers")
      .update({
        availability_status:
          status,

        availability_changed_at:
          changedAt,
      })
      .eq(
        "id",
        driver.id,
      )
      .select(`
        id,
        availability_status,
        availability_changed_at
      `)
      .single();

    if (updateError) {
      console.error(
        "AVAILABILITY UPDATE ERROR:",
        updateError,
      );

      return jsonResponse(
        {
          error:
            "Could not update availability",
        },
        500,
      );
    }

    console.log(
      "DRIVER AVAILABILITY CHANGED",
      {
        driverId:
          driver.id,

        name:
          driver.full_name,

        status,
      },
    );

    return jsonResponse({
      success: true,

      availability_status:
        updatedDriver
          .availability_status,

      availability_changed_at:
        updatedDriver
          .availability_changed_at,
    });
  } catch (error) {
    console.error(
      "DRIVER AVAILABILITY CRASH:",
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
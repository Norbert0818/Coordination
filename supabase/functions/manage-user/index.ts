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

type ManageAction =
  | "deactivate"
  | "reactivate"
  | "reset_password";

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

function randomCharacter(
  characters: string,
): string {
  const values = new Uint32Array(1);

  crypto.getRandomValues(values);

  return characters[
    values[0] % characters.length
  ];
}

function shuffle(
  characters: string[],
): string[] {
  const result = [...characters];

  for (
    let i = result.length - 1;
    i > 0;
    i--
  ) {
    const values =
      new Uint32Array(1);

    crypto.getRandomValues(values);

    const j =
      values[0] % (i + 1);

    [
      result[i],
      result[j],
    ] = [
      result[j],
      result[i],
    ];
  }

  return result;
}

function generateTemporaryPassword() {
  const uppercase =
    "ABCDEFGHJKLMNPQRSTUVWXYZ";

  const lowercase =
    "abcdefghijkmnopqrstuvwxyz";

  const digits =
    "23456789";

  const symbols =
    "!@#$%";

  const all =
    uppercase +
    lowercase +
    digits +
    symbols;

  const password = [
    randomCharacter(uppercase),
    randomCharacter(lowercase),
    randomCharacter(digits),
    randomCharacter(symbols),
  ];

  while (password.length < 14) {
    password.push(
      randomCharacter(all),
    );
  }

  return shuffle(password).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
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
    // =====================================
    // 1. VERIFY CALLER JWT
    // =====================================

    const authHeader =
      req.headers.get("Authorization");

    if (
      !authHeader ||
      !authHeader.startsWith("Bearer ")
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

    const userClient =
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
      data: callerData,
      error: callerError,
    } =
      await userClient.auth.getUser(
        token,
      );

    if (
      callerError ||
      !callerData.user
    ) {
      return jsonResponse(
        {
          error: "Unauthorized",
        },
        401,
      );
    }

    // =====================================
    // 2. ADMIN CLIENT
    // =====================================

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

    // =====================================
    // 3. VERIFY ADMIN ROLE
    // =====================================

    const {
      data: callerProfile,
      error: callerProfileError,
    } = await adminClient
      .from("profiles")
      .select(
        "role, is_active",
      )
      .eq(
        "id",
        callerData.user.id,
      )
      .single();

    if (
      callerProfileError ||
      !callerProfile ||
      callerProfile.role !== "admin" ||
      !callerProfile.is_active
    ) {
      return jsonResponse(
        {
          error:
            "Admin access required",
        },
        403,
      );
    }

    // =====================================
    // 4. REQUEST
    // =====================================

    const {
      user_id,
      action,
    } = await req.json();

    const targetUserId =
      String(user_id ?? "");

    const manageAction =
      String(
        action ?? "",
      ) as ManageAction;

    if (!targetUserId) {
      return jsonResponse(
        {
          error:
            "User ID is required",
        },
        400,
      );
    }

    if (
      ![
        "deactivate",
        "reactivate",
        "reset_password",
      ].includes(manageAction)
    ) {
      return jsonResponse(
        {
          error:
            "Invalid action",
        },
        400,
      );
    }

    // Prevent admin from disabling itself.
    if (
      manageAction === "deactivate" &&
      targetUserId ===
        callerData.user.id
    ) {
      return jsonResponse(
        {
          error:
            "You cannot deactivate your own account.",
        },
        400,
      );
    }

    // Make sure target exists.
    const {
      data: targetProfile,
      error: targetError,
    } = await adminClient
      .from("profiles")
      .select(
        `
          id,
          username,
          full_name,
          role,
          is_active
        `,
      )
      .eq(
        "id",
        targetUserId,
      )
      .single();

    if (
      targetError ||
      !targetProfile
    ) {
      return jsonResponse(
        {
          error:
            "User not found",
        },
        404,
      );
    }

    // =====================================
    // DEACTIVATE
    // =====================================

    if (
      manageAction ===
      "deactivate"
    ) {
      const {
        error: profileError,
      } = await adminClient
        .from("profiles")
        .update({
          is_active: false,
        })
        .eq(
          "id",
          targetUserId,
        );

      if (profileError) {
        console.error(
          "Deactivate profile error:",
          profileError,
        );

        return jsonResponse(
          {
            error:
              "Could not deactivate user",
          },
          500,
        );
      }

      const {
        error: authError,
      } =
        await adminClient.auth.admin
          .updateUserById(
            targetUserId,
            {
              ban_duration:
                "876000h",
            },
          );

      if (authError) {
        console.error(
          "Ban user error:",
          authError,
        );

        // Undo DB change.
        await adminClient
          .from("profiles")
          .update({
            is_active: true,
          })
          .eq(
            "id",
            targetUserId,
          );

        return jsonResponse(
          {
            error:
              "Could not deactivate authentication account",
          },
          500,
        );
      }

      return jsonResponse({
        success: true,
        action: "deactivate",
      });
    }

    // =====================================
    // REACTIVATE
    // =====================================

    if (
      manageAction ===
      "reactivate"
    ) {
      const {
        error: authError,
      } =
        await adminClient.auth.admin
          .updateUserById(
            targetUserId,
            {
              ban_duration:
                "none",
            },
          );

      if (authError) {
        console.error(
          "Unban user error:",
          authError,
        );

        return jsonResponse(
          {
            error:
              "Could not reactivate authentication account",
          },
          500,
        );
      }

      const {
        error: profileError,
      } = await adminClient
        .from("profiles")
        .update({
          is_active: true,
        })
        .eq(
          "id",
          targetUserId,
        );

      if (profileError) {
        console.error(
          "Reactivate profile error:",
          profileError,
        );

        return jsonResponse(
          {
            error:
              "Could not reactivate user",
          },
          500,
        );
      }

      return jsonResponse({
        success: true,
        action: "reactivate",
      });
    }

    // =====================================
    // RESET PASSWORD
    // =====================================

    if (
      manageAction ===
      "reset_password"
    ) {
      const temporaryPassword =
        generateTemporaryPassword();

      const expiresAt =
        new Date(
          Date.now() +
            24 *
              60 *
              60 *
              1000,
        ).toISOString();

      const {
        error: passwordError,
      } =
        await adminClient.auth.admin
          .updateUserById(
            targetUserId,
            {
              password:
                temporaryPassword,
            },
          );

      if (passwordError) {
        console.error(
          "Reset password error:",
          passwordError,
        );

        return jsonResponse(
          {
            error:
              "Could not reset password",
          },
          500,
        );
      }

      const {
        error: profileError,
      } = await adminClient
        .from("profiles")
        .update({
          must_change_password:
            true,

          temporary_password_expires_at:
            expiresAt,
        })
        .eq(
          "id",
          targetUserId,
        );

      if (profileError) {
        console.error(
          "Password profile update error:",
          profileError,
        );

        return jsonResponse(
          {
            error:
              "Password changed, but profile status update failed",
          },
          500,
        );
      }

      return jsonResponse({
        success: true,

        action:
          "reset_password",

        username:
          targetProfile.username,

        full_name:
          targetProfile.full_name,

        temporary_password:
          temporaryPassword,

        password_expires_at:
          expiresAt,
      });
    }

    return jsonResponse(
      {
        error: "Unknown action",
      },
      400,
    );
  } catch (error) {
    console.error(
      "MANAGE USER ERROR:",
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
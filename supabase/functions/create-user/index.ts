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

type UserRole =
  | "admin"
  | "angel"
  | "coordinator"
  | "staff"
  | "driver";

const VALID_ROLES: UserRole[] = [
  "admin",
  "angel",
  "coordinator",
  "staff",
  "driver",
];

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
  const randomArray = new Uint32Array(1);

  crypto.getRandomValues(randomArray);

  const index =
    randomArray[0] % characters.length;

  return characters[index];
}

function shuffleCharacters(
  characters: string[],
): string[] {
  const result = [...characters];

  for (
    let i = result.length - 1;
    i > 0;
    i--
  ) {
    const randomArray =
      new Uint32Array(1);

    crypto.getRandomValues(
      randomArray,
    );

    const j =
      randomArray[0] % (i + 1);

    [result[i], result[j]] =
      [result[j], result[i]];
  }

  return result;
}

function generateUsernameCandidate() {
  // Removed ambiguous characters:
  // I, O, 0, 1

  const letters =
    "ABCDEFGHJKLMNPQRSTUVWXYZ";

  const digits =
    "23456789";

  const characters = [
    randomCharacter(letters),
    randomCharacter(letters),
    randomCharacter(letters),
    randomCharacter(letters),

    randomCharacter(digits),
    randomCharacter(digits),
  ];

  return shuffleCharacters(
    characters,
  ).join("");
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

  const allCharacters =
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
      randomCharacter(
        allCharacters,
      ),
    );
  }

  return shuffleCharacters(
    password,
  ).join("");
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
    // 1. VERIFY CALLING USER
    // ==========================================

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

    const accessToken =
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
      data: callerData,
      error: callerError,
    } =
      await authClient.auth.getUser(
        accessToken,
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

    // ==========================================
    // 2. SERVER ADMIN CLIENT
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
    // 3. VERIFY ADMIN ROLE
    // ==========================================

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

    // ==========================================
    // 4. INPUT
    // ==========================================

    const {
      full_name,
      role,
      phone,
      contact_email,
    } = await req.json();

    const cleanName =
      String(full_name ?? "")
        .trim();

    const cleanRole =
      String(role ?? "")
        .trim()
        .toLowerCase() as UserRole;

    const cleanPhone =
      String(phone ?? "")
        .trim();

    const cleanEmail =
      String(contact_email ?? "")
        .trim()
        .toLowerCase();

    if (!cleanName) {
      return jsonResponse(
        {
          error:
            "Full name is required",
        },
        400,
      );
    }

    if (
      !VALID_ROLES.includes(
        cleanRole,
      )
    ) {
      return jsonResponse(
        {
          error:
            "Invalid role",
        },
        400,
      );
    }

    // ==========================================
    // 5. GENERATE UNIQUE USERNAME
    // ==========================================

    let username = "";

    for (
      let attempt = 0;
      attempt < 30;
      attempt++
    ) {
      const candidate =
        generateUsernameCandidate();

      const {
        data: existing,
        error: usernameError,
      } = await adminClient
        .from("profiles")
        .select("id")
        .eq(
          "username",
          candidate,
        )
        .maybeSingle();

      if (usernameError) {
        console.error(
          "Username lookup error:",
          usernameError,
        );

        return jsonResponse(
          {
            error:
              "Could not generate username",
          },
          500,
        );
      }

      if (!existing) {
        username = candidate;
        break;
      }
    }

    if (!username) {
      return jsonResponse(
        {
          error:
            "Could not generate unique username",
        },
        500,
      );
    }

    // ==========================================
    // 6. TEMPORARY PASSWORD
    // ==========================================

    const temporaryPassword =
      generateTemporaryPassword();

    // This email is purely an internal
    // Supabase Auth identity.
    // The user NEVER sees or uses it.

    const internalEmail =
      `${username.toLowerCase()}@users.example.com`;

    // ==========================================
    // 7. CREATE SUPABASE AUTH USER
    // ==========================================

    const {
      data: createdAuth,
      error: createAuthError,
    } =
      await adminClient.auth.admin
        .createUser({
          email: internalEmail,

          password:
            temporaryPassword,

          email_confirm: true,

          user_metadata: {
            full_name: cleanName,
          },
        });

    if (
      createAuthError ||
      !createdAuth.user
    ) {
      console.error(
        "Create auth user error:",
        createAuthError,
      );

      return jsonResponse(
        {
          error:
            "Could not create authentication user",
        },
        500,
      );
    }

    const newUserId =
      createdAuth.user.id;

    // ==========================================
    // 8. CREATE PROFILE
    // ==========================================

    const expiresAt =
      new Date(
        Date.now() +
          24 *
            60 *
            60 *
            1000,
      ).toISOString();

    const {
      error: profileInsertError,
    } = await adminClient
      .from("profiles")
      .insert({
        id: newUserId,

        username,

        full_name: cleanName,

        role: cleanRole,

        phone:
          cleanPhone || null,

        contact_email:
          cleanEmail || null,

        is_active: true,

        must_change_password: true,

        temporary_password_expires_at:
          expiresAt,
      });

    if (profileInsertError) {
      console.error(
        "Profile insert error:",
        profileInsertError,
      );

      // Cleanup Auth user if DB insert fails.
      await adminClient.auth.admin
        .deleteUser(newUserId);

      return jsonResponse(
        {
          error:
            "Could not create user profile",
        },
        500,
      );
    }

    // ==========================================
    // 9. IF DRIVER -> CREATE DRIVER RECORD
    // ==========================================

    if (cleanRole === "driver") {
      const {
        error: driverInsertError,
      } = await adminClient
        .from("drivers")
        .insert({
          profile_id: newUserId,

          full_name: cleanName,

          phone:
            cleanPhone || "",

          is_internal: true,

          is_active: true,
        });

      if (driverInsertError) {
        console.error(
          "Driver insert error:",
          driverInsertError,
        );

        await adminClient.auth.admin
          .deleteUser(newUserId);

        return jsonResponse(
          {
            error:
              "Could not create driver profile",
          },
          500,
        );
      }
    }

    // ==========================================
    // 10. RESPONSE
    // ==========================================

    return jsonResponse({
      user: {
        id: newUserId,

        username,

        temporary_password:
          temporaryPassword,

        full_name: cleanName,

        role: cleanRole,

        phone:
          cleanPhone || null,

        contact_email:
          cleanEmail || null,

        password_expires_at:
          expiresAt,
      },
    });
  } catch (error) {
    console.error(
      "CREATE USER ERROR:",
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
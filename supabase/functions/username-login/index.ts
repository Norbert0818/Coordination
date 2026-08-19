import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anonKey =
  Deno.env.get("SUPABASE_ANON_KEY")!;

function unauthorized() {
  return new Response(
    JSON.stringify({
      error: "Invalid username or password",
    }),
    {
      status: 401,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    },
  );
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({
        error: "Method not allowed",
      }),
      {
        status: 405,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  }

  try {
    const { username, password } =
      await req.json();

    const cleanUsername =
      String(username ?? "")
        .trim()
        .toUpperCase();

    const cleanPassword =
      String(password ?? "");

    console.log("LOGIN 0 - REQUEST", {
      username: cleanUsername,
      passwordProvided:
        cleanPassword.length > 0,
    });

    if (
      !cleanUsername ||
      !cleanPassword
    ) {
      console.log(
        "LOGIN FAILED - missing credentials",
      );

      return unauthorized();
    }

    // =========================================
    // ADMIN CLIENT
    // =========================================

    const adminClient = createClient(
      supabaseUrl,
      serviceRoleKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );

    // =========================================
    // STEP 1 - PROFILE
    // =========================================

    const {
      data: profile,
      error: profileError,
    } = await adminClient
      .from("profiles")
      .select("id, username, role, is_active")
      .eq("username", cleanUsername)
      .maybeSingle();

    console.log("LOGIN 1 - PROFILE", {
      found: !!profile,
      username: profile?.username,
      id: profile?.id,
      role: profile?.role,
      active: profile?.is_active,
      error: profileError?.message,
    });

    if (
      profileError ||
      !profile ||
      !profile.is_active
    ) {
      console.log(
        "LOGIN FAILED - profile",
      );

      return unauthorized();
    }

    // =========================================
    // STEP 2 - AUTH USER
    // =========================================

    const {
      data: authUserData,
      error: authUserError,
    } =
      await adminClient.auth.admin
        .getUserById(profile.id);

    console.log("LOGIN 2 - AUTH USER", {
      found: !!authUserData.user,
      id: authUserData.user?.id,
      email: authUserData.user?.email,
      phone: authUserData.user?.phone,
      error: authUserError?.message,
    });

    if (
      authUserError ||
      !authUserData.user
    ) {
      console.log(
        "LOGIN FAILED - auth user",
      );

      return unauthorized();
    }

    const authUser =
      authUserData.user;

    // =========================================
    // NORMAL AUTH CLIENT
    // =========================================

    const authClient = createClient(
      supabaseUrl,
      anonKey,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );

    let loginResult;

    // =========================================
    // STEP 3 - PASSWORD CHECK
    // =========================================

    if (authUser.email) {
      loginResult =
        await authClient.auth
          .signInWithPassword({
            email: authUser.email,
            password: cleanPassword,
          });
    } else if (authUser.phone) {
      loginResult =
        await authClient.auth
          .signInWithPassword({
            phone: authUser.phone,
            password: cleanPassword,
          });
    } else {
      console.log(
        "LOGIN FAILED - no auth identity",
      );

      return unauthorized();
    }

    console.log("LOGIN 3 - PASSWORD", {
      hasSession:
        !!loginResult.data.session,
      errorCode:
        loginResult.error?.code,
      errorMessage:
        loginResult.error?.message,
      status:
        loginResult.error?.status,
    });

    if (
      loginResult.error ||
      !loginResult.data.session
    ) {
      console.log(
        "LOGIN FAILED - password",
      );

      return unauthorized();
    }

    console.log("LOGIN SUCCESS", {
      username: cleanUsername,
      userId:
        loginResult.data.user?.id,
    });

    return new Response(
      JSON.stringify({
        access_token:
          loginResult.data.session
            .access_token,

        refresh_token:
          loginResult.data.session
            .refresh_token,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  } catch (error) {
    console.error(
      "LOGIN CRASH",
      error,
    );

    return new Response(
      JSON.stringify({
        error: "Login failed",
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  }
});
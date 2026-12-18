import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, jsonResponse, readJson } from "../_shared/http.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    console.error("Admin function is missing Supabase environment configuration.");
    return jsonResponse(503, { error: "Admin service is not configured." });
  }

  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return jsonResponse(401, { error: "Sign in as an administrator." });

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(match[1]);
  if (authError || !authData.user) {
    return jsonResponse(401, { error: "Sign-in token is invalid or expired." });
  }

  const service = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: admin, error: roleError } = await service
    .from("profiles")
    .select("id, email, full_name, role, created_at")
    .eq("id", authData.user.id)
    .single();
  if (roleError || admin?.role !== "admin") {
    return jsonResponse(403, { error: "Administrator access is required." });
  }

  const body = await readJson(request);
  if (!body) return jsonResponse(400, { error: "Please submit a valid request." });

  if (body.action === "mark-read") {
    const id = Number(body.messageId);
    if (!Number.isSafeInteger(id) || id < 1 || typeof body.read !== "boolean") {
      return jsonResponse(422, { error: "Choose a message and valid read status." });
    }
    const { error } = await service
      .from("contact_messages")
      .update({ read_at: body.read ? new Date().toISOString() : null })
      .eq("id", id);
    if (error) {
      console.error("Could not update message read state:", error.message);
      return jsonResponse(503, { error: "Message status could not be updated." });
    }
    return jsonResponse(200, { ok: true });
  }

  if (body.action !== "load") {
    return jsonResponse(422, { error: "Choose a valid admin action." });
  }

  const [adminsResult, usersResult, messagesResult] = await Promise.all([
    service.from("profiles")
      .select("id, email, full_name, created_at, last_login_at")
      .eq("role", "admin")
      .order("created_at", { ascending: false }),
    service.from("profiles")
      .select("id, email, full_name, created_at, last_login_at")
      .eq("role", "user")
      .order("created_at", { ascending: false }),
    service.from("contact_messages")
      .select("id, user_id, name, email, message, email_status, read_at, created_at")
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  const queryError = adminsResult.error || usersResult.error || messagesResult.error;
  if (queryError) {
    console.error("Could not load admin dashboard:", queryError.message);
    return jsonResponse(503, { error: "Admin dashboard could not be loaded." });
  }

  return jsonResponse(200, {
    admin,
    admins: adminsResult.data,
    users: usersResult.data,
    messages: messagesResult.data,
  });
});

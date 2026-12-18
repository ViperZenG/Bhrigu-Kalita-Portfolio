import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, isEmail, jsonResponse, readJson } from "../_shared/http.ts";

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
    console.error("Contact function is missing Supabase environment configuration.");
    return jsonResponse(503, { error: "Contact service is not configured." });
  }

  const body = await readJson(request);
  if (!body) return jsonResponse(400, { error: "Please submit a valid message." });
  if (typeof body.website === "string" && body.website.trim() !== "") {
    return jsonResponse(400, { error: "This message could not be accepted." });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (
    name.length === 0 || name.length > 120 || !isEmail(email) ||
    message.length === 0 || message.length > 5000
  ) {
    return jsonResponse(422, {
      error: "Check your name, email, and message, then try again.",
    });
  }

  const service = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const authorization = request.headers.get("authorization");
  let userId: string | null = null;
  if (authorization) {
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) return jsonResponse(401, { error: "Sign-in token is invalid." });
    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await authClient.auth.getUser(match[1]);
    if (!error && data.user) {
      userId = data.user.id;
    }
  }

  const { count, error: countError } = await service
    .from("contact_messages")
    .select("id", { count: "exact", head: true })
    .eq("email", email)
    .gte("created_at", new Date(Date.now() - 10 * 60 * 1000).toISOString());
  if (countError) {
    console.error("Could not check contact submission rate:", countError.message);
    return jsonResponse(503, { error: "Contact service is temporarily unavailable." });
  }
  if ((count ?? 0) >= 3) {
    return jsonResponse(429, {
      error: "Too many messages were sent from this email. Please try again later.",
    });
  }

  const { data: savedMessage, error: saveError } = await service
    .from("contact_messages")
    .insert({ user_id: userId, name, email, message })
    .select("id")
    .single();
  if (saveError || !savedMessage) {
    console.error("Could not save contact message:", saveError?.message);
    return jsonResponse(503, {
      error: "Your message could not be saved right now. Please try again later.",
    });
  }

  let emailStatus: "sent" | "failed" = "failed";
  const resendKey = Deno.env.get("RESEND_API_KEY");
  const recipient = Deno.env.get("CONTACT_EMAIL") ?? "";
  const sender = Deno.env.get("CONTACT_FROM") ?? "";
  if (resendKey && isEmail(recipient) && isEmail(sender)) {
    try {
      const emailResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: sender,
          to: [recipient],
          reply_to: email,
          subject: "New portfolio contact message",
          text: `Name: ${name}\nEmail: ${email}\n\n${message}`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!emailResponse.ok) {
        const detail = await emailResponse.text();
        console.error("Resend rejected contact notification:", emailResponse.status, detail);
      } else {
        emailStatus = "sent";
      }
    } catch (error) {
      console.error("Contact email notification failed:", error);
    }
  } else {
    console.error("Contact email notification is not configured.");
  }

  const { error: statusError } = await service
    .from("contact_messages")
    .update({ email_status: emailStatus })
    .eq("id", savedMessage.id);
  if (statusError) {
    console.error("Could not save contact email status:", statusError.message);
  }

  return jsonResponse(200, {
    ok: true,
    emailSent: emailStatus === "sent",
    message: emailStatus === "sent"
      ? "Thanks for your message. It has been sent successfully."
      : "Your message is saved, but its email notification could not be sent.",
  });
});

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { isSupabaseConfigured, supabaseConfig } from "./supabase-config.js";

export { isSupabaseConfigured };

export async function functionErrorMessage(error, fallback) {
    if (error?.context && typeof error.context.text === "function") {
        try {
            const text = await error.context.text();
            const payload = JSON.parse(text);
            if (typeof payload.error === "string") return payload.error;
        } catch {
            // Use the SDK error when the function response is empty or not JSON.
        }
    }

    return error?.message || fallback;
}

export const supabase = isSupabaseConfigured()
    ? createClient(supabaseConfig.url, supabaseConfig.anonKey, {
        auth: {
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: true
        }
    })
    : null;

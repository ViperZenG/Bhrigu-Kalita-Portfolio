export const supabaseConfig = {
    url: "https://YOUR_PROJECT_ID.supabase.co",
    anonKey: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
};

export function isSupabaseConfigured() {
    return (
        /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseConfig.url) &&
        !supabaseConfig.url.includes("YOUR_PROJECT_ID") &&
        supabaseConfig.anonKey.length > 30 &&
        !supabaseConfig.anonKey.includes("YOUR_SUPABASE")
    );
}

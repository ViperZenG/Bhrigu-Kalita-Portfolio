export const supabaseConfig = {
    url: "https://zowawboiakrydskvrxjj.supabase.co",
    anonKey: "sb_publishable_D71lHOGZ84pu_DiDC3pfLw_gttc8O5j"
};

export function isSupabaseConfigured() {
    return (
        /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseConfig.url) &&
        !supabaseConfig.url.includes("YOUR_PROJECT_ID") &&
        supabaseConfig.anonKey.length > 30 &&
        !supabaseConfig.anonKey.includes("YOUR_SUPABASE")
    );
}

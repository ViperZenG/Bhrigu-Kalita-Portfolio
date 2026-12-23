import { isSupabaseConfigured, supabase } from "./supabase-client.js";

const accountStatus = document.querySelector("#account-status");
const authForms = document.querySelector("#auth-forms");
const accountProfile = document.querySelector("#account-profile");
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const showLoginButton = document.querySelector("#show-login");
const showRegisterButton = document.querySelector("#show-register");
const logoutButton = document.querySelector("#logout-button");
const adminDashboardLink = document.querySelector("#admin-dashboard-link");

function showProfile(user, profile) {
    authForms.hidden = true;
    accountProfile.hidden = false;
    const name = profile?.full_name || user.user_metadata?.name || "there";
    document.querySelector("#profile-title").textContent = `Welcome, ${name}`;
    document.querySelector("#profile-email").textContent = user.email || "";
    document.querySelector("#profile-role").textContent =
        profile?.role === "admin" ? "Administrator" : "Registered member";
    document.querySelector("#profile-created").textContent = user.created_at
        ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(user.created_at))
        : "Available after profile sync";
    adminDashboardLink.hidden = profile?.role !== "admin";
}

function showForms() {
    authForms.hidden = false;
    accountProfile.hidden = true;
}

function setFormMode(mode) {
    const register = mode === "register";
    loginForm.hidden = register;
    registerForm.hidden = !register;
    showLoginButton.classList.toggle("is-active", !register);
    showLoginButton.setAttribute("aria-pressed", String(!register));
    showRegisterButton.classList.toggle("is-active", register);
    showRegisterButton.setAttribute("aria-pressed", String(register));
}

function showServiceError(error) {
    accountStatus.textContent = error?.message || "Account service is unavailable.";
}

async function loadProfile(user) {
    let result;
    try {
        result = await supabase
            .from("profiles")
            .select("full_name, role")
            .eq("id", user.id)
            .maybeSingle();
    } catch (error) {
        console.error("Profile lookup failed after authentication:", error);
        showProfile(user, null);
        accountStatus.textContent =
            "You’re signed in, but profile details could not be reached. Your dashboard is available; please try refreshing.";
        return null;
    }

    if (result.error) {
        console.error("Profile lookup failed after authentication:", result.error);
        showProfile(user, null);
        accountStatus.textContent =
            "You’re signed in, but profile details could not be loaded. Your dashboard is available; please try refreshing.";
        return null;
    }

    if (!result.data) {
        showProfile(user, null);
        accountStatus.textContent =
            "You’re signed in, but your database profile is missing. Ask the site owner to run the profile repair query in SETUP.md.";
        return null;
    }

    showProfile(user, result.data);
    accountStatus.textContent = "";
    return result.data;
}

showLoginButton.addEventListener("click", () => setFormMode("login"));
showRegisterButton.addEventListener("click", () => setFormMode("register"));
setFormMode("register");

async function submitAuthForm(form, action) {
    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    accountStatus.textContent = action === "login" ? "Signing in…" : "Creating your account…";

    try {
        const fields = Object.fromEntries(new FormData(form).entries());
        const email = String(fields.email).trim().toLowerCase();
        let result;

        if (action === "register") {
            const name = String(fields.name).trim();
            result = await supabase.auth.signUp({
                email,
                password: String(fields.password),
                options: {
                    data: { name },
                    emailRedirectTo: new URL("account.html", window.location.href).href
                }
            });
        } else {
            result = await supabase.auth.signInWithPassword({
                email,
                password: String(fields.password)
            });
        }

        if (result.error) {
            throw result.error;
        }

        form.reset();
        if (action === "register" && !result.data.session) {
            accountStatus.textContent =
                "Check your email to confirm your account, then return here to sign in.";
            setFormMode("login");
            return;
        }

        if (!result.data.user) {
            throw new Error("Authentication succeeded but no user profile was returned.");
        }
        const profile = await loadProfile(result.data.user);
        if (profile?.role === "admin") {
            window.location.assign("admin.html");
        }
    } catch (error) {
        showServiceError(error);
    } finally {
        submitButton.disabled = false;
    }
}

loginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitAuthForm(loginForm, "login");
});

registerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    submitAuthForm(registerForm, "register");
});

logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    accountStatus.textContent = "Signing out…";
    try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
        showForms();
        accountStatus.textContent = "You have signed out.";
    } catch (error) {
        showServiceError(error);
    } finally {
        logoutButton.disabled = false;
    }
});

if (!isSupabaseConfigured() || !supabase) {
    authForms.hidden = true;
    accountStatus.textContent =
        "Supabase is not configured. Add your project URL and publishable/anon key in supabase-config.js.";
} else {
    supabase.auth.getSession()
        .then(({ data, error }) => {
            if (error) throw error;
            if (data.session?.user) {
                return loadProfile(data.session.user);
            }
            accountStatus.textContent = "Create an account below, or choose Sign in.";
        })
        .catch(showServiceError);
}

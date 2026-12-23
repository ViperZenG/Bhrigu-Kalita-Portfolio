# Portfolio deployment (GitHub Pages + Supabase)

The website is a static site hosted on GitHub Pages. Supabase provides authentication and the Postgres database; Supabase Edge Functions handle contact submissions, Resend email notifications, admin access, and the visit counter. The PHP/MySQL endpoints have been removed.

## 1. Configure the Supabase project

1. Create a Supabase project and open its SQL Editor.
2. Run the complete contents of [`database.sql`](./database.sql). It creates the profile trigger, role protections, message and visit tables, and access policies. Public website clients cannot read messages, assign admin roles, or write visit counts directly.
3. In **Project Settings → API**, copy the project URL and the publishable key (or legacy `anon` key). Put only those public values in [`supabase-config.js`](./supabase-config.js):

   ```js
   export const supabaseConfig = {
       url: "https://YOUR_PROJECT_ID.supabase.co",
       anonKey: "YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"
   };
   ```

   The publishable/anon key is intended for browser use. **Never put the `service_role` key in this file or any other public website file.**

4. In **Authentication → URL Configuration**, set the Site URL to the deployed portfolio URL and add the account page to Redirect URLs. For a GitHub Pages project site, add:

   ```text
   https://YOUR_GITHUB_NAME.github.io/YOUR_REPOSITORY/account.html
   ```

   Enable email/password sign-in and set the minimum password length to 12 in the Auth password/security settings. Email confirmation is recommended; visitors will need to confirm their address before they can sign in.

## 2. Deploy the Edge Functions and email delivery

Install the Supabase CLI, sign in, and link this folder to the project:

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_ID
```

Set the Resend secrets in the Supabase project (the sender must be verified with Resend):

```sh
supabase secrets set RESEND_API_KEY=re_your_secret CONTACT_EMAIL=you@example.com CONTACT_FROM=verified@yourdomain.com
```

Deploy the functions:

```sh
supabase functions deploy contact
supabase functions deploy visit
supabase functions deploy admin-dashboard
```

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not copy the service-role key into GitHub Pages, browser code, or `supabase-config.js`.

Contact messages are written to the database before email is attempted. If Resend is misconfigured or unavailable, the message remains in the admin inbox and the visitor is told the email notification failed. The contact endpoint has basic per-email rate limiting and a honeypot field.

## 3. Create the first admin

1. Deploy the site and create your own account at `account.html`, using an email address you control.
2. After signup/confirmation, use the Supabase SQL Editor to promote only that account:

   ```sql
   UPDATE public.profiles
   SET role = 'admin'
   WHERE email = 'your-admin-email@example.com';
   ```

3. Sign out and sign back in. Admin accounts are redirected to `admin.html`. Regular signups are always assigned the `user` role. The admin Edge Function checks the authenticated user and database role on every call.

Do not grant admin to an account unless you control its email address. Admins can read the registered-user list and all contact messages.

If an existing user can authenticate but sees “database profile is missing,” run this repair query in the Supabase SQL Editor. It creates profiles only for Auth users that do not already have one and does not change existing roles:

```sql
INSERT INTO public.profiles (id, email, full_name, last_login_at)
SELECT
    id,
    email,
    left(COALESCE(raw_user_meta_data ->> 'name', ''), 120),
    last_sign_in_at
FROM auth.users
WHERE email IS NOT NULL
ON CONFLICT (id) DO NOTHING;
```

## 4. Test locally and publish

Opening `account.html` as `file:///...` cannot make API requests or load browser modules properly. Serve the folder over HTTP instead:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/account.html`. For production, push the site to GitHub, then set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the static site whenever `main` is updated. Verify that `supabase-config.js` contains the correct project URL/key, confirm signup email redirects, and test a contact submission before sharing the site.

If you previously created users in the removed PHP/MySQL backend, those accounts are not automatically transferred to Supabase. Users need to register again unless you arrange a secure, one-time data migration.

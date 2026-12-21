# Sign-in setup (Supabase Auth)

The hub has no passwords. Two ways in:

- **Google OAuth** for everyday use on the iPad (one tap, no email round trip).
- **Email magic link** as the fallback, for when Google is blocked or the account is not the one on the device.

Both end the same way: Supabase sends the browser back to the site with a
session in `localStorage`, and every request after that carries the user's JWT.
`src/lib/supabase.ts` already does the client side; this file is the dashboard
work that cannot live in code.

## 1. What the app calls

```ts
import { signInWithGoogle, signInWithMagicLink, signOut, getSession, onAuthStateChange } from './lib/supabase';

await signInWithGoogle();              // redirects to Google, comes back signed in
await signInWithMagicLink('me@example.com');
await signOut();

const session = await getSession();     // works offline, reads local storage
const stop = onAuthStateChange((session) => render(session));  // returns unsubscribe
```

The client is created with `flowType: 'pkce'` and `detectSessionInUrl: true`,
which is the combination that works on a static host with no server: the code
verifier stays in the browser, the redirect carries a `?code=`, and supabase-js
exchanges it for a session on load.

## 2. Supabase dashboard settings

**Authentication -> Providers -> Email**

- Enable **Email**.
- Leave **Enable email confirmations** on; the magic link template depends on it.
- The default *Magic Link* template is fine. It must contain
  `{{ .ConfirmationURL }}`, which is the link that comes back to the app.
- Leave "Allow new users to sign up" on. The first magic link creates the account.

**Authentication -> Providers -> Google**

1. Google Cloud Console -> **APIs & Services -> Credentials -> Create credentials -> OAuth client ID** -> type *Web application*.
2. **Authorised JavaScript origins**:
   - `https://<your-github-user>.github.io`
   - `http://localhost:5173`
3. **Authorised redirect URI** (this is Supabase, not the site):
   - `https://<project-ref>.supabase.co/auth/v1/callback`
4. Copy the Client ID and Client Secret into Supabase -> Providers -> Google -> Save.
5. In Google Cloud -> **OAuth consent screen**, either publish the app or keep it
   in *Testing* and add your own Google account as a test user. Testing mode is
   enough for one person and needs no verification; it caps you at 100 test users.

**Authentication -> URL Configuration**

| Field | Value |
| --- | --- |
| Site URL | `https://<your-github-user>.github.io/<repo>/` |
| Redirect URLs | see the list below |

The Site URL is the fallback destination. If a redirect is not in the allow
list, Supabase silently uses the Site URL instead, which is why a wrong Site URL
shows up as "the magic link opens localhost".

## 3. Exact redirect URLs to allow

```
https://<your-github-user>.github.io/<repo>/
https://<your-github-user>.github.io/<repo>/**
http://localhost:5173/
http://localhost:5173/**
http://localhost:4173/**
https://<project-name>.pages.dev/**
```

Add `https://your-domain.com/**` if you put a custom domain on Pages.
`**` matches any path under that prefix, so client-side routes such as
`/library/item/abc` are covered.

`defaultRedirectTo()` in `src/lib/supabase.ts` builds the redirect from
`window.location.origin + import.meta.env.BASE_URL`, so a Pages build at
`/<repo>/` and a local dev server at `/` both send the right value without
configuration.

## 4. Session lifetime, refresh and sign-out

Defaults are already safe; this is where to tighten them.

| Setting | Where | Default | What to use |
| --- | --- | --- | --- |
| JWT expiry | Authentication -> Sessions -> JWT expiry | 1 hour | 1 hour is fine; Supabase does not recommend going below 5 minutes |
| Time-box user sessions | Authentication -> Sessions | off | 30 days if you want a forced re-login monthly |
| Inactivity timeout | Authentication -> Sessions | off | 14 days for a study hub |
| Single session per user | Authentication -> Sessions | off | on, if only the iPad should stay signed in |

How the tokens work in this app:

- The access token is short-lived (1 hour by default). `autoRefreshToken: true`
  in `src/lib/supabase.ts` refreshes it in the background using the refresh
  token, so the user does not see it happen.
- The refresh token rotates on every use. If a refresh fails because the session
  was revoked (sign-out elsewhere, timeout reached), supabase-js emits
  `SIGNED_OUT` and `onAuthStateChange` fires, so the UI can send the user back to
  the sign-in screen.
- Session values live in `localStorage` under `sb-<project-ref>-auth-token`.
  That is why sign-out must clear local data, and why a shared device needs a
  passcode.

Sign-out clears the app's copy of the data, not just the token:

```ts
import { signOutSafely } from './lib/account';

const { lostWrites } = await signOutSafely();   // flush queue, then sign out
if (lostWrites > 0) warn(`${lostWrites} unsent change(s) were discarded`);
```

`signOut()` alone clears the row caches, pending flags and the outbound queue in
a `finally`, so nothing from the previous session stays readable on the device.
The Supabase session itself is also removed server-side, so the refresh token
cannot be replayed.

## 5. Email limits, and why Google should be the default

The built-in Supabase email sender allows **2 emails per hour per project**, on
every plan (Supabase docs, Auth rate limits, Dec 2026). A single user can also
request a magic link only once every 60 seconds, and each link expires after 1
hour. That is fine as a fallback and a hard wall if magic link is the only way
in: the third sign-in attempt in an hour silently never arrives.

Recommended setup:

- Use **Google** as the everyday sign-in.
- Keep the magic link for the day Google misbehaves.
- If magic link becomes primary, add custom SMTP (Resend, Postmark, Brevo) under
  Authentication -> Emails -> SMTP Settings. That lifts the cap to 30 auth emails
  per hour by default, and free tiers of those providers cover personal volume.

## 6. iPad notes

- If the site is added to the Home Screen as a web app, tapping a magic link
  opens **Safari**, not the installed app, so the session lands in Safari and the
  Home Screen app still looks signed out. Sign in with Google inside the app
  instead, or use the site in Safari.
- Safari can evict `localStorage` for sites unused for 7 days. That only costs
  the session (sign in again). Library data is in Supabase, not in the browser.
- Private browsing refuses `localStorage`. The app falls back to in-memory
  storage and works for the session, but nothing survives a reload.

## 7. First sign-in checklist

1. Open the deployed URL.
2. Sign in with Google.
3. Supabase -> **Table Editor -> profiles**: one row with your user id and a
   display name taken from the Google profile.
4. **Table Editor -> regions**: 12 rows (Shoulder, Elbow, ... Neurology).
   If this list is empty, the `on_auth_user_created` trigger did not run: re-run
   `supabase/schema.sql` and check Authentication -> Logs for a trigger error.
5. **Authentication -> Users**: your account, provider `google`.

## 8. Failures and what they mean

| Symptom | Cause |
| --- | --- |
| Magic link opens `localhost` | Site URL still the default, or the redirect is not in the allow list |
| `redirect_uri_mismatch` from Google | Google redirect URI is not `https://<project-ref>.supabase.co/auth/v1/callback` |
| Signed in, but inserts fail with `42501` | Not signed in on that request, or the session expired; check `getSession()` |
| `Invalid API key` | `VITE_SUPABASE_ANON_KEY` is the service key, a placeholder, or has whitespace |
| Sign-in works, `profiles` empty | Trigger missing: re-run the schema |
| Signup fails with a 500 in Auth logs | The `on_auth_user_created` trigger raised. It inserts the profile and 12 regions, so a failure blocks the signup itself. Re-run the schema and check the log line |
| Magic link says expired | Links last 1 hour by default; request a new one |
| `429 over_email_send_rate_limit` | More than 2 auth emails in an hour with the built-in sender; wait, or use Google, or add SMTP |

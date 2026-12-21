# Protecting the accounts behind the app

The app's security ends at the accounts that run it. Three of them can hand over everything: the email inbox (magic links land there), GitHub (the code and the deploy), and Supabase (the database). Cloudflare controls the domain and the edge.

This is written to be done once, properly, in about an hour, then checked for ten minutes a month. Menu names change between releases; when a name below does not match, look for the same idea.

Priority order, if time is short: email first, then GitHub, then Supabase, then Cloudflare.

---

## 1. The email account (the real root of trust)

A magic link is only as strong as the inbox it lands in. If someone reads that inbox, they are you.

1. **Turn on a passkey or an authenticator app**, not SMS. In Google: `myaccount.google.com`, then Security, then "How you sign in". Add a passkey (Face ID or fingerprint) and an authenticator app as a second method. In Outlook or iCloud the equivalent lives under Security, then "Advanced security" or "Two-factor authentication".
2. **Remove SMS as the only second factor.** SIM swap is a real attack on a +20 number and the easiest one to fall for.
3. **Save the recovery codes** offline: printed, or in the password manager's secure notes. Not in a note inside this app, not in the repository.
4. **Sign out of every other device** once (Security, then "Your devices"), then sign back in on the iPad and the phone. Remove anything you do not recognise before you continue.
5. **Check forwarding rules and filters.** An attacker who gets in often adds a hidden forward or a filter that deletes security mail. Look for rules you did not create.
6. **Turn on alerts for new sign-ins** if the provider offers them.

## 2. GitHub

1. **Add a passkey or a TOTP authenticator** in Settings, then Password and authentication. Save the recovery codes.
2. **Review sessions**: Settings, then Sessions. GitHub shows the IP and approximate location for each; sign out anything you do not recognise.
3. **Read the security log**: Settings, then Security log. It lists sign-ins, key additions and repository visibility changes.
4. **Personal access tokens**: Settings, then Developer settings. Delete any token you are not actively using, and give the ones you keep the smallest scope and the shortest expiry. A classic token with `repo` and no expiry is what turns a small leak into a full compromise.
5. **Deploy keys and GitHub Apps**: review the list. One unused deploy key with write access is enough.
6. **Keep the repository private** while it is a personal project. A public repo exposes the app's structure and every mistake in it.
7. **Require approval for Actions from forks** if the repo is ever public: Settings, Actions, General.

## 3. Supabase

1. **Turn on MFA for the account** (account settings, then security). TOTP is fine; a passkey if offered.
2. **Know which key is which.**
   - `anon` / publishable: public by design, ships in the browser, and is only safe because RLS is on.
   - `service_role` / secret: bypasses RLS completely. It belongs only in the Cloudflare Worker's environment variables and in your password manager. Never in a `VITE_` variable, never in a note, never in the repository.
3. **Rotate the service key** if it was ever pasted into a chat, a note, a screenshot or a commit. Rotating is cheap: create the new key, update the Worker secret, redeploy, revoke the old one. Rotate quarterly as routine.
4. **Database password**: store it in the password manager and change it if it has ever been shared.
5. **Auth settings**:
   - Keep email confirmation and email-enumeration protection on.
   - Trim the redirect URL allowlist to the exact production origin and `http://localhost:5173` for development. Every extra wildcard is an open redirect waiting to be used.
   - Turn passwords off if you use magic links only. Fewer auth paths, fewer ways in.
   - Keep the access token lifetime at one hour and refresh rotation on.
6. **RLS is not optional.** After every migration, run this in the SQL editor and confirm it returns no rows: `select tablename from pg_tables where schemaname='public' and rowsecurity=false;`
7. **Review the organisation members.** A personal project should have exactly one.
8. **Backups**: on the free plan, take a manual export before any risky migration. There is no point-in-time recovery to fall back on.

## 4. Cloudflare

1. **Turn on 2FA for the account**, preferring a hardware key or passkey over SMS.
2. **Scope API tokens**: a token that deploys Pages does not need account-wide DNS edit. One token per job, with an expiry date.
3. **Review members and audit logs** if the account is ever shared.
4. **Lock the domain**: registrar lock on, and the registrar account behind the same second factor. Losing the domain loses the app and any email on it.

## 5. Password manager

One manager, every account, unique passwords, no reuse between the university account, GitHub, Supabase, Cloudflare and email. A reused password is how a leak at one service becomes a breach at all of them. Keep recovery codes there too, in a secure note, and print the one for the email account.

## 6. Devices

The iPad and the iPhone are where this app will actually be used.

1. **A device passcode of six digits or more**, with Face ID or Touch ID, on both. A four-digit code is guessable in a few minutes by someone holding the device.
2. **Turn on Stolen Device Protection** (iOS 17.3 and later, under Face ID and Passcode). It blocks the "change the Apple ID password with the device passcode" path that device thieves use.
3. **Review the Apple ID device list** (Settings, your name, then the device list). Remove anything old or unfamiliar.
4. **Automatic updates on**, at least for the OS and Safari. Most real compromises of a phone are known bugs patched weeks earlier.
5. **No jailbreak, no configuration profiles from strangers, no "free" app that asks for a management profile.**
6. **Browser extensions**: on desktop, remove anything you do not use. An extension with access to all sites can read the session and every note, and no CSP stops it.

## 7. The monthly ten-minute check

| Check | Where |
| --- | --- |
| Sessions you do not recognise | GitHub Sessions, Supabase account, Cloudflare, email provider |
| New tokens, keys or deploy keys | GitHub Developer settings, Supabase API keys, Cloudflare API tokens |
| Security emails you did not trigger | Inbox, including the spam folder |
| `npm audit` and dependency alerts | GitHub Security tab |
| RLS still on for every table | The SQL query in section 3.6 |
| A backup or export taken this month | Supabase export or the app's export button |

## 8. Lost or stolen device

Do these in order. The first two take a minute and remove most of the risk.

1. **Sign out everywhere, from a device you still control.** Supabase: revoke all refresh tokens (dashboard, or `auth.admin.signOut` with the user id). GitHub: Sessions, then sign out of all sessions. Email: "Your devices", sign out all. Apple: `appleid.apple.com`, Devices, remove the device.
2. **Change the email password**, then the GitHub, Supabase and Cloudflare passwords. Email first: every other reset goes through it.
3. **Rotate the Supabase service key and any GitHub token** that was on the device.
4. **Read the audit trails** for the window between losing the device and revoking: GitHub security log, Supabase auth logs, Cloudflare audit log.
5. **If the device had the app open**, assume the local session and any downloaded library were readable. Revocations stop further access; they cannot undo a read.
6. **Wipe the device remotely** (Find My, or the Android equivalent) once the account actions are done. A wiped device cannot approve a sign-in you still need.
7. **Tell the university** if the device had their accounts or their LMS session on it.

## 9. If you think the account was compromised

1. Revoke sessions and rotate keys (section 8, steps 1 to 3). Do not skip the email password.
2. Read the audit logs for what the attacker did: new users, new rows, exports, new tokens.
3. Check the deployed site for changes you did not make (Cloudflare deployment history).
4. Check the repository for commits you did not make, and for new collaborators or workflows.
5. Restore from a known-good state: redeploy the last commit you trust, and restore the database from a backup if rows were deleted or altered.
6. Only then change code or configuration, and write down what happened so the next review can see it.

## 10. What not to do

- Do not put the service key in a `VITE_` variable. Anything with that prefix is compiled into the browser bundle.
- Do not store the service key in a note inside the app you are protecting. The notes table is what the key protects.
- Do not reuse the university password here, and do not reuse this password there.
- Do not disable RLS "temporarily" to debug a query. Use the SQL editor, which runs with your own privileges, or a policy you delete afterwards.
- Do not paste tokens into a chat with an AI assistant, including this one. If you already did, rotate them.
- Do not trust a link in an email that asks you to sign in. Open the site directly.

# Transplant checklist

Read only the section for the capability you are moving.

## Always
- No secrets, real emails, domains, client names or IDs left in code, seeds or fixtures (`grep -ri` the source's name).
- Only public env vars (`NEXT_PUBLIC_*`, `VITE_*`, `EXPO_PUBLIC_*`) reach the browser. Validate env at startup.
- Users see neutral error text; the server logs the cause. Never swallow an error.
- No dead code, TODOs, commented-out blocks or placeholder UI made during the move.

## security (every transplant)
- **Input:** a strict schema at every server boundary (route, action, job, webhook): types, length limits, enums, unknown keys rejected, `__proto__`/`constructor` keys refused.
- **SQL:** parameters only. Remove any `*Unsafe` raw query and any SQL built from strings. Dynamic identifiers go through `format('%I')`. Escape `%` and `_` in LIKE search input. Every SECURITY DEFINER function sets `search_path = ''`.
- **Code and shell:** no `eval`, `new Function`, `child_process` or `exec`/`spawn` with user data. If a binary is unavoidable, call it with a fixed command and an argument array, never through a shell.
- **HTML:** never render untrusted HTML (`dangerouslySetInnerHTML`, `innerHTML`, `v-html`). Escape every value interpolated into email templates. Render SVG only as `<img src>`.
- **Redirects:** only same-origin relative paths (`/x`, never `//x`, `\x` or a scheme).
- **Sessions:** cookies are `HttpOnly`, `Secure` and `SameSite=Lax`, with the `__Host-` prefix where possible. No tokens in localStorage, URLs or logs. On mobile, use the secure store, not plain async storage.
- **Secrets:** nothing secret behind a public env prefix. Scan the built client bundle for the secret's name.
- **Mutations:** check Origin (CSRF), rate-limit them, and require a recent sign-in for sensitive ones.
- **Headers:** a strict CSP (nonces, `frame-ancestors 'none'`), HSTS, `nosniff`, Referrer-Policy and Permissions-Policy.
- **Uploads:** check type by magic bytes (never by extension or client MIME). Refuse SVG, HTML, polyglots and double extensions. Re-encode images to strip payloads and metadata. Apply a size limit, use server-generated random names, store privately, and serve through signed URLs or a route with `Content-Disposition` and `nosniff`.
- **Dependencies:** a frozen lockfile, an audit at high severity in CI, and a Dependabot or Renovate schedule. Do not carry over a source's outdated pins without checking them.

## auth
- Every entry screen (sign-up, sign-in, reset, inline) uses one account form.
- Rate-limit sign-in, sign-up, reset and OTP routes. Responses must not reveal whether an account exists.
- Sensitive actions (delete account, change email, MFA, sessions) need a recent sign-in, checked on the server.
- Sessions can be listed and revoked, and MFA can be enforced server- or database-side.

## admin / rbac
- Roles are checked on the server or in the database, never only by hiding a button.
- Every admin write goes to an audit log (actor, action, target, before/after, time).
- Lists use keyset pagination (`created_at, id` cursor) with a hard limit, never OFFSET.
- No admin can lock out the last admin, or raise their own role.

## db
- Index every filter, join, order and foreign key.
- With RLS: wrap `(select auth.uid())`, and new tables get the same restrictive policies as existing ones.
- Foreign keys to users CASCADE or SET NULL so account deletion works.
- Retryable writes are idempotent (unique key with ON CONFLICT).

## billing / email / upload
- Each provider sits behind one module, and a provider being "connected" is never faked.
- Verify webhook signatures, and handle each event id once.
- Uploads go to a private, owner-prefixed path and are read through signed URLs. Check size and type on the server.

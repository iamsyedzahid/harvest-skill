# Transplant checklist

Read only the section for the capability you are moving.

## Always
- No secrets, real emails, domains, client names or IDs left in code, seeds or fixtures (`grep -ri` the source's name).
- Only public env vars (`NEXT_PUBLIC_*`, `VITE_*`, `EXPO_PUBLIC_*`) reach the browser. Validate env at startup.
- Users see neutral error text; the server logs the cause. Never swallow an error.
- No dead code, TODOs, commented-out blocks or placeholder UI made during the move.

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

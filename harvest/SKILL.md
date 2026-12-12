---
name: harvest
description: Audit any repo's security and fill its gaps, and pull working, proven code (auth, sign-in/up, MFA, admin portal, roles, billing, email, uploads, pagination, env, errors, UI kit) out of any existing repo or the boilerplate catalog into the current project instead of writing it from scratch. Use when starting a project, adding a standard feature, when the user says "take X from repo Y", "reuse", "boilerplate", or "don't write it from scratch", or asks to check or harden a project's security.
---

# Harvest

Goal: the smallest correct transplant. Read summaries, not trees. Never read a file you are not going to keep.

## 1. Need (no tools)
List the capabilities the target needs (auth, admin, rbac, billing, email, upload, db, env, ratelimit, realtime, jobs, ui, pagination, errors) and the target stack (read only its package.json and AGENTS.md/CLAUDE.md).

## 2. Sources, cheapest first
1. A source with `MODULES.md` (the boilerplate repo or any repo that has one): pick module ids from it and go to step 4.
2. Any other repo: `node <skill>/scripts/harvest.mjs scan <repo>` → stack, licence, and per-capability candidate files.
3. Nothing suitable: write it yourself, following `references/checklist.md`.

## 3. Rights gate
`scan.license` decides the method:
- Permissive licence, or the user owns the repo → **copy** (keep the licence notice when it requires one).
- No licence or a third-party/client repo → **pattern-only**: read the closure, then write fresh code. Carry over no names, schema, branding, URLs or business rules.

## 4. Closure
`harvest.mjs closure <repo> <entry files>` → exact files, line count, packages, env vars and `risks`. Pick the entry points from the scan's `top` list (the route/service/guard, not helpers).
- Over about 1500 lines, or reaching into unrelated features: choose a narrower entry or cut at an interface.
- `unresolved` non-empty: a generated or aliased file, so find it before you copy.
- `risks` non-empty (eval, shell, raw SQL, HTML injection, tokens in storage, secrets, open redirects, uploads checked by extension): fix each one in the transplant using the checklist's security section. Never carry one over.
Copy with `harvest.mjs copy <repo> <dest-tmp> <entries>`, then move the files into the target's layout.

## 5. Adapt (the only step that needs judgment)
Rename to the target's conventions, swap to the target's existing helpers (never a second copy of a rule), map env vars into the target's env schema, add packages at the versions the target already pins, and delete anything the target did not ask for. Apply `references/checklist.md`, starting with the security section.

## Security mode
Use it when asked to check or harden security, and at the end of every harvest.
1. `harvest.mjs audit <target>` → `missing` controls (input schemas, CSP and nonce, HSTS, CSRF/origin check, rate limit, cookie flags, MFA, recent sign-in, safe redirects, HTML escaping, upload magic bytes and re-encoding, signed URLs, env validation, audit log, secure mobile storage, lint bans, lockfile, dependency updates, CI audit, code scanning, SECURITY.md) and `risks` with file:line.
2. Fix every `risks` hit first: read only the flagged lines. If a use is deliberate and safe (for example a fixed-binary `execFile` wrapper), mark it `// harvest-ignore: <why it is safe>` and report it. Never mark one just to clear the audit.
3. For each `missing` control, `audit` a source repo (the boilerplate's `security/` kit first). Its `controls` entries name the files to harvest. Take each one through steps 3–6.
4. Re-run `audit` on the target. It is done when `risks` is empty and each control still in `missing` doesn't apply to the target, with the reason stated (for example, no uploads, so no upload controls).
Pattern matching finds most issues, not all: still review authorization logic (who can read or change which row) by hand.

## 6. Prove
Run the target's typecheck, lint, tests and build. Add a test for every guard or policy you brought over. Report what was harvested, from where, under which method (copy or pattern), and the actual results.

<div align="center">

# harvest

**Stop asking agents to rewrite auth for the hundredth time.**

An agent skill that audits any repository's security, finds the code it's missing, and lifts proven, working code (sign-in, MFA, admin portals, roles, uploads) into your project, with a licence check.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node ≥ 18](https://img.shields.io/badge/node-%E2%89%A518-339933?logo=node.js&logoColor=white)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen)
![Agent Skills](https://img.shields.io/badge/Agent%20Skills-compatible-8A2BE2)

[Quick start](#quick-start) · [How it works](#how-it-works) · [Commands](#commands) · [Security audit](#security-audit) · [Licence gate](#the-licence-gate) · [Contributing](#contributing)

</div>

---

## Why

Most of an app is code you have already written somewhere else: account forms, session handling, role guards, audit logs, paginated admin tables. Coding agents rewrite it from scratch every time. That burns tokens and usually ships a weaker version than the one already proven in production.

`harvest` lets the agent **find** that code, **measure** what it depends on, **transplant** the smallest correct slice and **prove** it works in the new project.

| Without harvest | With harvest |
| --- | --- |
| The agent reads whole directory trees to understand a repo | One `scan` call returns a compact JSON map of stack, licence and capabilities |
| Copied files break on missing helpers, aliases and env vars | `closure` lists every local file, package and env var the entry point needs |
| Licence and client-code questions are ignored | A licence gate chooses between copying and rewriting from the pattern |
| Vulnerable code is copied along with the rest | `risks` flags it by file and line, and the transplant must fix it |
| "Works on my machine" | Every transplant ends with typecheck, lint, tests and build in the target |

## Quick start

**Claude Code**

```bash
git clone https://github.com/iamsyedzahid/harvest-skill.git
mkdir -p ~/.claude/skills && cp -r harvest-skill/harvest ~/.claude/skills/harvest
```

**Other agents** (Codex, Cursor, Gemini CLI, …): add `harvest/SKILL.md` to the agent's instructions or rules. The script runs anywhere Node 18 or later is installed.

Then ask in plain language:

> Add email sign-in with TOTP and an admin users page to this app. Harvest from `../old-project`.

## How it works

```
 need ──▶ source ──▶ licence gate ──▶ closure ──▶ adapt ──▶ prove
  │         │             │              │          │         │
 what the  MODULES.md   copy or       exact      target's   typecheck
 target    catalog, or  pattern-only  files,     helpers,   lint, test,
 needs     `scan`                     pkgs, env  names, env build
```

1. **Need:** the agent lists the capabilities the target needs, reading only its `package.json` and agent docs.
2. **Source:** repos that ship a `MODULES.md` catalog, such as [boilerplate](https://github.com/iamsyedzahid/boilerplate), are used directly. Any other repo is scanned.
3. **Licence gate:** permissive or self-owned code is copied. Anything else is reimplemented from the pattern.
4. **Closure:** follows relative imports, tsconfig path aliases and workspace packages to get the exact set of files.
5. **Adapt:** renames to the target's conventions and reuses its existing helpers instead of adding second copies.
6. **Prove:** runs the target's own checks and adds tests for every guard or policy brought over.

## Commands

All commands print a single line of JSON, so the agent spends its context on decisions, not on reading trees.

| Command | Purpose |
| --- | --- |
| `scan <repo>` | Stack (frameworks, auth, data, UI, validation), licence, agent docs, and candidate files for 16 capabilities |
| `closure <repo> <entry…>` | Local file closure, line count, npm packages, env vars, unresolved imports, and **risks** (eval, shell, raw SQL, HTML injection, tokens in storage, hard-coded secrets, open redirects, uploads checked by extension) with file and line |
| `copy <repo> <dest> <entry…>` | Copies the closure to `dest`, preserving relative paths |
| `audit <repo>` | Security audit: 34 controls marked found (with the files to harvest) or **MISSING**, plus every risky line in the repo |

```bash
$ node harvest/scripts/harvest.mjs closure ../app apps/web/src/lib/server/auth.ts
{"files":["apps/web/src/lib/server/auth.ts","packages/shared/src/auth-rules.ts", "..."],
 "lines":2734,"packages":["@supabase/supabase-js"],
 "env":["RECENT_SIGNIN_MINUTES","SUPABASE_SERVICE_ROLE_KEY","SUPABASE_URL"],"unresolved":[],"risks":[]}
```

A closure over about 1,500 lines, or one that reaches into unrelated features, tells the agent to pick a narrower entry point or to cut at an interface.

## Security audit

`audit` checks a repo against the controls coding agents most often forget, and finds the code to fill each gap.

```bash
$ node harvest/scripts/harvest.mjs audit ./my-app
{"missing":["securityHeaders","cspNonce","uploadMagicBytes","ciAudit","dependencyUpdates"],
 "risks":{"html":{"count":1,"at":["src/components/bio.tsx:14"]},"uploadByExtension":{"count":1,"at":["src/api/upload.ts:9"]}},
 "controls":{"inputSchemas":["src/lib/input.ts"],"rateLimit":["src/server/rate-limit.ts"],"...":"..."}}
```

| Area | Controls checked |
| --- | --- |
| Input | strict schemas, parameterised SQL, safe redirects, HTML escaping, lint bans on `eval`, shell, raw SQL and HTML injection |
| Browser | CSP with nonces, HSTS, `nosniff`, frame protection, CSRF/origin checks, HttpOnly, Secure and SameSite cookies |
| Identity | password hashing, MFA, recent sign-in for sensitive actions, server-side guards, row-level security, audit log |
| Files | magic-byte type checks, re-encoding, random names, signed URLs |
| Secrets | env validation, public-prefix discipline, no committed `.env`, secure mobile storage |
| Supply chain | lockfile, Dependabot or Renovate, audit in CI, CodeQL or Semgrep, `SECURITY.md` |

Lint configs that ban dangerous APIs count as a control, not a risk. Repo-wide settings are read from the git root, so a monorepo app is not marked down for them.

## The licence gate

| Source | Method |
| --- | --- |
| MIT, Apache-2.0, BSD or ISC, or a repo you own | **Copy**, keeping any required notice |
| No licence, proprietary or client code | **Pattern-only**: read, then write fresh code with no names, schema, branding or business rules carried over |

`scan` reports a missing licence as *all rights reserved*, so the agent defaults to the safe path.

## Repository layout

```
harvest/
├── SKILL.md                 # the skill (about 40 lines, loaded on demand)
├── scripts/harvest.mjs      # scan, closure, copy (zero dependencies)
└── references/checklist.md  # per-capability transplant checks, read one section at a time
```

## Pairs well with

- **[boilerplate](https://github.com/iamsyedzahid/boilerplate):** production-grade starter presets whose `MODULES.md` catalogs are made for `harvest`.

## Contributing

Issues and pull requests are welcome. Keep the skill small: every line of `SKILL.md` costs context in every session that loads it. New capability detectors belong in `CAPS` in `harvest.mjs`, and new checks in the matching section of `checklist.md`.

## Security

`harvest` only reads and copies local files, and makes no network calls. Review harvested code before committing it, as you would any copied code. Report vulnerabilities privately through GitHub Security Advisories.

## Licence

[MIT](LICENSE) © 2026 Syed Zahid Hussain

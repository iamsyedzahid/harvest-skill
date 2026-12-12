# harvest

An agent skill that lifts working code out of any repository into your project, so the agent does not write auth, admin portals, roles, billing or uploads from scratch.

```
scan     → what the repo is, its licence, and where each capability lives
closure  → the exact files, packages and env vars that one entry point needs
copy     → transplant that closure, then adapt and prove it
```

The script has no dependencies and prints compact JSON, so the agent reads summaries, not file trees. A licence gate decides between **copy** (permissive or your own repo) and **pattern-only** (no licence or client code: it reads the code and writes fresh code).

It works best with sources that ship a `MODULES.md` catalog, such as [boilerplate](https://github.com/iamsyedzahid/boilerplate).

## Install

```bash
# Claude Code, all projects
git clone https://github.com/iamsyedzahid/harvest-skill ~/.claude/skills-src/harvest-skill
cp -r ~/.claude/skills-src/harvest-skill/harvest ~/.claude/skills/harvest
```
Other agents: point them at `harvest/SKILL.md`. Node 18 or later is required.

## Use

> Add sign-in with TOTP and an admin users page. Harvest from ../old-crm.

```bash
node harvest/scripts/harvest.mjs scan ../old-crm
node harvest/scripts/harvest.mjs closure ../old-crm apps/api/src/auth/auth.guard.ts
node harvest/scripts/harvest.mjs copy ../old-crm ./.harvest apps/api/src/auth/auth.guard.ts
```

MIT licence.

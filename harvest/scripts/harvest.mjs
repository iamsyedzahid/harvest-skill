#!/usr/bin/env node
// Zero-dependency repo harvester. Prints compact JSON so an agent spends tokens on decisions, not on reading trees.
//   scan <repo>                      stack + capability candidates
//   closure <repo> <entry...>        local import closure + packages + env vars of the entries
//   copy <repo> <dest> <entry...>    copy the closure, keeping relative paths
import fs from "node:fs";
import path from "node:path";

const IGNORE = new Set(["node_modules", ".git", ".next", "dist", "build", ".turbo", ".expo", "coverage", ".output", ".vercel", "android", "ios", "__pycache__", ".venv"]);
const CODE = /\.(m?[jt]sx?|cjs|py|go|rs|sql|prisma|vue|svelte)$/;
const EXT = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js"];

const CAPS = {
  auth: /(auth|sign-?in|sign-?up|login|session|password|oauth|mfa|totp|2fa|otp)/i,
  admin: /(admin|staff|backoffice|moderat|audit)/i,
  rbac: /(role|permission|guard|policy|rbac|acl)/i,
  billing: /(billing|stripe|payment|checkout|subscription|invoice|plan)/i,
  email: /(mail|smtp|resend|sendgrid|notif)/i,
  upload: /(upload|storage|s3|bucket|media|image)/i,
  db: /(schema\.prisma|migrations?\/|drizzle|repositor|seed)/i,
  env: /(env\.(ts|js|mjs)|config\/env|\.env\.example)/i,
  ratelimit: /(rate-?limit|throttl)/i,
  realtime: /(realtime|socket|websocket|pusher|sse)/i,
  jobs: /(queue|worker|cron|job)/i,
  ui: /(components\/ui\/|design-system|packages\/ui\/)/i,
  pagination: /(paginat|cursor)/i,
  errors: /(error|safety|messages)\.(ts|js)$/i,
  i18n: /(i18n|locale|translations?)/i,
  tests: /(\.test\.|\.spec\.|__tests__)/i,
};

function walk(root, out = [], dir = root) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(root, out, p);
    else out.push(path.relative(root, p).split(path.sep).join("/"));
  }
  return out;
}

const readJSON = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } };

function stack(root, files) {
  const deps = {};
  for (const f of files.filter((f) => f.endsWith("package.json"))) {
    const j = readJSON(path.join(root, f));
    Object.assign(deps, j?.dependencies, j?.devDependencies);
  }
  const has = (...n) => n.filter((x) => deps[x]);
  const pick = (re) => Object.keys(deps).filter((d) => re.test(d));
  return {
    pm: ["bun.lock", "bun.lockb", "pnpm-lock.yaml", "yarn.lock", "package-lock.json"].find((l) => files.includes(l)) ?? null,
    frameworks: has("next", "@tanstack/react-start", "@remix-run/react", "vite", "expo", "@nestjs/core", "express", "hono", "fastify", "nuxt", "svelte"),
    auth: [...has("better-auth", "next-auth", "@auth/core", "lucia", "@clerk/nextjs"), ...pick(/^@supabase\//)],
    data: has("prisma", "@prisma/client", "drizzle-orm", "mongoose", "kysely", "typeorm"),
    ui: [...has("tailwindcss", "@mui/material", "@chakra-ui/react"), ...(pick(/^@radix-ui\//).length ? ["radix"] : [])],
    validation: has("zod", "valibot", "yup"),
    python: files.some((f) => /(requirements\.txt|pyproject\.toml)$/.test(f)),
    monorepo: files.some((f) => /(pnpm-workspace\.yaml|turbo\.json|nx\.json)$/.test(f)),
  };
}

function scan(root) {
  const files = walk(root);
  const caps = {};
  for (const f of files) {
    if (!CODE.test(f) && !f.endsWith(".env.example")) continue;
    for (const [k, re] of Object.entries(CAPS)) if (re.test(f)) (caps[k] ??= []).push(f);
  }
  // Cap per capability: the agent asks for closure on the few it picks, never the full list.
  for (const k in caps) {
    const all = caps[k];
    caps[k] = { count: all.length, top: all.sort((a, b) => a.split("/").length - b.split("/").length).slice(0, 12) };
  }
  const docs = files.filter((f) => /^(README|AGENTS|CLAUDE|ARCHITECTURE|MODULES|CONTRIBUTING)\.md$/i.test(path.basename(f)) && f.split("/").length <= 3);
  const lic = files.find((f) => /^LICEN[SC]E/i.test(f));
  return { root, files: files.length, license: lic ? fs.readFileSync(path.join(root, lic), "utf8").split("\n")[0].trim() : "NONE (all rights reserved: harvest patterns, not code)", stack: stack(root, files), docs, caps };
}

// Aliases live in the nearest tsconfig (often per app in a monorepo), so resolve them per directory.
const aliasCache = new Map();
function aliasesFor(dir, root) {
  if (aliasCache.has(dir)) return aliasCache.get(dir);
  let al = [];
  for (const f of ["tsconfig.json", "jsconfig.json"]) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) continue;
    const j = (() => { try { return JSON.parse(fs.readFileSync(p, "utf8").replace(/^\s*\/\/.*$/gm, "").replace(/,(\s*[}\]])/g, "$1")); } catch { return null; } })();
    for (const [k, v] of Object.entries(j?.compilerOptions?.paths ?? {})) al.push([k.replace("*", ""), path.join(dir, j.compilerOptions.baseUrl ?? ".", v[0].replace("*", ""))]);
  }
  if (!al.length && dir !== root && dir.startsWith(root)) al = aliasesFor(path.dirname(dir), root);
  aliasCache.set(dir, al);
  return al;
}

// Workspace packages are local code, not npm dependencies: follow them into their source.
function workspaces(root) {
  const map = new Map();
  for (const f of walk(root).filter((f) => f.endsWith("package.json") && f !== "package.json")) {
    const j = readJSON(path.join(root, f));
    if (!j?.name) continue;
    const dir = path.join(root, path.dirname(f));
    const entry = typeof j.exports === "string" ? j.exports : j.exports?.["."]?.import ?? j.exports?.["."]?.default ?? j.exports?.["."] ?? j.main ?? "src/index";
    map.set(j.name, { dir, entry: typeof entry === "string" ? entry : "src/index" });
  }
  return map;
}

function resolveFile(base) {
  if (fs.existsSync(base) && fs.statSync(base).isFile()) return base;
  for (const e of EXT) if (fs.existsSync(base + e)) return base + e;
  for (const e of [".ts", ".tsx"]) { const b = base.replace(/\.js$/, e); if (b !== base && fs.existsSync(b)) return b; }
  return null;
}

// Patterns that must be fixed during the transplant, never carried over silently.
const RISKS = {
  eval: /\beval\s*\(|new\s+Function\s*\(/,
  shell: /child_process|\bexecSync\b|\bspawnSync\b|shell:\s*true/,
  rawSql: /\$(queryRaw|executeRaw)Unsafe|\.raw\(\s*`[^`]*\$\{|query\(\s*`[^`]*\$\{/,
  html: /dangerouslySetInnerHTML|\.innerHTML\s*=|v-html/,
  tokenInStorage: /(localStorage|sessionStorage|AsyncStorage)\.setItem\([^)]*(token|session|jwt)/i,
  hardcodedSecret: /(sk_live_|sb_secret_[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY)/,
  openRedirect: /redirect\([^)]*(req\.|searchParams|query\.|params\.)/,
  uploadByExtension: /\.(originalname|name)\.(split|endsWith)|path\.extname\(/,
};

function closure(root, entries) {
  root = path.resolve(root);
  const ws = workspaces(root);
  const seen = new Set(), pkgs = new Set(), env = new Set(), unresolved = new Set(), risks = [];
  const stackq = entries.map((e) => path.resolve(root, e));
  const IMP = /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|require\(\s*['"]([^'"]+)['"]\s*\)|^\s*import\s+['"]([^'"]+)['"]/gm;
  const ENV = /(?:process\.env|import\.meta\.env)\.([A-Z0-9_]+)|process\.env\[['"]([A-Z0-9_]+)['"]\]/g;
  while (stackq.length) {
    const f = stackq.pop();
    if (seen.has(f) || !fs.existsSync(f)) continue;
    seen.add(f);
    const src = fs.readFileSync(f, "utf8");
    for (const m of src.matchAll(ENV)) env.add(m[1] ?? m[2]);
    const lines = src.split("\n");
    for (const [kind, re] of Object.entries(RISKS)) {
      const i = lines.findIndex((l) => re.test(l));
      if (i >= 0) risks.push(`${kind} ${path.relative(root, f).split(path.sep).join("/")}:${i + 1}`);
    }
    for (const m of src.matchAll(IMP)) {
      const s = m[1] ?? m[2] ?? m[3] ?? m[4];
      let target = null;
      if (s.startsWith(".")) target = resolveFile(path.resolve(path.dirname(f), s));
      else {
        const a = aliasesFor(path.dirname(f), root).find(([k]) => s.startsWith(k));
        const name = s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0];
        const w = ws.get(name);
        if (a) target = resolveFile(path.join(a[1], s.slice(a[0].length)));
        else if (w) target = resolveFile(path.join(w.dir, s === name ? w.entry : path.join("src", s.slice(name.length + 1))));
        else if (!s.startsWith("node:")) { pkgs.add(s.startsWith("@") ? s.split("/").slice(0, 2).join("/") : s.split("/")[0]); continue; }
      }
      if (target) stackq.push(target); else if (s.startsWith(".")) unresolved.add(`${path.relative(root, f)} -> ${s}`);
    }
  }
  const rel = [...seen].map((f) => path.relative(root, f).split(path.sep).join("/")).sort();
  const lines = [...seen].reduce((n, f) => n + fs.readFileSync(f, "utf8").split("\n").length, 0);
  return { files: rel, lines, packages: [...pkgs].sort(), env: [...env].sort(), unresolved: [...unresolved], risks };
}

function copy(root, dest, entries) {
  const c = closure(root, entries);
  for (const f of c.files) {
    const to = path.join(dest, f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(path.join(root, f), to);
  }
  return { copied: c.files.length, dest, packages: c.packages, env: c.env, unresolved: c.unresolved, risks: c.risks };
}

const [cmd, repo, ...rest] = process.argv.slice(2);
if (!cmd || !repo) { console.error("usage: harvest.mjs scan <repo> | closure <repo> <entry...> | copy <repo> <dest> <entry...>"); process.exit(2); }
const out = cmd === "scan" ? scan(path.resolve(repo)) : cmd === "closure" ? closure(repo, rest) : cmd === "copy" ? copy(path.resolve(repo), path.resolve(rest[0]), rest.slice(1)) : null;
if (!out) { console.error(`unknown command ${cmd}`); process.exit(2); }
console.log(JSON.stringify(out));

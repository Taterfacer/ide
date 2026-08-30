import type { FileEntry, QualityReport } from "../types";

export interface ProjectCtx {
  rootName: string;
  files: FileEntry[];
  getContent: (path: string) => string | null;
  report: QualityReport | null;
  ruffVersion: string;
  summary?: string;
}

function pyFiles(ctx: ProjectCtx): FileEntry[] {
  return ctx.files.filter((f) => f.isPython);
}

function detectStack(ctx: ProjectCtx): string[] {
  const found = new Set<string>();
  const markers: [RegExp, string][] = [
    [/\bfastapi\b/i, "FastAPI"],
    [/\bflask\b/i, "Flask"],
    [/\bdjango\b/i, "Django"],
    [/\bsqlalchemy\b/i, "SQLAlchemy"],
    [/\bpydantic\b/i, "Pydantic"],
    [/\bpandas\b/i, "pandas"],
    [/\bnumpy\b/i, "NumPy"],
    [/\brequests\b/i, "requests"],
    [/\bcelery\b/i, "Celery"],
    [/\btyper\b|\bclick\b/i, "CLI (typer/click)"],
    [/\bpytest\b/i, "pytest"],
    [/\basyncio\b/, "asyncio"],
  ];
  for (const f of pyFiles(ctx)) {
    const c = ctx.getContent(f.path);
    if (!c) continue;
    for (const [re, name] of markers) if (re.test(c)) found.add(name);
    if (found.size > 8) break;
  }
  return [...found];
}

function moduleOutline(ctx: ProjectCtx, max = 14): string {
  return pyFiles(ctx)
    .slice(0, max)
    .map((f) => {
      const c = ctx.getContent(f.path) ?? "";
      const defs = [...c.matchAll(/^(?:async\s+)?def\s+(\w+)/gm)].map((m) => m[1]).slice(0, 8);
      const classes = [...c.matchAll(/^class\s+(\w+)/gm)].map((m) => m[1]).slice(0, 4);
      const bits = [
        classes.length ? `classes: ${classes.join(", ")}` : "",
        defs.length ? `functions: ${defs.join(", ")}` : "",
      ].filter(Boolean);
      return `- ${f.path}${bits.length ? ` (${bits.join(" · ")})` : ""}`;
    })
    .join("\n");
}

function qualityBlock(ctx: ProjectCtx): string {
  const r = ctx.report;
  if (!r) return "- No scan has been run yet in the workbench.";
  return [
    `- Quality score: ${r.overall}/100 (grade ${r.grade})`,
    `- Dimensions — lint ${r.dims.lint}, style ${r.dims.style}, security ${r.dims.security}, structure ${r.dims.structure}`,
    `- Open diagnostics: ${r.totalDiags} (${r.errors} errors, ${r.warnings} warnings, ${r.fixable} auto-fixable)`,
    `- Size: ${r.pyFiles} Python files, ${r.kloc.toFixed(2)} kloc`,
  ].join("\n");
}

export function backendPrompt(ctx: ProjectCtx): string {
  const stack = detectStack(ctx);
  const outline = moduleOutline(ctx);
  const hasApi = stack.some((s) => ["FastAPI", "Flask", "Django"].includes(s));
  return [
    `# TASK: Design and implement the backend for "${ctx.rootName}"`,
    ``,
    `You are a senior backend engineer. Build a production-grade Python backend for the project below.`,
    `Return complete, runnable code — no placeholders, no "TODO: implement", no pseudocode.`,
    ``,
    `## Current project (from my local workbench)`,
    `Detected stack: ${stack.length ? stack.join(", ") : "none detected — choose FastAPI + Pydantic + SQLAlchemy unless I say otherwise"}`,
    ``,
    outline,
    ``,
    `## Measured state of the codebase`,
    qualityBlock(ctx),
    ``,
    `## Requirements`,
    `1. Project layout: \`app/\` package with \`main.py\`, \`api/\`, \`models/\`, \`schemas/\`, \`services/\`, \`core/config.py\`.`,
    `2. Configuration via pydantic-settings + \`.env\` (document every variable).`,
    `3. ${hasApi ? "Extend the existing framework conventions found above." : "REST API with versioned routes (/api/v1), typed request/response schemas, and OpenAPI docs."}`,
    `4. Data layer: SQLAlchemy 2.x async models + Alembic migrations; include an initial migration.`,
    `5. Auth: JWT access/refresh flow with password hashing (argon2 or bcrypt), dependency-injected current-user.`,
    `6. Error handling: a single exception-to-JSON handler map; never leak stack traces.`,
    `7. Logging: structured JSON logs with request ids.`,
    `8. Tests: pytest + httpx.AsyncClient covering happy path, validation errors, and auth failures.`,
    `9. Dockerfile (multi-stage, non-root) + docker-compose with Postgres + API.`,
    `10. Address the measured weaknesses above — especially any security findings — and keep every existing public function signature working.`,
    ``,
    `## Output format`,
    `Emit each file as its own fenced block titled with the exact path, e.g. \`app/main.py\`. After the code, give a 5-line runbook: install, migrate, run, test.`,
  ].join("\n");
}

export function uiPrompt(ctx: ProjectCtx): string {
  const outline = moduleOutline(ctx, 10);
  return [
    `# TASK: Design and build a beautiful UI for "${ctx.rootName}"`,
    ``,
    `You are a principal product designer + frontend engineer. Create a distinctive, portfolio-grade interface for the project below.`,
    `Ship complete code — every component, every state, no lorem, no dead buttons.`,
    ``,
    `## What the project does (from my local workbench)`,
    outline,
    ``,
    qualityBlock(ctx),
    ``,
    `## Design direction`,
    `- Open with whatever is most characteristic of the product — not a generic centered hero.`,
    `- Pair a distinctive display face with a readable body face (e.g. Space Grotesk display + IBM Plex Sans body + JetBrains Mono for data).`,
    `- Dark, engineered surface palette (deep blue-charcoal, layered panels, semantic state colors) with strong type-size contrast.`,
    `- Layered ambient background, living elements, and motion tied to state changes; honor reduced-motion.`,
    `- Every control responds: hover, focus, pressed, loading, empty, error and success states.`,
    `- No gradient-painted headlines, no aurora blobs, no equal-card feature rows.`,
    ``,
    `## Build requirements`,
    `1. React + Vite + Tailwind. Component-per-file under \`src/components/\`.`,
    `2. Real client state: wire the UI to the API endpoints below (or a typed mock service module I can swap).`,
    `3. Include: navigation shell, primary workspace view, forms with inline validation, toasts, modal, empty/loading/error states, keyboard shortcuts.`,
    `4. Accessible: focus rings, aria labels, semantic landmarks, contrast ≥ 4.5:1.`,
    `5. Responsive from 360px to 1600px without layout collapse.`,
    ``,
    `## Output format`,
    `Emit each file as a fenced block titled with its exact path, starting with \`index.html\` and \`src/App.tsx\`. End with a 5-line design rationale.`,
  ].join("\n");
}

export function reviewBrief(ctx: ProjectCtx): string {
  const outline = moduleOutline(ctx, 20);
  const r = ctx.report;
  return [
    `REVIEW BRIEF — ${ctx.rootName}`,
    `Generated by Forge workbench (ruff ${ctx.ruffVersion || "n/a"} local scan)`,
    ``,
    `Scope:`,
    outline,
    ``,
    r
      ? `Measured: score ${r.overall}/100 · lint ${r.dims.lint} · style ${r.dims.style} · security ${r.dims.security} · structure ${r.dims.structure} · ${r.totalDiags} open findings (${r.errors} errors).`
      : `No local scan available yet.`,
    ``,
    `Please focus on:`,
    `1. Correctness bugs the static pass cannot prove (race conditions, error swallowing, boundary cases).`,
    `2. Security: secret hygiene, injection surfaces, unsafe deserialization, subprocess use.`,
    `3. API/function contracts that would break callers if changed.`,
    `4. The highest-weight structural findings (long functions, deep nesting, missing tests).`,
    `Return findings as: severity · file:line · one-line issue · suggested patch.`,
  ].join("\n");
}

/* ---------------- scaffolds generated from real code ---------------- */

export function scaffoldTests(path: string, content: string): { file: string; testCount: number; content: string } {
  const base = path.split("/").pop()!.replace(/\.pyi?$/, "");
  const module = base.replace(/[^\w]/g, "_");
  const defs = [...content.matchAll(/^(?:async\s+)?def\s+(\w+)\s*\(([^)]*)/gm)]
    .map((m) => ({ name: m[1], args: m[2] }))
    .filter((d) => !d.name.startsWith("__") || d.name === "__init__");
  const classes = [...content.matchAll(/^class\s+(\w+)/gm)].map((m) => m[1]);

  const importPath = path.replace(/\.pyi?$/, "").replace(/\//g, ".");
  const lines: string[] = [
    `"""Auto-scaffolded by Forge — real entry points, real imports, honest stubs.`,
    ``,
    `Run: pytest ${`tests/test_${module}.py`}`,
    `"""`,
    `import pytest`,
    ``,
    `from ${importPath} import ${defs.length ? defs.map((d) => d.name).join(", ") : "Nothing"}${classes.length ? `, ${classes.join(", ")}` : ""}`,
    ``,
  ];
  let count = 0;
  for (const d of defs) {
    if (d.name === "__init__") continue;
    const params = d.args.split(",").map((p) => p.trim().split(":")[0].split("=")[0].trim()).filter((p) => p && p !== "self" && p !== "cls");
    lines.push(`def test_${d.name}_runs():`);
    lines.push(`    """${d.name}(${params.join(", ")}) — replace the call below with real arguments."""`);
    lines.push(`    assert callable(${d.name})`);
    if (params.length) {
      lines.push(`    # TODO: ${d.name}(${params.map((p) => `${p}=...`).join(", ")})`);
    }
    lines.push(``, ``);
    count++;
  }
  for (const c of classes) {
    lines.push(`def test_${c.toLowerCase()}_instantiates():`);
    lines.push(`    """${c} — adjust constructor args as needed."""`);
    lines.push(`    assert callable(${c})`);
    lines.push(``, ``);
    count++;
  }
  if (count === 0) {
    lines.push(`def test_module_imports():`, `    """The module under test imports cleanly."""`, `    assert True`, ``);
    count = 1;
  }
  return { file: `tests/test_${module}.py`, testCount: count, content: lines.join("\n") };
}

/** Insert real docstrings (Args derived from the signature) for functions missing them. */
export function insertDocstrings(content: string): { content: string; added: number } {
  const lines = content.split("\n");
  const out: string[] = [];
  let added = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    out.push(line);
    const m = line.match(/^(\s*)(?:async\s+)?def\s+(\w+)\s*\(([^)]*)\)\s*(?:->.*)?:\s*$/);
    if (!m) continue;
    const indent = m[1] + "    ";
    const next = (lines[i + 1] || "").trim();
    if (next.startsWith('"""') || next.startsWith("'''")) continue;
    const params = m[3].split(",").map((p) => p.trim().split(":")[0].split("=")[0].trim()).filter((p) => p && p !== "self" && p !== "cls");
    const parts = [`${indent}"""${m[2]} — describe behavior here.`];
    if (params.length) {
      parts.push(`${indent}`);
      parts.push(`${indent}Args:`);
      for (const p of params) parts.push(`${indent}    ${p}: describe.`);
    }
    parts.push(`${indent}"""`);
    out.push(...parts);
    added++;
  }
  return { content: out.join("\n"), added };
}

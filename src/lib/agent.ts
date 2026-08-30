import type { AgentCtx, EditProposal, Settings } from "../types";
import { explainRule } from "./ruff";

export interface AgentAction {
  reply: string;
  /** run this async and stream the outcome as a follow-up agent message */
  run?: () => Promise<string>;
}

export const FALLBACK_REPLY =
  "I parse direct commands and execute them on your files — I didn't recognize that one.\n\n" +
  "Try: `scan`, `fix all`, `fix F401`, `rename foo to bar`, `add docstrings`, `write tests`, `run app.py`, `gap analysis`, `build me a backend`, `build me a beautiful ui`.\n\n" +
  "Want free-form conversation with edit proposals? Add an LLM API key in **Settings → Agent** and I'll route anything I can't parse to it, then show you diffs to approve before touching a file.";

const HELP = `Commands I execute directly on your folder (no pretending):

**Scanning & repair**
- \`scan\` / \`lint\` — run ruff (+ sandboxed flake8/bandit if enabled) and gap analysis
- \`fix all\` — apply every safe autofix across the project
- \`fix <CODE>\` e.g. \`fix F401\` — apply one rule, optionally \`in <file>\`
- \`fix file <path>\` — autofix a single file
- \`remove unused imports\` · \`sort imports\`
- \`autofix loop\` — toggle the iterative fix→rescan loop

**Writing & refactoring**
- \`rename <symbol> to <name>\` (optionally \`in <file>\`)
- \`add docstrings\` — insert signature-derived docstrings where missing
- \`write tests for <file>\` — scaffold a real pytest file from the actual defs
- \`save all\` — persist dirty files to disk (needs write permission)

**Diagnosis & insight**
- \`run <file>\` / \`diagnose\` — execute the file in the CPython sandbox, catch runtime errors
- \`gap analysis\` / \`score\` — structural gap report with grades
- \`explain <CODE>\` — what a rule means and how to fix it
- \`status\` — engine readiness

**Generation**
- \`build me a backend\` — full backend build prompt from your real codebase
- \`build me a beautiful ui\` — full UI build prompt
- \`review brief\` — CodeRabbit/Greptile/Qodo-ready review brief`;

function fmtFile(p: string): string {
  return `\`${p}\``;
}

export function interpret(input: string, ctx: AgentCtx): AgentAction {
  const text = input.trim();
  const lower = text.toLowerCase();

  if (!ctx.hasWorkspace()) {
    return {
      reply:
        "No project folder is attached yet. Pick a folder first — every command I run operates on real files through the File System Access API, so there is nothing to act on until you grant access.",
    };
  }

  if (/^(hi|hello|hey|yo|sup)\b/.test(lower) || lower === "help" || /what can you do|help me/.test(lower)) {
    return { reply: HELP };
  }

  if (/build.*(backend|api|server)|backend prompt|^backend$/.test(lower)) {
    return { reply: "Generated from your actual files, stack markers and last scan — paste this into any capable model:", run: async () => "___BACKEND_PROMPT___" };
  }
  if (/build.*(ui|frontend|interface)|ui prompt|beautiful (ui|frontend)|^ui$/.test(lower)) {
    return { reply: "Here is a design-system-grade UI prompt built from your real project outline:", run: async () => "___UI_PROMPT___" };
  }
  if (/review brief|coderabbit|greptile|qodo/.test(lower)) {
    return { reply: "Review brief assembled from your live scan data — hand it to CodeRabbit, Greptile or Qodo:", run: async () => "___REVIEW_BRIEF___" };
  }

  let m = lower.match(/^(?:run|diagnose|execute|test run)(?:\s+(?:file\s+)?([\w./\\-]+))?$/);
  if (m) {
    const target = m[1] || ctx.openPath() || "";
    return {
      reply: target ? `Booting the sandbox and executing ${fmtFile(resolvePathLike(target, ctx) ?? target)}…` : "Open a Python file first (or tell me which one: `run app.py`).",
      run: target
        ? async () => {
            const res = await ctx.runDiagnose(target);
            if (!res) return "I couldn't resolve that file in your project.";
            return diagSummary(res);
          }
        : undefined,
    };
  }

  if (/fix\s*(all|everything|the project)|^fix$|autofix all/.test(lower)) {
    return {
      reply: "Applying every safe autofix across the project…",
      run: async () => {
        const r = await ctx.fixAll();
        return r.fixed === 0
          ? "Nothing left to autofix — the remaining findings need human judgment (or a rule that has no safe fix)."
          : `Applied **${r.fixed} fixes** across **${r.files} files**. They are staged in memory and marked dirty — say \`save all\` to write them to disk.`;
      },
    };
  }

  m = text.match(/fix\s+([A-Z]{1,5}[0-9]{1,4})(?:\s+in\s+([\w./\\-]+))?/i);
  if (m) {
    const code = m[1].toUpperCase();
    const scope = m[2];
    return {
      reply: `Applying fixes for **${code}**${scope ? ` in ${fmtFile(scope)}` : " project-wide"}…`,
      run: async () => {
        const r = await ctx.fixRule(code, scope);
        return r.fixed === 0
          ? `No fixable **${code}** findings in that scope. Run \`scan\` first if you haven't.`
          : `Fixed **${r.fixed}** occurrence${r.fixed === 1 ? "" : "s"} of ${code} in ${r.scope}.`;
      },
    };
  }

  m = lower.match(/fix(?:\s+file)?\s+([\w./\\-]+\.(?:py|pyi|js|ts|tsx|jsx|json|md))/);
  if (m) {
    const target = m[1];
    return {
      reply: `Autofixing ${fmtFile(target)}…`,
      run: async () => {
        const r = await ctx.fixFile(target);
        return r.fixed === 0 ? `No autofixable findings in ${fmtFile(r.path)}.` : `Applied **${r.fixed} fixes** in ${fmtFile(r.path)}.`;
      },
    };
  }

  if (/remove unused imports/.test(lower)) {
    return {
      reply: "Stripping unused imports (F401)…",
      run: async () => {
        const r = await ctx.removeUnusedImports();
        return r.fixed === 0 ? "No unused imports found." : `Removed **${r.fixed}** unused imports.`;
      },
    };
  }
  if (/sort imports|isort/.test(lower)) {
    return {
      reply: "Sorting import blocks (I001)…",
      run: async () => {
        const r = await ctx.sortImports();
        return r.fixed === 0 ? "Import order already clean." : `Reordered imports in **${r.fixed}** place${r.fixed === 1 ? "" : "s"}.`;
      },
    };
  }

  m = text.match(/rename\s+([A-Za-z_]\w*)\s+to\s+([A-Za-z_]\w*)(?:\s+in\s+([\w./\\-]+))?/i);
  if (m) {
    const [, from, to, scope] = m;
    if (from === to) return { reply: "That rename is a no-op — the names are identical." };
    return {
      reply: `Renaming **${from}** → **${to}**${scope ? ` in ${fmtFile(scope)}` : " across the project"}…`,
      run: async () => {
        const r = await ctx.renameSymbol(from, to, scope);
        return r.replacements === 0
          ? `No whole-word occurrences of \`${from}\` found${scope ? ` in ${fmtFile(scope)}` : ""}.`
          : `Replaced **${r.replacements}** occurrence${r.replacements === 1 ? "" : "s"} across **${r.files}** file${r.files === 1 ? "" : "s"}. Review the diff (files are marked dirty) then \`save all\`.`;
      },
    };
  }

  if (/add docstrings?/.test(lower)) {
    return {
      reply: "Inserting signature-derived docstrings where missing…",
      run: async () => {
        const r = await ctx.addDocstrings();
        return r.added === 0 ? "Every function already has a docstring." : `Added **${r.added}** docstrings in **${r.files}** files.`;
      },
    };
  }

  m = lower.match(/(?:write|scaffold|generate)\s+tests?(?:\s+for\s+([\w./\\-]+))?/);
  if (m) {
    const testTarget = m[1];
    return {
      reply: "Scaffolding a pytest file from the real defs in the target module…",
      run: async () => {
        const r = await ctx.scaffoldTests(testTarget);
        return `Wrote **${r.path}** with **${r.tests}** test entr${r.tests === 1 ? "y" : "ies"} generated from the module's actual functions and classes. Stubs assert callability — fill in real arguments.`;
      },
    };
  }

  if (/autofix loop|fix loop/.test(lower)) {
    return { reply: "___TOGGLE_LOOP___" };
  }

  if (/gap|score|quality|grade/.test(lower)) {
    return {
      reply: "Running the static gap analyzer and scoring…",
      run: async () => {
        const r = await ctx.scanAll();
        const q = ctx.gapReport();
        if (!q) return `Scan complete — ${r.diags} findings across ${r.files} files.`;
        return [
          `Scan complete. **${r.diags}** findings, **${r.fixable}** autofixable.`,
          ``,
          `**Quality gate: ${q.overall}/100 (${q.grade})**`,
          `- lint ${q.dims.lint} · style ${q.dims.style} · security ${q.dims.security} · structure ${q.dims.structure}`,
          `- ${q.pyFiles} Python files · ${q.kloc.toFixed(2)} kloc · ${q.errors} errors / ${q.warnings} warnings`,
          ``,
          q.overall >= 90
            ? "Solid shape. Chase the remaining errors and you're at release quality."
            : q.overall >= 75
              ? "Good base. Say `fix all` for the mechanical wins, then I'd target the security dimension next."
              : "Rough shape — start with `fix all`, then `remove unused imports`, then ask me to `add docstrings`.",
        ].join("\n");
      },
    };
  }

  m = lower.match(/explain\s+([a-z]{1,5}[0-9]{1,4})/i);
  if (m) {
    const code = m[1].toUpperCase();
    const doc = explainRule(code);
    if (!doc) return { reply: `I don't have a dossier on **${code}** yet. The ruff message itself (hover any finding in the Problems tab) is the source of truth.` };
    return { reply: `**${code} · ${doc.name}**\n${doc.why}\n\n**Fix:** ${doc.fix}` };
  }

  if (/^save( all)?$/.test(lower)) {
    return {
      reply: "Writing dirty files to disk…",
      run: async () => {
        const r = await ctx.saveAll();
        return r.saved === 0 ? "Nothing dirty to save — everything on disk is current." : `Saved **${r.saved}** file${r.saved === 1 ? "" : "s"} to your folder.`;
      },
    };
  }

  if (/^scan$|^lint$|^analyze$|^check( it)?$|^run scan$|scan (all|project|the project)|lint (all|project)/.test(lower)) {
    return {
      reply: "Scanning with ruff + gap analyzer" + " — sandboxed flake8/bandit join if enabled…",
      run: async () => {
        const r = await ctx.scanAll();
        return `Scan complete: **${r.diags}** findings across **${r.files}** files, **${r.fixable}** autofixable. The Problems and Gap tabs are updated.`;
      },
    };
  }

  if (/^status$|readiness|engines?/.test(lower)) {
    return { reply: ctx.toolStatus() };
  }

  const exc = text.match(/\b(NameError|TypeError|ValueError|KeyError|IndexError|AttributeError|ZeroDivisionError|ImportError|ModuleNotFoundError|FileNotFoundError|RecursionError|UnboundLocalError|StopIteration|PermissionError|RuntimeError|SyntaxError|IndentationError)\b/);
  if (exc && /(explain|fix|help|why|what).*(error|exception)|error|exception/i.test(lower)) {
    const docs: Record<string, string> = {
      NameError: "A name is used before it's defined — usually a typo, a missing import, or a variable only assigned on one branch. Find the line, check the spelling, and add the import or initialize the variable before use.",
      TypeError: "An operation was applied to the wrong type — e.g. concatenating str and int, or calling something that isn't callable. Check what the operands actually are (print(type(x)) in the sandbox) and convert explicitly.",
      ValueError: "The value's type is right but its content isn't — int('abc'), unpacking the wrong length, bad enum member. Validate or guard the input before the operation.",
      KeyError: "A dict lookup missed. Use .get(key, default) when absence is legitimate, or check membership first.",
      IndexError: "Sequence access out of range — often an off-by-one or an empty collection. Guard with a length check or iterate instead of indexing.",
      AttributeError: "The object doesn't have that attribute — wrong type at runtime, or a None that slipped through. Check what produced the object; add a None-guard.",
      ZeroDivisionError: "Division by zero — the denominator can be zero in practice. Clamp or branch on it.",
      ImportError:
      "A module or name failed to import — missing dependency or circular import. Install the dependency or break the cycle (import inside the function / restructure).",
      ModuleNotFoundError: "The module isn't installed in the environment — pip install it, or the file isn't on sys.path (run from the project root).",
      FileNotFoundError: "The path doesn't exist or the CWD isn't what you assume. Build paths relative to __file__ and check existence before opening.",
      RecursionError: "Recursion without a base case, or recursion too deep for the data. Convert to iteration or add the base case.",
      UnboundLocalError: "A variable is assigned somewhere in the function, making it local everywhere in that function — but one path reads it first. Initialize it at the top.",
      StopIteration: "next() on an exhausted iterator — pass a default: next(it, default).",
      PermissionError: "The OS refused the file/socket operation — check the path is writable and not locked.",
      RuntimeError: "Generic failure — read the message; often an iterator changed size or an invalid state transition.",
      SyntaxError: "The file doesn't parse — unmatched bracket, missing colon, or a stray character at the reported line (or the line before).",
      IndentationError: "Mixed tabs/spaces or wrong indent level at the reported line. Re-indent the block consistently (4 spaces).",
    };
    return {
      reply: `**${exc[1]}** — ${docs[exc[1]]}\n\nNext moves: say \`diagnose\` to reproduce it in the sandbox with the exact line, then \`fix file <name>\` for anything autofixable.`,
    };
  }

  // fallback
  return { reply: FALLBACK_REPLY };
}

function resolvePathLike(pathLike: string, ctx: AgentCtx): string | null {
  const clean = pathLike.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
  const files = ctx.listFiles();
  const exact = files.find((f) => f.path.toLowerCase() === clean);
  if (exact) return exact.path;
  const base = files.find((f) => f.name.toLowerCase() === clean.split("/").pop());
  return base ? base.path : null;
}

function diagSummary(res: { ok: boolean; stdout: string; stderr: string; error: { type: string; message: string; line: number | null } | null; timedOut?: boolean; durationMs: number }): string {
  const parts: string[] = [];
  parts.push(`Sandbox run finished in **${res.durationMs} ms**.`);
  if (res.ok) {
    parts.push(`✅ Exited cleanly.`);
  } else if (res.error) {
    parts.push(
      `💥 **${res.error.type}**${res.error.line ? ` at line ${res.error.line}` : ""}: ${res.error.message}`
    );
    if (res.error.line) parts.push(`Click the finding in the Console tab to jump to line ${res.error.line}, or ask me to look at it.`);
  }
  const so = res.stdout.trim();
  if (so) parts.push("", "**stdout**", "```", so.slice(0, 1200), "```");
  const se = res.stderr.trim();
  if (se) parts.push("", "**stderr**", "```", se.slice(0, 800), "```");
  return parts.join("\n");
}

/* ---------------- LLM bridge ---------------- */

const LLM_SYSTEM = `You are the agent inside Forge, a local Python lint/repair workbench. You operate on the user's real project files through a controlled protocol.

When the user wants code changes, respond with normal prose PLUS one or more edit blocks in EXACTLY this format:

:::EDIT <relative/path.py>
<<<SEARCH
<exact existing text to find, verbatim>
===REPLACE
<replacement text>
:::END

Rules:
- SEARCH text must be copied verbatim from the current file (the user's file contents are given to you).
- One contiguous region per edit block; multiple blocks allowed.
- Never invent APIs; keep changes minimal, correct and runnable.
- If you lack information, ask — do not guess file contents.`;

export interface ParsedProposal {
  path: string;
  search: string;
  replace: string;
}

export function parseEditBlocks(text: string): { cleanText: string; proposals: ParsedProposal[] } {
  const proposals: ParsedProposal[] = [];
  const cleanText = text.replace(/:::EDIT\s+(\S+)\s*\n<<<SEARCH\n([\s\S]*?)\n===REPLACE\n([\s\S]*?)\n:::END/g, (_, path, search, replace) => {
    proposals.push({ path: String(path), search: String(search), replace: String(replace) });
    return "";
  }).trim();
  return { cleanText, proposals };
}

export function buildSystemPrompt(ctx: AgentCtx): string {
  const files = ctx.listFiles().filter((f) => f.isPython).slice(0, 20);
  const listing = files.map((f) => `- ${f.path}`).join("\n") || "- (no python files)";
  const contents = files
    .slice(0, 8)
    .map((f) => `### ${f.path}\n\`\`\`python\n${(ctx.getContent(f.path) ?? "").slice(0, 6000)}\n\`\`\``)
    .join("\n\n");
  return `${LLM_SYSTEM}\n\nProject files:\n${listing}\n\n${contents}`;
}

export async function callLLM(settings: Settings, system: string, messages: { role: string; content: string }[]): Promise<string> {
  const model = settings.model || defaultModel(settings.provider);
  if (settings.provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": settings.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        system,
        messages: messages.map((m) => ({ role: m.role === "agent" ? "assistant" : "user", content: m.content })),
      }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { content: { type: string; text?: string }[] };
    return data.content.filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n");
  }
  // OpenAI-compatible (openai, openrouter, custom)
  const base = settings.provider === "openrouter" ? "https://openrouter.ai/api/v1" : settings.baseUrl || "https://api.openai.com/v1";
  const res = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${settings.apiKey}`,
      ...(settings.provider === "openrouter" ? { "HTTP-Referer": window.location.origin, "X-Title": "Forge Workbench" } : {}),
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role === "agent" ? "assistant" : "user", content: m.content }))],
    }),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { choices: { message: { content: string } }[] };
  return data.choices[0]?.message?.content ?? "";
}

function defaultModel(p: Settings["provider"]): string {
  switch (p) {
    case "anthropic": return "claude-sonnet-4-20250514";
    case "openrouter": return "anthropic/claude-sonnet-4";
    default: return "gpt-4o-mini";
  }
}

export function makeProposal(id: string, p: ParsedProposal, origin: EditProposal["origin"]): EditProposal {
  return { id, path: p.path, search: p.search, replace: p.replace, status: "pending", origin };
}

import type { Diagnostic, RuffEdit, Severity } from "../types";

type WasmModule = typeof import("ruff-wasm");

let mod: WasmModule | null = null;
let version = "";

export const RULE_GROUPS: { key: string; label: string; desc: string }[] = [
  { key: "E", label: "E · pycodestyle errors", desc: "PEP 8 violations (whitespace, blank lines…)" },
  { key: "W", label: "W · pycodestyle warnings", desc: "Trailing whitespace, line breaks…" },
  { key: "F", label: "F · Pyflakes", desc: "Unused imports/vars, undefined names, F-strings…" },
  { key: "I", label: "I · isort", desc: "Import sorting and section ordering" },
  { key: "B", label: "B · flake8-bugbear", desc: "Likely bugs and design problems" },
  { key: "S", label: "S · flake8-bandit", desc: "Security hot-spots (ruff port of bandit)" },
  { key: "UP", label: "UP · pyupgrade", desc: "Modernize syntax for newer Python" },
  { key: "N", label: "N · pep8-naming", desc: "Naming conventions" },
  { key: "C90", label: "C90 · mccabe", desc: "Cyclomatic complexity" },
  { key: "RET", label: "RET · return checks", desc: "Superfluous/incorrect return patterns" },
  { key: "SIM", label: "SIM · flake8-simplify", desc: "Simplifiable constructs" },
  { key: "ARG", label: "ARG · unused arguments", desc: "Dead function arguments" },
  { key: "PLC", label: "PLC · pylint convention", desc: "Pylint convention rules" },
  { key: "PLE", label: "PLE · pylint errors", desc: "Pylint error rules" },
  { key: "PLW", label: "PLW · pylint warnings", desc: "Pylint warning rules" },
  { key: "PT", label: "PT · pytest style", desc: "Pytest fixture and assert style" },
  { key: "RUF", label: "RUF · ruff-specific", desc: "Ruff's own opinionated rules" },
];

export const DEFAULT_GROUPS = ["E", "W", "F", "I", "B", "S", "UP", "N", "C90", "RET", "SIM", "ARG", "PLE", "PLW", "PT", "RUF"];

export const IGNORED_ALWAYS = ["E501", "D203", "D212"];

export async function initRuff(): Promise<string> {
  if (mod) return version;
  mod = await import("ruff-wasm");
  await mod.default();
  try {
    version = String(mod.currentVersion());
  } catch {
    version = "0.1.x";
  }
  return version;
}

export function ruffVersion(): string {
  return version;
}

function buildOptions(groups: string[], lineLength: number): Record<string, unknown> {
  const select = groups.length ? groups : ["E", "F"];
  // Offer both the legacy top-level shape and the nested `lint` table — whichever
  // this ruff build understands takes effect; unknown keys are ignored by ruff.
  return {
    "line-length": lineLength,
    select,
    ignore: IGNORED_ALWAYS,
    lint: { select, ignore: IGNORED_ALWAYS },
  };
}

interface RawDiag {
  code: string | null;
  message: string;
  location: { row: number; column: number };
  end_location: { row: number; column: number };
  fix: { message: string | null; edits: RuffEdit[] } | null;
}

let seq = 0;

export function severityFor(code: string): Severity {
  if (/^(F8|F9|PLE|E9|S[1-9]0[0-9])/.test(code)) return "error";
  if (/^(S|B|C90|PLE|F)/.test(code)) return "error";
  if (/^(W|ARG|RUF|N|PT|RET|SIM|UP|PLC|PLW)/.test(code)) return "warning";
  return "warning";
}

export function lintSource(
  path: string,
  contents: string,
  groups: string[],
  lineLength: number
): Diagnostic[] {
  if (!mod) return [];
  let raw: unknown;
  try {
    raw = (mod as unknown as { check: (c: string, o: unknown) => unknown }).check(contents, buildOptions(groups, lineLength));
  } catch (err) {
    // settings-shape mismatch → retry with defaults rather than failing the scan
    try {
      raw = (mod as unknown as { check: (c: string, o: unknown) => unknown }).check(contents, {});
    } catch {
      throw err;
    }
  }
  const arr = Array.isArray(raw) ? (raw as RawDiag[]) : [];
  return arr.map((d) => {
    const code = d.code ?? "RUF000";
    return {
      id: `r${++seq}`,
      source: "ruff" as const,
      path,
      line: d.location.row,
      col: d.location.column,
      endLine: d.end_location.row,
      endCol: d.end_location.column,
      code,
      message: d.message,
      severity: severityFor(code),
      fixable: !!d.fix && d.fix.edits.length > 0,
      fix: d.fix,
    };
  });
}

/* ---------------- fix application ---------------- */

function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\n") starts.push(i + 1);
  }
  starts.push(text.length + 1);
  return starts;
}

function toOffset(starts: number[], row: number, col: number): number {
  const r = Math.max(1, Math.min(row, starts.length - 1));
  const base = starts[r - 1];
  const end = starts[r] - 1;
  return Math.max(base, Math.min(base + (col - 1), end));
}

export interface FixResult {
  content: string;
  applied: number;
}

/** Apply non-overlapping ruff edits to source text. Edits arrive 1-based (row, column). */
export function applyRuffFixes(content: string, diags: Diagnostic[]): FixResult {
  const edits: RuffEdit[] = [];
  for (const d of diags) {
    if (d.source === "ruff" && d.fix) edits.push(...d.fix.edits);
  }
  if (!edits.length) return { content, applied: 0 };

  const starts = lineStarts(content);
  const mapped = edits
    .map((e) => ({
      start: toOffset(starts, e.location.row, e.location.column),
      end: toOffset(starts, e.end_location.row, e.end_location.column),
      text: e.content,
    }))
    .sort((a, b) => b.start - a.start || b.end - a.end);

  let out = content;
  let applied = 0;
  let lastStart = Infinity;
  for (const e of mapped) {
    if (e.end > lastStart) continue; // overlapping edit — skip to stay safe
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
    lastStart = e.start;
    applied++;
  }
  return { content: out, applied };
}

/* ---------------- rule knowledge base ---------------- */

interface RuleDoc { name: string; why: string; fix: string }

const RULE_DOCS: Record<string, RuleDoc> = {
  E501: { name: "line-too-long", why: "Lines over the configured length hurt review speed and diffs.", fix: "Wrap the expression, extract a variable, or raise line-length in settings." },
  E302: { name: "blank-lines-top-level", why: "PEP 8 expects two blank lines before top-level defs/classes.", fix: "Autofix inserts the blank lines." },
  E303: { name: "too-many-blank-lines", why: "More than two consecutive blank lines are noise.", fix: "Autofix trims them." },
  E401: { name: "multiple-imports-on-one-line", why: "One import per line keeps diffs clean.", fix: "Autofix splits them." },
  E402: { name: "module-import-not-at-top", why: "Imports after code can hide circular-import bugs.", fix: "Move the import to the top or justify with noqa." },
  E711: { name: "none-comparison", why: "== None fails for objects overriding __eq__.", fix: "Use `is None` — autofixable." },
  E712: { name: "true-false-comparison", why: "== True is never what you mean.", fix: "Use the value directly — autofixable." },
  E721: { name: "type-comparison", why: "Comparing types with == breaks for subclasses.", fix: "Use isinstance()." },
  E722: { name: "bare-except", why: "A bare except swallows KeyboardInterrupt, SystemExit and real bugs.", fix: "Catch a concrete exception, or at least Exception." },
  E731: { name: "lambda-assignment", why: "Assigning lambdas hides the function from tracebacks and docs.", fix: "Use a def." },
  W291: { name: "trailing-whitespace", why: "Trailing spaces pollute diffs.", fix: "Autofix strips them." },
  W292: { name: "missing-newline-at-eof", why: "POSIX text files end with a newline; tools rely on it.", fix: "Autofix appends it." },
  W391: { name: "blank-line-at-eof", why: "Extra blank lines at end of file.", fix: "Autofix trims them." },
  F401: { name: "unused-import", why: "Dead imports slow startup and mask typos.", fix: "Autofix removes them (keeps __init__ re-exports safe)." },
  F541: { name: "f-string-without-placeholders", why: "An f-string with no {} is just a string.", fix: "Drop the f prefix — autofixable." },
  F632: { name: "is-literal", why: "`is` compares identity; literals are not guaranteed to be identical.", fix: "Use == — autofixable." },
  F811: { name: "redefined-while-unused", why: "You import or define a name then overwrite it before use.", fix: "Remove the dead binding." },
  F821: { name: "undefined-name", why: "This name does not exist in scope — a guaranteed NameError at runtime.", fix: "Import it or fix the typo." },
  F841: { name: "unused-variable", why: "Assigned but never read — usually a logic mistake.", fix: "Remove it or prefix with _ — autofixable." },
  I001: { name: "unsorted-imports", why: "Unsorted import blocks churn in diffs.", fix: "Autofix sorts per isort conventions." },
  B006: { name: "mutable-argument-default", why: "Default [] or {} is created once and shared across calls — classic bug.", fix: "Use None and assign inside the function." },
  B007: { name: "unused-loop-variable", why: "Loop variable never read.", fix: "Rename to _ or use the value." },
  B904: { name: "raise-without-from", why: "Raising in an except loses the original traceback chain.", fix: "Use `raise … from err`." },
  B905: { name: "zip-strict", why: "zip() silently truncates to the shortest iterable.", fix: "Pass strict=True (3.10+)." },
  S105: { name: "hardcoded-password", why: "A password-shaped string literal in source is a leak waiting to happen.", fix: "Read it from an environment variable or secret store." },
  S108: { name: "hardcoded-temp-file", why: "Fixed /tmp paths are predictable and race-prone.", fix: "Use tempfile.mkstemp()." },
  S110: { name: "try-except-pass", why: "Silently swallowing exceptions hides failures.", fix: "Log or re-raise." },
  S311: { name: "suspicious-random", why: "The random module is not cryptographically secure.", fix: "Use secrets for tokens and keys." },
  S602: { name: "subprocess-shell-true", why: "shell=True invites shell injection.", fix: "Pass an argument list without shell=True." },
  S608: { name: "sql-injection-risk", why: "String-built SQL is an injection vector.", fix: "Use parameterized queries." },
  UP006: { name: "non-pep585-annotation", why: "List[int] can be list[int] on modern Python.", fix: "Autofix modernizes it." },
  UP035: { name: "deprecated-import", why: "Importing from typing what now lives in builtins.", fix: "Autofix rewrites the import." },
  N802: { name: "invalid-function-name", why: "Functions should be snake_case.", fix: "Rename the function (and call sites — use the agent's rename)." },
  N806: { name: "non-lowercase-variable-in-function", why: "UPPER_CASE inside functions reads as a constant.", fix: "Rename the variable." },
  C901: { name: "complex-structure", why: "High cyclomatic complexity means hard-to-test, bug-prone code.", fix: "Extract helpers and return early." },
  RET504: { name: "unnecessary-assign-before-return", why: "Assigning only to immediately return adds noise.", fix: "Return the expression directly." },
  SIM108: { name: "if-else-block-instead-of-ternary", why: "A 4-line if/else can be one ternary.", fix: "Collapse to a conditional expression." },
  SIM117: { name: "multiple-with-statements", why: "Nested with blocks can merge.", fix: "Merge into one with statement." },
  ARG001: { name: "unused-function-argument", why: "Parameter never used — signature noise.", fix: "Prefix with _ or drop it if you control callers." },
  PLE0118: { name: "in-operator-mistake", why: "Testing membership in a non-collection.", fix: "Check the container type." },
  PLW0603: { name: "global-statement", why: "global mutates hidden state.", fix: "Pass values explicitly or use a class." },
  PT009: { name: "pytest-unittest-assertion", why: "self.assertEqual style in pytest.", fix: "Use plain assert." },
  RUF100: { name: "unused-noqa", why: "A noqa comment that no longer suppresses anything.", fix: "Autofix removes it." },
  RUF001: { name: "ambiguous-unicode", why: "Lookalike unicode characters confuse readers.", fix: "Replace with ASCII." },
};

export function explainRule(code: string): RuleDoc | null {
  if (RULE_DOCS[code]) return RULE_DOCS[code];
  const fam = code.replace(/[0-9]+$/, "");
  const hit = Object.entries(RULE_DOCS).find(([k]) => k === code || k.startsWith(fam));
  return hit ? hit[1] : null;
}

export function isFixableCode(code: string): boolean {
  return /^(I001|F401|F541|F632|E3|E4|E7[0-2]|W2|W3|UP|RUF100|PT00[1-9])/.test(code) || code.startsWith("E5");
}

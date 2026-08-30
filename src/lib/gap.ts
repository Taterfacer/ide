import type { Diagnostic, FileGap, GapFinding, QualityReport } from "../types";

/**
 * Static gap analyzer — structural and hygiene checks ruff intentionally
 * leaves alone: documentation coverage, type-hint coverage, secret hygiene,
 * debug noise, size and nesting. Every finding carries a deduction weight.
 */

interface LineInfo { n: number; text: string; indent: number; stripped: string }

function toLines(content: string): LineInfo[] {
  return content.split("\n").map((text, i) => {
    const stripped = text.trim();
    return { n: i + 1, text, stripped, indent: text.length - text.trimStart().length };
  });
}

const SECRET_RE = /(api[_-]?key|apikey|secret|password|passwd|pwd|token|auth[_-]?key|access[_-]?key)\s*[=:]\s*["'][^"']{6,}["']/i;
const AWS_KEY_RE = /AKIA[0-9A-Z]{16}/;
const MUTABLE_DEFAULT_RE = /^def\s+\w+\(.*=\s*(\[\]|\{\}|\[\s*\]|\{\s*\})/;
const TODO_RE = /\b(TODO|FIXME|XXX|HACK)\b/;

export function analyzeFile(path: string, content: string): FileGap {
  const lines = toLines(content);
  const findings: GapFinding[] = [];
  const add = (kind: string, label: string, severity: GapFinding["severity"], line: number, message: string, weight: number) =>
    findings.push({ kind, label, severity, line, message, weight });

  let moduleDoc = false;
  for (const l of lines) {
    if (!l.stripped || l.stripped.startsWith("#")) continue;
    moduleDoc = l.stripped.startsWith('"""') || l.stripped.startsWith("'''");
    break;
  }
  if (!moduleDoc && lines.length > 5) {
    add("doc", "module-docstring", "warning", 1, "Module has no docstring describing its purpose.", 4);
  }

  let fnName: string | null = null;
  let fnStart = 0;
  let fnIndent = 0;
  let fnHasDoc = false;
  let fnSawDoc = false;
  let deepest = 0;
  const closeFn = (endLine: number) => {
    if (!fnName) return;
    const len = endLine - fnStart;
    if (len > 45) add("size", "long-function", "warning", fnStart, `\`${fnName}\` is ${len} lines long — split responsibilities.`, 5);
    if (!fnHasDoc) add("doc", "missing-docstring", "warning", fnStart, `\`${fnName}\` has no docstring.`, 3);
    if (deepest - fnIndent >= 16) add("nesting", "deep-nesting", "warning", fnStart, `\`${fnName}\` nests ${Math.round((deepest - fnIndent) / 4)} levels deep — flatten with early returns.`, 5);
    fnName = null;
  };

  for (const l of lines) {
    const defMatch = l.stripped.match(/^(?:async\s+)?def\s+(\w+)\s*\((.*)$/);
    if (defMatch) {
      closeFn(l.n - 1);
      fnName = defMatch[1];
      fnStart = l.n;
      fnIndent = l.indent;
      fnHasDoc = false;
      fnSawDoc = false;
      deepest = l.indent;
      // type-hint coverage
      const sig = l.stripped + (l.stripped.endsWith(":") ? "" : " ");
      const params = defMatch[2].replace(/\):.*$/, "");
      const hasReturn = /->/.test(l.stripped);
      const paramNames = params.split(",").map((p) => p.trim().split(":")[0].split("=")[0].trim()).filter((p) => p && p !== "self" && p !== "cls" && p !== "*");
      const annotated = params.split(",").filter((p) => p.includes(":")).length;
      if (fnName !== "__init__" && paramNames.length > 0 && annotated === 0 && !hasReturn) {
        add("typing", "no-type-hints", "info", l.n, `\`${fnName}\` has no type annotations — hint params and return.`, 2);
      }
      if (MUTABLE_DEFAULT_RE.test(l.stripped) || /=\s*\[\]\s*[,)]|=\s*\{\}\s*[,)]/.test(sig)) {
        add("correctness", "mutable-default", "error", l.n, `\`${fnName}\` uses a mutable default argument — state is shared across calls.`, 8);
      }
      continue;
    }

    if (fnName && !fnSawDoc && l.indent > fnIndent) {
      fnSawDoc = true;
      if (l.stripped.startsWith('"""') || l.stripped.startsWith("'''")) fnHasDoc = true;
    }
    if (fnName) deepest = Math.max(deepest, l.indent);
    if (fnName && l.stripped && l.indent <= fnIndent && !l.stripped.startsWith("@")) {
      closeFn(l.n - 1);
    }

    if (l.stripped === "except:" || l.stripped.startsWith("except :")) {
      add("correctness", "bare-except", "error", l.n, "Bare `except:` swallows every error including KeyboardInterrupt.", 7);
    } else if (/^except\s+(Exception|BaseException)\s*(as\s+\w+)?\s*:/.test(l.stripped) && !/raise|log|print/.test(lines[l.n]?.stripped ?? "")) {
      add("correctness", "broad-except-silent", "warning", l.n, "Broad except without visible re-raise or logging.", 3);
    }
    if (/^import\s+\S+\s*\*|^from\s+\S+\s+import\s+\*/.test(l.stripped)) {
      add("hygiene", "wildcard-import", "warning", l.n, "Wildcard imports hide where names come from.", 3);
    }
    if (/\bassert\s/.test(l.stripped) && !path.includes("test")) {
      add("correctness", "assert-in-runtime", "info", l.n, "`assert` is stripped under python -O — don't guard runtime logic with it.", 2);
    }
    if (/\bglobal\s+\w+/.test(l.stripped)) {
      add("structure", "global-mutation", "warning", l.n, "`global` mutates hidden state — prefer passing values.", 3);
    }
    const todo = l.stripped.match(TODO_RE);
    if (todo) add("hygiene", "todo", "info", l.n, `${todo[1]} marker: unfinished work tracked in source.`, 1);
    if (AWS_KEY_RE.test(l.text)) {
      add("security", "aws-key-literal", "error", l.n, "Looks like a live AWS access key id in source.", 12);
    } else if (SECRET_RE.test(l.text) && !/os\.environ|getenv|\$\{|<|example|placeholder|dummy/i.test(l.text)) {
      add("security", "hardcoded-secret", "error", l.n, "Secret-shaped literal assigned in source — move to env/secret store.", 9);
    }
    if (/^\s*print\(/.test(l.text) && l.indent === 0 && !/if\s+__name__/.test(l.text)) {
      add("hygiene", "top-level-print", "info", l.n, "Top-level print runs on import — guard with `if __name__ == '__main__':`.", 2);
    }
  }
  closeFn(lines.length);

  const tests = findings.reduce((s, f) => s + f.weight, 0);
  const score = Math.max(0, Math.min(100, Math.round(100 - tests)));
  return { path, score, grade: gradeFor(score), findings, lines: lines.length };
}

export function gradeFor(score: number): string {
  if (score >= 97) return "A+";
  if (score >= 92) return "A";
  if (score >= 85) return "B+";
  if (score >= 78) return "B";
  if (score >= 70) return "C";
  if (score >= 58) return "D";
  return "F";
}

export function buildQualityReport(
  files: { path: string; isPython: boolean; content: string }[],
  diagnostics: Record<string, Diagnostic[]>
): QualityReport {
  const pyFiles = files.filter((f) => f.isPython);
  const fileGaps = pyFiles.map((f) => analyzeFile(f.path, f.content));

  let totalLines = 0;
  for (const g of fileGaps) totalLines += g.lines;
  const kloc = Math.round(totalLines) / 1000;

  const allDiags = Object.values(diagnostics).flat();
  const pyDiags = allDiags.filter((d) => pyFiles.some((f) => f.path === d.path));

  const byCode = (re: RegExp) => pyDiags.filter((d) => re.test(d.code)).length;
  const gapWeight = fileGaps.reduce((s, g) => s + g.findings.reduce((x, f) => x + f.weight, 0), 0);

  const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const perKloc = (n: number) => (kloc > 0.05 ? n / kloc : n * 4);

  const lint = clamp(100 - perKloc(byCode(/^(F8[12]|F9|E9|PLE)/) * 9 + byCode(/^(F(?!8[12]|9)|E(?!9)|B)/) * 3.2 + byCode(/^(W|N|UP|C90|RET|SIM|ARG|PLC|PLW|PT|RUF)/) * 1.1));
  const style = clamp(100 - perKloc(byCode(/^(E|W|I|N)/) * 2.2));
  const secFindings = byCode(/^S/) + fileGaps.reduce((s, g) => s + g.findings.filter((f) => f.kind === "security").length, 0);
  const security = clamp(100 - secFindings * 11 - byCode(/^B0/) * 2);
  const structure = clamp(fileGaps.length ? fileGaps.reduce((s, g) => s + g.score, 0) / fileGaps.length : 100);

  const overall = clamp(Math.round(lint * 0.32 + style * 0.16 + security * 0.27 + structure * 0.25));
  const errors = allDiags.filter((d) => d.severity === "error").length;
  const warnings = allDiags.filter((d) => d.severity === "warning").length;
  const fixable = allDiags.filter((d) => d.fixable).length;

  return {
    overall,
    grade: gradeFor(overall),
    dims: { lint, style, security, structure },
    kloc,
    files: files.length,
    pyFiles: pyFiles.length,
    totalDiags: allDiags.length,
    fixable,
    errors,
    warnings,
    fileGaps,
    generatedAt: Date.now(),
  };
}

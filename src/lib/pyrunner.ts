import type { DiagnoseResult, ToolStatus } from "../types";

/**
 * Sandboxed Python runtime.
 *
 * Real CPython (Pyodide) executed inside a disposable Web Worker so that:
 *   - infinite loops can be hard-killed (worker.terminate) after the timeout
 *   - a step-limit tracer inside the interpreter flags runaway code cleanly
 *   - flake8 and bandit are installed with micropip and run against file
 *     contents written into the sandbox MEMFS — the genuine tools, no mocks.
 */

const PYODIDE_CDN = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";

export type SandboxState = { status: ToolStatus; detail: string; python: string };

let worker: Worker | null = null;
let state: SandboxState = { status: "idle", detail: "Not started", python: "" };
let bootPromise: Promise<void> | null = null;
const listeners = new Set<(s: SandboxState) => void>();
const pending = new Map<string, { resolve: (v: WorkerReply) => void; reject: (e: Error) => void; timer: number }>();
const installedTools = new Set<string>();

interface WorkerReply {
  ok: boolean;
  result?: unknown;
  stdout?: string;
  stderr?: string;
  error?: string;
  python?: string;
}

function setState(next: SandboxState) {
  state = next;
  listeners.forEach((l) => l(state));
}

export function getSandboxState(): SandboxState {
  return state;
}

export function onSandboxState(cb: (s: SandboxState) => void): () => void {
  listeners.add(cb);
  cb(state);
  return () => listeners.delete(cb);
}

function workerSource(): string {
  return [
    "const CDN = " + JSON.stringify(PYODIDE_CDN) + ";",
    "self.importScripts(CDN + 'pyodide.js');",
    "let py = null;",
    "function post(m){ self.postMessage(m); }",
    "self.onmessage = async (e) => {",
    "  const m = e.data;",
    "  try {",
    "    if (m.kind === 'init') {",
    "      if (!py) py = await self.loadPyodide({ indexURL: CDN });",
    "      post({ id: m.id, ok: true, python: py.version });",
    "      return;",
    "    }",
    "    if (!py) py = await self.loadPyodide({ indexURL: CDN });",
    "    if (m.kind === 'install') {",
    "      await py.loadPackage('micropip');",
    "      const spec = JSON.stringify(m.packages);",
    "      await py.runPythonAsync('import micropip\\nawait micropip.install(' + spec + ')');",
    "      post({ id: m.id, ok: true });",
    "      return;",
    "    }",
    "    if (m.kind === 'exec') {",
    "      if (m.files) {",
    "        for (const p of Object.keys(m.files)) py.FS.writeFile(p, m.files[p]);",
    "      }",
    "      const out = []; const err = [];",
    "      py.setStdout({ batched: (s) => out.push(s) });",
    "      py.setStderr({ batched: (s) => err.push(s) });",
    "      try {",
    "        if (m.async) { await py.runPythonAsync(m.code); } else { py.runPython(m.code); }",
    "      } finally {",
    "        try { py.setStdout(); py.setStderr(); } catch (_) {}",
    "      }",
    "      let result = null;",
    "      const g = py.globals.get('__forge_result');",
    "      if (g && g !== undefined) {",
    "        try { result = JSON.parse(JSON.stringify(g.toJs({ dict_converter: Object.fromEntries }))); } catch (_) { result = null; }",
    "        py.globals.delete('__forge_result');",
    "      }",
    "      post({ id: m.id, ok: true, result, stdout: out.join('\\n'), stderr: err.join('\\n') });",
    "    }",
    "  } catch (e2) {",
    "    try { if (py) { py.setStdout(); py.setStderr(); } } catch (_) {}",
    "    post({ id: m.id, ok: false, error: e2 && e2.message ? e2.message : String(e2) });",
    "  }",
    "};",
  ].join("\n");
}

function spawnWorker(): Worker {
  const blob = new Blob([workerSource()], { type: "application/javascript" });
  const w = new Worker(URL.createObjectURL(blob));
  w.onmessage = (e: MessageEvent<WorkerReply & { id: string }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    clearTimeout(p.timer);
    if (e.data.ok) p.resolve(e.data);
    else p.reject(new Error(e.data.error || "Sandbox error"));
  };
  w.onerror = (e) => {
    const msg = e.message || "Sandbox worker crashed";
    failAll(new Error(msg));
  };
  return w;
}

function failAll(err: Error) {
  pending.forEach((p) => {
    clearTimeout(p.timer);
    p.reject(err);
  });
  pending.clear();
  killWorker("crashed: " + err.message);
}

function killWorker(detail: string) {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  bootPromise = null;
  installedTools.clear();
  setState({ status: "error", detail, python: state.python });
}

interface CallOpts {
  kind: string;
  timeoutMs: number;
  [k: string]: unknown;
}

function call(opts: CallOpts): Promise<WorkerReply> {
  if (!worker) {
    worker = spawnWorker();
  }
  return new Promise<WorkerReply>((resolve, reject) => {
    const id = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const timer = window.setTimeout(() => {
      pending.delete(id);
      killWorker(`timed out after ${Math.round(opts.timeoutMs / 1000)}s — worker terminated`);
      reject(new Error(`Sandbox timed out after ${Math.round(opts.timeoutMs / 1000)}s`));
    }, opts.timeoutMs);
    pending.set(id, { resolve, reject, timer });
    worker!.postMessage({ id, ...opts });
  });
}

let bootFailed: string | null = null;

export function resetSandboxFailure() {
  bootFailed = null;
}

export async function initSandbox(): Promise<string> {
  if (state.status === "ready") return state.python;
  if (bootFailed) throw new Error(bootFailed);
  if (bootPromise) {
    await bootPromise;
    return state.python;
  }
  setState({ status: "loading", detail: "Booting CPython (Pyodide) in sandbox…", python: "" });
  bootPromise = (async () => {
    const reply = await call({ kind: "init", timeoutMs: 120_000 });
    bootFailed = null;
    setState({ status: "ready", detail: "CPython ready in sandbox", python: String(reply.python || "3.12") });
  })().catch((err) => {
    bootPromise = null;
    bootFailed = `sandbox failed to boot this session: ${err instanceof Error ? err.message : err}`;
    if (state.status !== "error") setState({ status: "error", detail: String(err.message ?? err), python: "" });
    throw err;
  });
  await bootPromise;
  return state.python;
}

export async function ensureToolInstalled(tool: "flake8" | "bandit"): Promise<void> {
  await initSandbox();
  if (installedTools.has(tool)) return;
  setState({ ...state, status: "loading", detail: `Installing ${tool} into sandbox (first run downloads it)…` });
  try {
    await call({ kind: "install", packages: tool === "bandit" ? ["bandit"] : ["flake8"], timeoutMs: 180_000 });
    installedTools.add(tool);
    setState({ status: "ready", detail: `Sandbox ready · ${[...installedTools].join(" + ") || "python"}`, python: state.python });
  } catch (err) {
    setState({ status: "error", detail: `${tool} install failed — ${err instanceof Error ? err.message : err}`, python: state.python });
    throw err;
  }
}

/* ---------------- harnesses (real code executed in CPython) ---------------- */

const RUN_HARNESS = `
import sys, io, traceback

__forge_result = {"ok": True, "error": None, "exit_code": None}
__out = io.StringIO()
__err = io.StringIO()

class __ForgeLimit(Exception):
    pass

__steps = [0]
__LIMIT = 750000

def __trace(frame, event, arg):
    __steps[0] += 1
    if __steps[0] > __LIMIT:
        raise __ForgeLimit()
    return __trace

__old_out, __old_err = sys.stdout, sys.stderr
sys.stdout, sys.stderr = __out, __err
try:
    with open('/tmp/__forge_target.py', 'r') as __f:
        __code = __f.read()
    sys.settrace(__trace)
    __g = {'__name__': '__main__', '__file__': '/tmp/__forge_target.py'}
    exec(compile(__code, 'app.py', 'exec'), __g)
except __ForgeLimit:
    __forge_result['ok'] = False
    __forge_result['error'] = {'type': 'ExecutionLimit', 'message': 'step limit exceeded — possible infinite loop', 'line': None}
except SystemExit as __e:
    __forge_result['exit_code'] = '0' if __e.code is None else str(__e.code)
except BaseException as __e:
    __tb = traceback.extract_tb(sys.exc_info()[2])
    __line = None
    for __fr in reversed(__tb):
        if __fr.filename == 'app.py':
            __line = __fr.lineno
            break
    __forge_result['ok'] = False
    __forge_result['error'] = {'type': type(__e).__name__, 'message': str(__e), 'line': __line}
finally:
    sys.settrace(None)
    sys.stdout, sys.stderr = __old_out, __old_err

__forge_result['stdout'] = __out.getvalue()
__forge_result['stderr'] = __err.getvalue()
`;

const FLAKE8_HARNESS = `
import io
import contextlib

from flake8.api.legacy import get_style_guide

__buf = io.StringIO()
__guide = get_style_guide(max_line_length=100, format='default')
with contextlib.redirect_stdout(__buf):
    __guide.check_files(['/tmp/__forge_target.py'])

__results = []
for __ln in __buf.getvalue().splitlines():
    try:
        __loc, __rest = __ln.split(': ', 1)
        __parts = __loc.split(':')
        __code, __msg = __rest.split(' ', 1)
        __results.append({'line': int(__parts[1]), 'col': int(__parts[2]), 'code': __code, 'message': __msg})
    except Exception:
        pass
__forge_result = {'results': __results}
`;

const BANDIT_HARNESS = `
from bandit.core import config as __bcfg
from bandit.core import manager as __bmgr

__conf = __bcfg.BanditConfig()
__mgr = __bmgr.BanditManager(__conf, 'file')
__mgr.discover_files(['/tmp/__forge_target.py'], False)
__mgr.run_tests()

__results = []
for __issue in __mgr.get_issue_list():
    __results.append({
        'line': __issue.lineno,
        'code': __issue.test_id,
        'message': __issue.text,
        'severity': __issue.severity,
        'confidence': __issue.confidence,
    })
__forge_result = {'results': __results, 'skipped': len(__mgr.get_skipped())}
`;

export interface SandboxRun {
  result: Record<string, unknown> | null;
  stdout: string;
  stderr: string;
}

async function execHarness(
  harness: string,
  targetCode: string,
  timeoutMs: number
): Promise<SandboxRun> {
  await initSandbox();
  const reply = await call({
    kind: "exec",
    code: harness,
    files: { "/tmp/__forge_target.py": targetCode },
    timeoutMs,
  });
  return {
    result: (reply.result as Record<string, unknown> | null) ?? null,
    stdout: reply.stdout ?? "",
    stderr: reply.stderr ?? "",
  };
}

export async function diagnoseCode(code: string, timeoutSec: number): Promise<DiagnoseResult> {
  const t0 = performance.now();
  try {
    const run = await execHarness(RUN_HARNESS, code, Math.max(8, timeoutSec) * 1000);
    const r = (run.result ?? {}) as {
      ok?: boolean;
      error?: { type: string; message: string; line: number | null } | null;
      stdout?: string;
      stderr?: string;
      exit_code?: string | null;
    };
    return {
      ok: r.ok !== false,
      stdout: r.stdout ?? run.stdout,
      stderr: r.stderr ?? run.stderr,
      error: r.error ?? null,
      durationMs: Math.round(performance.now() - t0),
    };
  } catch (err) {
    return {
      ok: false,
      stdout: "",
      stderr: "",
      error: {
        type: "SandboxFailure",
        message: err instanceof Error ? err.message : String(err),
        line: null,
      },
      timedOut: /timed out/i.test(err instanceof Error ? err.message : String(err)),
      durationMs: Math.round(performance.now() - t0),
    };
  }
}

export interface Flake8Hit { line: number; col: number; code: string; message: string }
export interface BanditHit { line: number; code: string; message: string; severity: string; confidence: string }

export async function flake8InSandbox(code: string): Promise<Flake8Hit[]> {
  await ensureToolInstalled("flake8");
  const run = await execHarness(FLAKE8_HARNESS, code, 90_000);
  const results = ((run.result as { results?: Flake8Hit[] } | null)?.results ?? []).filter(
    (r) => r && typeof r.line === "number"
  );
  return results;
}

export async function banditInSandbox(code: string): Promise<BanditHit[]> {
  await ensureToolInstalled("bandit");
  const run = await execHarness(BANDIT_HARNESS, code, 90_000);
  const results = ((run.result as { results?: BanditHit[] } | null)?.results ?? []).filter(
    (r) => r && typeof r.line === "number"
  );
  return results;
}

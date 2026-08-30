import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type {
  AgentCtx, ChatMsg, ConsoleLine, Diagnostic, EditProposal, FileEntry, JumpTarget,
  LogLine, QualityReport, Settings, Toast, ToolStatus,
} from "./types";
import {
  createFileIn, entriesFromFileList, indexDirectory, loadHandleFromIdb, pickDirectory,
  queryDirPermission, readFileContent, requestDirPermission, resolveDir, saveHandleToIdb,
  supportsFsAccess, writeFileContent, type PermissionState,
} from "./lib/fs";
import { applyRuffFixes, DEFAULT_GROUPS, explainRule, initRuff, lintSource, RULE_GROUPS, ruffVersion } from "./lib/ruff";
import { buildQualityReport } from "./lib/gap";
import { diagnoseCode, flake8InSandbox, banditInSandbox, getSandboxState, onSandboxState, initSandbox, type SandboxState } from "./lib/pyrunner";
import { backendPrompt, insertDocstrings, reviewBrief, scaffoldTests, uiPrompt, type ProjectCtx } from "./lib/prompts";
import { buildSystemPrompt, callLLM, FALLBACK_REPLY, interpret, makeProposal, parseEditBlocks } from "./lib/agent";
import type { DiagnoseResult } from "./types";

export type DockTab = "problems" | "gap" | "log" | "console";

export interface WBState {
  screen: "landing" | "workspace";
  fsSupported: boolean;
  fsMode: "fsapi" | "fallback";
  rootName: string;
  perm: PermissionState;
  files: FileEntry[];
  contents: Record<string, string>;
  dirty: Record<string, boolean>;
  expanded: Record<string, boolean>;
  openPath: string | null;
  diagnostics: Record<string, Diagnostic[]>;
  report: QualityReport | null;
  scanning: boolean;
  scanMsg: string;
  scanPct: number;
  ruff: { status: ToolStatus; version: string };
  sandbox: SandboxState;
  consoleLines: ConsoleLine[];
  consoleStatus: "idle" | "running" | "done" | "error";
  lastDiagnose: (DiagnoseResult & { path: string }) | null;
  chat: ChatMsg[];
  proposals: Record<string, EditProposal>;
  agentBusy: boolean;
  dockTab: DockTab;
  log: LogLine[];
  settings: Settings;
  loopOn: boolean;
  loop: { running: boolean; iter: number; fixes: number };
  toasts: Toast[];
  jump: JumpTarget | null;
  settingsOpen: boolean;
  integrationsOpen: boolean;
  newFileOpen: boolean;
  chatOpen: boolean;
  lastRootName: string | null;
  hasLastRoot: boolean;
  openTabs: string[];
  cursor: { line: number; col: number } | null;
  treeVisible: boolean;
  dockVisible: boolean;
  chatVisible: boolean;
}

const SETTINGS_KEY = "forge.settings.v2";

function defaultSettings(): Settings {
  const groups: Record<string, boolean> = {};
  for (const g of RULE_GROUPS) groups[g.key] = DEFAULT_GROUPS.includes(g.key);
  return {
    lineLength: 100,
    ruleGroups: groups,
    extendedEngines: true,
    loopMax: 8,
    timeoutSec: 15,
    provider: "openai",
    baseUrl: "",
    apiKey: "",
    model: "",
  };
}

function initialState(): WBState {
  let settings = defaultSettings();
  let loopOn = false;
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { settings?: Partial<Settings>; loopOn?: boolean };
      settings = { ...defaultSettings(), ...parsed.settings, ruleGroups: { ...defaultSettings().ruleGroups, ...(parsed.settings?.ruleGroups ?? {}) } };
      loopOn = !!parsed.loopOn;
    }
  } catch { /* fresh defaults */ }
  return {
    screen: "landing",
    fsSupported: supportsFsAccess(),
    fsMode: "fsapi",
    rootName: "",
    perm: "na",
    files: [],
    contents: {},
    dirty: {},
    expanded: {},
    openPath: null,
    diagnostics: {},
    report: null,
    scanning: false,
    scanMsg: "",
    scanPct: 0,
    ruff: { status: "idle", version: "" },
    sandbox: getSandboxState(),
    consoleLines: [],
    consoleStatus: "idle",
    lastDiagnose: null,
    chat: [],
    proposals: {},
    agentBusy: false,
    dockTab: "problems",
    log: [],
    settings,
    loopOn,
    loop: { running: false, iter: 0, fixes: 0 },
    toasts: [],
    jump: null,
    settingsOpen: false,
    integrationsOpen: false,
    newFileOpen: false,
    chatOpen: true,
    lastRootName: null,
    hasLastRoot: false,
    openTabs: [],
    cursor: null,
    treeVisible: true,
    dockVisible: true,
    chatVisible: true,
  };
}

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const tick = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

export interface WBApi {
  s: WBState;
  openFolder(): Promise<void>;
  reconnectLast(): Promise<void>;
  openFallback(list: FileList): Promise<void>;
  openFile(path: string): void;
  closeTab(path: string): void;
  setCursor(c: { line: number; col: number } | null): void;
  setContent(path: string, content: string): void;
  rescanFiles(paths: string[]): Promise<void>;
  saveAll(): Promise<{ saved: number }>;
  saveFile(path: string): Promise<boolean>;
  newFile(name: string): Promise<void>;
  scanAll(): Promise<{ files: number; diags: number; fixable: number }>;
  fixAll(): Promise<{ fixed: number; files: number }>;
  fixFile(pathLike: string): Promise<{ fixed: number; path: string }>;
  fixRule(code: string, pathLike?: string): Promise<{ fixed: number; scope: string }>;
  removeUnusedImports(): Promise<{ fixed: number }>;
  sortImports(): Promise<{ fixed: number }>;
  renameSymbol(from: string, to: string, pathLike?: string): Promise<{ replacements: number; files: number }>;
  addDocstrings(): Promise<{ added: number; files: number }>;
  scaffoldTestsFor(pathLike?: string): Promise<{ path: string; tests: number }>;
  diagnose(pathLike?: string): Promise<DiagnoseResult | null>;
  applyFix(path: string, diag: Diagnostic): Promise<number>;
  toggleLoop(on?: boolean): void;
  sendChat(text: string): Promise<void>;
  applyProposal(id: string): void;
  rejectProposal(id: string): void;
  toast(kind: Toast["kind"], text: string): void;
  dismissToast(id: string): void;
  setSettings(patch: Partial<Settings>): void;
  patch(p: Partial<WBState>): void;
  jumpTo(path: string, line: number): void;
  clearConsole(): void;
  addLog(level: LogLine["level"], text: string): void;
  getReviewBrief(): string;
  getBackendPrompt(): string;
  getUiPrompt(): string;
}

const Ctx = createContext<WBApi | null>(null);

export function useWB(): WBApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWB outside provider");
  return v;
}

export function WorkbenchProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<WBState>(initialState);
  const live = useRef(s);
  live.current = s;

  const rootRef = useRef<FileSystemDirectoryHandle | null>(null);
  const blobRef = useRef<Record<string, File>>({});
  const scanSeq = useRef(0);

  const patch = (p: Partial<WBState>) => {
    live.current = { ...live.current, ...p };
    setS(live.current);
  };

  const addLog = (level: LogLine["level"], text: string) => {
    const log = [...live.current.log, { at: Date.now(), level, text }].slice(-400);
    patch({ log });
  };

  const toast = (kind: Toast["kind"], text: string) => {
    const id = uid();
    patch({ toasts: [...live.current.toasts, { id, kind, text }].slice(-4) });
    setTimeout(() => dismissToast(id), 5200);
  };
  const dismissToast = (id: string) => patch({ toasts: live.current.toasts.filter((t) => t.id !== id) });

  /* ---------- boot: warm ruff + look for a remembered folder ---------- */
  useEffect(() => {
    let on = true;
    (async () => {
      try {
        patch({ ruff: { status: "loading", version: "" } });
        const v = await initRuff();
        if (on) patch({ ruff: { status: "ready", version: v } });
      } catch {
        if (on) patch({ ruff: { status: "error", version: "" } });
      }
    })();
    (async () => {
      try {
        const h = await loadHandleFromIdb();
        if (h && on) {
          rootRef.current = h;
          patch({ hasLastRoot: true, lastRootName: h.name });
        }
      } catch { /* no memory */ }
    })();
    const un = onSandboxState((sb) => {
      if (on) patch({ sandbox: sb });
    });
    return () => { on = false; un(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistSettings = () => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ settings: live.current.settings, loopOn: live.current.loopOn }));
    } catch { /* quota */ }
  };

  const setSettings = (p: Partial<Settings>) => {
    patch({ settings: { ...live.current.settings, ...p } });
    persistSettings();
  };

  /* ---------- content loading ---------- */
  async function ensureContent(path: string): Promise<string | null> {
    const cur = live.current.contents[path];
    if (typeof cur === "string") return cur;
    const entry = live.current.files.find((f) => f.path === path);
    if (!entry) return null;
    try {
      let text = "";
      if (entry.handle) text = await readFileContent(entry.handle);
      else if (blobRef.current[path]) text = await blobRef.current[path].text();
      else return null;
      patch({ contents: { ...live.current.contents, [path]: text } });
      return text;
    } catch {
      return null;
    }
  }

  /* ---------- open flows ---------- */
  async function openFolder() {
    try {
      const root = await pickDirectory();
      await attachRoot(root, "fsapi");
      await saveHandleToIdb(root);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") toast("err", `Could not open folder: ${(err as Error)?.message ?? err}`);
    }
  }

  async function reconnectLast() {
    const root = rootRef.current ?? (await loadHandleFromIdb());
    if (!root) {
      toast("warn", "No remembered folder found.");
      return;
    }
    const perm = await requestDirPermission(root);
    if (perm === "denied") {
      toast("err", "Permission to the remembered folder was denied.");
      return;
    }
    await attachRoot(root, "fsapi");
  }

  async function attachRoot(root: FileSystemDirectoryHandle, mode: "fsapi") {
    rootRef.current = root;
    addLog("info", `Indexing ${root.name}…`);
    const indexed = await indexDirectory(root);
    const perm = await queryDirPermission(root);
    const expanded: Record<string, boolean> = {};
    for (const e of indexed.entries) if (e.dir) expanded[e.dir.split("/")[0]] = true;
    patch({
      screen: "workspace", fsMode: mode, rootName: indexed.name, perm,
      files: indexed.entries, contents: {}, dirty: {}, expanded,
      openPath: null, diagnostics: {}, report: null, consoleLines: [], lastDiagnose: null,
      chat: seededChat(indexed.name, indexed.entries.length),
      dockTab: "problems",
    });
    restoreSession(indexed.name, indexed.entries);
    addLog("ok", `Indexed ${indexed.entries.length} files in ${indexed.name} (${indexed.entries.filter((f) => f.isPython).length} Python).`);
    toast("ok", `Attached ${indexed.name} — ${indexed.entries.length} files indexed.`);
  }

  async function openFallback(list: FileList) {
    const entries = entriesFromFileList(list);
    if (!entries.length) {
      toast("warn", "No readable files in that selection.");
      return;
    }
    blobRef.current = {};
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const rel = (f as unknown as { webkitRelativePath?: string }).webkitRelativePath || f.name;
      blobRef.current[rel] = f;
    }
    const expanded: Record<string, boolean> = {};
    for (const e of entries) if (e.dir) expanded[e.dir.split("/")[0]] = true;
    patch({
      screen: "workspace", fsMode: "fallback", rootName: entries[0].dir.split("/")[0] || "dropped-files", perm: "na",
      files: entries, contents: {}, dirty: {}, expanded, openPath: null,
      diagnostics: {}, report: null, consoleLines: [], lastDiagnose: null,
      chat: seededChat("dropped-files", entries.length), dockTab: "problems",
    });
    restoreSession(live.current.rootName, entries);
    addLog("warn", "Read-only mode: this browser lacks the File System Access API. Fixes stay in memory — download dirty files from the tree.");
    toast("warn", "Read-only mode — writes are disabled in this browser.");
  }

  function seededChat(root: string, n: number): ChatMsg[] {
    return [{
      id: uid(), role: "agent", at: Date.now(), kind: "plain",
      text: `Workspace **${root}** attached — ${n} files indexed with your permission. Nothing has touched disk yet.\n\nSay \`scan\` to run the full engine pass, or use the quick actions below. I execute commands on real files: fix, rename, docstring, test scaffold, sandbox run, gap analysis.`,
    }];
  }

  /* ---------- editor ops ---------- */
  const SESSION_KEY = "forge.session.v1";

  function persistSession() {
    const st = live.current;
    if (!st.rootName) return;
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({ root: st.rootName, tabs: st.openTabs, active: st.openPath }));
    } catch { /* quota */ }
  }

  function restoreSession(root: string, entries: FileEntry[]) {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const p = JSON.parse(raw) as { root?: string; tabs?: string[]; active?: string | null };
      if (p.root !== root) return;
      const valid = new Set(entries.map((e) => e.path));
      const tabs = (p.tabs ?? []).filter((t) => valid.has(t)).slice(-9);
      const active = p.active && valid.has(p.active) ? p.active : null;
      if (tabs.length) {
        patch({ openTabs: tabs, openPath: active });
        if (active) void ensureContent(active);
      }
    } catch { /* stale session */ }
  }

  function openFile(path: string) {
    void ensureContent(path);
    const tabs = live.current.openTabs.includes(path) ? live.current.openTabs : [...live.current.openTabs, path].slice(-9);
    patch({ openPath: path, openTabs: tabs, cursor: null });
    persistSession();
  }

  function closeTab(path: string) {
    const st = live.current;
    const tabs = st.openTabs.filter((t) => t !== path);
    const openPath = st.openPath === path ? (tabs[tabs.length - 1] ?? null) : st.openPath;
    patch({ openTabs: tabs, openPath, cursor: null });
    persistSession();
  }

  const setCursor = (c: { line: number; col: number } | null) => {
    const cur = live.current.cursor;
    if (cur?.line === c?.line && cur?.col === c?.col) return;
    patch({ cursor: c });
  };

  function setContent(path: string, content: string) {
    patch({
      contents: { ...live.current.contents, [path]: content },
      dirty: { ...live.current.dirty, [path]: true },
    });
  }

  function markEdited(paths: string[], contents: Record<string, string>) {
    const next = { ...live.current.contents, ...contents };
    const dirty = { ...live.current.dirty };
    for (const p of paths) dirty[p] = true;
    patch({ contents: next, dirty });
  }

  async function saveAll(): Promise<{ saved: number }> {
    const st = live.current;
    const dirtyPaths = Object.keys(st.dirty).filter((p) => st.dirty[p]);
    if (!dirtyPaths.length) return { saved: 0 };
    if (st.fsMode !== "fsapi" || !rootRef.current) {
      toast("warn", "Read-only mode — use the download buttons on dirty files instead.");
      return { saved: 0 };
    }
    let perm = await queryDirPermission(rootRef.current);
    if (perm !== "granted") perm = await requestDirPermission(rootRef.current);
    if (perm !== "granted" && perm !== "na") {
      toast("err", "Write permission denied — changes remain staged in memory.");
      return { saved: 0 };
    }
    let saved = 0;
    const dirty = { ...st.dirty };
    for (const p of dirtyPaths) {
      const entry = st.files.find((f) => f.path === p);
      const content = st.contents[p];
      if (!entry?.handle || typeof content !== "string") continue;
      try {
        await writeFileContent(entry.handle, content);
        dirty[p] = false;
        saved++;
      } catch (err) {
        addLog("err", `Save failed for ${p}: ${(err as Error).message}`);
      }
    }
    patch({ dirty });
    addLog("ok", `Saved ${saved} file${saved === 1 ? "" : "s"} to ${st.rootName}.`);
    toast("ok", `Saved ${saved} file${saved === 1 ? "" : "s"} to disk.`);
    return { saved };
  }

  async function saveFile(path: string): Promise<boolean> {
    const r = await saveAll();
    return r.saved > 0;
  }

  async function newFile(name: string) {
    const clean = name.trim().replace(/^\/+/, "");
    if (!clean) return;
    const st = live.current;
    if (st.files.some((f) => f.path === clean)) {
      toast("warn", `${clean} already exists.`);
      return;
    }
    const parts = clean.split("/");
    const fname = parts[parts.length - 1];
    const dir = parts.slice(0, -1).join("/");
    let handle: FileSystemFileHandle | null = null;
    if (st.fsMode === "fsapi" && rootRef.current) {
      try {
        const target = dir ? await resolveDir(rootRef.current, dir, true) : rootRef.current;
        if (target) handle = await createFileIn(target, fname, "");
      } catch (err) {
        toast("err", `Could not create file: ${(err as Error).message}`);
        return;
      }
    }
    const ext = fname.includes(".") ? fname.split(".").pop()!.toLowerCase() : "";
    const entry: FileEntry = {
      path: clean, name: fname, dir, ext,
      isPython: ext === "py" || ext === "pyi",
      isText: true, size: 0, handle,
    };
    patch({
      files: [...st.files, entry].sort((a, b) => a.path.localeCompare(b.path)),
      contents: { ...st.contents, [clean]: "" },
      openPath: clean,
      newFileOpen: false,
    });
    addLog("ok", `Created ${clean}${handle ? " on disk" : " in memory"}.`);
    toast("ok", `Created ${clean}.`);
  }

  /* ---------- scanning ---------- */
  function enabledGroups(): string[] {
    return RULE_GROUPS.filter((g) => live.current.settings.ruleGroups[g.key]).map((g) => g.key);
  }

  async function rescanRuff(paths: string[]) {
    const st = live.current;
    const groups = enabledGroups();
    const ll = st.settings.lineLength;
    const diagnostics = { ...st.diagnostics };
    for (const p of paths) {
      const content = st.contents[p];
      if (typeof content !== "string") continue;
      try {
        diagnostics[p] = lintSource(p, content, groups, ll);
      } catch (err) {
        addLog("err", `Ruff failed on ${p}: ${(err as Error).message}`);
      }
    }
    const filesForReport = st.files.filter((f) => f.isPython).map((f) => ({ path: f.path, isPython: true, content: st.contents[f.path] ?? "" }));
    patch({ diagnostics, report: buildQualityReport(filesForReport, diagnostics) });
  }

  async function scanAll(): Promise<{ files: number; diags: number; fixable: number }> {
    const st = live.current;
    if (st.scanning || !st.files.length) return { files: 0, diags: 0, fixable: 0 };
    const seq = ++scanSeq.current;
    patch({ scanning: true, scanPct: 2, scanMsg: "Waking the ruff engine…" });
    try {
      const version = await initRuff();
      if (seq !== scanSeq.current) return { files: 0, diags: 0, fixable: 0 };
      patch({ ruff: { status: "ready", version }, scanPct: 8, scanMsg: "Loading sources…" });

      const pyFiles = st.files.filter((f) => f.isPython);
      for (const f of pyFiles) await ensureContent(f.path);

      const groups = enabledGroups();
      const ll = live.current.settings.lineLength;
      const diagnostics: Record<string, Diagnostic[]> = {};
      let i = 0;
      for (const f of pyFiles) {
        const content = live.current.contents[f.path];
        if (typeof content === "string") {
          try { diagnostics[f.path] = lintSource(f.path, content, groups, ll); } catch { /* per-file failure isn't fatal */ }
        }
        i++;
        if (i % 2 === 0 || i === pyFiles.length) {
          patch({ scanPct: 8 + Math.round((i / Math.max(1, pyFiles.length)) * 42), scanMsg: `ruff · ${f.name}` });
          await tick();
        }
      }

      // extended engines: real flake8 + bandit inside the CPython sandbox
      if (live.current.settings.extendedEngines && pyFiles.length > 0 && pyFiles.length <= 40) {
        try {
          patch({ scanMsg: "Booting sandbox (flake8 + bandit)…", scanPct: 55 });
          addLog("info", "Sandbox: installing/verifying flake8 + bandit via micropip…");
          await initSandbox();
          const targets = pyFiles.slice(0, 25);
          let j = 0;
          for (const f of targets) {
            const content = live.current.contents[f.path];
            if (typeof content === "string" && content.trim()) {
              try {
                const hits = await flake8InSandbox(content);
                const flakeDiags: Diagnostic[] = hits.map((h, k) => ({
                  id: `f8-${f.path}-${k}`, source: "flake8" as const, path: f.path, line: h.line, col: h.col,
                  code: h.code, message: h.message,
                  severity: /^[EW]/.test(h.code) ? "warning" as const : "error" as const,
                  fixable: false,
                }));
                diagnostics[f.path] = [...(diagnostics[f.path] ?? []), ...flakeDiags.filter((d) => !d.code.startsWith("E501"))];
              } catch (err) {
                addLog("warn", `flake8 skipped ${f.name}: ${(err as Error).message.slice(0, 120)}`);
                break;
              }
              try {
                const hits = await banditInSandbox(content);
                const banDiags: Diagnostic[] = hits.map((h, k) => ({
                  id: `bd-${f.path}-${k}`, source: "bandit" as const, path: f.path, line: h.line, col: 1,
                  code: h.code, message: `${h.message} [${h.severity}/${h.confidence}]`,
                  severity: h.severity === "HIGH" ? "error" as const : "warning" as const,
                  fixable: false,
                }));
                diagnostics[f.path] = [...(diagnostics[f.path] ?? []), ...banDiags];
              } catch (err) {
                addLog("warn", `bandit skipped ${f.name}: ${(err as Error).message.slice(0, 120)}`);
                break;
              }
            }
            j++;
            patch({ scanPct: 55 + Math.round((j / targets.length) * 38), scanMsg: `sandbox · ${f.name}` });
            await tick();
          }
          addLog("ok", `Sandbox pass complete on ${targets.length} files.`);
        } catch (err) {
          addLog("warn", `Extended engines unavailable this run: ${(err as Error).message.slice(0, 160)}`);
          toast("warn", "Sandbox engines unavailable (network needed on first load) — ruff + gap results are in.");
        }
      } else if (live.current.settings.extendedEngines && pyFiles.length > 40) {
        addLog("info", `Extended engines skipped this scan (${pyFiles.length} Python files > 40 sandbox cap) — ruff S-rules still cover security.`);
      }

      const filesForReport = pyFiles.map((f) => ({ path: f.path, isPython: true, content: live.current.contents[f.path] ?? "" }));
      const report = buildQualityReport(filesForReport, diagnostics);
      patch({ diagnostics, report, scanning: false, scanPct: 100, scanMsg: "", dockTab: "problems" });
      const total = Object.values(diagnostics).reduce((n, d) => n + d.length, 0);
      const fixable = Object.values(diagnostics).flat().filter((d) => d.fixable).length;
      addLog("ok", `Scan complete — ${total} findings (${fixable} autofixable) across ${pyFiles.length} Python files. Quality ${report.overall}/100 (${report.grade}).`);
      toast(total === 0 ? "ok" : "info", total === 0 ? "Clean scan — zero findings. 🎯" : `Scan: ${total} findings, ${fixable} autofixable, score ${report.overall}/100.`);

      if (live.current.loopOn && fixable > 0) await runAutofixLoop();
      return { files: pyFiles.length, diags: total, fixable };
    } catch (err) {
      patch({ scanning: false, scanMsg: "" });
      addLog("err", `Scan failed: ${(err as Error).message}`);
      toast("err", `Scan failed: ${(err as Error).message}`);
      return { files: 0, diags: 0, fixable: 0 };
    }
  }

  /* ---------- fixing ---------- */
  async function applyFixesToFiles(filter: (d: Diagnostic) => boolean): Promise<{ fixed: number; files: number; touched: string[] }> {
    const st = live.current;
    const changed: Record<string, string> = {};
    let fixed = 0;
    const touched: string[] = [];
    for (const [path, diags] of Object.entries(st.diagnostics)) {
      const fixable = diags.filter((d) => d.fixable && d.source === "ruff" && filter(d));
      if (!fixable.length) continue;
      const content = st.contents[path] ?? (await ensureContent(path));
      if (typeof content !== "string") continue;
      const res = applyRuffFixes(content, fixable);
      if (res.applied > 0) {
        changed[path] = res.content;
        fixed += res.applied;
        touched.push(path);
      }
    }
    if (touched.length) {
      markEdited(touched, changed);
      await rescanRuff(touched);
    }
    return { fixed, files: touched.length, touched };
  }

  async function fixAll(): Promise<{ fixed: number; files: number }> {
    const r = await applyFixesToFiles(() => true);
    if (r.fixed) addLog("ok", `Autofix: ${r.fixed} fixes across ${r.files} files.`);
    return { fixed: r.fixed, files: r.files };
  }

  function resolvePath(pathLike: string | undefined | null): string | null {
    if (!pathLike) return live.current.openPath;
    const clean = pathLike.replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
    const files = live.current.files;
    return files.find((f) => f.path.toLowerCase() === clean)?.path
      ?? files.find((f) => f.name.toLowerCase() === clean.split("/").pop())?.path
      ?? null;
  }

  async function fixFile(pathLike: string): Promise<{ fixed: number; path: string }> {
    const path = resolvePath(pathLike);
    if (!path) return { fixed: 0, path: pathLike };
    const r = await applyFixesToFiles((d) => d.path === path);
    return { fixed: r.fixed, path };
  }

  async function fixRule(code: string, pathLike?: string): Promise<{ fixed: number; scope: string }> {
    const path = pathLike ? resolvePath(pathLike) : null;
    if (pathLike && !path) return { fixed: 0, scope: pathLike };
    const r = await applyFixesToFiles((d) => d.code === code && (!path || d.path === path));
    return { fixed: r.fixed, scope: path ?? "the project" };
  }

  async function removeUnusedImports(): Promise<{ fixed: number }> {
    const r = await fixRule("F401");
    return { fixed: r.fixed };
  }
  async function sortImports(): Promise<{ fixed: number }> {
    const r = await fixRule("I001");
    return { fixed: r.fixed };
  }

  async function applyFix(path: string, diag: Diagnostic): Promise<number> {
    const content = live.current.contents[path] ?? (await ensureContent(path));
    if (typeof content !== "string") return 0;
    const res = applyRuffFixes(content, [diag]);
    if (res.applied > 0) {
      markEdited([path], { [path]: res.content });
      await rescanRuff([path]);
      toast("ok", `Applied ${diag.code} fix in ${path.split("/").pop()}.`);
    }
    return res.applied;
  }

  async function runAutofixLoop(): Promise<void> {
    if (live.current.loop.running) return;
    const max = live.current.settings.loopMax;
    patch({ loop: { running: true, iter: 0, fixes: 0 } });
    addLog("info", "Autofix loop engaged — iterating fix → rescan until stable.");
    let iter = 0;
    let total = 0;
    while (iter < max) {
      const r = await applyFixesToFiles(() => true);
      if (r.fixed === 0) break;
      total += r.fixed;
      iter++;
      patch({ loop: { running: true, iter, fixes: total } });
      addLog("info", `Loop pass ${iter}: ${r.fixed} fixes applied, rescanning…`);
      await tick(150);
    }
    patch({ loop: { running: false, iter, fixes: total } });
    addLog(total ? "ok" : "info", total ? `Autofix loop converged: ${total} fixes in ${iter} pass${iter === 1 ? "" : "es"}. Review + save all.` : "Autofix loop: nothing fixable — already stable.");
    if (total) toast("ok", `Loop converged — ${total} fixes in ${iter} passes. Files are staged; say “save all”.`);
  }

  function toggleLoop(on?: boolean) {
    const next = on ?? !live.current.loopOn;
    patch({ loopOn: next });
    persistSettings();
    addLog("info", `Autofix loop ${next ? "ENABLED — scans now auto-iterate fixes" : "disabled"}.`);
    if (next) {
      const fixable = Object.values(live.current.diagnostics).flat().filter((d) => d.fixable).length;
      if (fixable > 0) void runAutofixLoop();
    }
  }

  /* ---------- refactor ops ---------- */
  async function renameSymbol(from: string, to: string, pathLike?: string): Promise<{ replacements: number; files: number }> {
    const st = live.current;
    const scope = pathLike ? resolvePath(pathLike) : null;
    const targets = st.files.filter((f) => (f.ext === "py" || f.ext === "md") && (!scope || f.path === scope));
    const re = new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
    let replacements = 0;
    let files = 0;
    const changed: Record<string, string> = {};
    for (const f of targets) {
      const content = st.contents[f.path] ?? (await ensureContent(f.path));
      if (typeof content !== "string") continue;
      const matches = content.match(re);
      if (matches?.length) {
        changed[f.path] = content.replace(re, to);
        replacements += matches.length;
        files++;
      }
    }
    if (files) {
      markEdited(Object.keys(changed), changed);
      await rescanRuff(Object.keys(changed).filter((p) => p.endsWith(".py")));
      addLog("ok", `Rename ${from} → ${to}: ${replacements} replacements in ${files} files.`);
    }
    return { replacements, files };
  }

  async function addDocstrings(): Promise<{ added: number; files: number }> {
    const st = live.current;
    let added = 0;
    let files = 0;
    const changed: Record<string, string> = {};
    for (const f of st.files.filter((f) => f.ext === "py")) {
      const content = st.contents[f.path] ?? (await ensureContent(f.path));
      if (typeof content !== "string") continue;
      const res = insertDocstrings(content);
      if (res.added > 0) {
        changed[f.path] = res.content;
        added += res.added;
        files++;
      }
    }
    if (files) {
      markEdited(Object.keys(changed), changed);
      await rescanRuff(Object.keys(changed));
      addLog("ok", `Inserted ${added} docstrings across ${files} files.`);
    }
    return { added, files };
  }

  async function scaffoldTestsFor(pathLike?: string): Promise<{ path: string; tests: number }> {
    const path = resolvePath(pathLike) ?? live.current.files.find((f) => f.ext === "py")?.path;
    if (!path) throw new Error("No Python file to scaffold tests from.");
    const content = live.current.contents[path] ?? (await ensureContent(path));
    if (typeof content !== "string") throw new Error(`Could not read ${path}.`);
    const scaffold = scaffoldTests(path, content);
    const st = live.current;
    let handle: FileSystemFileHandle | null = null;
    if (st.fsMode === "fsapi" && rootRef.current) {
      try {
        const dir = await resolveDir(rootRef.current, "tests", true);
        if (dir) handle = await createFileIn(dir, scaffold.file.split("/").pop()!, scaffold.content);
      } catch (err) {
        addLog("warn", `Could not write ${scaffold.file} to disk: ${(err as Error).message}`);
      }
    }
    const entry: FileEntry = {
      path: scaffold.file, name: scaffold.file.split("/").pop()!, dir: "tests", ext: "py",
      isPython: true, isText: true, size: scaffold.content.length, handle,
    };
    patch({
      files: st.files.some((f) => f.path === scaffold.file) ? st.files : [...st.files, entry].sort((a, b) => a.path.localeCompare(b.path)),
      contents: { ...live.current.contents, [scaffold.file]: scaffold.content },
      dirty: handle ? live.current.dirty : { ...live.current.dirty, [scaffold.file]: true },
      expanded: { ...live.current.expanded, tests: true },
      openPath: scaffold.file,
    });
    addLog("ok", `Scaffolded ${scaffold.file} with ${scaffold.testCount} tests from ${path}.`);
    return { path: scaffold.file, tests: scaffold.testCount };
  }

  /* ---------- diagnose ---------- */
  function pushConsole(kind: ConsoleLine["kind"], text: string) {
    patch({ consoleLines: [...live.current.consoleLines, { kind, text }].slice(-600) });
  }

  async function diagnose(pathLike?: string): Promise<DiagnoseResult | null> {
    const path = resolvePath(pathLike);
    const entry = path ? live.current.files.find((f) => f.path === path) : null;
    if (!path || !entry || !entry.isPython) {
      toast("warn", "Diagnose runs Python files — open or name a .py file.");
      return null;
    }
    const content = live.current.contents[path] ?? (await ensureContent(path));
    if (typeof content !== "string") {
      toast("err", `Could not read ${path}.`);
      return null;
    }
    patch({ dockTab: "console", consoleStatus: "running" });
    pushConsole("sys", `$ sandbox run ${path}  ·  CPython (Pyodide) · timeout ${live.current.settings.timeoutSec}s`);
    addLog("info", `Diagnosing ${path} in sandbox…`);
    const res = await diagnoseCode(content, live.current.settings.timeoutSec);
    if (res.stdout.trim()) for (const ln of res.stdout.split("\n")) pushConsole("stdout", ln);
    if (res.stderr.trim()) for (const ln of res.stderr.split("\n")) pushConsole("stderr", ln);
    if (res.ok) {
      pushConsole("sys", `✓ exited cleanly in ${res.durationMs} ms`);
    } else if (res.error) {
      pushConsole("error", `✗ ${res.error.type}${res.error.line ? ` (line ${res.error.line})` : ""}: ${res.error.message}`);
    }
    patch({ consoleStatus: res.ok ? "done" : "error", lastDiagnose: { ...res, path } });
    addLog(res.ok ? "ok" : "err", res.ok ? `${path} ran clean in ${res.durationMs} ms.` : `Runtime error in ${path}: ${res.error?.type ?? "?"} — ${res.error?.message ?? ""}`);
    if (!res.ok && res.error) {
      toast("err", `${res.error.type}${res.error.line ? ` at line ${res.error.line}` : ""} in ${path.split("/").pop()}`);
      if (res.error.line) patch({ jump: { path, line: res.error.line, nonce: Date.now() } });
    } else if (res.ok) {
      toast("ok", `${path.split("/").pop()} ran clean in ${res.durationMs} ms.`);
    }
    return res;
  }

  const clearConsole = () => patch({ consoleLines: [], lastDiagnose: null, consoleStatus: "idle" });

  /* ---------- chat / agent ---------- */
  function pushChat(msg: Omit<ChatMsg, "id" | "at">) {
    patch({ chat: [...live.current.chat, { ...msg, id: uid(), at: Date.now() }].slice(-120) });
  }

  function projectCtx(): ProjectCtx {
    const st = live.current;
    return {
      rootName: st.rootName,
      files: st.files,
      getContent: (p) => st.contents[p] ?? null,
      report: st.report,
      ruffVersion: ruffVersion(),
    };
  }

  const agentCtx: AgentCtx = {
    hasWorkspace: () => live.current.screen === "workspace" && live.current.files.length > 0,
    fileCount: () => live.current.files.length,
    openPath: () => live.current.openPath,
    listFiles: () => live.current.files,
    getContent: (p) => live.current.contents[p] ?? null,
    scanAll,
    fixAll,
    fixFile,
    fixRule,
    removeUnusedImports,
    sortImports,
    renameSymbol,
    addDocstrings,
    scaffoldTests: scaffoldTestsFor,
    runDiagnose: diagnose,
    gapReport: () => live.current.report,
    saveAll,
    backendPrompt: () => backendPrompt(projectCtx()),
    uiPrompt: () => uiPrompt(projectCtx()),
    reviewBrief: () => reviewBrief(projectCtx()),
    toolStatus: () => {
      const st = live.current;
      const py = st.files.filter((f) => f.isPython).length;
      return [
        `**Engines**`,
        `- ruff ${st.ruff.version || "(warming up)"} — ${st.ruff.status === "ready" ? "READY, native WASM" : st.ruff.status}`,
        `- sandbox CPython — ${st.sandbox.status === "ready" ? `READY (${st.sandbox.python})` : st.sandbox.status === "loading" ? "loading…" : st.sandbox.status === "error" ? `unavailable (${st.sandbox.detail})` : "standby (boots on demand)"}`,
        `- flake8 / bandit — run inside sandbox via micropip${st.settings.extendedEngines ? " (enabled)" : " (disabled in settings)"}`,
        `- gap analyzer — READY (static, always available)`,
        ``,
        `**Workspace** — ${st.rootName || "none"}: ${st.files.length} files (${py} Python), ${Object.values(st.diagnostics).flat().length} open findings, permission: ${st.perm}.`,
        st.loopOn ? `Autofix loop is **ON**.` : `Autofix loop is off.`,
      ].join("\n");
    },
    explainRule: (code) => explainRule(code)?.name ?? null,
  };

  async function sendChat(text: string) {
    const trimmed = text.trim();
    if (!trimmed || live.current.agentBusy) return;
    pushChat({ role: "user", text: trimmed });
    patch({ agentBusy: true });
    try {
      const action = interpret(trimmed, agentCtx);

      if (action.reply === FALLBACK_REPLY && live.current.settings.apiKey) {
        pushChat({ role: "agent", text: `Routing to **${live.current.settings.model || live.current.settings.provider}** — I'll propose edits as reviewable diffs.` });
        try {
          const history = live.current.chat
            .filter((m) => m.role !== "system" && m.kind !== "proposal")
            .slice(-10)
            .map((m) => ({ role: m.role, content: m.text }));
          const raw = await callLLM(live.current.settings, buildSystemPrompt(agentCtx), history);
          const { cleanText, proposals } = parseEditBlocks(raw);
          if (cleanText) pushChat({ role: "agent", text: cleanText });
          let made = 0;
          for (const p of proposals) {
            const path = resolvePath(p.path);
            const content = path ? live.current.contents[path] ?? (await ensureContent(path)) : null;
            const found = typeof content === "string" && content.includes(p.search);
            if (!path || !found) {
              pushChat({ role: "agent", text: `⚠ Proposed edit for \`${p.path}\` doesn't match current file contents — skipped, nothing changed.` });
              continue;
            }
            const id = uid();
            patch({ proposals: { ...live.current.proposals, [id]: makeProposal(id, { ...p, path }, "llm") } });
            pushChat({ role: "agent", kind: "proposal", proposalId: id, title: `Edit ${path}`, text: "" });
            made++;
          }
          if (!proposals.length && !cleanText) pushChat({ role: "agent", text: "(The model returned an empty response.)" });
          if (made) pushChat({ role: "agent", text: `**${made}** edit proposal${made === 1 ? "" : "s"} staged above — approve or reject each one. Approved edits mark files dirty; say \`save all\` to persist.` });
        } catch (err) {
          pushChat({ role: "agent", text: `LLM call failed: ${(err as Error).message}. Your key/provider settings are in Settings → Agent.` });
        }
      } else if (action.reply === FALLBACK_REPLY || !action.run) {
        if (action.reply.startsWith("___TOGGLE_LOOP___")) {
          const next = !live.current.loopOn;
          toggleLoop(next);
          pushChat({ role: "agent", text: next ? "Autofix loop **ON** — every scan now iterates fixes until the project is stable (max " + live.current.settings.loopMax + " passes)." : "Autofix loop **off**." });
        } else {
          pushChat({ role: "agent", text: action.reply });
        }
      } else {
        pushChat({ role: "agent", text: action.reply });
        const out = await action.run();
        if (out === "___BACKEND_PROMPT___") pushChat({ role: "agent", kind: "prompt", title: "Backend build prompt", text: agentCtx.backendPrompt() });
        else if (out === "___UI_PROMPT___") pushChat({ role: "agent", kind: "prompt", title: "Beautiful-UI build prompt", text: agentCtx.uiPrompt() });
        else if (out === "___REVIEW_BRIEF___") pushChat({ role: "agent", kind: "prompt", title: "Review brief (CodeRabbit / Greptile / Qodo)", text: agentCtx.reviewBrief() });
        else if (out === "___TOGGLE_LOOP___") {
          const next = !live.current.loopOn;
          toggleLoop(next);
          pushChat({ role: "agent", text: next ? "Autofix loop **ON**." : "Autofix loop **off**." });
        } else pushChat({ role: "agent", text: out });
      }
    } finally {
      patch({ agentBusy: false });
    }
  }

  function applyProposal(id: string) {
    const prop = live.current.proposals[id];
    if (!prop || prop.status !== "pending") return;
    const path = resolvePath(prop.path);
    const content = path ? live.current.contents[path] : null;
    if (!path || typeof content !== "string" || !content.includes(prop.search)) {
      patch({ proposals: { ...live.current.proposals, [id]: { ...prop, status: "rejected" } } });
      toast("err", "Edit no longer matches the file — rejected.");
      return;
    }
    const next = content.replace(prop.search, prop.replace);
    markEdited([path], { [path]: next });
    patch({ proposals: { ...live.current.proposals, [id]: { ...prop, status: "applied" } } });
    void rescanRuff([path]);
    addLog("ok", `Agent edit applied to ${path}.`);
    toast("ok", `Edit applied to ${path} — staged, say “save all” to persist.`);
  }

  function rejectProposal(id: string) {
    const prop = live.current.proposals[id];
    if (!prop) return;
    patch({ proposals: { ...live.current.proposals, [id]: { ...prop, status: "rejected" } } });
    toast("info", "Proposal rejected — file untouched.");
  }

  function jumpTo(path: string, line: number) {
    void ensureContent(path);
    patch({ openPath: path, jump: { path, line, nonce: Date.now() } });
  }

  const api: WBApi = {
    s,
    openFolder, reconnectLast, openFallback, openFile, closeTab, setCursor, setContent,
    rescanFiles: async (paths: string[]) => rescanRuff(paths),
    saveAll, saveFile,
    newFile, scanAll, fixAll, fixFile, fixRule, removeUnusedImports, sortImports,
    renameSymbol, addDocstrings, scaffoldTestsFor, diagnose, applyFix, toggleLoop,
    sendChat, applyProposal, rejectProposal, toast, dismissToast, setSettings, patch,
    jumpTo, clearConsole, addLog,
    getReviewBrief: () => reviewBrief(projectCtx()),
    getBackendPrompt: () => backendPrompt(projectCtx()),
    getUiPrompt: () => uiPrompt(projectCtx()),
  };

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

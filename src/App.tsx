import { useEffect, useRef, useState } from "react";
import { WorkbenchProvider, useWB } from "./store";
import Landing from "./components/Landing";
import FileTree from "./components/FileTree";
import Editor from "./components/Editor";
import Dock from "./components/Dock";
import Chat from "./components/Chat";
import { RULE_GROUPS } from "./lib/ruff";
import {
  IconAlert, IconBook, IconBot, IconBug, IconCheck, IconChevron, IconCommand, IconExternal, IconFilePy,
  IconFolderOpen, IconGauge, IconGitBranch, IconInfo, IconLogo, IconLoop, IconPanelBottom, IconPlus,
  IconSearch, IconSettings, IconShield, IconSidebar, IconSpark, IconTerminal, IconTree, IconWrench,
  IconX, IconZap, Led, Modal, SectionLabel, Spinner, Toggle,
} from "./components/ui";

export default function App() {
  return (
    <WorkbenchProvider>
      <Shell />
    </WorkbenchProvider>
  );
}

function Shell() {
  const wb = useWB();
  const { s } = wb;
  const [palette, setPalette] = useState<null | "file" | "command">(null);
  const stRef = useRef(s);
  stRef.current = s;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const st = stRef.current;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); void wb.saveAll(); }
      else if (mod && e.shiftKey && e.key.toLowerCase() === "p") { e.preventDefault(); if (st.screen === "workspace") setPalette("command"); }
      else if (mod && e.key.toLowerCase() === "p") { e.preventDefault(); if (st.screen === "workspace") setPalette("file"); }
      else if (e.key === "F1") { e.preventDefault(); if (st.screen === "workspace") setPalette("command"); }
      else if (mod && e.key === "Enter") { e.preventDefault(); void wb.scanAll(); }
      else if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); wb.patch({ treeVisible: !st.treeVisible }); }
      else if (mod && e.key.toLowerCase() === "j") { e.preventDefault(); wb.patch({ dockVisible: !st.dockVisible }); }
      else if (mod && e.key.toLowerCase() === "l") { e.preventDefault(); wb.patch({ chatVisible: !st.chatVisible }); }
      else if (e.key === "Escape") setPalette(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="bg-stage flex h-full flex-col overflow-hidden">
      {s.screen === "landing" ? (
        <Landing />
      ) : (
        <>
          <TitleBar />
          <div className="flex min-h-0 flex-1">
            <ActivityRail onPalette={setPalette} />
            {s.treeVisible && <FileTree />}
            <main className="flex min-w-0 flex-1 flex-col border-r border-line-800">
              <Editor />
              {s.dockVisible && <Dock />}
            </main>
            {s.chatVisible && <Chat />}
          </div>
          <StatusBar />
        </>
      )}
      {palette && s.screen === "workspace" && <CommandPalette mode={palette} onClose={() => setPalette(null)} />}
      <ToastHost />
      <SettingsModal />
      <NewFileModal />
      <IntegrationsModal />
    </div>
  );
}

/* ---------------- title bar ---------------- */

function TitleBar() {
  const wb = useWB();
  const { s } = wb;
  const active = s.openPath;
  return (
    <header className="relative z-20 flex h-11 flex-none items-center gap-2.5 border-b border-line-800 bg-ink-900/85 px-3 backdrop-blur">
      <span className="mr-0.5 hidden items-center gap-1.5 sm:flex" aria-hidden>
        <span className="h-[11px] w-[11px] rounded-full bg-[#ff5f57] shadow-[inset_0_-1px_1px_rgba(0,0,0,0.25)]" />
        <span className="h-[11px] w-[11px] rounded-full bg-[#febc2e] shadow-[inset_0_-1px_1px_rgba(0,0,0,0.25)]" />
        <span className="h-[11px] w-[11px] rounded-full bg-[#28c840] shadow-[inset_0_-1px_1px_rgba(0,0,0,0.25)]" />
      </span>
      <IconLogo size={22} />
      <div className="mr-1 leading-none">
        <div className="font-display text-[14px] font-bold tracking-tight text-fog-100">FORGE</div>
        <div className="mt-px font-mono text-[8px] uppercase tracking-[0.22em] text-fog-600">agentic ide</div>
      </div>

      <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-line-700 bg-ink-800/60 px-2.5 py-1.5">
        <IconFolderOpen size={13} className="flex-none text-ember-400" />
        <span className="max-w-[150px] truncate font-mono text-[12px] font-semibold text-fog-200">{s.rootName}</span>
        <span className={`rounded px-1.5 py-px font-mono text-[9px] font-bold uppercase ${s.perm === "granted" ? "bg-ok-500/15 text-ok-300" : "bg-warn-400/15 text-warn-300"}`}>
          {s.fsMode === "fallback" ? "ro" : s.perm === "granted" ? "rw" : s.perm}
        </span>
        <button onClick={() => void wb.openFolder()} className="ml-0.5 font-mono text-[10px] text-fog-500 transition-colors hover:text-arc-400" title="Switch folder">
          switch
        </button>
      </div>

      {/* centered breadcrumb of the active file */}
      <div className="pointer-events-none absolute left-1/2 hidden max-w-[38%] -translate-x-1/2 items-center gap-1 truncate font-mono text-[11px] text-fog-600 lg:flex">
        {active ? (
          <>
            <span className="text-fog-500">{s.rootName}</span>
            {active.split("/").map((part, i, arr) => (
              <span key={i} className="flex items-center gap-1 truncate">
                <IconChevron size={8} />
                <span className={i === arr.length - 1 ? "text-fog-300" : ""}>{part}</span>
              </span>
            ))}
          </>
        ) : (
          <span>{s.rootName} — welcome</span>
        )}
      </div>

      <div className="ml-auto flex items-center gap-1.5">
        <button className="btn btn-primary h-8 px-3.5 text-[12.5px]" onClick={() => void wb.scanAll()} disabled={s.scanning}>
          {s.scanning ? <Spinner size={12} /> : <IconGauge size={13} />}
          {s.scanning ? `Scanning ${s.scanPct}%` : "Scan"}
        </button>
        <button className="btn btn-ghost h-8 px-2.5 text-[12px]" onClick={() => void wb.diagnose()} title="Run the open file in the CPython sandbox">
          <IconBug size={13} className="text-arc-400" /> <span className="hidden xl:inline">Diagnose</span>
        </button>
        <button className="btn btn-ghost h-8 px-2.5 text-[12px]" onClick={() => void wb.fixAll()} title="Apply every safe autofix">
          <IconZap size={13} className="text-ember-400" /> <span className="hidden xl:inline">Fix all</span>
        </button>
        <button
          className={`btn h-8 px-2.5 text-[12px] ${s.loopOn ? "btn-cyan" : "btn-ghost"}`}
          onClick={() => wb.toggleLoop()}
          title="Iterate fix → rescan automatically after each scan"
        >
          <IconLoop size={13} />
          <span className="hidden xl:inline">Loop</span>
          <span
            aria-hidden
            className="relative inline-flex h-[16px] w-[28px] flex-none items-center rounded-full border transition-colors duration-200"
            style={{ background: s.loopOn ? "rgba(3,37,43,.35)" : "rgba(26,41,71,.7)", borderColor: s.loopOn ? "rgba(3,37,43,.5)" : "var(--color-line-700)" }}
          >
            <span className="absolute h-[10px] w-[10px] rounded-full transition-all duration-200" style={{ left: s.loopOn ? 15 : 3, background: s.loopOn ? "#03252b" : "var(--color-fog-500)" }} />
          </span>
        </button>

        {s.report && (
          <button
            onClick={() => wb.patch({ dockTab: "gap", dockVisible: true })}
            className="ml-0.5 flex items-center gap-1.5 rounded-lg border border-line-700 bg-ink-800/60 px-2 py-1 transition-colors hover:border-line-600"
            title="Open the gap analyzer / quality gate"
          >
            <span className="font-display text-[13px] font-bold" style={{ color: s.report.overall >= 90 ? "var(--color-ok-400)" : s.report.overall >= 75 ? "var(--color-warn-400)" : "var(--color-err-400)" }}>
              {s.report.grade}
            </span>
            <span className="tabular font-mono text-[10.5px] text-fog-400">{s.report.overall}</span>
          </button>
        )}
        <button className="btn btn-ghost h-8 w-8 justify-center !p-0" onClick={() => wb.patch({ integrationsOpen: true })} title="Engines & external reviewers">
          <IconBook size={14} />
        </button>
        <button className="btn btn-ghost h-8 w-8 justify-center !p-0" onClick={() => wb.patch({ settingsOpen: true })} title="Settings">
          <IconSettings size={14} />
        </button>
      </div>

      {s.scanning && (
        <div className="absolute inset-x-0 bottom-[-1px] h-[2.5px] overflow-hidden bg-ink-700">
          <div className="stripes h-full bg-ember-500/80 transition-all duration-300" style={{ width: `${s.scanPct}%` }} />
        </div>
      )}
    </header>
  );
}

/* ---------------- activity rail ---------------- */

function ActivityRail({ onPalette }: { onPalette: (m: "file" | "command") => void }) {
  const wb = useWB();
  const { s } = wb;
  const item = (active: boolean) =>
    `relative flex h-9 w-9 items-center justify-center rounded-lg transition-all duration-150 ${
      active ? "bg-ink-750 text-ember-400 shadow-[inset_0_0_0_1px_rgba(255,138,61,0.25)]" : "text-fog-500 hover:bg-ink-800 hover:text-fog-200"
    }`;
  const bar = <span className="absolute -left-[7px] top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-ember-500" />;
  return (
    <nav className="flex w-11 flex-none flex-col items-center gap-1 border-r border-line-800 bg-ink-900/70 py-2">
      <button className={item(s.treeVisible)} onClick={() => wb.patch({ treeVisible: !s.treeVisible })} title="Explorer (⌘B)">
        {s.treeVisible && bar}
        <IconTree size={17} />
      </button>
      <button className={item(false)} onClick={() => onPalette("file")} title="Quick open (⌘P)">
        <IconSearch size={16} />
      </button>
      <button
        className={item(s.dockVisible && s.dockTab === "problems")}
        onClick={() => wb.patch({ dockVisible: true, dockTab: "problems" })}
        title="Problems"
      >
        {s.dockVisible && s.dockTab === "problems" && bar}
        <span className="relative">
          <IconAlert size={16} />
          {Object.values(s.diagnostics).flat().length > 0 && (
            <span className="absolute -right-1.5 -top-1 h-[7px] w-[7px] rounded-full bg-err-400 shadow-[0_0_6px_rgba(240,74,74,0.9)]" />
          )}
        </span>
      </button>
      <button
        className={item(s.dockVisible && s.dockTab === "gap")}
        onClick={() => wb.patch({ dockVisible: true, dockTab: "gap" })}
        title="Gap analyzer · quality gate"
      >
        {s.dockVisible && s.dockTab === "gap" && bar}
        <IconGauge size={16} />
      </button>
      <button
        className={item(s.dockVisible && s.dockTab === "console")}
        onClick={() => wb.patch({ dockVisible: true, dockTab: "console" })}
        title="Diagnose console"
      >
        {s.dockVisible && s.dockTab === "console" && bar}
        <IconTerminal size={16} />
      </button>
      <button
        className={item(s.dockVisible && s.dockTab === "log")}
        onClick={() => wb.patch({ dockVisible: true, dockTab: "log" })}
        title="Agent log"
      >
        {s.dockVisible && s.dockTab === "log" && bar}
        <IconPanelBottom size={16} />
      </button>
      <button className={item(s.chatVisible)} onClick={() => wb.patch({ chatVisible: !s.chatVisible })} title="Agent chat (⌘L)">
        {s.chatVisible && bar}
        <span className="relative">
          <IconBot size={17} />
          {s.agentBusy && <span className="absolute -right-1 -top-0.5 h-[7px] w-[7px] rounded-full bg-arc-400 led-pulse" />}
        </span>
      </button>
      <div className="flex-1" />
      <button className={item(false)} onClick={() => wb.patch({ integrationsOpen: true })} title="Engines & reviewers">
        <IconBook size={16} />
      </button>
      <button className={item(false)} onClick={() => wb.patch({ settingsOpen: true })} title="Settings">
        <IconSettings size={16} />
      </button>
    </nav>
  );
}

/* ---------------- command palette ---------------- */

function subseq(query: string, target: string): number {
  const q = query.toLowerCase(), t = target.toLowerCase();
  if (!q) return 1;
  let qi = 0, score = 0, streak = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      qi++;
      streak++;
      score += 2 + streak + (ti === 0 || t[ti - 1] === "/" ? 6 : 0);
    } else streak = 0;
  }
  return qi === q.length ? score : -1;
}

function CommandPalette({ mode, onClose }: { mode: "file" | "command"; onClose: () => void }) {
  const wb = useWB();
  const { s } = wb;
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, [mode]);
  useEffect(() => { setSel(0); }, [q, mode]);

  const files = s.files
    .map((f) => ({ f, score: subseq(q, f.path) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score || a.f.path.localeCompare(b.f.path))
    .slice(0, 30);

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    wb.toast("ok", `${what} copied to clipboard.`);
  };

  const commands: { label: string; hint: string; icon: React.ReactNode; kbd?: string; run: () => void }[] = [
    { label: "Full scan", hint: "ruff + flake8/bandit + gap analyzer", icon: <IconGauge size={14} className="text-ember-400" />, kbd: "⌘⏎", run: () => void wb.scanAll() },
    { label: "Fix all autofixes", hint: "apply every safe ruff fix", icon: <IconZap size={14} className="text-ember-400" />, run: () => void wb.fixAll() },
    { label: "Diagnose open file", hint: "run in the CPython sandbox", icon: <IconBug size={14} className="text-arc-400" />, run: () => void wb.diagnose() },
    { label: s.loopOn ? "Disable autofix loop" : "Enable autofix loop", hint: "iterate fix → rescan until clean", icon: <IconLoop size={14} className="text-arc-400" />, run: () => wb.toggleLoop() },
    { label: "Save all dirty files", hint: "write staged changes to disk", icon: <IconCheck size={14} className="text-ok-400" />, kbd: "⌘S", run: () => void wb.saveAll() },
    { label: "New file", hint: "create inside the project", icon: <IconPlus size={14} className="text-fog-400" />, run: () => wb.patch({ newFileOpen: true }) },
    { label: "Sort imports (I001)", hint: "isort-style ordering", icon: <IconSpark size={14} className="text-info-400" />, run: () => void wb.sortImports() },
    { label: "Remove unused imports (F401)", hint: "dead import sweep", icon: <IconWrench size={14} className="text-info-400" />, run: () => void wb.removeUnusedImports() },
    { label: "Add docstrings", hint: "signature-derived, all python files", icon: <IconWrench size={14} className="text-ember-400" />, run: () => void wb.sendChat("add docstrings") },
    { label: "Scaffold pytest tests", hint: "real tests from real defs", icon: <IconCheck size={14} className="text-arc-400" />, run: () => void wb.sendChat("write tests") },
    { label: "Gap analysis → quality gate", hint: "open the analyzer panel", icon: <IconGauge size={14} className="text-warn-400" />, run: () => wb.patch({ dockVisible: true, dockTab: "gap" }) },
    { label: "Toggle explorer", hint: "show / hide the file tree", icon: <IconSidebar size={14} className="text-fog-400" />, kbd: "⌘B", run: () => wb.patch({ treeVisible: !s.treeVisible }) },
    { label: "Toggle bottom panel", hint: "problems · gap · log · console", icon: <IconPanelBottom size={14} className="text-fog-400" />, kbd: "⌘J", run: () => wb.patch({ dockVisible: !s.dockVisible }) },
    { label: "Toggle agent chat", hint: "show / hide the agent panel", icon: <IconBot size={14} className="text-fog-400" />, kbd: "⌘L", run: () => wb.patch({ chatVisible: !s.chatVisible }) },
    { label: "Copy “build me a backend” prompt", hint: "context-aware, from your code", icon: <IconTerminal size={14} className="text-ember-400" />, run: () => void copy(wb.getBackendPrompt(), "Backend prompt") },
    { label: "Copy “beautiful UI” prompt", hint: "context-aware, from your code", icon: <IconSpark size={14} className="text-arc-400" />, run: () => void copy(wb.getUiPrompt(), "UI prompt") },
    { label: "Copy review brief", hint: "paste into CodeRabbit / Greptile / Qodo", icon: <IconBook size={14} className="text-info-400" />, run: () => void copy(wb.getReviewBrief(), "Review brief") },
    { label: "Open settings", hint: "engines, rules, agent LLM", icon: <IconSettings size={14} className="text-fog-400" />, run: () => wb.patch({ settingsOpen: true }) },
    { label: "Engines & reviewers", hint: "integrations panel", icon: <IconShield size={14} className="text-fog-400" />, run: () => wb.patch({ integrationsOpen: true }) },
    { label: "Clear diagnose console", hint: "wipe sandbox output", icon: <IconX size={14} className="text-fog-400" />, run: () => wb.clearConsole() },
  ].filter((c) => subseq(q, c.label) >= 0);

  const count = mode === "file" ? files.length : commands.length;

  const runSel = () => {
    if (mode === "file") {
      const hit = files[sel];
      if (hit) { wb.openFile(hit.f.path); onClose(); }
    } else {
      const hit = commands[sel];
      if (hit) { onClose(); hit.run(); }
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center bg-ink-950/65 pt-[10vh] backdrop-blur-[2px]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="rise-in panel w-[640px] max-w-[92vw] overflow-hidden rounded-xl shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">
        <div className="flex items-center gap-2.5 border-b border-line-800 px-4">
          {mode === "file" ? <IconSearch size={15} className="text-ember-400" /> : <IconCommand size={15} className="text-arc-400" />}
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((v) => Math.min(count - 1, v + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((v) => Math.max(0, v - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); runSel(); }
              else if (e.key === "Escape") onClose();
            }}
            placeholder={mode === "file" ? "Quick open — type a file path…" : "Type a command…"}
            className="h-12 min-w-0 flex-1 bg-transparent font-mono text-[13.5px] text-fog-100 outline-none placeholder:text-fog-600"
          />
          <span className="flex-none font-mono text-[10px] uppercase tracking-wider text-fog-600">{mode}</span>
          <button onClick={onClose} className="flex-none text-fog-600 transition-colors hover:text-fog-200" aria-label="Close palette">
            <IconX size={14} />
          </button>
        </div>
        <div className="scroll-slim max-h-[48vh] overflow-y-auto p-1.5">
          {count === 0 && (
            <div className="px-4 py-8 text-center font-mono text-[12px] text-fog-600">
              {mode === "file" ? "No files match — try a shorter fragment." : "No command matches."}
            </div>
          )}
          {mode === "file"
            ? files.map(({ f }, i) => {
                const n = (s.diagnostics[f.path] ?? []).length;
                return (
                  <button
                    key={f.path}
                    onMouseEnter={() => setSel(i)}
                    onMouseDown={(e) => { e.preventDefault(); setSel(i); runSel(); }}
                    className={`relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${i === sel ? "bg-ink-750" : "hover:bg-ink-800/70"}`}
                  >
                    {i === sel && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-ember-500" />}
                    {f.isPython ? <IconFilePy size={14} className="flex-none text-arc-400/80" /> : <IconFilePy size={14} className="flex-none text-fog-600 opacity-40" />}
                    <span className="flex-none font-mono text-[12.5px] font-semibold text-fog-100">{f.name}</span>
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-fog-600">{f.dir}</span>
                    {s.dirty[f.path] && <span className="h-[7px] w-[7px] flex-none rounded-full bg-ember-400" />}
                    {n > 0 && (
                      <span className={`flex-none rounded px-1.5 py-px font-mono text-[9.5px] font-bold ${s.diagnostics[f.path].some((d) => d.severity === "error") ? "bg-err-500/15 text-err-300" : "bg-warn-400/15 text-warn-300"}`}>
                        {n}
                      </span>
                    )}
                  </button>
                );
              })
            : commands.map((c, i) => (
                <button
                  key={c.label}
                  onMouseEnter={() => setSel(i)}
                  onMouseDown={(e) => { e.preventDefault(); setSel(i); runSel(); }}
                  className={`relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left transition-colors ${i === sel ? "bg-ink-750" : "hover:bg-ink-800/70"}`}
                >
                  {i === sel && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-arc-400" />}
                  <span className="flex h-6 w-6 flex-none items-center justify-center">{c.icon}</span>
                  <span className="flex-none font-display text-[12.5px] font-semibold text-fog-100">{c.label}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-[11px] text-fog-600">{c.hint}</span>
                  {c.kbd && <span className="kbd flex-none">{c.kbd}</span>}
                </button>
              ))}
        </div>
        <div className="flex items-center gap-4 border-t border-line-800 bg-ink-900/60 px-4 py-1.5 font-mono text-[10px] text-fog-600">
          <span><span className="kbd">↑↓</span> navigate</span>
          <span><span className="kbd">⏎</span> run</span>
          <span><span className="kbd">esc</span> close</span>
          <span className="ml-auto">{count} result{count === 1 ? "" : "s"}</span>
        </div>
      </div>
    </div>
  );
}

/* ---------------- status bar ---------------- */

function StatusBar() {
  const wb = useWB();
  const { s } = wb;
  const diags = Object.values(s.diagnostics).flat();
  const errs = diags.filter((d) => d.severity === "error").length;
  const warns = diags.length - errs;
  const dirty = Object.values(s.dirty).filter(Boolean).length;
  const lang = s.openPath ? (s.openPath.endsWith(".py") || s.openPath.endsWith(".pyi") ? "Python" : (s.openPath.split(".").pop() ?? "plain").toUpperCase()) : "—";
  return (
    <footer className="flex h-[26px] flex-none items-center gap-3 border-t border-line-800 bg-ink-900/85 px-2.5 font-mono text-[10.5px] text-fog-500">
      <span className="flex items-center gap-1.5">
        <IconGitBranch size={11} className="text-fog-600" />
        <span className="max-w-[120px] truncate text-fog-400">{s.rootName}</span>
        <span className={s.fsMode === "fallback" || s.perm !== "granted" ? "text-warn-400" : "text-ok-400/80"}>
          {s.fsMode === "fallback" ? "read-only" : s.perm}
        </span>
      </span>
      <button
        onClick={() => wb.patch({ dockVisible: true, dockTab: "problems" })}
        className="flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:bg-ink-750 hover:text-fog-200"
        title="Open problems panel"
      >
        <span className="flex items-center gap-1 text-err-400"><IconX size={9} /> {errs}</span>
        <span className="flex items-center gap-1 text-warn-400"><IconAlert size={9} /> {warns}</span>
      </button>
      {dirty > 0 && (
        <button onClick={() => void wb.saveAll()} className="rounded px-1.5 py-0.5 text-ember-400 transition-colors hover:bg-ink-750" title="Save all (⌘S)">
          {dirty} unsaved
        </button>
      )}
      <span className="min-w-0 flex-1 truncate text-center text-fog-600">
        {s.scanning ? s.scanMsg : s.loop.running ? `autofix loop · pass ${s.loop.iter} · ${s.loop.fixes} fixes` : s.loopOn ? "autofix loop armed" : s.agentBusy ? "agent working…" : "ready"}
      </span>
      {s.consoleStatus === "running" && <span className="flex items-center gap-1 text-arc-400"><Spinner size={9} /> sandbox</span>}
      <span className="tabular hidden sm:inline">
        Ln {s.cursor?.line ?? "—"}, Col {s.cursor?.col ?? "—"}
      </span>
      <span className="hidden md:inline">Spaces: 4</span>
      <span className="hidden md:inline">UTF-8</span>
      <span className="hidden text-arc-400/90 lg:inline">{lang}</span>
      <span className="flex items-center gap-1.5">
        <Led tone={s.ruff.status === "ready" ? "ok" : s.ruff.status === "error" ? "err" : "warn"} pulse={s.ruff.status === "loading"} />
        ruff {s.ruff.version || "…"}
      </span>
      <span className="hidden items-center gap-1.5 xl:flex">
        <Led tone={s.sandbox.status === "ready" ? "ok" : s.sandbox.status === "loading" ? "warn" : "off"} pulse={s.sandbox.status === "loading"} />
        py {s.sandbox.python || "standby"}
      </span>
      <span className="hidden text-fog-600 2xl:inline">⌘P quick open</span>
    </footer>
  );
}

/* ---------------- toasts ---------------- */

function ToastHost() {
  const wb = useWB();
  const { s } = wb;
  if (!s.toasts.length) return null;
  return (
    <div className="pointer-events-none fixed bottom-10 right-4 z-[90] flex w-[330px] flex-col gap-2">
      {s.toasts.map((t) => (
        <div
          key={t.id}
          className="toast-in pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 shadow-2xl"
          style={{
            background: "linear-gradient(180deg,#14203a,#101a30)",
            borderColor: t.kind === "ok" ? "rgba(74,222,128,.4)" : t.kind === "err" ? "rgba(240,74,74,.45)" : t.kind === "warn" ? "rgba(255,194,75,.4)" : "var(--color-line-600)",
          }}
        >
          <span className="mt-0.5">
            {t.kind === "ok" ? <IconCheck size={14} className="text-ok-400" /> : t.kind === "err" ? <IconX size={14} className="text-err-400" /> : t.kind === "warn" ? <IconShield size={14} className="text-warn-400" /> : <IconInfo size={14} className="text-info-400" />}
          </span>
          <span className="min-w-0 flex-1 text-[12.5px] leading-snug text-fog-200">{t.text}</span>
          <button onClick={() => wb.dismissToast(t.id)} className="text-fog-500 transition-colors hover:text-fog-200" aria-label="Dismiss">
            <IconX size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ---------------- settings ---------------- */

function SettingsModal() {
  const wb = useWB();
  const { s } = wb;
  if (!s.settingsOpen) return null;
  const st = s.settings;
  const set = wb.setSettings;
  return (
    <Modal open onClose={() => wb.patch({ settingsOpen: false })} title={<span className="flex items-center gap-2"><IconSettings size={15} className="text-ember-400" /> Workbench settings</span>} width={640}>
      <div className="space-y-6">
        <section>
          <SectionLabel>ruff engine</SectionLabel>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2.5">
            <label className="flex items-center justify-between gap-3 text-[12.5px] text-fog-300">
              Line length
              <input
                type="number" min={60} max={200} value={st.lineLength}
                onChange={(e) => set({ lineLength: Math.max(60, Math.min(200, Number(e.target.value) || 100)) })}
                className="input h-8 w-20 px-2 text-right font-mono text-[12px]"
              />
            </label>
            <label className="flex items-center justify-between gap-3 text-[12.5px] text-fog-300">
              Sandbox timeout (s)
              <input
                type="number" min={5} max={120} value={st.timeoutSec}
                onChange={(e) => set({ timeoutSec: Math.max(5, Math.min(120, Number(e.target.value) || 15)) })}
                className="input h-8 w-20 px-2 text-right font-mono text-[12px]"
              />
            </label>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {RULE_GROUPS.map((g) => (
              <label key={g.key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-line-800 bg-ink-800/50 px-2.5 py-1.5 transition-colors hover:border-line-600" title={g.desc}>
                <input
                  type="checkbox"
                  checked={!!st.ruleGroups[g.key]}
                  onChange={(e) => set({ ruleGroups: { ...st.ruleGroups, [g.key]: e.target.checked } })}
                  className="h-3.5 w-3.5 accent-[#ff8a3d]"
                />
                <span className="font-mono text-[11.5px] font-semibold text-fog-300">{g.label}</span>
              </label>
            ))}
          </div>
        </section>

        <section>
          <SectionLabel>sandbox & repair</SectionLabel>
          <div className="space-y-2.5">
            <label className="flex items-center justify-between gap-4 text-[12.5px] text-fog-300">
              <span>
                Extended engines — <span className="text-fog-500">run real flake8 + bandit inside the CPython sandbox during scans (needs network the first time)</span>
              </span>
              <Toggle on={st.extendedEngines} onChange={(v) => set({ extendedEngines: v })} label="extended engines" />
            </label>
            <label className="flex items-center justify-between gap-4 text-[12.5px] text-fog-300">
              <span>Autofix loop — max passes per run</span>
              <input
                type="number" min={1} max={25} value={st.loopMax}
                onChange={(e) => set({ loopMax: Math.max(1, Math.min(25, Number(e.target.value) || 8)) })}
                className="input h-8 w-20 px-2 text-right font-mono text-[12px]"
              />
            </label>
          </div>
        </section>

        <section>
          <SectionLabel>agent LLM (optional — powers free-form chat with edit proposals)</SectionLabel>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="text-[12px] text-fog-400">
              Provider
              <select value={st.provider} onChange={(e) => set({ provider: e.target.value as typeof st.provider })} className="input mt-1 h-9 w-full px-2 font-mono text-[12px]">
                <option value="openai">OpenAI-compatible</option>
                <option value="anthropic">Anthropic (browser-enabled)</option>
                <option value="openrouter">OpenRouter</option>
                <option value="custom">Custom base URL</option>
              </select>
            </label>
            <label className="text-[12px] text-fog-400">
              Model {st.provider === "anthropic" && <span className="text-fog-600">(blank = claude-sonnet-4)</span>}
              <input value={st.model} onChange={(e) => set({ model: e.target.value })} placeholder="gpt-4o-mini / claude-sonnet-4…" className="input mt-1 h-9 w-full px-2 font-mono text-[12px]" />
            </label>
            <label className="text-[12px] text-fog-400">
              API key <span className="text-fog-600">(stored only in this browser)</span>
              <input type="password" value={st.apiKey} onChange={(e) => set({ apiKey: e.target.value })} placeholder="sk-…" className="input mt-1 h-9 w-full px-2 font-mono text-[12px]" />
            </label>
            <label className="text-[12px] text-fog-400">
              Base URL {st.provider === "custom" ? "(required)" : "(optional)"}
              <input value={st.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://api.openai.com/v1" className="input mt-1 h-9 w-full px-2 font-mono text-[12px]" />
            </label>
          </div>
          <p className="mt-2.5 rounded-lg border border-line-800 bg-ink-900/60 px-3 py-2 text-[11.5px] leading-relaxed text-fog-500">
            Without a key the agent runs its built-in command engine — every command still executes real operations on your files. With a key,
            anything it can't parse is routed to the model, which may answer with <span className="font-mono text-arc-400">:::EDIT</span> blocks you approve as diffs.
          </p>
        </section>
      </div>
    </Modal>
  );
}

/* ---------------- new file ---------------- */

function NewFileModal() {
  const wb = useWB();
  const { s } = wb;
  const [name, setName] = useState("");
  if (!s.newFileOpen) return null;
  const submit = () => { if (name.trim()) { void wb.newFile(name); setName(""); } };
  return (
    <Modal open onClose={() => { wb.patch({ newFileOpen: false }); setName(""); }} title={<span className="flex items-center gap-2"><IconPlus size={15} className="text-ember-400" /> New file</span>} width={440}>
      <label className="block text-[12px] text-fog-400">
        Path relative to <span className="font-mono text-ember-400">{s.rootName}</span> — folders are created as needed
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="utils/helpers.py"
          className="input mt-1.5 h-10 w-full px-3 font-mono text-[13px]"
        />
      </label>
      <div className="mt-4 flex justify-end gap-2">
        <button className="btn btn-ghost h-9 px-4 text-[12.5px]" onClick={() => { wb.patch({ newFileOpen: false }); setName(""); }}>Cancel</button>
        <button className="btn btn-primary h-9 px-4 text-[12.5px]" onClick={submit} disabled={!name.trim()}>Create file</button>
      </div>
    </Modal>
  );
}

/* ---------------- integrations ---------------- */

function IntegrationsModal() {
  const wb = useWB();
  const { s } = wb;
  const [copied, setCopied] = useState<string | null>(null);
  if (!s.integrationsOpen) return null;
  const copy = async (what: "brief" | "backend" | "ui") => {
    const text = what === "brief" ? wb.getReviewBrief() : what === "backend" ? wb.getBackendPrompt() : wb.getUiPrompt();
    await navigator.clipboard.writeText(text);
    setCopied(what);
    wb.toast("ok", `${what === "brief" ? "Review brief" : what === "backend" ? "Backend prompt" : "UI prompt"} copied to clipboard.`);
    setTimeout(() => setCopied(null), 1800);
  };
  return (
    <Modal open onClose={() => wb.patch({ integrationsOpen: false })} title={<span className="flex items-center gap-2"><IconBook size={15} className="text-arc-400" /> Engines & reviewers</span>} width={620}>
      <div className="space-y-5">
        <section>
          <SectionLabel>running right now, in this browser</SectionLabel>
          <EngineRow tone={s.ruff.status === "ready" ? "ok" : s.ruff.status === "loading" ? "warn" : "err"} name="Ruff" note={`native WASM · v${s.ruff.version || "…"} — lint + autofix + security (S rules)`} />
          <EngineRow tone="arc" name="Gap analyzer" note="static — docstrings, typing, secrets, complexity, grading" />
          <EngineRow tone={s.sandbox.status === "ready" ? "ok" : "off"} name="CPython sandbox" note={`Pyodide worker · ${s.sandbox.status === "ready" ? `Python ${s.sandbox.python}` : "boots on demand"} — runtime diagnosis with hard timeout`} />
          <EngineRow tone={s.sandbox.status === "ready" ? "ok" : "off"} name="Flake8 / Bandit" note={`genuine tools installed via micropip in the sandbox · ${s.settings.extendedEngines ? "enabled for scans" : "disabled in settings"}`} />
        </section>
        <section>
          <SectionLabel>cloud reviewers — briefs built from your live scan</SectionLabel>
          <p className="mb-2.5 text-[12px] leading-relaxed text-fog-500">
            CodeRabbit, Greptile and Qodo review code in their clouds under their own keys — Forge doesn't call them directly (no fake buttons here).
            Instead it hands you a scan-aware review brief to paste in, plus deep links:
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn btn-cyan h-9 px-3.5 text-[12.5px]" onClick={() => void copy("brief")}>
              {copied === "brief" ? <IconCheck size={13} /> : <IconWrench size={13} />} copy review brief
            </button>
            <a className="btn btn-ghost h-9 px-3 text-[12px]" href="https://www.coderabbit.ai" target="_blank" rel="noreferrer">CodeRabbit <IconExternal size={11} /></a>
            <a className="btn btn-ghost h-9 px-3 text-[12px]" href="https://www.greptile.com" target="_blank" rel="noreferrer">Greptile <IconExternal size={11} /></a>
            <a className="btn btn-ghost h-9 px-3 text-[12px]" href="https://www.qodo.ai" target="_blank" rel="noreferrer">Qodo <IconExternal size={11} /></a>
          </div>
        </section>
        <section>
          <SectionLabel>generators</SectionLabel>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary h-9 px-3.5 text-[12.5px]" onClick={() => void copy("backend")}>
              {copied === "backend" ? <IconCheck size={13} /> : <IconZap size={13} />} “build me a backend” prompt
            </button>
            <button className="btn btn-cyan h-9 px-3.5 text-[12.5px]" onClick={() => void copy("ui")}>
              {copied === "ui" ? <IconCheck size={13} /> : <IconGauge size={13} />} “beautiful UI” prompt
            </button>
          </div>
          <p className="mt-2 text-[11.5px] text-fog-600">Both are generated from your actual files, detected stack and last quality scan — also available in the agent chat and the command palette.</p>
        </section>
      </div>
    </Modal>
  );
}

function EngineRow({ tone, name, note }: { tone: "ok" | "warn" | "err" | "arc" | "off"; name: string; note: string }) {
  return (
    <div className="mb-1.5 flex items-center gap-3 rounded-lg border border-line-800 bg-ink-800/40 px-3 py-2">
      <Led tone={tone} />
      <span className="font-display text-[13px] font-bold text-fog-200">{name}</span>
      <span className="ml-auto text-right text-[11px] text-fog-500">{note}</span>
    </div>
  );
}

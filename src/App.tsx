import { useEffect, useState } from "react";
import { WorkbenchProvider, useWB } from "./store";
import Landing from "./components/Landing";
import FileTree from "./components/FileTree";
import Editor from "./components/Editor";
import Dock from "./components/Dock";
import Chat from "./components/Chat";
import { RULE_GROUPS } from "./lib/ruff";
import {
  IconBook, IconBug, IconCheck, IconExternal, IconFolderOpen, IconGauge, IconLogo, IconLoop,
  IconPlus, IconSettings, IconShield, IconWrench, IconX, IconZap, Led, Modal, SectionLabel, Spinner, Toggle,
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void wb.saveAll();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        void wb.scanAll();
      }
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
          <TopBar />
          <div className="flex min-h-0 flex-1 gap-3 px-3 pb-1 pt-3">
            <FileTree />
            <main className="flex min-w-0 flex-1 flex-col gap-3">
              <Editor />
              <Dock />
            </main>
            <Chat />
          </div>
          <StatusBar />
        </>
      )}
      <ToastHost />
      <SettingsModal />
      <NewFileModal />
      <IntegrationsModal />
    </div>
  );
}

/* ---------------- top bar ---------------- */

function TopBar() {
  const wb = useWB();
  const { s } = wb;
  const totalDiags = Object.values(s.diagnostics).flat().length;
  return (
    <header className="panel relative z-20 mx-3 mt-3 flex flex-none items-center gap-2.5 rounded-xl px-3.5 py-2.5">
      <IconLogo size={26} />
      <div className="mr-1 leading-none">
        <div className="font-display text-[15px] font-bold tracking-tight text-fog-100">FORGE</div>
        <div className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-fog-600">agentic workbench</div>
      </div>

      <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-line-700 bg-ink-800/60 px-2.5 py-1.5">
        <IconFolderOpen size={13} className="flex-none text-ember-400" />
        <span className="max-w-[160px] truncate font-mono text-[12px] font-semibold text-fog-200">{s.rootName}</span>
        <span className={`rounded px-1.5 py-px font-mono text-[9px] font-bold uppercase ${s.perm === "granted" ? "bg-ok-500/15 text-ok-300" : "bg-warn-400/15 text-warn-300"}`}>
          {s.fsMode === "fallback" ? "read-only" : s.perm === "granted" ? "rw" : s.perm}
        </span>
        <button onClick={() => void wb.openFolder()} className="ml-0.5 font-mono text-[10px] text-fog-500 transition-colors hover:text-arc-400" title="Switch folder">
          switch
        </button>
      </div>

      <div className="mx-1 h-6 w-px bg-line-700" />

      <button className="btn btn-primary h-9 px-4 text-[13px]" onClick={() => void wb.scanAll()} disabled={s.scanning}>
        {s.scanning ? <Spinner size={13} /> : <IconGauge size={14} />}
        {s.scanning ? `Scanning ${s.scanPct}%` : "Scan"}
      </button>
      <button className="btn btn-ghost h-9 px-3 text-[12.5px]" onClick={() => void wb.diagnose()} title="Run the open file in the CPython sandbox">
        <IconBug size={14} className="text-arc-400" /> Diagnose
      </button>
      <button className="btn btn-ghost h-9 px-3 text-[12.5px]" onClick={() => void wb.fixAll()} title="Apply every safe autofix">
        <IconZap size={14} className="text-ember-400" /> Fix all
      </button>

      <button
        className={`btn h-9 px-3 text-[12.5px] ${s.loopOn ? "btn-cyan" : "btn-ghost"}`}
        onClick={() => wb.toggleLoop()}
        title="Iterate fix → rescan automatically after each scan"
      >
        <IconLoop size={14} />
        Autofix loop
        <span
          aria-hidden
          className="relative inline-flex h-[18px] w-[32px] flex-none items-center rounded-full border transition-colors duration-200"
          style={{
            background: s.loopOn ? "rgba(3,37,43,.35)" : "rgba(26,41,71,.7)",
            borderColor: s.loopOn ? "rgba(3,37,43,.5)" : "var(--color-line-700)",
          }}
        >
          <span
            className="absolute h-[12px] w-[12px] rounded-full transition-all duration-200"
            style={{ left: s.loopOn ? 16 : 3, background: s.loopOn ? "#03252b" : "var(--color-fog-500)" }}
          />
        </span>
      </button>

      <div className="ml-auto flex items-center gap-2">
        {s.report && (
          <button
            onClick={() => wb.patch({ dockTab: "gap" })}
            className="flex items-center gap-1.5 rounded-lg border border-line-700 bg-ink-800/60 px-2.5 py-1.5 transition-colors hover:border-line-600"
            title="Open the gap analyzer / quality gate"
          >
            <span className="font-display text-[14px] font-bold" style={{ color: s.report.overall >= 90 ? "var(--color-ok-400)" : s.report.overall >= 75 ? "var(--color-warn-400)" : "var(--color-err-400)" }}>
              {s.report.grade}
            </span>
            <span className="tabular font-mono text-[11px] text-fog-400">{s.report.overall}/100</span>
            {totalDiags > 0 && <span className="rounded-full bg-err-500/20 px-1.5 font-mono text-[10px] font-bold text-err-300">{totalDiags}</span>}
          </button>
        )}
        <button className="btn btn-ghost h-9 w-9 justify-center !p-0" onClick={() => wb.patch({ integrationsOpen: true })} title="Engines & external reviewers">
          <IconBook size={15} />
        </button>
        <button className="btn btn-ghost h-9 w-9 justify-center !p-0" onClick={() => wb.patch({ settingsOpen: true })} title="Settings">
          <IconSettings size={15} />
        </button>
      </div>

      {s.scanning && (
        <div className="absolute inset-x-0 -bottom-[3px] h-[3px] overflow-hidden rounded-b-xl bg-ink-700">
          <div className="stripes h-full rounded-b-xl bg-ember-500/80 transition-all duration-300" style={{ width: `${s.scanPct}%` }} />
        </div>
      )}
    </header>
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
  return (
    <footer className="flex flex-none items-center gap-3 px-4 py-1.5 font-mono text-[10.5px] text-fog-500">
      <span className="flex items-center gap-1.5">
        <Led tone={s.perm === "granted" ? "ok" : "warn"} />
        {s.fsMode === "fallback" ? "read-only mode" : `fs-access · ${s.perm}`}
      </span>
      <span>{s.files.length} files</span>
      {dirty > 0 && <span className="text-ember-400">{dirty} dirty</span>}
      <span className="min-w-0 flex-1 truncate text-center text-fog-600">
        {s.scanning ? s.scanMsg : s.loop.running ? `autofix loop · pass ${s.loop.iter} · ${s.loop.fixes} fixes` : s.loopOn ? "autofix loop armed" : "idle"}
      </span>
      {s.consoleStatus === "running" && <span className="flex items-center gap-1 text-arc-400"><Spinner size={9} /> sandbox</span>}
      <span className="flex items-center gap-1.5">
        <Led
          tone={s.ruff.status === "ready" ? "ok" : s.ruff.status === "error" ? "err" : "warn"}
          pulse={s.ruff.status === "loading"}
        />
        ruff {s.ruff.version || "…"}
      </span>
      <span className="flex items-center gap-1.5">
        <Led tone={s.sandbox.status === "ready" ? "ok" : s.sandbox.status === "loading" ? "warn" : "off"} pulse={s.sandbox.status === "loading"} />
        py {s.sandbox.python || "standby"}
      </span>
      <span className="flex items-center gap-1.5">
        <span className="text-err-400">●{errs}</span>
        <span className="text-warn-400">●{warns}</span>
      </span>
      <span className="hidden text-fog-600 lg:inline">⌘S save · ⌘⏎ scan</span>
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
            {t.kind === "ok" ? <IconCheck size={14} className="text-ok-400" /> : t.kind === "err" ? <IconX size={14} className="text-err-400" /> : t.kind === "warn" ? <IconShield size={14} className="text-warn-400" /> : <IconWrench size={14} className="text-info-400" />}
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
          <p className="mt-2 text-[11.5px] text-fog-600">Both are generated from your actual files, detected stack and last quality scan — also available in the agent chat.</p>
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

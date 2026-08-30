import { useEffect, useMemo, useRef, useState } from "react";
import { useWB } from "../store";
import { IconBot, IconChevron, IconFolder, IconFolderOpen, IconLogo, IconShield, IconTerminal, Led, Spinner } from "./ui";

const PROTOCOL = [
  ["GRANT", "You pick one folder and approve readwrite access. Nothing is uploaded — the File System Access API keeps every byte local."],
  ["INDEX", "Recursive walk of your tree, skipping node_modules, .git, venvs and build output. Binary files are listed, never parsed."],
  ["SCAN", "Real ruff (compiled to WASM) lints every Python file; flake8 + bandit run inside a CPython sandbox; the gap analyzer scores structure."],
  ["REPAIR", "Autofix loop, rule-targeted fixes, renames, docstrings, pytest scaffolds — staged in memory until you say save."],
  ["DIAGNOSE", "The Diagnose button executes your code in the sandbox with stdout capture and a hard timeout, surfacing runtime errors with line numbers."],
  ["SHIP", "Quality gate scoring, backend/UI build prompts and a CodeRabbit-style review brief, all generated from your actual code."],
] as const;

export default function Landing() {
  const wb = useWB();
  const { s } = wb;
  const [revealed, setRevealed] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const lines = useMemo(() => {
    const ruff = s.ruff.status === "ready" ? `READY · ruff ${s.ruff.version}` : s.ruff.status === "loading" ? "WARMING…" : s.ruff.status === "error" ? "FAILED TO LOAD" : "IDLE";
    const fs = s.fsSupported ? "SUPPORTED · readwrite" : "UNAVAILABLE · read-only fallback";
    return [
      { t: "$ forge --boot --verbose", c: "text-fog-300" },
      { t: `▸ core/ruff-wasm           ${ruff}`, c: s.ruff.status === "error" ? "text-err-400" : "text-ok-400" },
      { t: `▸ fs/file-system-access    ${fs}`, c: s.fsSupported ? "text-ok-400" : "text-warn-400" },
      { t: "▸ sandbox/cpython          STANDBY · boots on first diagnose", c: "text-arc-400" },
      { t: "▸ engines                  ruff · flake8 · bandit · gap · runtime", c: "text-fog-400" },
      { t: "▸ policy                   read+write only with your permission", c: "text-fog-400" },
      { t: "$ awaiting workspace…", c: "text-ember-400" },
    ];
  }, [s.ruff.status, s.ruff.version, s.fsSupported]);

  useEffect(() => {
    if (revealed >= lines.length) return;
    const t = setTimeout(() => setRevealed((r) => r + 1), revealed === 0 ? 300 : 240);
    return () => clearTimeout(t);
  }, [revealed, lines.length]);

  return (
    <div
      className="bg-stage relative flex h-full items-center overflow-hidden"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) void wb.openFallback(e.dataTransfer.files);
      }}
    >
      {s.scanning && <div className="scanbeam" />}
      <div className="relative mx-auto grid w-full max-w-[1180px] grid-cols-1 gap-10 px-8 py-10 lg:grid-cols-[1.15fr_0.85fr]">
        {/* left: boot console */}
        <div className="rise-in">
          <div className="mb-6 flex items-center gap-3">
            <IconLogo size={38} />
            <div>
              <div className="font-display text-[26px] font-bold leading-none tracking-tight text-fog-100">FORGE</div>
              <div className="mt-1 text-[12px] font-medium uppercase tracking-[0.22em] text-fog-500">agentic python workbench</div>
            </div>
            <div className="ml-auto hidden items-center gap-2 rounded-full border border-line-700 bg-ink-800/70 px-3 py-1.5 text-[11px] text-fog-400 sm:flex">
              <IconShield size={13} className="text-ok-400" />
              100% local · your machine, your permission
            </div>
          </div>

          <div className="panel relative overflow-hidden rounded-xl shadow-2xl">
            <div className="flex items-center gap-2 border-b border-line-800 px-4 py-2.5">
              <IconTerminal size={14} className="text-ember-400" />
              <span className="font-mono text-[11.5px] text-fog-400">forge — boot sequence</span>
              <span className="ml-auto flex gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-err-500/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-warn-400/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-ok-400/70" />
              </span>
            </div>
            <div className="min-h-[240px] p-5 font-mono text-[12.5px] leading-[1.9]">
              {lines.slice(0, revealed).map((l, i) => (
                <div key={i} className={`whitespace-pre-wrap ${l.c}`}>
                  {l.t}
                  {i === revealed - 1 && revealed < lines.length && <span className="blink text-ember-400"> ▌</span>}
                </div>
              ))}
              {revealed >= lines.length && (
                <div className="text-fog-500">
                  <span className="blink text-ember-400">▌</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {s.fsSupported ? (
              <button onClick={() => void wb.openFolder()} className="btn btn-primary px-6 py-3.5 text-[15px]">
                <IconFolderOpen size={18} />
                Select project folder
              </button>
            ) : (
              <button onClick={() => inputRef.current?.click()} className="btn btn-primary px-6 py-3.5 text-[15px]">
                <IconFolderOpen size={18} />
                Browse files (read-only)
              </button>
            )}
            {s.fsSupported && (
              <button onClick={() => inputRef.current?.click()} className="btn btn-ghost px-4 py-3.5 text-[13px]">
                <IconFolder size={16} />
                read-only mode
              </button>
            )}
            {s.hasLastRoot && s.fsSupported && (
              <button onClick={() => void wb.reconnectLast()} className="btn btn-ghost px-4 py-3.5 text-[13px]">
                <IconChevron size={14} className="text-arc-400" />
                reopen “{s.lastRootName}”
              </button>
            )}
          </div>
          <p className="mt-3 text-[12px] text-fog-500">
            …or drop files anywhere on this screen. {s.fsSupported
              ? "The folder picker asks for readwrite permission — you can revoke it any time."
              : "This browser doesn't expose the File System Access API, so edits stay in memory and can be downloaded."}
          </p>
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => { if (e.target.files?.length) void wb.openFallback(e.target.files); e.target.value = ""; }}
            {...({ webkitdirectory: "" } as Record<string, string>)}
          />
        </div>

        {/* right: protocol + engines */}
        <div className="rise-in flex flex-col gap-5" style={{ animationDelay: "120ms" }}>
          <div className="panel rounded-xl p-5">
            <div className="mb-4 font-display text-[12px] font-bold uppercase tracking-[0.2em] text-fog-400">the protocol</div>
            <ol className="space-y-3.5">
              {PROTOCOL.map(([k, v], i) => (
                <li key={k} className="flex gap-3.5">
                  <span className="tabular mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-md border border-line-700 bg-ink-800 font-mono text-[11px] font-bold text-ember-400">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <div className="font-display text-[13px] font-bold tracking-wide text-fog-200">{k}</div>
                    <div className="mt-0.5 text-[12px] leading-relaxed text-fog-400">{v}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="panel rounded-xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-[12px] font-bold uppercase tracking-[0.2em] text-fog-400">engine bay</span>
              <IconBot size={16} className="text-arc-400" />
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12px]">
              <EngineRow tone={s.ruff.status === "ready" ? "ok" : s.ruff.status === "error" ? "err" : "warn"} pulse={s.ruff.status === "loading"} label="ruff · WASM" note={s.ruff.version || "warming"} />
              <EngineRow tone="arc" label="gap analyzer" note="static" />
              <EngineRow tone={s.fsSupported ? "ok" : "warn"} label="fs access" note={s.fsSupported ? "readwrite" : "read-only"} />
              <EngineRow tone={s.sandbox.status === "ready" ? "ok" : "off"} pulse={s.sandbox.status === "loading"} label="cpython sandbox" note={s.sandbox.status === "ready" ? s.sandbox.python : "on demand"} />
              <EngineRow tone={s.sandbox.status === "ready" ? "ok" : "off"} label="flake8" note="via sandbox" />
              <EngineRow tone={s.sandbox.status === "ready" ? "ok" : "off"} label="bandit" note="via sandbox" />
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-line-800 bg-ink-900/60 px-3 py-2 text-[11.5px] text-fog-500">
              {s.ruff.status === "loading" ? <Spinner size={12} /> : <Led tone={s.ruff.status === "ready" ? "ok" : "warn"} />}
              The agent chat works immediately — attach a folder and say <span className="font-mono text-ember-400">scan</span>.
            </div>
          </div>
        </div>
      </div>

      {dragOver && (
        <div className="absolute inset-0 z-50 flex items-center justify-center border-2 border-dashed border-ember-500 bg-ink-950/80">
          <div className="font-display text-2xl font-bold text-ember-400">Drop to attach (read-only)</div>
        </div>
      )}
    </div>
  );
}

function EngineRow({ tone, label, note, pulse = false }: { tone: "ok" | "warn" | "err" | "arc" | "off"; label: string; note: string; pulse?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <Led tone={tone} pulse={pulse} />
      <span className="font-medium text-fog-300">{label}</span>
      <span className="ml-auto font-mono text-[10.5px] text-fog-600">{note}</span>
    </div>
  );
}

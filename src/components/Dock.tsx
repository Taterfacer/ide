import { useEffect, useMemo, useRef } from "react";
import type { Diagnostic } from "../types";
import { useWB, type DockTab } from "../store";
import { IconAlert, IconBug, IconCheck, IconGauge, IconInfo, IconPlay, IconTerminal, IconWrench, IconX, IconZap, GradeBadge, Meter, Spinner } from "./ui";

export default function Dock() {
  const wb = useWB();
  const { s } = wb;
  const allDiags = useMemo(() => Object.values(s.diagnostics).flat(), [s.diagnostics]);
  const gapCount = s.report ? s.report.fileGaps.reduce((n, g) => n + g.findings.length, 0) : 0;

  const tabs: { id: DockTab; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: "problems", label: "Problems", count: allDiags.length, icon: <IconBug size={13} /> },
    { id: "gap", label: "Gap analyzer", count: gapCount || undefined, icon: <IconGauge size={13} /> },
    { id: "log", label: "Agent log", icon: <IconWrench size={13} /> },
    { id: "console", label: "Console", count: s.consoleStatus === "running" ? undefined : undefined, icon: <IconTerminal size={13} /> },
  ];

  return (
    <section className="flex h-[300px] flex-none flex-col overflow-hidden border-t border-line-800 bg-ink-900/70">
      <div className="flex items-center gap-1 border-b border-line-800 px-2 pt-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => wb.patch({ dockTab: t.id })}
            className={`relative flex items-center gap-1.5 rounded-t-md px-3 py-2 font-display text-[12px] font-semibold transition-colors ${
              s.dockTab === t.id ? "text-fog-100" : "text-fog-500 hover:text-fog-300"
            }`}
          >
            {t.icon}
            {t.label}
            {typeof t.count === "number" && t.count > 0 && (
              <span className={`rounded-full px-1.5 py-px font-mono text-[10px] font-bold ${t.id === "problems" ? "bg-err-500/20 text-err-300" : "bg-ink-700 text-fog-400"}`}>{t.count}</span>
            )}
            {t.id === "console" && s.consoleStatus === "running" && <Spinner size={11} />}
            {s.dockTab === t.id && <span className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-ember-500" />}
          </button>
        ))}
        <div className="ml-auto pr-2 font-mono text-[10.5px] text-fog-600">
          {s.dockTab === "problems" && `${allDiags.filter((d) => d.fixable).length} autofixable`}
          {s.dockTab === "console" && s.lastDiagnose && `${s.lastDiagnose.path} · ${s.lastDiagnose.durationMs} ms`}
        </div>
      </div>

      <div className="min-h-0 flex-1">
        {s.dockTab === "problems" && <ProblemsTab diags={allDiags} />}
        {s.dockTab === "gap" && <GapTab />}
        {s.dockTab === "log" && <LogTab />}
        {s.dockTab === "console" && <ConsoleTab />}
      </div>
    </section>
  );
}

function ProblemsTab({ diags }: { diags: Diagnostic[] }) {
  const wb = useWB();
  const byFile = useMemo(() => {
    const m = new Map<string, Diagnostic[]>();
    for (const d of diags) m.set(d.path, [...(m.get(d.path) ?? []), d]);
    for (const list of m.values()) list.sort((a, b) => a.line - b.line);
    return [...m.entries()];
  }, [diags]);

  if (!diags.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-fog-500">
        <IconCheck size={22} className="text-ok-400" />
        <div className="font-display text-[13px] font-semibold text-fog-300">{byFile.length ? "No problems" : "Nothing scanned yet"}</div>
        <div className="text-[12px]">Run a scan from the top bar — or say <span className="font-mono text-ember-400">scan</span> in the chat.</div>
      </div>
    );
  }

  return (
    <div className="scroll-slim h-full overflow-y-auto px-2 py-1.5">
      {byFile.map(([path, list]) => (
        <div key={path} className="mb-2">
          <div className="flex items-center gap-2 px-2 py-1">
            <span className="font-mono text-[11px] font-semibold text-fog-300">{path}</span>
            <span className="font-mono text-[10px] text-fog-600">{list.length}</span>
            {list.some((d) => d.fixable) && (
              <button className="ml-auto flex items-center gap-1 rounded border border-ember-500/40 bg-ember-500/10 px-1.5 py-px font-mono text-[10px] font-semibold text-ember-300 transition-colors hover:bg-ember-500/20" onClick={() => void wb.fixFile(path)}>
                <IconZap size={10} /> fix {list.filter((d) => d.fixable).length}
              </button>
            )}
          </div>
          {list.map((d) => (
            <div key={d.id} className="group flex items-center gap-2 rounded-md px-2 py-[5px] transition-colors hover:bg-ink-700/50">
              {d.severity === "error" ? <IconAlert size={12} className="flex-none text-err-400" /> : <IconInfo size={12} className="flex-none text-warn-400" />}
              <button onClick={() => wb.jumpTo(d.path, d.line)} className="w-[74px] flex-none text-left font-mono text-[11px] font-bold text-arc-400 hover:underline">
                {d.code}
              </button>
              <span className="min-w-0 flex-1 truncate text-[12px] text-fog-300" title={d.message}>{d.message}</span>
              <span className="flex-none rounded border border-line-700 px-1 py-px font-mono text-[9px] uppercase text-fog-500">{d.source}</span>
              <button onClick={() => wb.jumpTo(d.path, d.line)} className="flex-none font-mono text-[10.5px] text-fog-500 hover:text-fog-200">
                L{d.line}:{d.col}
              </button>
              {d.fixable ? (
                <button
                  className="flex-none rounded border border-ok-500/40 bg-ok-500/10 px-1.5 py-px font-mono text-[10px] font-semibold text-ok-300 opacity-0 transition-all hover:bg-ok-500/20 group-hover:opacity-100"
                  onClick={() => void wb.applyFix(d.path, d)}
                  title="Apply this fix only"
                >
                  fix
                </button>
              ) : (
                <span className="w-[34px] flex-none" />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function GapTab() {
  const wb = useWB();
  const { s } = wb;
  const r = s.report;
  if (!r) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-fog-500">
        <IconGauge size={22} className="text-fog-600" />
        <div className="text-[12.5px]">Run a scan to compute the structural gap report and quality gate.</div>
      </div>
    );
  }
  const files = [...r.fileGaps].sort((a, b) => a.score - b.score);
  return (
    <div className="scroll-slim flex h-full gap-0 overflow-y-auto">
      <div className="w-[300px] flex-none border-r border-line-800 p-4">
        <GradeBadge grade={r.grade} score={r.overall} />
        <div className="mt-4 space-y-3">
          <Meter label="Lint health" value={r.dims.lint} tone="ember" />
          <Meter label="Style (PEP8)" value={r.dims.style} tone="info" />
          <Meter label="Security" value={r.dims.security} tone="err" />
          <Meter label="Structure" value={r.dims.structure} tone="arc" />
        </div>
        <div className="tabular mt-4 space-y-1 font-mono text-[11px] text-fog-500">
          <div className="flex justify-between"><span>files scored</span><b className="text-fog-200">{r.pyFiles}</b></div>
          <div className="flex justify-between"><span>kloc</span><b className="text-fog-200">{r.kloc.toFixed(2)}</b></div>
          <div className="flex justify-between"><span>fixable now</span><b className="text-ember-400">{r.fixable}</b></div>
        </div>
      </div>
      <div className="min-w-0 flex-1 px-3 py-2">
        {files.map((g) => (
          <div key={g.path} className="mb-1.5 rounded-lg border border-line-800 bg-ink-800/40">
            <button className="flex w-full items-center gap-2.5 px-3 py-2 text-left" onClick={() => wb.openFile(g.path)}>
              <span
                className="tabular flex h-7 w-9 flex-none items-center justify-center rounded-md border font-display text-[12px] font-bold"
                style={{
                  color: g.score >= 90 ? "var(--color-ok-400)" : g.score >= 75 ? "var(--color-warn-400)" : "var(--color-err-400)",
                  borderColor: g.score >= 90 ? "rgba(74,222,128,.35)" : g.score >= 75 ? "rgba(255,194,75,.35)" : "rgba(240,74,74,.4)",
                }}
              >
                {g.grade}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-fog-300">{g.path}</span>
              <span className="flex-none font-mono text-[10.5px] text-fog-500">{g.score}/100 · {g.lines} ln · {g.findings.length} gaps</span>
            </button>
            {g.findings.length > 0 && (
              <div className="border-t border-line-800/70 px-3 py-1.5">
                {g.findings.slice(0, 3).map((f, i) => (
                  <button key={i} onClick={() => wb.jumpTo(g.path, f.line)} className="flex w-full items-center gap-2 rounded px-1 py-[3px] text-left hover:bg-ink-700/50">
                    <span className={`h-1.5 w-1.5 flex-none rounded-full ${f.severity === "error" ? "bg-err-400" : f.severity === "warning" ? "bg-warn-400" : "bg-info-400"}`} />
                    <span className="min-w-0 flex-1 truncate text-[11.5px] text-fog-400">{f.message}</span>
                    <span className="flex-none font-mono text-[10px] text-fog-600">L{f.line}</span>
                  </button>
                ))}
                {g.findings.length > 3 && <div className="px-1 py-0.5 font-mono text-[10px] text-fog-600">+{g.findings.length - 3} more…</div>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function LogTab() {
  const wb = useWB();
  const { s } = wb;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight }); }, [s.log.length]);
  if (!s.log.length) {
    return <div className="flex h-full items-center justify-center text-[12.5px] text-fog-500">Every engine action lands here with a timestamp.</div>;
  }
  return (
    <div ref={ref} className="scroll-slim h-full overflow-y-auto px-3 py-2 font-mono text-[11.5px] leading-[1.8]">
      {s.log.map((l, i) => (
        <div key={i} className="flex gap-2.5">
          <span className="flex-none text-fog-600">{new Date(l.at).toLocaleTimeString([], { hour12: false })}</span>
          <span className={`flex-none font-bold ${l.level === "ok" ? "text-ok-400" : l.level === "err" ? "text-err-400" : l.level === "warn" ? "text-warn-400" : "text-arc-400"}`}>
            {l.level === "ok" ? "✓" : l.level === "err" ? "✗" : l.level === "warn" ? "!" : "›"}
          </span>
          <span className="min-w-0 text-fog-300">{l.text}</span>
        </div>
      ))}
    </div>
  );
}

function ConsoleTab() {
  const wb = useWB();
  const { s } = wb;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight }); }, [s.consoleLines.length]);
  const ld = s.lastDiagnose;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line-800/70 px-3 py-1.5">
        <span className="font-mono text-[10.5px] uppercase tracking-wider text-fog-500">sandbox console · cpython</span>
        <span className={`ml-1 rounded px-1.5 py-px font-mono text-[9.5px] font-bold uppercase ${
          s.consoleStatus === "running" ? "bg-arc-500/15 text-arc-300" : s.consoleStatus === "error" ? "bg-err-500/15 text-err-300" : s.consoleStatus === "done" ? "bg-ok-500/15 text-ok-300" : "bg-ink-700 text-fog-500"
        }`}>
          {s.consoleStatus}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button className="btn btn-ghost h-6 px-2 text-[11px]" onClick={() => void wb.diagnose()} disabled={s.consoleStatus === "running"}>
            {s.consoleStatus === "running" ? <Spinner size={10} /> : <IconPlay size={10} className="text-arc-400" />} run current
          </button>
          <button className="btn btn-ghost h-6 w-6 justify-center !p-0" onClick={wb.clearConsole} title="Clear console"><IconX size={11} /></button>
        </div>
      </div>
      <div ref={ref} className="scroll-slim min-h-0 flex-1 overflow-y-auto bg-ink-950/70 px-3.5 py-2.5 font-mono text-[12px] leading-[1.75]">
        {!s.consoleLines.length && (
          <div className="text-fog-600">
            <div className="text-fog-500"># Diagnose executes the open Python file in a real CPython sandbox.</div>
            <div># stdout, stderr and the exact exception + line number are captured.</div>
            <div># A step-limit tracer flags infinite loops; a hard timeout kills the worker.</div>
            <div className="mt-2"><span className="text-ember-400">$</span> press <span className="text-arc-400">run current</span> or say <span className="text-arc-400">diagnose</span><span className="blink text-ember-400"> ▌</span></div>
          </div>
        )}
        {s.consoleLines.map((l, i) => (
          <div
            key={i}
            className={
              l.kind === "sys" ? "text-fog-500" : l.kind === "stdout" ? "text-fog-200" : l.kind === "stderr" ? "text-warn-300" : "text-err-400 font-semibold"
            }
          >
            {l.text || " "}
          </div>
        ))}
      </div>
      {ld && !ld.ok && ld.error && (
        <div className="flex items-center gap-2.5 border-t border-err-500/30 bg-err-500/10 px-3.5 py-2">
          <IconAlert size={14} className="flex-none text-err-400" />
          <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-err-300">
            {ld.error.type}{ld.error.line ? ` · line ${ld.error.line}` : ""} — {ld.error.message.slice(0, 110)}
          </span>
          {ld.error.line && (
            <button className="btn btn-ghost h-6 px-2 text-[11px]" onClick={() => wb.jumpTo(ld.path, ld.error!.line!)}>jump to line</button>
          )}
          <button className="btn btn-danger h-6 px-2 text-[11px]" onClick={() => void wb.sendChat(`explain the ${ld.error!.type} in ${ld.path}`)}>ask agent</button>
        </div>
      )}
    </div>
  );
}

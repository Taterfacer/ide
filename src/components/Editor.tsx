import { useEffect, useMemo, useRef, useState } from "react";
import type { Diagnostic } from "../types";
import { useWB } from "../store";
import {
  IconAlert, IconBug, IconCheck, IconChevron, IconGauge, IconInfo, IconPlay, IconPlus,
  IconSpark, IconWrench, IconX, IconZap, GradeBadge, Meter, Spinner,
} from "./ui";

/* ---------- tiny python highlighter (escapes everything safely) ---------- */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function highlightPy(code: string): string {
  const re =
    /("""[\s\S]*?"""|'''[\s\S]*?''')|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(#[^\n]*)|(@[\w.]+)|\b(def|class|return|if|elif|else|for|while|try|except|finally|with|as|import|from|pass|break|continue|raise|lambda|yield|global|nonlocal|assert|del|in|is|not|and|or|True|False|None|async|await|match|case)\b|\b(print|len|range|str|int|float|list|dict|set|tuple|open|isinstance|enumerate|zip|map|filter|sum|min|max|abs|sorted|super|type|ValueError|TypeError|KeyError|Exception)\b(?=[\s(])|(\b\d[\w.]*\b)/g;
  let out = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const cls = m[1] || m[2] ? "tk-str" : m[3] ? "tk-com" : m[4] ? "tk-dec" : m[5] ? "tk-kw" : m[6] ? "tk-bi" : m[7] ? "tk-num" : "";
    out += `<span class="${cls}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  out += esc(code.slice(last));
  return out;
}

/* ---------------- tab strip ---------------- */

function TabBar() {
  const wb = useWB();
  const { s } = wb;
  return (
    <div className="scroll-slim flex h-9 flex-none items-stretch overflow-x-auto border-b border-line-800 bg-ink-900/70">
      <button
        onClick={() => wb.patch({ openPath: null })}
        className={`group relative flex flex-none items-center gap-1.5 border-r border-line-800 px-3 font-mono text-[11.5px] transition-colors ${
          !s.openPath ? "bg-ink-950/80 text-fog-200" : "text-fog-500 hover:bg-ink-800/60 hover:text-fog-300"
        }`}
      >
        {!s.openPath && <span className="absolute inset-x-0 top-0 h-[2px] bg-arc-400" />}
        <IconSpark size={11} className={!s.openPath ? "text-arc-400" : "text-fog-600"} />
        welcome
      </button>
      {s.openTabs.map((p) => {
        const active = s.openPath === p;
        const name = p.split("/").pop() ?? p;
        const dirty = !!s.dirty[p];
        const dcount = s.diagnostics[p]?.length ?? 0;
        return (
          <button
            key={p}
            onClick={() => wb.openFile(p)}
            title={p}
            className={`group relative flex flex-none items-center gap-1.5 border-r border-line-800 px-3 font-mono text-[11.5px] transition-colors ${
              active ? "bg-ink-950/80 text-fog-100" : "text-fog-500 hover:bg-ink-800/60 hover:text-fog-300"
            }`}
          >
            {active && <span className="absolute inset-x-0 top-0 h-[2px] bg-ember-500" />}
            <span className={`max-w-[150px] truncate ${name.endsWith(".py") ? "" : ""}`}>{name}</span>
            {dcount > 0 && !dirty && (
              <span className={`h-[6px] w-[6px] flex-none rounded-full ${s.diagnostics[p].some((d) => d.severity === "error") ? "bg-err-400" : "bg-warn-400"}`} />
            )}
            {dirty && <span className="h-[7px] w-[7px] flex-none rounded-full bg-ember-400 shadow-[0_0_6px_rgba(255,164,99,0.8)]" title="unsaved changes" />}
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => { e.stopPropagation(); wb.closeTab(p); }}
              className={`flex h-4 w-4 flex-none items-center justify-center rounded transition-all hover:bg-ink-600 hover:text-fog-100 ${
                active || dirty ? "opacity-80" : "opacity-0 group-hover:opacity-80"
              }`}
              title="Close tab"
            >
              <IconX size={10} />
            </span>
          </button>
        );
      })}
      <button
        onClick={() => wb.patch({ newFileOpen: true })}
        className="ml-auto flex flex-none items-center gap-1 px-3 font-mono text-[11px] text-fog-600 transition-colors hover:bg-ink-800/60 hover:text-ember-400"
        title="New file"
      >
        <IconPlus size={11} /> new
      </button>
    </div>
  );
}

/* ---------------- minimap ---------------- */

function Minimap({ content, diags, taRef }: {
  content: string;
  diags: Diagnostic[];
  taRef: React.RefObject<HTMLTextAreaElement>;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ top: 0, h: 40, scale: 1 });
  const lines = useMemo(() => content.split("\n"), [content]);

  useEffect(() => {
    const cv = cvRef.current, wrap = wrapRef.current;
    if (!cv || !wrap) return;
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const H = wrap.clientHeight, W = 88;
      cv.width = W * dpr; cv.height = H * dpr;
      const ctx = cv.getContext("2d");
      if (!ctx) return;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);
      const scale = Math.min(2.1, (H - 10) / Math.max(lines.length * 3, 1));
      const errL = new Set<number>(), warnL = new Set<number>();
      for (const d of diags) (d.severity === "error" ? errL : warnL).add(d.line);
      const barH = Math.max(1.4, 2 * scale);
      lines.forEach((ln, i) => {
        if (!ln.trim()) return;
        const y = 5 + i * 3 * scale;
        if (y > H) return;
        const w = 6 + (Math.min(ln.length, 60) / 60) * (W - 22);
        ctx.fillStyle = errL.has(i + 1) ? "rgba(240,74,74,0.9)" : warnL.has(i + 1) ? "rgba(255,194,75,0.85)"
          : ln.trimStart().startsWith("#") ? "rgba(90,107,143,0.55)" : "rgba(143,160,192,0.32)";
        ctx.fillRect(9, y, w, barH);
      });
      setView((v) => ({ ...v, scale }));
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [content, diags, lines.length]);

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    let raf = 0;
    const upd = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const scale = view.scale || 1;
        setView((v) => ({ ...v, top: ta.scrollTop * v.scale, h: Math.max(16, ta.clientHeight * v.scale) }));
        void scale;
      });
    };
    upd();
    ta.addEventListener("scroll", upd);
    return () => { ta.removeEventListener("scroll", upd); cancelAnimationFrame(raf); };
  }, [taRef, view.scale]);

  const drag = (e: React.PointerEvent) => {
    const ta = taRef.current, wrap = wrapRef.current;
    if (!ta || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const move = (clientY: number) => {
      const y = clientY - rect.top;
      ta.scrollTop = Math.max(0, y / view.scale - ta.clientHeight / 2);
    };
    move(e.clientY);
    const onMove = (ev: PointerEvent) => move(ev.clientY);
    const onUp = () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div
      ref={wrapRef}
      onPointerDown={drag}
      className="relative hidden w-[88px] flex-none cursor-pointer overflow-hidden border-l border-line-800 bg-ink-900/50 select-none lg:block"
      title="Minimap — click or drag to scroll"
    >
      <canvas ref={cvRef} className="absolute inset-0 h-full w-full" />
      <div
        className="absolute left-0 right-0 rounded-sm border border-arc-400/25 bg-arc-400/8 transition-[top] duration-75"
        style={{ top: view.top, height: view.h }}
      />
    </div>
  );
}

/* ---------------- editor ---------------- */

export default function Editor() {
  const wb = useWB();
  const { s } = wb;
  const path = s.openPath;
  const entry = path ? s.files.find((f) => f.path === path) : null;
  const content = path ? s.contents[path] : undefined;
  const [fontSize, setFontSize] = useState(13);
  const [flash, setFlash] = useState<number | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);
  const gutRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const flashLineRef = useRef<number | null>(null);
  const debounceRef = useRef<number | null>(null);
  const curKeyRef = useRef("");

  const diags = useMemo(() => (path ? s.diagnostics[path] ?? [] : []), [path, s.diagnostics]);
  const lineDiag = useMemo(() => {
    const map = new Map<number, Diagnostic>();
    for (const d of diags) {
      const cur = map.get(d.line);
      if (!cur || (cur.severity !== "error" && d.severity === "error")) map.set(d.line, d);
    }
    return map;
  }, [diags]);

  const lines = useMemo(() => (content ?? "").split("\n"), [content]);
  const html = useMemo(() => (entry?.isPython && content != null ? highlightPy(content) : null), [content, entry?.isPython]);

  const lineHeight = fontSize * 1.6;

  /* jump-to-line from problems / diagnose */
  useEffect(() => {
    if (!s.jump || s.jump.path !== path || !taRef.current) return;
    const ta = taRef.current;
    ta.scrollTop = Math.max(0, s.jump.line * lineHeight - ta.clientHeight / 3);
    flashLineRef.current = s.jump.line;
    setFlash(s.jump.line);
    const t = setTimeout(() => { setFlash(null); flashLineRef.current = null; }, 1700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.jump?.nonce, path]);

  /* live ruff rescan while typing (debounced) */
  useEffect(() => {
    if (!path || !entry?.isPython) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      void wb.rescanFiles([path]);
    }, 900);
    return () => { if (debounceRef.current) window.clearTimeout(debounceRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, path]);

  const onScroll = () => {
    const ta = taRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutRef.current) gutRef.current.scrollTop = ta.scrollTop;
    if (flashRef.current && flashLineRef.current) {
      flashRef.current.style.top = `${10 + (flashLineRef.current - 1) * lineHeight - ta.scrollTop}px`;
    }
  };

  const updateCursor = () => {
    const ta = taRef.current;
    if (!ta || typeof content !== "string") return;
    const pos = ta.selectionStart ?? 0;
    const before = content.slice(0, pos);
    const line = (before.match(/\n/g)?.length ?? 0) + 1;
    const col = pos - before.lastIndexOf("\n");
    const key = `${line}:${col}`;
    if (key !== curKeyRef.current) {
      curKeyRef.current = key;
      wb.setCursor({ line, col });
    }
  };

  if (!path || !entry || typeof content !== "string") {
    return (
      <section className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <TabBar />
        <CommandDeck />
      </section>
    );
  }

  const dirty = !!s.dirty[path];
  const fixable = diags.filter((d) => d.fixable).length;
  const dirParts = entry.dir ? entry.dir.split("/") : [];

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-ink-900/40">
      <TabBar />

      {/* breadcrumb toolbar */}
      <div className="flex flex-none items-center gap-2 border-b border-line-800 bg-ink-900/40 px-3 py-1.5">
        <nav className="flex min-w-0 items-center gap-1 font-mono text-[11.5px]">
          <span className="flex-none font-semibold text-ember-400">{s.rootName}</span>
          {dirParts.map((p) => (
            <span key={p} className="flex flex-none items-center gap-1 text-fog-600">
              <IconChevron size={9} /> {p}
            </span>
          ))}
          <span className="flex items-center gap-1 text-fog-600">
            <IconChevron size={9} />
            <span className="truncate font-semibold text-fog-100">{entry.name}</span>
          </span>
        </nav>
        {dirty && <span className="flex-none rounded border border-ember-500/40 bg-ember-500/15 px-1.5 py-px font-mono text-[10px] font-semibold text-ember-300">modified</span>}
        <div className="ml-auto flex flex-none items-center gap-1.5">
          {entry.isPython && fixable > 0 && (
            <button className="btn btn-ghost h-7 px-2.5 text-[11.5px]" onClick={() => void wb.fixFile(path)}>
              <IconZap size={12} className="text-ember-400" /> fix {fixable}
            </button>
          )}
          {entry.isPython && (
            <button className="btn btn-ghost h-7 px-2.5 text-[11.5px]" onClick={() => void wb.diagnose(path)} title="Run in sandbox">
              {s.consoleStatus === "running" ? <Spinner size={11} /> : <IconPlay size={12} className="text-arc-400" />} run
            </button>
          )}
          {dirty && (
            <button className="btn btn-primary h-7 px-3 text-[11.5px]" onClick={() => void wb.saveAll()}>
              <IconCheck size={12} /> save
            </button>
          )}
          <button className="btn btn-ghost h-7 w-7 justify-center !p-0 font-mono text-[12px]" onClick={() => setFontSize((f) => Math.max(11, f - 1))} title="Smaller text">A−</button>
          <button className="btn btn-ghost h-7 w-7 justify-center !p-0 font-mono text-[12px]" onClick={() => setFontSize((f) => Math.min(17, f + 1))} title="Larger text">A+</button>
        </div>
      </div>

      {/* diagnostic strip */}
      {diags.length > 0 && (
        <div className="scroll-slim flex flex-none items-center gap-2 overflow-x-auto border-b border-line-800 bg-ink-900/50 px-3 py-1.5">
          <span className="flex-none font-mono text-[10.5px] uppercase tracking-wider text-fog-500">{diags.length} findings</span>
          {diags.slice(0, 6).map((d) => (
            <button
              key={d.id}
              onClick={() => wb.jumpTo(path, d.line)}
              className={`flex flex-none items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-[10.5px] transition-colors ${
                d.severity === "error"
                  ? "border-err-500/40 bg-err-500/10 text-err-300 hover:bg-err-500/20"
                  : "border-warn-400/30 bg-warn-400/10 text-warn-300 hover:bg-warn-400/20"
              }`}
              title={d.message}
            >
              {d.severity === "error" ? <IconAlert size={10} /> : <IconInfo size={10} />}
              {d.code} · L{d.line}
            </button>
          ))}
          {diags.length > 6 && <span className="flex-none font-mono text-[10.5px] text-fog-500">+{diags.length - 6} in Problems</span>}
        </div>
      )}

      {/* code surface */}
      <div className="relative flex min-h-0 flex-1">
        {/* gutter */}
        <div ref={gutRef} className="scroll-slim w-[52px] flex-none overflow-hidden border-r border-line-800 bg-ink-900/40 select-none" style={{ height: "100%" }}>
          <div style={{ paddingTop: 10, paddingBottom: 200 }}>
            {lines.map((_, i) => {
              const n = i + 1;
              const d = lineDiag.get(n);
              return (
                <div
                  key={n}
                  className={`flex items-center justify-end gap-1 pr-2.5 font-mono ${flash === n ? "flash-line" : ""}`}
                  style={{ height: lineHeight, fontSize: fontSize - 2.5, color: d ? (d.severity === "error" ? "var(--color-err-400)" : "var(--color-warn-400)") : "var(--color-fog-600)", cursor: d ? "pointer" : "default" }}
                  onClick={() => d && wb.jumpTo(path, n)}
                  title={d ? `${d.code}: ${d.message}` : undefined}
                >
                  {d && <span className={`h-[6px] w-[6px] rounded-full ${d.severity === "error" ? "bg-err-400" : "bg-warn-400"}`} />}
                  {n}
                </div>
              );
            })}
          </div>
        </div>

        {/* code */}
        <div className="relative min-w-0 flex-1 bg-ink-950/60">
          {flash && (
            <div ref={flashRef} className="flash-line pointer-events-none absolute left-0 right-0 z-10" style={{ top: 10 + (flash - 1) * lineHeight, height: lineHeight }} />
          )}
          {entry.isPython && (
            <pre
              ref={preRef}
              aria-hidden
              className="scroll-slim pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-0 font-mono"
              style={{ fontSize, lineHeight: `${lineHeight}px`, padding: "10px 16px 200px", tabSize: 4 }}
              dangerouslySetInnerHTML={{ __html: (html ?? "") + "\n" }}
            />
          )}
          <textarea
            ref={taRef}
            value={content}
            onChange={(e) => wb.setContent(path, e.target.value)}
            onScroll={onScroll}
            onKeyUp={updateCursor}
            onClick={updateCursor}
            onSelect={updateCursor}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="scroll-slim absolute inset-0 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent font-mono outline-none"
            style={{
              fontSize, lineHeight: `${lineHeight}px`, padding: "10px 16px 200px", tabSize: 4,
              color: entry.isPython ? "transparent" : "var(--color-fog-200)",
              caretColor: "#ff8a3d",
            }}
            onKeyDown={(e) => {
              if (e.key === "Tab") {
                e.preventDefault();
                const ta = e.currentTarget;
                const start = ta.selectionStart;
                const next = content.slice(0, start) + "    " + content.slice(ta.selectionEnd);
                wb.setContent(path, next);
                requestAnimationFrame(() => { ta.selectionStart = ta.selectionEnd = start + 4; });
              }
            }}
          />
        </div>

        {entry.isPython && lines.length > 25 && <Minimap content={content} diags={diags} taRef={taRef} />}
      </div>
    </section>
  );
}

/* ---------- welcome / command deck ---------- */

function CommandDeck() {
  const wb = useWB();
  const { s } = wb;
  const r = s.report;
  const totalDiags = Object.values(s.diagnostics).flat();
  const worst = useMemo(() => {
    const by = new Map<string, Diagnostic[]>();
    for (const d of totalDiags) {
      by.set(d.path, [...(by.get(d.path) ?? []), d]);
    }
    return [...by.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 4);
  }, [totalDiags]);

  return (
    <section className="relative min-h-0 flex-1 overflow-hidden">
      {s.scanning && <div className="scanbeam" />}
      <div className="scroll-slim h-full overflow-y-auto p-6">
        <div className="mx-auto max-w-[880px]">
          <div className="mb-1 font-display text-[11px] font-bold uppercase tracking-[0.24em] text-ember-400">command deck</div>
          <h1 className="font-display text-[26px] font-bold leading-tight text-fog-100">
            {s.rootName} is attached. <span className="text-fog-500">Tell the bench what to do.</span>
          </h1>
          <p className="mt-1.5 max-w-[620px] text-[13px] leading-relaxed text-fog-400">
            {s.files.length} files indexed · {s.files.filter((f) => f.isPython).length} Python. Run the engine pass, then repair, diagnose and
            refactor from the buttons below — or talk to the agent in the chat panel.
          </p>

          {/* actions */}
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
            <DeckAction big primary icon={s.scanning ? <Spinner size={17} /> : <IconGauge size={17} />} title="Full scan" sub="ruff + sandbox engines + gap analyzer" onClick={() => void wb.scanAll()} disabled={s.scanning} />
            <DeckAction icon={<IconZap size={15} />} title="Fix all" sub="every safe autofix" onClick={() => void wb.fixAll()} />
            <DeckAction icon={<IconBug size={15} />} title="Diagnose" sub="run a file in the sandbox" onClick={() => void wb.diagnose()} />
            <DeckAction icon={<IconWrench size={15} />} title="Add docstrings" sub="signature-derived" onClick={() => void wb.sendChat("add docstrings")} />
            <DeckAction icon={<IconCheck size={15} />} title="Scaffold tests" sub="real pytest from real defs" onClick={() => void wb.sendChat("write tests")} />
            <DeckAction icon={<IconPlay size={15} />} title="Build prompts" sub="backend · beautiful UI · review brief" onClick={() => void wb.sendChat("build me a backend")} />
          </div>

          {/* recent tabs */}
          {s.openTabs.length > 0 && (
            <div className="mt-6">
              <div className="mb-2.5 font-display text-[11px] font-bold uppercase tracking-[0.2em] text-fog-500">recently open</div>
              <div className="flex flex-wrap gap-1.5">
                {[...s.openTabs].reverse().slice(0, 6).map((p) => (
                  <button key={p} onClick={() => wb.openFile(p)} className="group flex items-center gap-1.5 rounded-md border border-line-800 bg-ink-800/50 px-2.5 py-1.5 font-mono text-[11.5px] text-fog-400 transition-all hover:border-line-600 hover:text-fog-100">
                    {s.dirty[p] && <span className="h-1.5 w-1.5 rounded-full bg-ember-400" />}
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* quality gate */}
          {r ? (
            <div className="panel-inset rise-in mt-6 rounded-xl p-5">
              <div className="flex flex-wrap items-center gap-6">
                <GradeBadge grade={r.grade} score={r.overall} />
                <div className="grid min-w-[260px] flex-1 grid-cols-2 gap-x-6 gap-y-3">
                  <Meter label="Lint" value={r.dims.lint} tone="ember" />
                  <Meter label="Style" value={r.dims.style} tone="info" />
                  <Meter label="Security" value={r.dims.security} tone="err" />
                  <Meter label="Structure" value={r.dims.structure} tone="arc" />
                </div>
                <div className="tabular grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-[12px] text-fog-400">
                  <span>findings</span><b className="text-right text-fog-100">{r.totalDiags}</b>
                  <span>autofixable</span><b className="text-right text-ember-400">{r.fixable}</b>
                  <span>errors / warns</span><b className="text-right text-fog-100">{r.errors} / {r.warnings}</b>
                  <span>python kloc</span><b className="text-right text-fog-100">{r.kloc.toFixed(2)}</b>
                </div>
              </div>
            </div>
          ) : (
            <div className="panel-inset mt-6 flex items-center gap-3 rounded-xl p-5 text-[13px] text-fog-500">
              <IconGauge size={16} className="text-fog-600" />
              No scan yet — the quality gate (lint · style · security · structure) lights up after the first full scan.
            </div>
          )}

          {/* hottest files */}
          {worst.length > 0 && (
            <div className="mt-6">
              <div className="mb-2.5 font-display text-[11px] font-bold uppercase tracking-[0.2em] text-fog-500">hottest files</div>
              <div className="space-y-1.5">
                {worst.map(([p, ds]) => (
                  <button key={p} onClick={() => wb.openFile(p)} className="group flex w-full items-center gap-3 rounded-lg border border-line-800 bg-ink-800/50 px-3.5 py-2.5 text-left transition-all hover:border-line-600 hover:bg-ink-750">
                    <span className={`h-2 w-2 flex-none rounded-full ${ds.some((d) => d.severity === "error") ? "bg-err-400" : "bg-warn-400"}`} />
                    <span className="truncate font-mono text-[12.5px] text-fog-300 group-hover:text-fog-100">{p}</span>
                    <span className="ml-auto flex-none font-mono text-[11px] text-fog-500">{ds.length} findings</span>
                    <span className="flex-none rounded border border-line-700 px-1.5 py-px font-mono text-[10px] text-fog-500 transition-colors group-hover:border-ember-500/50 group-hover:text-ember-400">open →</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* shortcuts */}
          <div className="mt-7 mb-2 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-fog-600">
            <span><span className="kbd">⌘P</span> quick open</span>
            <span><span className="kbd">⌘⇧P</span> commands</span>
            <span><span className="kbd">⌘S</span> save all</span>
            <span><span className="kbd">⌘⏎</span> scan</span>
            <span><span className="kbd">⌘B</span> explorer</span>
            <span><span className="kbd">⌘J</span> panel</span>
            <span><span className="kbd">⌘L</span> agent chat</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function DeckAction({ icon, title, sub, onClick, big = false, primary = false, disabled = false }: {
  icon: React.ReactNode; title: string; sub: string; onClick: () => void; big?: boolean; primary?: boolean; disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`group flex items-start gap-3 rounded-xl border p-4 text-left transition-all duration-150 disabled:opacity-50 ${
        primary
          ? "col-span-2 border-ember-500/50 bg-gradient-to-br from-ember-500/18 to-ember-700/8 hover:border-ember-400 hover:shadow-[0_8px_30px_-10px_rgba(255,138,61,0.5)] md:col-span-1"
          : "border-line-800 bg-ink-800/50 hover:border-line-600 hover:bg-ink-750"
      } ${big ? "" : ""}`}
    >
      <span className={`mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-lg border ${primary ? "border-ember-500/50 bg-ember-500/15 text-ember-400" : "border-line-700 bg-ink-800 text-fog-400 group-hover:text-arc-400"}`}>
        {icon}
      </span>
      <span>
        <span className="block font-display text-[13.5px] font-bold text-fog-100">{title}</span>
        <span className="mt-0.5 block text-[11.5px] leading-snug text-fog-500">{sub}</span>
      </span>
    </button>
  );
}

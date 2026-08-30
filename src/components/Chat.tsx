import { useEffect, useRef, useState } from "react";
import type { ChatMsg } from "../types";
import { useWB } from "../store";
import { IconBot, IconCheck, IconChevron, IconCopy, IconSend, IconX, Spinner } from "./ui";

const QUICK = ["scan", "fix all", "diagnose", "gap analysis", "build me a backend", "build me a beautiful ui", "write tests", "status"];

/* minimal safe rich-text: **bold**, `code`, ``` fences, "- " bullets */
function renderText(text: string): React.ReactNode[] {
  const blocks: React.ReactNode[] = [];
  const parts = text.split("```");
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const nl = part.indexOf("\n");
      const body = nl === -1 ? part : part.slice(nl + 1);
      blocks.push(
        <pre key={`c${i}`} className="scroll-slim my-2 overflow-x-auto rounded-lg border border-line-700 bg-ink-950/80 p-3 font-mono text-[11.5px] leading-relaxed text-fog-200">
          {body}
        </pre>
      );
      return;
    }
    part.split("\n").forEach((line, j) => {
      if (!line.trim()) { blocks.push(<div key={`s${i}-${j}`} className="h-2" />); return; }
      const bullet = /^\s*-\s+/.test(line);
      blocks.push(
        <div key={`l${i}-${j}`} className={`leading-[1.65] ${bullet ? "flex gap-2" : ""}`}>
          {bullet && <span className="mt-[7px] h-[5px] w-[5px] flex-none rounded-full bg-ember-500/80" />}
          <span className="min-w-0">{inline(bullet ? line.replace(/^\s*-\s+/, "") : line)}</span>
        </div>
      );
    });
  });
  return blocks;
}

function inline(line: string): React.ReactNode {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push(line.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) out.push(<strong key={k++} className="font-semibold text-fog-100">{tok.slice(2, -2)}</strong>);
    else out.push(<code key={k++} className="rounded border border-line-700 bg-ink-800 px-1 py-px font-mono text-[11px] text-ember-300">{tok.slice(1, -1)}</code>);
    last = m.index + tok.length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

export default function Chat() {
  const wb = useWB();
  const { s } = wb;
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [s.chat.length, s.agentBusy, s.proposals]);

  const send = (text?: string) => {
    const t = (text ?? input).trim();
    if (!t || s.agentBusy) return;
    setInput("");
    void wb.sendChat(t);
  };

  const hasKey = !!s.settings.apiKey;

  return (
    <aside className={`flex h-full flex-none flex-col overflow-hidden border-l border-line-800 bg-ink-900/60 transition-all duration-300 ${s.chatOpen ? "w-[352px]" : "w-[46px]"}`}>
      {/* header */}
      <div className="flex items-center gap-2 border-b border-line-800 px-3 py-2.5">
        <button onClick={() => wb.patch({ chatOpen: !s.chatOpen })} className="flex items-center gap-2 text-left" title={s.chatOpen ? "Collapse agent" : "Expand agent"}>
          <span className="relative flex h-7 w-7 items-center justify-center rounded-lg border border-arc-500/40 bg-arc-500/10">
            <IconBot size={15} className="text-arc-400" />
            <span className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ${s.agentBusy ? "led-warn led led-pulse" : "led led-ok"}`} style={{ width: 7, height: 7 }} />
          </span>
          {s.chatOpen && (
            <span>
              <span className="block font-display text-[13px] font-bold leading-tight text-fog-100">Agent</span>
              <span className="block font-mono text-[9.5px] uppercase tracking-wider text-fog-500">
                {hasKey ? `${s.settings.provider} · ${s.settings.model || "default"}` : "local engine"}
              </span>
            </span>
          )}
        </button>
        {s.chatOpen && (
          <button onClick={() => wb.patch({ chatOpen: false })} className="ml-auto rounded p-1 text-fog-500 transition-colors hover:bg-ink-700 hover:text-fog-200" title="Collapse">
            <IconChevron size={14} />
          </button>
        )}
      </div>

      {!s.chatOpen && (
        <button onClick={() => wb.patch({ chatOpen: true })} className="mt-3 flex justify-center text-fog-500 hover:text-arc-400" title="Expand agent">
          <IconChevron size={15} style={{ transform: "rotate(180deg)" }} />
        </button>
      )}

      {s.chatOpen && (
        <>
          {/* messages */}
          <div ref={scrollRef} className="scroll-slim min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {s.chat.map((m) => <Message key={m.id} m={m} />)}
            {s.agentBusy && (
              <div className="flex items-center gap-2 pl-1">
                <span className="flex gap-1">
                  <span className="dot-pulse h-1.5 w-1.5 rounded-full bg-arc-400" />
                  <span className="dot-pulse h-1.5 w-1.5 rounded-full bg-arc-400" style={{ animationDelay: "0.15s" }} />
                  <span className="dot-pulse h-1.5 w-1.5 rounded-full bg-arc-400" style={{ animationDelay: "0.3s" }} />
                </span>
                <span className="font-mono text-[10.5px] text-fog-500">working on your files…</span>
              </div>
            )}
          </div>

          {/* quick actions */}
          <div className="scroll-slim flex flex-wrap gap-1.5 border-t border-line-800 px-3 py-2">
            {QUICK.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                disabled={s.agentBusy}
                className="rounded-full border border-line-700 bg-ink-800/60 px-2.5 py-1 font-mono text-[10.5px] text-fog-400 transition-all hover:border-ember-500/50 hover:text-ember-300 disabled:opacity-40"
              >
                {q}
              </button>
            ))}
          </div>

          {/* input */}
          <div className="border-t border-line-800 p-2.5">
            <div className="input flex items-end gap-2 p-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
                }}
                rows={Math.min(4, Math.max(1, input.split("\n").length))}
                placeholder={hasKey ? "Command, or free-form — LLM will propose edits…" : "Command the agent — try “fix F401 in app.py”"}
                className="max-h-[110px] w-full resize-none bg-transparent font-mono text-[12px] leading-relaxed text-fog-100 outline-none placeholder:text-fog-600"
              />
              <button
                onClick={() => send()}
                disabled={!input.trim() || s.agentBusy}
                className="btn btn-primary h-8 w-8 flex-none justify-center !p-0"
                title="Send (Enter)"
              >
                {s.agentBusy ? <Spinner size={13} /> : <IconSend size={13} />}
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between px-1 font-mono text-[9.5px] text-fog-600">
              <span>enter to run · shift+enter for newline</span>
              {!hasKey && (
                <button className="text-arc-400 hover:underline" onClick={() => wb.patch({ settingsOpen: true })}>+ add LLM key</button>
              )}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}

function Message({ m }: { m: ChatMsg }) {
  const wb = useWB();
  const [copied, setCopied] = useState(false);
  const isUser = m.role === "user";

  if (m.kind === "proposal" && m.proposalId) return <ProposalCard id={m.proposalId} />;

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[92%] rounded-xl px-3 py-2 text-[12.5px] ${
          isUser
            ? "rounded-br-sm border border-ember-500/35 bg-ember-500/14 text-fog-100"
            : "rounded-bl-sm border border-line-800 bg-ink-800/70 text-fog-300"
        }`}
      >
        {m.kind === "prompt" && (
          <div className="mb-2 flex items-center gap-2 border-b border-line-700 pb-2">
            <span className="font-display text-[11.5px] font-bold uppercase tracking-wider text-arc-400">{m.title ?? "Prompt"}</span>
            <button
              className="ml-auto flex items-center gap-1 rounded border border-line-700 px-1.5 py-0.5 font-mono text-[10px] text-fog-400 transition-colors hover:border-arc-500/60 hover:text-arc-300"
              onClick={() => {
                void navigator.clipboard.writeText(m.text);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
            >
              {copied ? <IconCheck size={10} className="text-ok-400" /> : <IconCopy size={10} />} {copied ? "copied" : "copy"}
            </button>
          </div>
        )}
        {m.kind === "prompt" ? (
          <pre className="scroll-slim max-h-[260px] overflow-auto whitespace-pre-wrap rounded-lg border border-line-800 bg-ink-950/70 p-2.5 font-mono text-[11px] leading-relaxed text-fog-300">{m.text}</pre>
        ) : (
          renderText(m.text)
        )}
        {m.kind === "prompt" && (
          <div className="mt-2 text-[10.5px] text-fog-500">
            Built from your real files and last scan — paste into any capable model.
          </div>
        )}
      </div>
    </div>
  );
}

function ProposalCard({ id }: { id: string }) {
  const wb = useWB();
  const p = wb.s.proposals[id];
  if (!p) return null;
  return (
    <div className="flex justify-start">
      <div className="w-[95%] overflow-hidden rounded-xl border border-line-700 bg-ink-800/70">
        <div className="flex items-center gap-2 border-b border-line-800 px-3 py-2">
          <IconBot size={13} className="text-arc-400" />
          <span className="truncate font-mono text-[11px] font-semibold text-fog-200">{p.path}</span>
          <span className={`ml-auto rounded px-1.5 py-px font-mono text-[9.5px] font-bold uppercase ${
            p.status === "applied" ? "bg-ok-500/15 text-ok-300" : p.status === "rejected" ? "bg-err-500/15 text-err-300" : "bg-warn-400/15 text-warn-300"
          }`}>
            {p.status}
          </span>
        </div>
        <div className="scroll-slim max-h-[220px] overflow-auto py-1 font-mono text-[11px] leading-[1.6]">
          {p.search.split("\n").map((l, i) => (
            <div key={`d${i}`} className="diff-del px-3 py-px text-err-300/90"><span className="mr-2 select-none text-err-400">−</span>{l || " "}</div>
          ))}
          {p.replace.split("\n").map((l, i) => (
            <div key={`a${i}`} className="diff-add px-3 py-px text-ok-300/90"><span className="mr-2 select-none text-ok-400">+</span>{l || " "}</div>
          ))}
        </div>
        {p.status === "pending" && (
          <div className="flex items-center gap-2 border-t border-line-800 px-3 py-2">
            <button className="btn btn-primary h-7 px-3 text-[11.5px]" onClick={() => wb.applyProposal(id)}>
              <IconCheck size={12} /> apply edit
            </button>
            <button className="btn btn-ghost h-7 px-3 text-[11.5px]" onClick={() => wb.rejectProposal(id)}>
              <IconX size={12} /> reject
            </button>
            <span className="ml-auto font-mono text-[9.5px] text-fog-600">nothing touches disk until you save</span>
          </div>
        )}
      </div>
    </div>
  );
}
